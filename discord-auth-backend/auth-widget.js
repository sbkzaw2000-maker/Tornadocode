(function () {
  'use strict';

  if (document.getElementById('tornadocode-auth-widget')) return;

  const apiBase = String(window.TORNADOCODE_AUTH_API || '').replace(/\/$/, '');

  const widget = document.createElement('aside');
  widget.id = 'tornadocode-auth-widget';
  widget.setAttribute('aria-live', 'polite');

  widget.innerHTML = `
    <style>
      #tornadocode-auth-widget {
        position: fixed;
        z-index: 2147483000;
        top: 12px;
        right: 12px;
        font: 14px/1.45 Arial, sans-serif;
        color: #edf7ff;
      }
      #tornadocode-auth-widget * { box-sizing: border-box; }
      #tornadocode-auth-widget .tc-card {
        max-width: min(360px, calc(100vw - 24px));
        padding: 12px 14px;
        border: 1px solid #315164;
        border-radius: 10px;
        background: #0b1925;
        box-shadow: 0 12px 40px #0008;
      }
      #tornadocode-auth-widget .tc-row {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-wrap: wrap;
      }
      #tornadocode-auth-widget .tc-button {
        border: 1px solid #54d5ff;
        border-radius: 6px;
        padding: 7px 10px;
        background: #102b3c;
        color: #fff;
        font: inherit;
        cursor: pointer;
      }
      #tornadocode-auth-widget .tc-button:hover,
      #tornadocode-auth-widget .tc-button:focus-visible { background: #16425b; }
      #tornadocode-auth-widget .tc-button:disabled { cursor: wait; opacity: .65; }
      #tornadocode-auth-widget .tc-muted {
        color: #b4c6d2;
        font-size: 12px;
        margin: 6px 0 0;
      }
      #tornadocode-account-modal {
        position: fixed; inset: 0; z-index: 2147483100;
        display: grid; place-items: center; padding: 18px;
        background: rgba(2, 8, 14, .78);
        font: 14px/1.5 Arial, sans-serif; color: #edf7ff;
      }
      #tornadocode-account-modal[hidden] { display: none !important; }
      #tornadocode-account-modal .tc-account-card {
        width: min(440px, 100%); padding: 22px;
        border: 1px solid #315164; border-radius: 14px;
        background: #0b1925; box-shadow: 0 24px 80px #000b;
      }
      #tornadocode-account-modal .tc-account-head {
        display: flex; align-items: center; justify-content: space-between;
        gap: 14px; margin-bottom: 16px;
      }
      #tornadocode-account-modal h2 { margin: 0; font-size: 21px; }
      #tornadocode-account-modal .tc-account-close {
        width: 34px; height: 34px; padding: 0;
        border: 1px solid #496171; border-radius: 7px;
        background: #102b3c; color: #fff; font-size: 20px; cursor: pointer;
      }
      #tornadocode-account-modal .tc-account-grid { display: grid; gap: 10px; margin: 0; }
      #tornadocode-account-modal .tc-account-row {
        display: grid; grid-template-columns: minmax(110px, .8fr) minmax(0, 1.2fr);
        gap: 12px; padding: 10px 0; border-bottom: 1px solid #1d3545;
      }
      #tornadocode-account-modal dt { color: #99afc0; }
      #tornadocode-account-modal dd {
        margin: 0; overflow-wrap: anywhere; text-align: right; color: #edf7ff;
      }
      #tornadocode-account-modal .tc-account-actions {
        display: flex; justify-content: flex-end; gap: 8px;
        flex-wrap: wrap; margin-top: 18px;
      }
      #tornadocode-account-modal .tc-logout { border-color: #a64b58; background: #3a1820; }
      #tornadocode-account-modal .tc-account-foot { margin: 14px 0 0; color: #99afc0; font-size: 12px; }
      #tornadocode-auth-widget .tc-form { display: grid; gap: 8px; margin-top: 10px; }
      #tornadocode-auth-widget label { display: grid; gap: 4px; font-size: 12px; color: #c5d6e0; }
      #tornadocode-auth-widget input {
        width: 100%; padding: 8px; border: 1px solid #456274;
        border-radius: 5px; background: #07131c; color: #fff; font: inherit;
      }
      #tornadocode-auth-widget [hidden] { display: none !important; }
      #tc-project-access-overlay {
        position: fixed; inset: 0; z-index: 2147482000;
        display: grid; place-items: center; padding: 24px;
        background: #06101a; color: #edf7ff;
        font: 16px/1.6 Arial, sans-serif; text-align: center;
      }
      #tc-project-access-overlay .tc-overlay-card {
        max-width: 520px; padding: 28px;
        border: 1px solid #315164; border-radius: 14px; background: #0b1925;
      }
    </style>

    <div class="tc-card">
      <div class="tc-row" id="tc-auth-main">
        <span id="tc-auth-status">Sprawdzam konto…</span>
      </div>
      <div id="tc-auth-form-area" hidden></div>
      <p class="tc-muted" id="tc-auth-message"></p>
    </div>
  `;

  document.body.appendChild(widget);

  const status = widget.querySelector('#tc-auth-status');
  const main = widget.querySelector('#tc-auth-main');
  const formArea = widget.querySelector('#tc-auth-form-area');
  const message = widget.querySelector('#tc-auth-message');

  const projectPage = document.body.hasAttribute('data-requires-project-access');

  let csrfToken = '';
  let user = null;
  let loading = false;

  function showMessage(text) {
    message.textContent = typeof text === 'string' ? text : '';
  }

  async function request(path, options) {
    if (!apiBase) throw new Error('Najpierw ustaw adres API w pliku auth-config.js.');

    let response;
    try {
      response = await fetch(apiBase + path, {
        credentials: 'include',
        ...(options || {}),
        headers: {
          'Content-Type': 'application/json',
          ...(options && options.headers ? options.headers : {})
        }
      });
    } catch (error) {
      throw new Error('Nie udało się połączyć z serwerem. Sprawdź połączenie z internetem.');
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : 'Nie udało się połączyć z serwerem.');
    }

    if (typeof data.csrfToken === 'string' && data.csrfToken) csrfToken = data.csrfToken;
    return data;
  }

  function lockProjectPage(text) {
    if (!projectPage) return;

    let overlay = document.getElementById('tc-project-access-overlay');
    if (!overlay) {
      document.body.style.overflow = 'hidden';
      overlay = document.createElement('div');
      overlay.id = 'tc-project-access-overlay';
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML = `
        <div class="tc-overlay-card">
          <h2>Dostęp do projektów</h2>
          <p id="tc-project-access-copy"></p>
          <p>Potrzebujesz Premium.</p>
        </div>
      `;
      document.body.appendChild(overlay);
    }

    const copy = overlay.querySelector('#tc-project-access-copy');
    copy.textContent = text;
  }

  function unlockProjectPage() {
    const overlay = document.getElementById('tc-project-access-overlay');
    if (overlay) overlay.remove();
    document.body.style.overflow = '';
  }

  function render() {
    main.replaceChildren();
    formArea.hidden = true;

    if (loading) {
      status.textContent = 'Łączenie…';
      return;
    }

    if (!user) {
      status.textContent = 'Konto Tornadocode';
      addButton('Zaloguj / utwórz konto', showAuthForm);
      if (projectPage) lockProjectPage('Zaloguj się, aby sprawdzić uprawnienia.');
      return;
    }

    status.textContent = user.email || 'Moje konto';

    if (!user.discordLinked) {
      addButton('Połącz Discord', linkDiscord);
    }

    addButton('Moje konto', showAccountModal);

    if (projectPage) {
      if (user.canCreateProjects) unlockProjectPage();
      else lockProjectPage('To konto nie ma aktywnego Premium.');
    }
  }

  function addButton(label, action) {
    const button = document.createElement('button');
    button.className = 'tc-button';
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    main.appendChild(button);
  }

  function showAccountModal() {
    if (!user) return;

    const existing = document.getElementById('tornadocode-account-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'tornadocode-account-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'tc-account-title');

    const card = document.createElement('section');
    card.className = 'tc-account-card';

    const header = document.createElement('div');
    header.className = 'tc-account-head';

    const title = document.createElement('h2');
    title.id = 'tc-account-title';
    title.textContent = 'Moje konto';

    const closeButton = document.createElement('button');
    closeButton.className = 'tc-account-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Zamknij');
    closeButton.textContent = '×';
    header.append(title, closeButton);

    const details = document.createElement('dl');
    details.className = 'tc-account-grid';

    function addRow(label, value) {
      const row = document.createElement('div');
      row.className = 'tc-account-row';
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = String(value);
      row.append(term, description);
      details.appendChild(row);
    }

    const createdAt = Number(user.createdAt);
    const createdAtText = Number.isFinite(createdAt) && createdAt > 0
      ? new Date(createdAt).toLocaleString('pl-PL')
      : 'Brak informacji';

    addRow('Adres e-mail', user.email || 'Brak informacji');
    addRow('Discord', user.discordLinked ? 'Połączono' : 'Niepołączone');
    addRow('Premium', user.canCreateProjects ? 'Aktywne' : 'Nieaktywne');
    addRow('Data utworzenia', createdAtText);

    const actions = document.createElement('div');
    actions.className = 'tc-account-actions';

    const closeAction = document.createElement('button');
    closeAction.className = 'tc-button';
    closeAction.type = 'button';
    closeAction.textContent = 'Zamknij';

    const logoutAction = document.createElement('button');
    logoutAction.className = 'tc-button tc-logout';
    logoutAction.type = 'button';
    logoutAction.textContent = 'Wyloguj się';
    actions.append(closeAction, logoutAction);

    const foot = document.createElement('p');
    foot.className = 'tc-account-foot';
    foot.textContent = 'Dane konta są pobierane z serwera Tornadocode.';

    card.append(header, details, actions, foot);
    modal.appendChild(card);
    document.body.appendChild(modal);

    function close() {
      modal.remove();
      document.removeEventListener('keydown', onKeyDown);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') close();
    }

    closeButton.addEventListener('click', close);
    closeAction.addEventListener('click', close);
    logoutAction.addEventListener('click', logout);
    modal.addEventListener('click', event => {
      if (event.target === modal) close();
    });
    document.addEventListener('keydown', onKeyDown);
    closeButton.focus();
  }

  function showAuthForm() {
    if (!apiBase) {
      showMessage('Najpierw ustaw adres API w pliku auth-config.js.');
      return;
    }

    formArea.hidden = false;
    formArea.innerHTML = `
      <form class="tc-form" id="tc-login-form">
        <label>Email
          <input name="email" type="email" autocomplete="email" required maxlength="254">
        </label>
        <label>Hasło (minimum 12 znaków)
          <input name="password" type="password" autocomplete="current-password" required minlength="12" maxlength="72">
        </label>
        <div class="tc-row">
          <button class="tc-button" type="submit">Zaloguj</button>
          <button class="tc-button" type="button" id="tc-register">Utwórz konto</button>
        </div>
      </form>
    `;

    const form = formArea.querySelector('#tc-login-form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      submitAuth('login', new FormData(form));
    });

    formArea.querySelector('#tc-register').addEventListener('click', () => {
      if (!form.reportValidity()) return;
      submitAuth('register', new FormData(form));
    });

    form.querySelector('[name="email"]').focus();
  }

  async function submitAuth(action, formData) {
    if (loading) return;

    loading = true;
    render();

    try {
      const data = await request('/api/auth/' + action, {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({
          email: String(formData.get('email') || '').trim().toLowerCase(),
          password: String(formData.get('password') || '')
        })
      });

      if (!data || !data.user) throw new Error('Serwer zwrócił niepoprawną odpowiedź logowania.');
      user = data.user;
      showMessage(action === 'register'
        ? 'Konto utworzone. Teraz połącz Discorda.'
        : 'Zalogowano.');
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Wystąpił nieoczekiwany błąd.');
    } finally {
      loading = false;
      render();
    }
  }

  async function linkDiscord() {
    if (loading) return;

    loading = true;
    render();

    try {
      const data = await request('/api/discord/link', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken }
      });

      if (!data.authorizationUrl) throw new Error('Serwer nie zwrócił adresu autoryzacji Discord.');
      window.location.assign(data.authorizationUrl);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Nie udało się połączyć Discorda.');
      loading = false;
      render();
    }
  }

  async function logout() {
    if (loading) return;

    const accountModal = document.getElementById('tornadocode-account-modal');
    if (accountModal) accountModal.remove();

    loading = true;
    render();

    try {
      const data = await request('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken }
      });

      csrfToken = typeof data.csrfToken === 'string' ? data.csrfToken : '';
      user = null;
      showMessage('Wylogowano.');
      if (projectPage) lockProjectPage('Zaloguj się, aby sprawdzić uprawnienia.');
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Nie udało się wylogować.');
    } finally {
      loading = false;
      render();
    }
  }

  async function initialize() {
    const query = new URLSearchParams(window.location.search);

    if (query.has('discord')) {
      showMessage(query.get('discord') === 'linked'
        ? 'Konto Discord zostało połączone.'
        : 'Nie udało się połączyć konta Discord.');

      query.delete('discord');
      const cleanUrl = window.location.pathname
        + (query.toString() ? '?' + query.toString() : '')
        + window.location.hash;
      window.history.replaceState({}, '', cleanUrl);
    }

    if (!apiBase) {
      render();
      showMessage('Ustaw adres API w pliku auth-config.js, aby uruchomić logowanie.');
      if (projectPage) lockProjectPage('Logowanie i weryfikacja dostępu wymagają skonfigurowanego API.');
      return;
    }

    try {
      const data = await request('/api/auth/session');
      if (!data || typeof data !== 'object') throw new Error('Serwer zwrócił niepoprawną odpowiedź sesji.');
      user = data.user || null;
      render();
      if (projectPage && !user) lockProjectPage('Zaloguj się, aby sprawdzić uprawnienia.');
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Nie można sprawdzić sesji.');
      status.textContent = 'Logowanie niedostępne';
      if (projectPage) lockProjectPage('Nie można zweryfikować dostępu. Spróbuj ponownie później.');
    }
  }

  initialize();
})();
