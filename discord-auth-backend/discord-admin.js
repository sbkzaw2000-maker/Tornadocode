
'use strict';

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  Events,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder
} = require('discord.js');

const PANEL_PREFIX = 'tornadocode_admin:';
const BRAND_COLOR = 0x54d5ff;

function makeUserOption(option) {
  return option
    .setName('nick')
    .setDescription('Wybierz użytkownika Discord')
    .setRequired(true);
}

function buildStronaCommand() {
  return new SlashCommandBuilder()
    .setName('strona')
    .setDescription('Administracja stroną Tornadocode')
    .addSubcommand((subcommand) => subcommand
      .setName('nadaj')
      .setDescription('Nadaj użytkownikowi Premium na stronie')
      .addUserOption(makeUserOption))
    .addSubcommand((subcommand) => subcommand
      .setName('odbierz')
      .setDescription('Odbierz użytkownikowi Premium na stronie')
      .addUserOption(makeUserOption))
    .addSubcommand((subcommand) => subcommand
      .setName('status')
      .setDescription('Sprawdź konto i Premium użytkownika')
      .addUserOption(makeUserOption))
    .addSubcommand((subcommand) => subcommand
      .setName('panel')
      .setDescription('Otwórz panel administratora Tornadocode'))
    .addSubcommandGroup((group) => group
      .setName('add')
      .setDescription('Dodawanie administratorów')
      .addSubcommand((subcommand) => subcommand
        .setName('admin')
        .setDescription('Nadaj użytkownikowi rolę administratora')
        .addUserOption(makeUserOption)))
    .addSubcommandGroup((group) => group
      .setName('remove')
      .setDescription('Usuwanie administratorów')
      .addSubcommand((subcommand) => subcommand
        .setName('admin')
        .setDescription('Odbierz użytkownikowi rolę administratora')
        .addUserOption(makeUserOption)));
}

async function replyEphemeral(interaction, payload) {
  if (interaction.deferred) {
    return interaction.editReply(payload);
  }

  if (interaction.replied) {
    return interaction.followUp({
      ...payload,
      ephemeral: true
    });
  }

  return interaction.reply({
    ...payload,
    ephemeral: true
  });
}

async function deferEphemeral(interaction) {
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({
      ephemeral: true
    });
  }
}

async function hasAdminRole(interaction, adminRoleId) {
  if (!interaction.inGuild() || !interaction.guild) {
    return false;
  }

  const member = await interaction.guild.members.fetch(
    interaction.user.id
  );

  return member.roles.cache.has(adminRoleId);
}

async function writeAudit(
  pool,
  actorId,
  targetId,
  action,
  details = null
) {
  try {
    await pool.query(
      `INSERT INTO admin_audit_log
         (actor_discord_id, target_discord_id, action, details, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        actorId,
        targetId || null,
        action,
        details,
        Date.now()
      ]
    );
  } catch (error) {
    console.error(
      'Nie udało się zapisać logu administratora:',
      error
    );
  }
}

async function getManagedAdminRole(guild, adminRoleId) {
  const role = await guild.roles.fetch(adminRoleId);

  if (!role) {
    throw new Error(
      'Nie znaleziono roli ADMIN_ROLE_ID. Sprawdź jej ID w Renderze.'
    );
  }

  if (role.managed) {
    throw new Error(
      'Wybrana rola jest zarządzana przez integrację i nie może być przydzielana ręcznie.'
    );
  }

  const botMember = await guild.members.fetchMe();

  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    throw new Error(
      'Bot potrzebuje uprawnienia Zarządzanie rolami (Manage Roles).'
    );
  }

  if (role.position >= botMember.roles.highest.position) {
    throw new Error(
      'Przenieś najwyższą rolę bota ponad rolę administratora w ustawieniach ról Discorda.'
    );
  }

  return role;
}

function buildAdminPanel() {
  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle('Tornadocode • Panel administratora')
    .setDescription([
      'Wybierz jedną z dostępnych funkcji administracyjnych.',
      '',
      'Komendy:',
      '`/strona nadaj nick` — aktywuje Premium.',
      '`/strona odbierz nick` — dezaktywuje Premium.',
      '`/strona status nick` — sprawdza konto.',
      '`/strona add admin nick` — nadaje rolę administratora.',
      '`/strona remove admin nick` — odbiera rolę administratora.'
    ].join('\n'))
    .setFooter({
      text: 'Tornadocode • Panel dostępny tylko dla administratorów'
    });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${PANEL_PREFIX}stats`)
      .setLabel('Statystyki')
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId(`${PANEL_PREFIX}audit`)
      .setLabel('Ostatnie działania')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId(`${PANEL_PREFIX}features`)
      .setLabel('Dodaj nowe funkcje')
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId(`${PANEL_PREFIX}bugs`)
      .setLabel('Naprawianie błędów')
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId(`${PANEL_PREFIX}help`)
      .setLabel('Pomoc')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [row]
  };
}

async function showStats(interaction, pool) {
  const [usersResult, projectsResult] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (
          WHERE can_create_projects = TRUE
        )::int AS premium,
        COUNT(*) FILTER (
          WHERE discord_id IS NOT NULL
        )::int AS linked
      FROM users
    `),

    pool.query(
      'SELECT COUNT(*)::int AS total FROM projects'
    )
  ]);

  const users = usersResult.rows[0] || {
    total: 0,
    premium: 0,
    linked: 0
  };

  const projects = projectsResult.rows[0] || {
    total: 0
  };

  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle('Tornadocode • Statystyki')
    .addFields(
      {
        name: 'Wszystkie konta',
        value: String(users.total),
        inline: true
      },
      {
        name: 'Aktywne Premium',
        value: String(users.premium),
        inline: true
      },
      {
        name: 'Połączony Discord',
        value: String(users.linked),
        inline: true
      },
      {
        name: 'Utworzone projekty',
        value: String(projects.total),
        inline: true
      }
    )
    .setTimestamp();

  await interaction.editReply({
    embeds: [embed]
  });
}

async function showAuditLog(interaction, pool) {
  const result = await pool.query(`
    SELECT actor_discord_id, target_discord_id, action, details, created_at
    FROM admin_audit_log
    ORDER BY id DESC
    LIMIT 10
  `);

  if (result.rows.length === 0) {
    await interaction.editReply({
      content: 'Nie ma jeszcze zapisanych działań administratorów.'
    });

    return;
  }

  const description = result.rows.map((row) => {
    const timestamp = Math.floor(
      Number(row.created_at) / 1000
    );

    const target = row.target_discord_id
      ? ` → <@${row.target_discord_id}>`
      : '';

    const details = row.details
      ? ` (${row.details})`
      : '';

    return `• **${row.action}**${target}${details}\n  Wykonał: <@${row.actor_discord_id}> • <t:${timestamp}:R>`;
  }).join('\n');

  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle('Tornadocode • Ostatnie działania')
    .setDescription(description.slice(0, 4000));

  await interaction.editReply({
    embeds: [embed]
  });
}

async function handlePanelButton(
  interaction,
  pool,
  adminRoleId
) {
  if (!interaction.customId.startsWith(PANEL_PREFIX)) {
    return false;
  }

  let authorized = false;

  try {
    authorized = await hasAdminRole(
      interaction,
      adminRoleId
    );
  } catch (error) {
    console.error(
      'Nie udało się sprawdzić roli administratora:',
      error
    );
  }

  if (!authorized) {
    await replyEphemeral(interaction, {
      content: 'Nie masz uprawnień do korzystania z panelu administratora.'
    });

    return true;
  }

  const action = interaction.customId.slice(
    PANEL_PREFIX.length
  );

  if (action === 'features') {
    await replyEphemeral(interaction, {
      content: 'Aktualnie pracujemy nad dodaniem nowych funkcji!'
    });

    return true;
  }

  if (action === 'bugs') {
    await replyEphemeral(interaction, {
      content: 'Naprawiamy aktualne błędy! Przepraszamy za utrudnienia'
    });

    return true;
  }

  if (action === 'help') {
    await replyEphemeral(interaction, {
      content: 'Użyj `/strona nadaj nick` lub `/strona odbierz nick`, aby zarządzać Premium. Rolą administratora zarządzasz komendami `/strona add admin nick` i `/strona remove admin nick`.'
    });

    return true;
  }

  await deferEphemeral(interaction);

  if (action === 'stats') {
    await showStats(interaction, pool);
  } else if (action === 'audit') {
    await showAuditLog(interaction, pool);
  } else {
    await interaction.editReply({
      content: 'Nieznana opcja panelu.'
    });
  }

  return true;
}

async function handleSlashCommand(
  interaction,
  pool,
  adminRoleId
) {
  if (
    !interaction.isChatInputCommand() ||
    interaction.commandName !== 'strona'
  ) {
    return false;
  }

  if (!interaction.inGuild()) {
    await replyEphemeral(interaction, {
      content: 'Tej komendy można używać tylko na serwerze Discord.'
    });

    return true;
  }

  let authorized = false;

  try {
    authorized = await hasAdminRole(
      interaction,
      adminRoleId
    );
  } catch (error) {
    console.error(
      'Nie udało się sprawdzić uprawnień administratora:',
      error
    );
  }

  if (!authorized) {
    await replyEphemeral(interaction, {
      content: 'Nie masz wymaganej roli administratora Tornadocode.'
    });

    return true;
  }

  const group = interaction.options.getSubcommandGroup(false);
  const subcommand = interaction.options.getSubcommand();

  if (!group && subcommand === 'panel') {
    await replyEphemeral(
      interaction,
      buildAdminPanel()
    );

    return true;
  }

  const targetUser = interaction.options.getUser('nick');

  if (!targetUser) {
    await replyEphemeral(interaction, {
      content: 'Nie wybrano użytkownika Discord.'
    });

    return true;
  }

  await deferEphemeral(interaction);

  if (group === 'add' && subcommand === 'admin') {
    if (targetUser.bot) {
      await interaction.editReply({
        content: 'Nie można nadać roli administratora botowi.'
      });

      return true;
    }

    const role = await getManagedAdminRole(
      interaction.guild,
      adminRoleId
    );

    const member = await interaction.guild.members.fetch(
      targetUser.id
    );

    if (member.roles.cache.has(role.id)) {
      await interaction.editReply({
        content: `${targetUser} ma już rolę administratora.`
      });

      return true;
    }

    await member.roles.add(
      role,
      `Administrator dodany przez ${interaction.user.tag}`
    );

    await writeAudit(
      pool,
      interaction.user.id,
      targetUser.id,
      'Dodano administratora',
      `rola ${role.name}`
    );

    await interaction.editReply({
      content: `Nadano ${targetUser} rolę administratora **${role.name}**.`
    });

    return true;
  }

  if (group === 'remove' && subcommand === 'admin') {
    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({
        content: 'Nie możesz odebrać własnej roli administratora. Poproś innego administratora.'
      });

      return true;
    }

    const role = await getManagedAdminRole(
      interaction.guild,
      adminRoleId
    );

    const member = await interaction.guild.members.fetch(
      targetUser.id
    );

    if (!member.roles.cache.has(role.id)) {
      await interaction.editReply({
        content: `${targetUser} nie ma roli administratora.`
      });

      return true;
    }

    await member.roles.remove(
      role,
      `Administrator usunięty przez ${interaction.user.tag}`
    );

    await writeAudit(
      pool,
      interaction.user.id,
      targetUser.id,
      'Usunięto administratora',
      `rola ${role.name}`
    );

    await interaction.editReply({
      content: `Odebrano ${targetUser} rolę administratora **${role.name}**.`
    });

    return true;
  }

  if (!group && subcommand === 'nadaj') {
    const result = await pool.query(
      `UPDATE users
       SET can_create_projects = TRUE
       WHERE discord_id = $1
       RETURNING email`,
      [targetUser.id]
    );

    if (result.rowCount === 0) {
      await interaction.editReply({
        content: `${targetUser} nie ma połączonego konta Tornadocode. Najpierw musi połączyć Discorda na stronie.`
      });

      return true;
    }

    await writeAudit(
      pool,
      interaction.user.id,
      targetUser.id,
      'Nadano Premium',
      result.rows[0].email
    );

    await interaction.editReply({
      content: `Aktywowano Premium dla ${targetUser}.`
    });

    return true;
  }

  if (!group && subcommand === 'odbierz') {
    const result = await pool.query(
      `UPDATE users
       SET can_create_projects = FALSE
       WHERE discord_id = $1
       RETURNING email`,
      [targetUser.id]
    );

    if (result.rowCount === 0) {
      await interaction.editReply({
        content: `${targetUser} nie ma połączonego konta Tornadocode.`
      });

      return true;
    }

    await writeAudit(
      pool,
      interaction.user.id,
      targetUser.id,
      'Odebrano Premium',
      result.rows[0].email
    );

    await interaction.editReply({
      content: `Dezaktywowano Premium dla ${targetUser}.`
    });

    return true;
  }

  if (!group && subcommand === 'status') {
    const result = await pool.query(
      `SELECT email, discord_id, can_create_projects, created_at
       FROM users WHERE discord_id = $1`,
      [targetUser.id]
    );

    const account = result.rows[0];

    if (!account) {
      await interaction.editReply({
        content: `${targetUser} nie ma połączonego konta Tornadocode.`
      });

      return true;
    }

    const created = Math.floor(
      Number(account.created_at) / 1000
    );

    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setTitle('Tornadocode • Status konta')
      .addFields(
        {
          name: 'Użytkownik',
          value: `${targetUser}`,
          inline: true
        },
        {
          name: 'E-mail',
          value: account.email,
          inline: true
        },
        {
          name: 'Premium',
          value: account.can_create_projects
            ? 'Aktywne'
            : 'Nieaktywne',
          inline: true
        },
        {
          name: 'Konto utworzone',
          value: `<t:${created}:f>`,
          inline: false
        }
      );

    await interaction.editReply({
      embeds: [embed]
    });

    return true;
  }

  await interaction.editReply({
    content: 'Nieznana komenda. Użyj `/strona panel`.'
  });

  return true;
}

function attachDiscordAdmin({
  client,
  pool,
  adminRoleId,
  clientId,
  botToken,
  guildId,
  channelId
}) {
  if (!/^\d{17,20}$/.test(String(adminRoleId || ''))) {
    throw new Error(
      'Ustaw poprawne ADMIN_ROLE_ID w Render → Environment (ID roli Discord).'
    );
  }

  if (!clientId || !botToken) {
    throw new Error(
      'Brakuje DISCORD_CLIENT_ID lub DISCORD_BOT_TOKEN.'
    );
  }

  if (!guildId && !channelId) {
    throw new Error(
      'Ustaw DISCORD_GUILD_ID albo pozostaw poprawne DISCORD_CHANNEL_ID do wykrycia serwera.'
    );
  }

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (
        interaction.isButton() &&
        interaction.customId.startsWith(PANEL_PREFIX)
      ) {
        await handlePanelButton(
          interaction,
          pool,
          adminRoleId
        );

        return;
      }

      await handleSlashCommand(
        interaction,
        pool,
        adminRoleId
      );
    } catch (error) {
      console.error(
        'Błąd komendy administratora Tornadocode:',
        error
      );

      const message = error && error.message
        ? `Nie udało się wykonać operacji: ${error.message}`
        : 'Wystąpił nieoczekiwany błąd podczas wykonywania komendy.';

      try {
        await replyEphemeral(interaction, {
          content: message
        });
      } catch (replyError) {
        console.error(
          'Nie udało się wysłać odpowiedzi na interakcję:',
          replyError
        );
      }
    }
  });

  client.once(Events.ClientReady, async () => {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS admin_audit_log (
          id BIGSERIAL PRIMARY KEY,
          actor_discord_id TEXT NOT NULL,
          target_discord_id TEXT,
          action TEXT NOT NULL,
          details TEXT,
          created_at BIGINT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS admin_audit_created_at
          ON admin_audit_log(created_at DESC);
      `);

      let resolvedGuildId = guildId || null;

      if (
        resolvedGuildId &&
        !/^\d{17,20}$/.test(String(resolvedGuildId))
      ) {
        throw new Error(
          'DISCORD_GUILD_ID musi być pełnym numerycznym ID serwera Discord.'
        );
      }

      if (!resolvedGuildId) {
        const channel = await client.channels.fetch(channelId);
        resolvedGuildId = channel && channel.guildId;
      }

      if (!resolvedGuildId) {
        throw new Error(
          'Nie udało się wykryć serwera. Ustaw DISCORD_GUILD_ID w Renderze.'
        );
      }

      const guild = await client.guilds.fetch(resolvedGuildId);
      const configuredRole = await guild.roles.fetch(adminRoleId);

      if (!configuredRole) {
        throw new Error(
          'ADMIN_ROLE_ID nie wskazuje roli na wykrytym serwerze Discord.'
        );
      }

      const command = buildStronaCommand();
      const rest = new REST({ version: '10' }).setToken(botToken);

      await rest.put(
        Routes.applicationGuildCommands(
          clientId,
          resolvedGuildId
        ),
        {
          body: [command.toJSON()]
        }
      );

      console.log(
        `Zarejestrowano komendę /strona na serwerze ${resolvedGuildId}.`
      );
    } catch (error) {
      console.error(
        'Nie udało się zarejestrować komend /strona:',
        error
      );
    }
  });
}

module.exports = {
  attachDiscordAdmin
};
