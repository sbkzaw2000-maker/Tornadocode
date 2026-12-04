
'use strict';

const crypto = require('node:crypto');
const {
  PermissionFlagsBits,
  REST,
  Routes,
  Events
} = require('discord.js');

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function initializeWebsiteAdmin(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id BIGSERIAL PRIMARY KEY,
      actor_user_id BIGINT,
      actor_discord_id TEXT NOT NULL,
      target_discord_id TEXT,
      action TEXT NOT NULL,
      details TEXT,
      created_at BIGINT NOT NULL
    );

    ALTER TABLE admin_audit_log
      ADD COLUMN IF NOT EXISTS actor_user_id BIGINT;

    CREATE INDEX IF NOT EXISTS admin_audit_created_at
      ON admin_audit_log(created_at DESC);

    CREATE TABLE IF NOT EXISTS site_maintenance (
      feature_key TEXT PRIMARY KEY
        CHECK (feature_key IN ('features', 'bugs')),
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      updated_by TEXT,
      updated_at BIGINT
    );

    INSERT INTO site_maintenance (feature_key, enabled)
    VALUES ('features', FALSE), ('bugs', FALSE)
    ON CONFLICT (feature_key) DO NOTHING;
  `);
}

function attachWebsiteAdminRoutes(app, options) {
  const {
    pool,
    bot,
    adminRoleId,
    guildId,
    frontendOrigin,
    clientId,
    botToken
  } = options;

  if (!/^\d{17,20}$/.test(String(adminRoleId || ''))) {
    throw new Error('Niepoprawne ADMIN_ROLE_ID.');
  }

  if (!/^\d{17,20}$/.test(String(guildId || ''))) {
    throw new Error('Niepoprawne DISCORD_GUILD_ID.');
  }

  async function requireWebsiteAdmin(req, res, next) {
    try {
      if (!req.authSession || !req.authSession.user_id) {
        return res.status(401).json({
          error: 'Zaloguj się na konto Tornadocode.'
        });
      }

      const result = await pool.query(
        `SELECT id, email, discord_id,
                can_create_projects, created_at
         FROM users WHERE id = $1`,
        [req.authSession.user_id]
      );

      const account = result.rows[0];

      if (!account) {
        return res.status(401).json({
          error: 'Konto nie istnieje.'
        });
      }

      if (!account.discord_id) {
        return res.status(403).json({
          error: 'Najpierw połącz konto Discord w profilu Tornadocode.'
        });
      }

      const guild = await bot.guilds.fetch(guildId);

      const member = await guild.members.fetch({
        user: account.discord_id,
        force: true
      });

      if (!member.roles.cache.has(adminRoleId)) {
        return res.status(403).json({
          error: 'Nie masz roli administratora Tornadocode.'
        });
      }

      req.adminAccount = account;
      req.adminMember = member;
      req.adminGuild = guild;

      next();
    } catch (error) {
      if (
        error &&
        (error.code === 10007 || error.code === 10004)
      ) {
        return res.status(403).json({
          error: 'Nie znaleziono Twojego konta na serwerze Discord.'
        });
      }

      console.error('Admin authorization error:', error);
      next(error);
    }
  }

  async function isWebsiteAdmin(req) {
    try {
      if (!req.authSession || !req.authSession.user_id) return false;

      const result = await pool.query(
        'SELECT discord_id FROM users WHERE id = $1',
        [req.authSession.user_id]
      );
      const discordId = result.rows[0] && result.rows[0].discord_id;
      if (!discordId) return false;

      const guild = await bot.guilds.fetch(guildId);
      const member = await guild.members.fetch({
        user: discordId,
        force: true
      });

      return member.roles.cache.has(adminRoleId);
    } catch (error) {
      // Przy błędzie Discorda nie przyznajemy obejścia blokady.
      console.warn('Nie udało się potwierdzić roli administratora:', error.message);
      return false;
    }
  }

  async function readMaintenanceState() {
    const result = await pool.query(
      `SELECT feature_key, enabled
       FROM site_maintenance`
    );

    const state = { features: false, bugs: false };
    for (const row of result.rows) {
      if (row.feature_key === 'features' || row.feature_key === 'bugs') {
        state[row.feature_key] = Boolean(row.enabled);
      }
    }
    return state;
  }

  function requireAdminCsrf(req, res, next) {
    const origin = req.get('origin');

    if (
      origin !== frontendOrigin ||
      !req.authSession ||
      !safeEqual(
        req.get('x-csrf-token'),
        req.authSession.csrf_token
      )
    ) {
      return res.status(403).json({
        error: 'Nieprawidłowy token CSRF.'
      });
    }

    next();
  }

  async function writeAudit(req, targetId, action, details) {
    await pool.query(
      `INSERT INTO admin_audit_log
       (actor_user_id, actor_discord_id,
        target_discord_id, action, details, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        req.adminAccount.id,
        req.adminAccount.discord_id,
        targetId || null,
        action,
        details || null,
        Date.now()
      ]
    );
  }

  async function getManageableRole(guild) {
    const role = await guild.roles.fetch(adminRoleId);

    if (!role || role.managed) {
      throw new Error('Nie można zarządzać skonfigurowaną rolą.');
    }

    const botMember = await guild.members.fetchMe();

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('Bot potrzebuje uprawnienia Manage Roles.');
    }

    if (role.position >= botMember.roles.highest.position) {
      throw new Error(
        'Rola bota musi znajdować się wyżej niż rola administratora.'
      );
    }

    return role;
  }

  // Usuwamy wcześniej zarejestrowaną komendę /strona.
  // Administracja będzie dostępna wyłącznie na stronie.
  if (clientId && botToken) {
    bot.once(Events.ClientReady, async () => {
      try {
        const rest = new REST({ version: '10' }).setToken(botToken);

        const route = Routes.applicationGuildCommands(
          clientId,
          guildId
        );

        const commands = await rest.get(route);

        for (const command of commands) {
          if (command.name === 'strona') {
            await rest.delete(
              Routes.applicationGuildCommand(
                clientId,
                guildId,
                command.id
              )
            );
          }
        }

        console.log('Panel WWW aktywny. Stara komenda /strona została usunięta, jeśli istniała.');
      } catch (error) {
        console.error('Nie udało się usunąć starej komendy:', error);
      }
    });
  }

  // Stan publicznej blokady serwisu. Administratorzy Discord mogą ją ominąć.
  app.get('/api/site/status', async (req, res, next) => {
    try {
      const maintenance = await readMaintenanceState();
      const hasActiveMaintenance = maintenance.features || maintenance.bugs;
      const isAdmin = hasActiveMaintenance
        ? await isWebsiteAdmin(req)
        : false;

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        maintenance,
        isAdmin
      });
    } catch (error) {
      next(error);
    }
  });

  // Odczyt i zmiana blokad są dostępne wyłącznie dla ADMIN_ROLE_ID.
  app.get('/api/admin/maintenance', requireWebsiteAdmin, async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({ maintenance: await readMaintenanceState() });
    } catch (error) {
      next(error);
    }
  });

  app.post(
    '/api/admin/maintenance',
    requireWebsiteAdmin,
    requireAdminCsrf,
    async (req, res, next) => {
      try {
        const kind = req.body.kind;
        const enabled = req.body.enabled;

        if (
          !['features', 'bugs'].includes(kind) ||
          typeof enabled !== 'boolean'
        ) {
          return res.status(400).json({
            error: 'Nieprawidłowy typ blokady lub stan.'
          });
        }

        await pool.query(
          `UPDATE site_maintenance
           SET enabled = $1, updated_by = $2, updated_at = $3
           WHERE feature_key = $4`,
          [enabled, req.adminAccount.discord_id, Date.now(), kind]
        );

        const actionNames = {
          features: enabled
            ? 'Włączono blokadę — nowe funkcje'
            : 'Wyłączono blokadę — nowe funkcje',
          bugs: enabled
            ? 'Włączono blokadę — naprawianie błędów'
            : 'Wyłączono blokadę — naprawianie błędów'
        };

        await writeAudit(
          req,
          null,
          actionNames[kind],
          enabled ? 'Blokada aktywna dla użytkowników bez roli administratora.' : 'Blokada wyłączona.'
        );

        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.json({
          ok: true,
          maintenance: await readMaintenanceState()
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // Sprawdzanie administratora
  app.get('/api/admin/me', requireWebsiteAdmin, (req, res) => {
    res.json({
      ok: true,
      admin: {
        email: req.adminAccount.email,
        discordId: req.adminAccount.discord_id,
        premium: Boolean(req.adminAccount.can_create_projects)
      }
    });
  });

  // Statystyki
  app.get('/api/admin/stats', requireWebsiteAdmin, async (req, res, next) => {
    try {
      const [users, projects] = await Promise.all([
        pool.query(`
          SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (
              WHERE can_create_projects = TRUE
            )::int AS premium,
            COUNT(*) FILTER (
              WHERE discord_id IS NOT NULL
            )::int AS linked
          FROM users
        `),

        pool.query('SELECT COUNT(*)::int AS total FROM projects')
      ]);

      res.json({
        users: users.rows[0].total,
        premium: users.rows[0].premium,
        linkedDiscord: users.rows[0].linked,
        projects: projects.rows[0].total
      });
    } catch (error) {
      next(error);
    }
  });

  // Lista użytkowników
  app.get('/api/admin/users', requireWebsiteAdmin, async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string'
        ? req.query.search.trim().slice(0, 100)
        : '';

      const result = await pool.query(
        `SELECT id, email, discord_id,
                can_create_projects, created_at
         FROM users
         WHERE ($1 = '' OR email ILIKE $2
                OR COALESCE(discord_id, '') LIKE $2)
         ORDER BY id DESC
         LIMIT 100`,
        [search, `%${search}%`]
      );

      res.json({
        users: result.rows.map(row => ({
          id: String(row.id),
          email: row.email,
          discordId: row.discord_id,
          premium: Boolean(row.can_create_projects),
          createdAt: Number(row.created_at)
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  // Historia administratorów
  app.get('/api/admin/audit', requireWebsiteAdmin, async (req, res, next) => {
    try {
      const result = await pool.query(`
        SELECT actor_discord_id, target_discord_id,
               action, details, created_at
        FROM admin_audit_log
        ORDER BY id DESC
        LIMIT 30
      `);

      res.json({
        entries: result.rows.map(row => ({
          actorDiscordId: row.actor_discord_id,
          targetDiscordId: row.target_discord_id,
          action: row.action,
          details: row.details,
          createdAt: Number(row.created_at)
        }))
      });
    } catch (error) {
      next(error);
    }
  });

  // Nadawanie i odbieranie Premium
  app.post(
    '/api/admin/premium',
    requireWebsiteAdmin,
    requireAdminCsrf,
    async (req, res, next) => {
      try {
        const discordId = typeof req.body.discordId === 'string'
          ? req.body.discordId.trim()
          : '';

        const action = req.body.action;

        if (
          !/^\d{17,20}$/.test(discordId) ||
          !['grant', 'revoke'].includes(action)
        ) {
          return res.status(400).json({
            error: 'Niepoprawne ID Discord lub akcja.'
          });
        }

        const active = action === 'grant';

        const result = await pool.query(
          `UPDATE users
           SET can_create_projects = $1
           WHERE discord_id = $2
           RETURNING email`,
          [active, discordId]
        );

        if (result.rowCount === 0) {
          return res.status(404).json({
            error: 'Nie znaleziono konta połączonego z tym Discordem.'
          });
        }

        await writeAudit(
          req,
          discordId,
          active ? 'Nadano Premium' : 'Odebrano Premium',
          result.rows[0].email
        );

        res.json({
          ok: true,
          premium: active,
          email: result.rows[0].email
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // Zarządzanie administratorami
  app.post(
    '/api/admin/admin-role',
    requireWebsiteAdmin,
    requireAdminCsrf,
    async (req, res, next) => {
      try {
        const discordId = typeof req.body.discordId === 'string'
          ? req.body.discordId.trim()
          : '';

        const action = req.body.action;

        if (
          !/^\d{17,20}$/.test(discordId) ||
          !['add', 'remove'].includes(action)
        ) {
          return res.status(400).json({
            error: 'Niepoprawne ID Discord lub akcja.'
          });
        }

        if (
          action === 'remove' &&
          discordId === req.adminAccount.discord_id
        ) {
          return res.status(400).json({
            error: 'Nie możesz odebrać własnej roli administratora.'
          });
        }

        const role = await getManageableRole(req.adminGuild);

        const member = await req.adminGuild.members.fetch({
          user: discordId,
          force: true
        });

        if (member.user.bot) {
          return res.status(400).json({
            error: 'Nie można zarządzać rolą administratora bota.'
          });
        }

        if (action === 'add') {
          if (!member.roles.cache.has(role.id)) {
            await member.roles.add(
              role,
              `Panel WWW Tornadocode: ${req.adminAccount.email}`
            );
          }
        } else if (member.roles.cache.has(role.id)) {
          await member.roles.remove(
            role,
            `Panel WWW Tornadocode: ${req.adminAccount.email}`
          );
        }

        await writeAudit(
          req,
          discordId,
          action === 'add'
            ? 'Dodano administratora'
            : 'Usunięto administratora',
          `Rola: ${role.name}`
        );

        res.json({
          ok: true,
          action,
          discordId
        });
      } catch (error) {
        if (error && error.code === 10007) {
          return res.status(404).json({
            error: 'Nie znaleziono użytkownika na serwerze Discord.'
          });
        }

        next(error);
      }
    }
  );
}

module.exports = {
  attachWebsiteAdminRoutes,
  initializeWebsiteAdmin
};
