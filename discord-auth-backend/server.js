
'use strict';

require('dotenv').config();

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const {
  Client,
  GatewayIntentBits
} = require('discord.js');

const {
  attachWebsiteAdminRoutes,
  initializeWebsiteAdmin
} = require('./website-admin');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const helmet = require('helmet');

const requiredEnvironment = [
  'DATABASE_URL',
  'FRONTEND_ORIGIN',
  'FRONTEND_URL',
  'API_BASE_URL',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'DISCORD_BOT_TOKEN',
  'DISCORD_GUILD_ID',
  'ADMIN_ROLE_ID',
  'TICKET_STAFF_ROLE_ID'
];

for (const name of requiredEnvironment) {
  if (!process.env[name]) {
    throw new Error(
      `Missing required environment variable: ${name}`
    );
  }
}

const frontendOrigin = new URL(
  process.env.FRONTEND_ORIGIN
).origin;

const frontendUrl = new URL(
  process.env.FRONTEND_URL
).toString();

const apiBaseUrl = new URL(
  process.env.API_BASE_URL
).toString().replace(/\/$/, '');

const redirectUri = `${apiBaseUrl}/api/discord/callback`;

const discordChannelId = process.env.DISCORD_CHANNEL_ID;

const cookieName = 'tornadocode_session';

const sessionLifetimeMs =
  7 * 24 * 60 * 60 * 1000;

const sameSite = (
  process.env.SESSION_SAME_SITE || 'none'
).toLowerCase();

if (!/^\d{17,20}$/.test(discordChannelId)) {
  throw new Error(
    'DISCORD_CHANNEL_ID musi być pełnym numerycznym ID kanału Discord.'
  );
}

if (!['lax', 'strict', 'none'].includes(sameSite)) {
  throw new Error(
    'SESSION_SAME_SITE musi mieć wartość lax, strict lub none.'
  );
}

if (
  sameSite === 'none' &&
  process.env.NODE_ENV === 'production' &&
  !apiBaseUrl.startsWith('https://')
) {
  throw new Error(
    'SESSION_SAME_SITE=none wymaga HTTPS w produkcji.'
  );
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', (error) => {
  console.error(
    'Unexpected PostgreSQL pool error:',
    error
  );
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      discord_id TEXT UNIQUE,
      discord_name TEXT,
      can_create_projects BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL
    );

    ALTER TABLE users ADD COLUMN IF NOT EXISTS discord_name TEXT;

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS discord_oauth_states (
      state_hash TEXT PRIMARY KEY,
      session_hash TEXT NOT NULL,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id BIGSERIAL PRIMARY KEY,
      owner_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_expiry
      ON sessions(expires_at);

    CREATE INDEX IF NOT EXISTS oauth_states_expiry
      ON discord_oauth_states(expires_at);
  `);
}

function hash(value) {
  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex');
}

function timingSafeEqualText(left, right) {
  const leftBuffer = Buffer.from(String(left || ''));
  const rightBuffer = Buffer.from(String(right || ''));

  return (
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production';

  const parts = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${Math.floor(sessionLifetimeMs / 1000)}`,
    'HttpOnly',
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`
  ];

  if (secure) {
    parts.push('Secure');
  }

  res.setHeader(
    'Set-Cookie',
    parts.join('; ')
  );
}

function readCookie(req, name) {
  const cookieHeader = req.headers.cookie || '';

  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');

    if (
      separator < 0 ||
      part.slice(0, separator).trim() !== name
    ) {
      continue;
    }

    try {
      return decodeURIComponent(
        part.slice(separator + 1).trim()
      );
    } catch {
      return null;
    }
  }

  return null;
}

async function createSession(userId = null) {
  const token = crypto.randomBytes(32).toString('base64url');

  const csrfToken = crypto.randomBytes(32).toString('base64url');

  const expiresAt = Date.now() + sessionLifetimeMs;

  const tokenHash = hash(token);

  await pool.query(
    `INSERT INTO sessions
       (token_hash, user_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [
      tokenHash,
      userId,
      csrfToken,
      expiresAt
    ]
  );

  return {
    token,
    tokenHash,
    csrfToken,
    userId,
    expiresAt
  };
}

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet());

app.use((req, res, next) => {
  const origin = req.get('origin');

  if (origin && origin !== frontendOrigin) {
    return res.status(403).json({
      error: 'Origin not allowed.'
    });
  }

  if (origin) {
    res.setHeader(
      'Access-Control-Allow-Origin',
      frontendOrigin
    );

    res.setHeader(
      'Access-Control-Allow-Credentials',
      'true'
    );

    res.setHeader('Vary', 'Origin');

    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, OPTIONS'
    );

    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-CSRF-Token'
    );
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(origin ? 204 : 403);
  }

  next();
});

app.use(express.json({
  limit: '16kb'
}));

// Sesje są przechowywane w Neon PostgreSQL.
app.use('/api', async (req, res, next) => {
  try {
    const token = readCookie(
      req,
      cookieName
    );

    let session = null;

    if (token) {
      const result = await pool.query(
        `SELECT token_hash, user_id, csrf_token, expires_at
         FROM sessions
         WHERE token_hash = $1`,
        [hash(token)]
      );

      session = result.rows[0] || null;
    }

    if (
      session &&
      Number(session.expires_at) <= Date.now()
    ) {
      await pool.query(
        'DELETE FROM sessions WHERE token_hash = $1',
        [session.token_hash]
      );

      session = null;
    }

    if (!session) {
      const freshSession = await createSession();

      setSessionCookie(
        res,
        freshSession.token
      );

      session = {
        token_hash: freshSession.tokenHash,
        user_id: null,
        csrf_token: freshSession.csrfToken,
        expires_at: freshSession.expiresAt
      };
    } else {
      session.expires_at =
        Date.now() + sessionLifetimeMs;

      await pool.query(
        `UPDATE sessions
         SET expires_at = $1
         WHERE token_hash = $2`,
        [
          session.expires_at,
          session.token_hash
        ]
      );
    }

    req.authSession = session;

    next();
  } catch (error) {
    next(error);
  }
});

function requireCsrf(req, res, next) {
  const origin = req.get('origin');

  if (
    origin !== frontendOrigin ||
    !timingSafeEqualText(
      req.get('x-csrf-token'),
      req.authSession.csrf_token
    )
  ) {
    return res.status(403).json({
      error: 'Invalid CSRF token or origin.'
    });
  }

  next();
}

async function requireUser(req, res, next) {
  try {
    if (!req.authSession.user_id) {
      return res.status(401).json({
        error: 'Sign in is required.'
      });
    }

    const result = await pool.query(
      `SELECT id, email, discord_id, discord_name, can_create_projects
       FROM users
       WHERE id = $1`,
      [req.authSession.user_id]
    );

    req.user = result.rows[0] || null;

    if (!req.user) {
      return res.status(401).json({
        error: 'Account no longer exists.'
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}

function requireProjectAccess(req, res, next) {
  if (!req.user.can_create_projects) {
    return res.status(403).json({
      error: 'Project creation access has not been granted.'
    });
  }

  next();
}

function publicUser(user) {
  if (!user) {
    return null;
  }

  return {
    email: user.email,
    discordLinked: Boolean(user.discord_id),
    discordId: user.discord_id || null,
    discordName: user.discord_name || null,
    canCreateProjects: Boolean(user.can_create_projects),

    createdAt:
      user.created_at === undefined ||
      user.created_at === null
        ? null
        : Number(user.created_at)
  };
}

async function rotateSession(req, res, userId) {
  const session = await createSession(userId);

  await pool.query(
    'DELETE FROM sessions WHERE token_hash = $1',
    [req.authSession.token_hash]
  );

  setSessionCookie(
    res,
    session.token
  );

  req.authSession = {
    token_hash: session.tokenHash,
    user_id: userId,
    csrf_token: session.csrfToken,
    expires_at: session.expiresAt
  };

  return session;
}

function authPayload(session, user) {
  return {
    csrfToken: session.csrf_token,
    user: publicUser(user)
  };
}

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Try again later.'
  }
});

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');

    res.json({
      ok: true,
      database: 'connected'
    });
  } catch (error) {
    console.error(
      'Health check database error:',
      error
    );

    res.status(503).json({
      ok: false,
      database: 'disconnected'
    });
  }
});

app.get('/api/auth/session', async (req, res, next) => {
  try {
    let user = null;

    if (req.authSession.user_id) {
      const result = await pool.query(
        `SELECT email, discord_id, discord_name, can_create_projects, created_at
         FROM users
         WHERE id = $1`,
        [req.authSession.user_id]
      );

      user = result.rows[0] || null;

      // Uzupełnij nazwę Discord także dla kont połączonych przed dodaniem pola discord_name.
      if (user && user.discord_id && !user.discord_name) {
        try {
          const discordUser = await bot.users.fetch(String(user.discord_id));
          const displayName = String(discordUser.globalName || discordUser.username || '').trim().slice(0, 100);
          if (displayName) {
            await pool.query(
              "UPDATE users SET discord_name = $1 WHERE id = $2 AND (discord_name IS NULL OR discord_name = '')",
              [displayName, req.authSession.user_id]
            );
            user.discord_name = displayName;
          }
        } catch (discordError) {
          // Brak odpowiedzi Discorda nie blokuje logowania ani odświeżenia sesji.
          console.warn('Nie udało się odświeżyć nazwy Discord konta:', discordError.message);
        }
      }
    }

    res.json(
      authPayload(req.authSession, user)
    );
  } catch (error) {
    next(error);
  }
});

app.post(
  '/api/auth/register',
  authRateLimit,
  requireCsrf,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';

      const password =
        typeof req.body.password === 'string'
          ? req.body.password
          : '';

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254
      ) {
        return res.status(400).json({
          error: 'Enter a valid email address.'
        });
      }

      if (
        password.length < 12 ||
        Buffer.byteLength(password, 'utf8') > 72
      ) {
        return res.status(400).json({
          error: 'Password must be at least 12 characters and no more than 72 bytes.'
        });
      }

      const passwordHash = await bcrypt.hash(
        password,
        12
      );

      let userResult;

      try {
        userResult = await pool.query(
          `INSERT INTO users
             (email, password_hash, created_at)
           VALUES ($1, $2, $3)
           RETURNING id, created_at`,
          [
            email,
            passwordHash,
            Date.now()
          ]
        );
      } catch (error) {
        if (error.code === '23505') {
          return res.status(409).json({
            error: 'An account with this email already exists.'
          });
        }

        throw error;
      }

      const session = await rotateSession(
        req,
        res,
        userResult.rows[0].id
      );

      res.status(201).json({
        csrfToken: session.csrfToken,

        user: {
          email,
          discordLinked: false,
          discordId: null,
          discordName: null,
          canCreateProjects: false,
          createdAt: Number(
            userResult.rows[0].created_at
          )
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

app.post(
  '/api/auth/login',
  authRateLimit,
  requireCsrf,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';

      const password =
        typeof req.body.password === 'string'
          ? req.body.password
          : '';

      const result = await pool.query(
        `SELECT id, email, password_hash, discord_id, discord_name,
                can_create_projects, created_at
         FROM users
         WHERE email = $1`,
        [email]
      );

      const user = result.rows[0] || null;

      const passwordMatches =
        user && await bcrypt.compare(
          password,
          user.password_hash
        );

      if (!passwordMatches) {
        return res.status(401).json({
          error: 'Invalid email or password.'
        });
      }

      const session = await rotateSession(
        req,
        res,
        user.id
      );

      res.json({
        csrfToken: session.csrfToken,
        user: publicUser(user)
      });
    } catch (error) {
      next(error);
    }
  }
);

app.post(
  '/api/auth/logout',
  requireCsrf,
  async (req, res, next) => {
    try {
      await pool.query(
        'DELETE FROM sessions WHERE token_hash = $1',
        [req.authSession.token_hash]
      );

      const session = await createSession();

      setSessionCookie(
        res,
        session.token
      );

      res.json({
        csrfToken: session.csrfToken,
        user: null
      });
    } catch (error) {
      next(error);
    }
  }
);

app.post(
  '/api/discord/link',
  requireCsrf,
  requireUser,
  async (req, res, next) => {
    try {
      if (req.user.discord_id) {
        return res.status(409).json({
          error: 'A Discord account is already linked.'
        });
      }

      const state = crypto
        .randomBytes(32)
        .toString('base64url');

      await pool.query(
        `INSERT INTO discord_oauth_states
           (state_hash, session_hash, user_id, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [
          hash(state),
          req.authSession.token_hash,
          req.user.id,
          Date.now() + 10 * 60 * 1000
        ]
      );

      const authorizationUrl = new URL(
        'https://discord.com/oauth2/authorize'
      );

      authorizationUrl.search = new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'identify',
        state
      }).toString();

      res.json({
        authorizationUrl: authorizationUrl.toString()
      });
    } catch (error) {
      next(error);
    }
  }
);

function redirectToFrontend(res, result) {
  const target = new URL(frontendUrl);

  target.searchParams.set(
    'discord',
    result
  );

  res.redirect(
    303,
    target.toString()
  );
}

app.get(
  '/api/discord/callback',
  async (req, res, next) => {
    try {
      const state =
        typeof req.query.state === 'string'
          ? req.query.state
          : '';

      if (
        !state ||
        typeof req.query.code !== 'string' ||
        req.query.error
      ) {
        return redirectToFrontend(res, 'error');
      }

      const stateHash = hash(state);

      const stateResult = await pool.query(
        `SELECT state_hash, session_hash, user_id, expires_at
         FROM discord_oauth_states
         WHERE state_hash = $1`,
        [stateHash]
      );

      const stateRow = stateResult.rows[0] || null;

      await pool.query(
        'DELETE FROM discord_oauth_states WHERE state_hash = $1',
        [stateHash]
      );

      if (
        !stateRow ||
        Number(stateRow.expires_at) <= Date.now() ||
        stateRow.session_hash !== req.authSession.token_hash ||
        String(stateRow.user_id) !==
          String(req.authSession.user_id)
      ) {
        return redirectToFrontend(res, 'error');
      }

      const tokenResponse = await fetch(
        'https://discord.com/api/oauth2/token',
        {
          method: 'POST',

          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },

          body: new URLSearchParams({
            client_id: process.env.DISCORD_CLIENT_ID,
            client_secret: process.env.DISCORD_CLIENT_SECRET,
            grant_type: 'authorization_code',
            code: req.query.code,
            redirect_uri: redirectUri
          })
        }
      );

      if (!tokenResponse.ok) {
        return redirectToFrontend(res, 'error');
      }

      const tokenData = await tokenResponse.json();

      const discordResponse = await fetch(
        'https://discord.com/api/users/@me',
        {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`
          }
        }
      );

      if (!discordResponse.ok) {
        return redirectToFrontend(res, 'error');
      }

      const discordUser = await discordResponse.json();

      if (
        typeof discordUser.id !== 'string' ||
        !/^\d{17,20}$/.test(discordUser.id)
      ) {
        return redirectToFrontend(res, 'error');
      }

      try {
        const update = await pool.query(
          `UPDATE users
           SET discord_id = $1,
               discord_name = $2
           WHERE id = $3
             AND (discord_id IS NULL OR discord_id = $1)
           RETURNING id`,
          [
            discordUser.id,
            String(discordUser.global_name || discordUser.username || '').trim().slice(0, 100) || null,
            stateRow.user_id
          ]
        );

        if (update.rowCount !== 1) {
          return redirectToFrontend(res, 'error');
        }
      } catch (error) {
        if (error.code === '23505') {
          return redirectToFrontend(res, 'error');
        }

        throw error;
      }

      redirectToFrontend(res, 'linked');
    } catch (error) {
      next(error);
    }
  }
);

app.get(
  '/api/projects',
  requireUser,
  requireProjectAccess,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT id, name, kind, created_at AS "createdAt"
         FROM projects
         WHERE owner_id = $1
         ORDER BY id DESC`,
        [req.user.id]
      );

      res.json({
        projects: result.rows.map((project) => ({
          ...project,
          id: Number(project.id),
          createdAt: Number(project.createdAt)
        }))
      });
    } catch (error) {
      next(error);
    }
  }
);

app.post(
  '/api/projects',
  requireCsrf,
  requireUser,
  requireProjectAccess,
  async (req, res, next) => {
    try {
      const name =
        typeof req.body.name === 'string'
          ? req.body.name.trim()
          : '';

      const kind =
        typeof req.body.kind === 'string'
          ? req.body.kind.trim()
          : '';

      if (name.length < 1 || name.length > 100) {
        return res.status(400).json({
          error: 'Project name must be between 1 and 100 characters.'
        });
      }

      if (!['website', 'discord-bot'].includes(kind)) {
        return res.status(400).json({
          error: 'Project kind must be website or discord-bot.'
        });
      }

      const createdAt = Date.now();

      const result = await pool.query(
        `INSERT INTO projects
           (owner_id, name, kind, created_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [
          req.user.id,
          name,
          kind,
          createdAt
        ]
      );

      res.status(201).json({
        project: {
          id: Number(result.rows[0].id),
          name,
          kind,
          createdAt
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

const bot = new Client({
  // Slash commands wymagają tylko Guilds intent.
  intents: [
    GatewayIntentBits.Guilds
  ]
});

// Podłączenie systemu administracyjnego web.
attachWebsiteAdminRoutes(app, {
  pool,
  bot,
  adminRoleId: process.env.ADMIN_ROLE_ID,
  ticketStaffRoleId: process.env.TICKET_STAFF_ROLE_ID,
  guildId: process.env.DISCORD_GUILD_ID,
  frontendOrigin,
  clientId: process.env.DISCORD_CLIENT_ID,
  botToken: process.env.DISCORD_BOT_TOKEN
});

app.use((error, req, res, next) => {
  console.error(error);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    error: 'An unexpected server error occurred.'
  });
});

bot.on('error', (error) => {
  console.error(
    'Discord bot error:',
    error
  );
});

async function start() {
  await initializeDatabase();
  await initializeWebsiteAdmin(pool);

  console.log(
    'Neon PostgreSQL connected and schema ready.'
  );

  const port = Number(
    process.env.PORT || 3000
  );

  const server = app.listen(
    port,
    () => {
      console.log(
        `Tornadocode auth API listening on port ${port}`
      );
    }
  );

  try {
    await bot.login(
      process.env.DISCORD_BOT_TOKEN
    );
  } catch (error) {
    console.error(
      'Discord bot failed to log in:',
      error
    );

    server.close();

    await pool.end();

    process.exitCode = 1;
  }

  let shuttingDown = false;

  async function shutdown() {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    bot.destroy();

    server.close();

    try {
      await pool.end();
    } catch (error) {
      console.error(
        'Error closing PostgreSQL pool:',
        error
      );
    }

    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(async (error) => {
  console.error(
    'Failed to start Tornadocode backend:',
    error
  );

  try {
    await pool.end();
  } catch {}

  process.exit(1);
});
