
(function () {
  'use strict';

  const apiBase = String(
    window.TORNADOCODE_AUTH_API || ''
  ).replace(/\/$/, '');

  const $ = (selector) => document.querySelector(selector);

  const state = {
    csrfToken: '',
    authorized: false,
    maintenance: {
      features: false,
      bugs: false
    }
  };

  const gate = $('#admin-gate');
  const panel = $('#admin-panel');
  const status = $('#admin-status');
  const search = $('#user-search');
  const userRows = $('#user-rows');
  const auditRows = $('#audit-rows');
  const roleInput = $('#admin-discord-id');

  function setStatus(message, type) {
    status.textContent = message || '';
    status.dataset.type = type || 'info';
  }

  async function api(path, options) {
    if (!apiBase) {
      throw new Error('Brakuje adresu API w auth-config.js.');
    }

    const response = await fetch(apiBase + path, {
      credentials: 'include',
      ...(options || {}),
      headers: {
        'Content-Type': 'application/json',
        ...((options && options.headers) || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || `Błąd serwera (${response.status}).`
      );
    }

    if (data.csrfToken) {
      state.csrfToken = data.csrfToken;
    }

    return data;
  }

  function showGate(message) {
    gate.hidden = false;
    panel.hidden = true;
    $('#admin-gate-message').textContent = message;
  }

  function showPanel() {
    gate.hidden = true;
    panel.hidden = false;
  }

  function stat(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value ?? 0);
  }

  async function loadStats() {
    const data = await api('/api/admin/stats');

    stat('stat-users', data.users);
    stat('stat-premium', data.premium);
    stat('stat-discord', data.linkedDiscord);
    stat('stat-projects', data.projects);
  }

  function makeCell(text) {
    const cell = document.createElement('td');
    cell.textContent =
      text == null || text === ''
        ? '—'
        : String(text);

    return cell;
  }

  function makeButton(label, className, handler) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = className || 'tc-button';
    button.textContent = label;
    button.addEventListener('click', handler);

    return button;
  }

  function formatDate(timestamp) {
    const value = Number(timestamp);

    return Number.isFinite(value) && value > 0
      ? new Date(value).toLocaleString('pl-PL')
      : 'Brak informacji';
  }

  async function changePremium(discordId, action) {
    if (!discordId) {
      setStatus(
        'To konto nie ma połączonego Discorda.',
        'error'
      );
      return;
    }

    const label = action === 'grant'
      ? 'nadać Premium'
      : 'odebrać Premium';

    if (!window.confirm(
      `Czy na pewno chcesz ${label} temu użytkownikowi?`
    )) {
      return;
    }

    try {
      await api('/api/admin/premium', {
        method: 'POST',
        headers: {
          'X-CSRF-Token': state.csrfToken
        },
        body: JSON.stringify({
          discordId,
          action
        })
      });

      setStatus(
        action === 'grant'
          ? 'Premium zostało aktywowane.'
          : 'Premium zostało dezaktywowane.',
        'success'
      );

      await Promise.all([
        loadUsers(),
        loadStats(),
        loadAudit()
      ]);
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  async function loadUsers() {
    const query = encodeURIComponent(
      search.value.trim()
    );

    const data = await api(
      `/api/admin/users?search=${query}`
    );

    const users = Array.isArray(data.users)
      ? data.users
      : [];

    userRows.replaceChildren();

    if (users.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 5;
      cell.className = 'empty-cell';
      cell.textContent = 'Nie znaleziono użytkowników.';

      row.appendChild(cell);
      userRows.appendChild(row);
      return;
    }

    for (const user of users) {
      const row = document.createElement('tr');

      row.append(
        makeCell(user.email),
        makeCell(user.discordId),
        makeCell(user.premium ? 'Aktywne' : 'Nieaktywne'),
        makeCell(formatDate(user.createdAt))
      );

      const actions = document.createElement('td');

      const action = user.premium
        ? 'revoke'
        : 'grant';

      actions.appendChild(
        makeButton(
          user.premium
            ? 'Odbierz Premium'
            : 'Nadaj Premium',
          user.premium
            ? 'tc-button tc-danger'
            : 'tc-button tc-primary',
          () => changePremium(user.discordId, action)
        )
      );

      row.appendChild(actions);
      userRows.appendChild(row);
    }
  }

  async function loadAudit() {
    const data = await api('/api/admin/audit');

    auditRows.replaceChildren();

    const entries = Array.isArray(data.entries)
      ? data.entries
      : [];

    if (entries.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');

      cell.colSpan = 4;
      cell.className = 'empty-cell';
      cell.textContent = 'Nie ma jeszcze zapisanych działań.';

      row.appendChild(cell);
      auditRows.appendChild(row);
      return;
    }

    for (const entry of entries) {
      const row = document.createElement('tr');

      row.append(
        makeCell(entry.action),
        makeCell(entry.actorDiscordId),
        makeCell(entry.targetDiscordId),
        makeCell(formatDate(entry.createdAt))
      );

      auditRows.appendChild(row);
    }
  }

  async function manageAdminRole(action) {
    const discordId = roleInput.value.trim();

    if (!/^\d{17,20}$/.test(discordId)) {
      setStatus(
        'Wpisz poprawne numeryczne ID użytkownika Discord.',
        'error'
      );
      return;
    }

    try {
      await api('/api/admin/admin-role', {
        method: 'POST',
        headers: {
          'X-CSRF-Token': state.csrfToken
        },
        body: JSON.stringify({
          discordId,
          action
        })
      });

      setStatus(
        action === 'add'
          ? 'Rola administratora została nadana.'
          : 'Rola administratora została odebrana.',
        'success'
      );

      roleInput.value = '';
      await loadAudit();
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  function renderMaintenanceControls() {
    const featureButton = $('#feature-button');
    const bugsButton = $('#bugs-button');
    const featureStatus = $('#feature-maintenance-state');
    const bugsStatus = $('#bugs-maintenance-state');

    featureButton.textContent = state.maintenance.features
      ? 'Wyłącz blokadę nowych funkcji'
      : 'Dodaj nowe funkcje';
    bugsButton.textContent = state.maintenance.bugs
      ? 'Wyłącz blokadę naprawiania błędów'
      : 'Naprawianie błędów';

    featureStatus.textContent = state.maintenance.features
      ? 'Blokada aktywna — użytkownicy bez ADMIN_ROLE_ID widzą ekran prac.'
      : 'Blokada wyłączona.';
    bugsStatus.textContent = state.maintenance.bugs
      ? 'Blokada aktywna — użytkownicy bez ADMIN_ROLE_ID widzą ekran prac.'
      : 'Blokada wyłączona.';

    featureStatus.dataset.active = String(state.maintenance.features);
    bugsStatus.dataset.active = String(state.maintenance.bugs);
  }

  async function loadMaintenance() {
    const data = await api('/api/admin/maintenance');
    state.maintenance = {
      features: Boolean(data.maintenance && data.maintenance.features),
      bugs: Boolean(data.maintenance && data.maintenance.bugs)
    };
    renderMaintenanceControls();
  }

  async function toggleMaintenance(kind) {
    if (!state.authorized) {
      setStatus('Nie masz uprawnień administratora.', 'error');
      return;
    }

    const enabled = !state.maintenance[kind];
    const label = kind === 'features'
      ? 'blokadę nowych funkcji'
      : 'blokadę naprawiania błędów';

    const confirmed = window.confirm(
      enabled
        ? `Czy na pewno chcesz włączyć ${label} dla użytkowników bez roli ADMIN_ROLE_ID?`
        : `Czy na pewno chcesz wyłączyć ${label}? Ekran zniknie u użytkowników po odświeżeniu statusu.`
    );
    if (!confirmed) return;

    const button = kind === 'features' ? $('#feature-button') : $('#bugs-button');
    button.disabled = true;

    try {
      const data = await api('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'X-CSRF-Token': state.csrfToken },
        body: JSON.stringify({ kind, enabled })
      });

      state.maintenance = {
        features: Boolean(data.maintenance && data.maintenance.features),
        bugs: Boolean(data.maintenance && data.maintenance.bugs)
      };
      renderMaintenanceControls();

      setStatus(
        enabled
          ? `Włączono ${label}. Użytkownicy bez ADMIN_ROLE_ID zobaczą ekran blokady.`
          : `Wyłączono ${label}.`,
        'success'
      );
      await loadAudit();
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function refreshAccess() {
    try {
      const session = await api('/api/auth/session');

      if (!session.user) {
        state.authorized = false;
        showGate(
          'Zaloguj się przez panel konta w prawym górnym rogu, a następnie kliknij „Sprawdź ponownie”.'
        );
        return;
      }

      await api('/api/admin/me');

      state.authorized = true;
      showPanel();

      setStatus(
        'Zalogowano jako administrator.',
        'success'
      );

      await Promise.all([
        loadStats(),
        loadUsers(),
        loadAudit(),
        loadMaintenance()
      ]);
    } catch (error) {
      state.authorized = false;
      showGate(error.message);
    }
  }

  $('#admin-refresh').addEventListener(
    'click',
    refreshAccess
  );

  $('#user-search-button').addEventListener('click', () => {
    loadUsers().catch(error =>
      setStatus(error.message, 'error')
    );
  });

  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      loadUsers().catch(error =>
        setStatus(error.message, 'error')
      );
    }
  });

  $('#add-admin-button').addEventListener(
    'click',
    () => manageAdminRole('add')
  );

  $('#remove-admin-button').addEventListener(
    'click',
    () => manageAdminRole('remove')
  );

  $('#feature-button').addEventListener('click', () => {
    toggleMaintenance('features');
  });

  $('#bugs-button').addEventListener('click', () => {
    toggleMaintenance('bugs');
  });

  $('#reload-data').addEventListener('click', async () => {
    try {
      await Promise.all([
        loadStats(),
        loadUsers(),
        loadAudit(),
        loadMaintenance()
      ]);

      setStatus(
        'Dane panelu zostały odświeżone.',
        'success'
      );
    } catch (error) {
      setStatus(error.message, 'error');
    }
  });

  showGate(
    'Kliknij „Sprawdź ponownie”, aby zweryfikować zalogowane konto i uprawnienia administratora.'
  );
})();
