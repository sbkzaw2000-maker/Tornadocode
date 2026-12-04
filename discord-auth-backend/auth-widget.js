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

      /* Nowy, responsywny ekran logowania i rejestracji */
      #tornadocode-auth-widget .tc-card {
        max-width: min(390px, calc(100vw - 24px));
        padding: 11px 13px;
        border: 1px solid rgba(84, 213, 255, .24);
        border-radius: 13px;
        background: rgba(7, 19, 29, .94);
        backdrop-filter: blur(16px);
        box-shadow: 0 16px 48px rgba(0, 0, 0, .35);
      }
      #tornadocode-auth-widget .tc-button {
        border-radius: 8px;
        padding: 8px 12px;
        font-weight: 700;
        transition: transform .18s ease, border-color .18s ease, background .18s ease;
      }
      #tornadocode-auth-widget .tc-button:hover { transform: translateY(-1px); }
      #tornadocode-auth-widget .tc-muted { color: #9fb5c5; }
      #tornadocode-account-modal.tc-auth-modal {
        z-index: 2147483100;
        padding: 18px;
        background:
          radial-gradient(circle at 18% 18%, rgba(35, 155, 210, .2), transparent 34%),
          radial-gradient(circle at 82% 82%, rgba(77, 124, 255, .16), transparent 34%),
          rgba(2, 8, 14, .86);
        backdrop-filter: blur(12px);
      }
      #tornadocode-account-modal .tc-auth-card {
        display: grid;
        grid-template-columns: minmax(250px, .88fr) minmax(340px, 1.12fr);
        width: min(900px, 100%);
        max-height: min(740px, calc(100dvh - 36px));
        padding: 0;
        overflow: auto;
        border: 1px solid rgba(112, 190, 226, .28);
        border-radius: 22px;
        background: #0a1722;
        box-shadow: 0 35px 110px rgba(0, 0, 0, .62);
      }
      #tornadocode-account-modal .tc-auth-brand {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 570px;
        overflow: hidden;
        padding: 34px;
        isolation: isolate;
        background: linear-gradient(145deg, #123f59 0%, #102b46 48%, #121d3b 100%);
      }
      #tornadocode-account-modal .tc-auth-brand::before,
      #tornadocode-account-modal .tc-auth-brand::after {
        position: absolute;
        z-index: -1;
        content: "";
        border: 1px solid rgba(154, 225, 255, .18);
        border-radius: 50%;
      }
      #tornadocode-account-modal .tc-auth-brand::before {
        width: 430px; height: 430px; right: -210px; top: 80px;
        box-shadow: 0 0 0 34px rgba(84, 213, 255, .035), 0 0 0 76px rgba(84, 213, 255, .025);
      }
      #tornadocode-account-modal .tc-auth-brand::after {
        width: 270px; height: 270px; left: -180px; bottom: -90px;
        background: rgba(84, 213, 255, .055);
      }
      #tornadocode-account-modal .tc-auth-brand-logo {
        color: #f2fbff;
        font-size: 23px;
        font-weight: 900;
        letter-spacing: -.8px;
        text-decoration: none;
      }
      #tornadocode-account-modal .tc-auth-brand-logo span { color: #65ddff; }
      #tornadocode-account-modal .tc-auth-brand-copy { margin: auto 0; }
      #tornadocode-account-modal .tc-auth-kicker {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 10px;
        border: 1px solid rgba(150, 224, 255, .24);
        border-radius: 999px;
        background: rgba(5, 24, 41, .32);
        color: #a9eaff;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 1.8px;
        text-transform: uppercase;
      }
      #tornadocode-account-modal .tc-auth-kicker::before {
        width: 7px; height: 7px; border-radius: 50%; background: #66e4b0; content: "";
        box-shadow: 0 0 12px rgba(102, 228, 176, .8);
      }
      #tornadocode-account-modal .tc-auth-brand h2 {
        max-width: 360px;
        margin: 22px 0 14px;
        color: #f2fbff;
        font-size: clamp(32px, 4vw, 43px);
        line-height: 1.05;
        letter-spacing: -1.8px;
      }
      #tornadocode-account-modal .tc-auth-brand h2 span { color: #68dcff; }
      #tornadocode-account-modal .tc-auth-brand-desc {
        max-width: 340px;
        margin: 0;
        color: #c3d9e7;
        font-size: 14px;
        line-height: 1.8;
      }
      #tornadocode-account-modal .tc-auth-brand-foot {
        color: rgba(220, 241, 252, .65);
        font-size: 11px;
        letter-spacing: .3px;
      }
      #tornadocode-account-modal .tc-auth-main {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
        padding: clamp(24px, 5vw, 48px);
      }
      #tornadocode-account-modal .tc-auth-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 32px;
      }
      #tornadocode-account-modal .tc-auth-overline {
        color: #6bcff1;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 2px;
        text-transform: uppercase;
      }
      #tornadocode-account-modal .tc-auth-close {
        display: grid;
        width: 36px;
        height: 36px;
        place-items: center;
        border: 1px solid #284353;
        border-radius: 10px;
        background: #102331;
        color: #c8dce8;
        font-size: 22px;
        cursor: pointer;
      }
      #tornadocode-account-modal .tc-auth-close:hover { border-color: #65d8ff; color: white; }
      #tornadocode-account-modal .tc-auth-heading h2 {
        margin: 0 0 8px;
        color: #f0f8fc;
        font-size: 29px;
        letter-spacing: -.9px;
      }
      #tornadocode-account-modal .tc-auth-heading p {
        margin: 0;
        color: #95aebf;
        font-size: 13px;
      }
      #tornadocode-account-modal .tc-auth-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px;
        margin: 25px 0 22px;
        padding: 5px;
        border: 1px solid #1e3a4b;
        border-radius: 11px;
        background: #07131d;
      }
      #tornadocode-account-modal .tc-auth-tab {
        min-height: 39px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: #8fa9ba;
        font: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      #tornadocode-account-modal .tc-auth-tab[aria-selected="true"] {
        background: linear-gradient(110deg, #183d53, #18324c);
        color: #eaf9ff;
        box-shadow: inset 0 0 0 1px rgba(92, 207, 246, .22);
      }
      #tornadocode-account-modal .tc-auth-form { display: grid; gap: 15px; margin: 0; }
      #tornadocode-account-modal .tc-auth-field { display: grid; gap: 7px; min-width: 0; }
      #tornadocode-account-modal .tc-auth-field label {
        color: #d3e2eb;
        font-size: 12px;
        font-weight: 700;
      }
      #tornadocode-account-modal .tc-auth-input-wrap { position: relative; }
      #tornadocode-account-modal .tc-auth-input {
        width: 100%;
        min-height: 46px;
        padding: 11px 13px;
        border: 1px solid #2b4a5c;
        border-radius: 9px;
        outline: none;
        background: #07131d;
        color: #f1f8fc;
        font: 14px/1.4 Arial, sans-serif;
        transition: border-color .18s ease, box-shadow .18s ease, background .18s ease;
      }
      #tornadocode-account-modal .tc-auth-input::placeholder { color: #627c8d; }
      #tornadocode-account-modal .tc-auth-input:focus {
        border-color: #55ccef;
        background: #091a27;
        box-shadow: 0 0 0 3px rgba(84, 213, 255, .12);
      }
      #tornadocode-account-modal .tc-auth-input.has-toggle { padding-right: 68px; }
      #tornadocode-account-modal .tc-auth-show-password {
        position: absolute;
        top: 50%;
        right: 9px;
        transform: translateY(-50%);
        padding: 5px 7px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: #71cde9;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      #tornadocode-account-modal .tc-auth-hint {
        margin: -7px 0 0;
        color: #7f9aaa;
        font-size: 11px;
        line-height: 1.5;
      }
      #tornadocode-account-modal .tc-auth-submit {
        display: flex;
        min-height: 48px;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-top: 3px;
        border: 0;
        border-radius: 9px;
        background: linear-gradient(110deg, #55d5f5, #668cff);
        color: #06121b;
        font: inherit;
        font-size: 14px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 12px 28px rgba(47, 150, 213, .19);
        transition: transform .18s ease, filter .18s ease;
      }
      #tornadocode-account-modal .tc-auth-submit:hover { transform: translateY(-1px); filter: brightness(1.06); }
      #tornadocode-account-modal .tc-auth-submit:disabled { opacity: .65; cursor: wait; transform: none; }
      #tornadocode-account-modal .tc-auth-feedback {
        min-height: 18px;
        margin: -4px 0 0;
        color: #9bb1c0;
        font-size: 12px;
      }
      #tornadocode-account-modal .tc-auth-feedback[data-type="error"] { color: #ff9a9a; }
      #tornadocode-account-modal .tc-auth-feedback[data-type="success"] { color: #79e0ad; }
      #tornadocode-account-modal .tc-auth-legal {
        margin: 19px 0 0;
        color: #708b9b;
        font-size: 10px;
        line-height: 1.6;
        text-align: center;
      }
      @media (max-width: 680px) {
        #tornadocode-account-modal.tc-auth-modal { padding: 10px; }
        #tornadocode-account-modal .tc-auth-card {
          display: block;
          width: min(480px, 100%);
          max-height: calc(100dvh - 20px);
          border-radius: 17px;
        }
        #tornadocode-account-modal .tc-auth-brand {
          min-height: 0;
          padding: 19px 22px;
        }
        #tornadocode-account-modal .tc-auth-brand-copy { margin: 24px 0 8px; }
        #tornadocode-account-modal .tc-auth-brand h2 { margin: 12px 0 7px; font-size: 27px; }
        #tornadocode-account-modal .tc-auth-brand-desc { font-size: 12px; line-height: 1.55; }
        #tornadocode-account-modal .tc-auth-brand-foot { display: none; }
        #tornadocode-account-modal .tc-auth-top { margin-bottom: 18px; }
        #tornadocode-account-modal .tc-auth-main { padding: 22px; }
        #tornadocode-account-modal .tc-auth-heading h2 { font-size: 25px; }
        #tornadocode-account-modal .tc-auth-tabs { margin: 18px 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        #tornadocode-account-modal *, #tornadocode-auth-widget * { transition: none !important; }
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
      addButton('Zaloguj się / Załóż konto', showAuthForm);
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

  function showAuthForm(initialMode = 'login') {
    if (!apiBase) {
      showMessage('Najpierw ustaw adres API w pliku auth-config.js.');
      return;
    }

    const previousModal = document.getElementById('tornadocode-account-modal');
    if (previousModal) previousModal.remove();

    const modal = document.createElement('div');
    modal.id = 'tornadocode-account-modal';
    modal.className = 'tc-auth-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'tc-auth-title');

    modal.innerHTML = `
      <section class="tc-account-card tc-auth-card">
        <aside class="tc-auth-brand">
          <a class="tc-auth-brand-logo" href="home.html">tornado<span>code</span></a>
          <div class="tc-auth-brand-copy">
            <span class="tc-auth-kicker">Twoja przestrzeń projektowa</span>
            <h2>Pomysły zamieniamy w <span>działający kod.</span></h2>
            <p class="tc-auth-brand-desc">Zaloguj się do swojego konta Tornadocode, zarządzaj projektami i miej wszystkie swoje usługi w jednym miejscu.</p>
          </div>
          <div class="tc-auth-brand-foot">TORNADOCODE.PL · TWÓJ POMYSŁ, NASZE ZADANIE</div>
        </aside>

        <div class="tc-auth-main">
          <div class="tc-auth-top">
            <span class="tc-auth-overline">Strefa użytkownika</span>
            <button type="button" class="tc-auth-close" id="tc-auth-close" aria-label="Zamknij okno">×</button>
          </div>

          <div class="tc-auth-heading">
            <h2 id="tc-auth-title">Witaj ponownie</h2>
            <p id="tc-auth-subtitle">Zaloguj się, aby kontynuować.</p>
          </div>

          <div class="tc-auth-tabs" role="tablist" aria-label="Logowanie lub rejestracja">
            <button type="button" class="tc-auth-tab" data-auth-mode="login" role="tab">Logowanie</button>
            <button type="button" class="tc-auth-tab" data-auth-mode="register" role="tab">Rejestracja</button>
          </div>

          <form class="tc-auth-form" id="tc-auth-form" novalidate></form>
          <p class="tc-auth-legal">Korzystając z konta, dbaj o bezpieczeństwo swojego hasła. Nigdy nie udostępniaj go innym osobom.</p>
        </div>
      </section>
    `;

    document.body.appendChild(modal);

    const form = modal.querySelector('#tc-auth-form');
    const title = modal.querySelector('#tc-auth-title');
    const subtitle = modal.querySelector('#tc-auth-subtitle');
    const tabs = Array.from(modal.querySelectorAll('[data-auth-mode]'));
    let mode = initialMode === 'register' ? 'register' : 'login';

    function setFeedback(text, type = 'info') {
      const feedback = form.querySelector('#tc-auth-feedback');
      if (!feedback) return;
      feedback.textContent = text || '';
      feedback.dataset.type = type;
    }

    function bindPasswordToggles() {
      for (const toggle of form.querySelectorAll('[data-password-target]')) {
        toggle.addEventListener('click', () => {
          const input = form.querySelector('#' + toggle.dataset.passwordTarget);
          if (!input) return;
          const showing = input.type === 'text';
          input.type = showing ? 'password' : 'text';
          toggle.textContent = showing ? 'Pokaż' : 'Ukryj';
          toggle.setAttribute('aria-label', showing ? 'Pokaż hasło' : 'Ukryj hasło');
        });
      }
    }

    function renderForm(nextMode, preservedEmail = '') {
      mode = nextMode;
      const registering = mode === 'register';
      title.textContent = registering ? 'Utwórz konto' : 'Witaj ponownie';
      subtitle.textContent = registering
        ? 'Załóż konto i korzystaj z narzędzi Tornadocode.'
        : 'Zaloguj się, aby kontynuować.';

      for (const tab of tabs) {
        const selected = tab.dataset.authMode === mode;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
      }

      form.innerHTML = `
        <div class="tc-auth-field">
          <label for="tc-auth-email">Adres e-mail</label>
          <input class="tc-auth-input" id="tc-auth-email" name="email" type="email"
            autocomplete="email" placeholder="np. nazwa@email.com"
            required maxlength="254" value="">
        </div>

        <div class="tc-auth-field">
          <label for="tc-auth-password">Hasło</label>
          <div class="tc-auth-input-wrap">
            <input class="tc-auth-input has-toggle" id="tc-auth-password" name="password"
              type="password" autocomplete="${registering ? 'new-password' : 'current-password'}"
              placeholder="${registering ? 'Utwórz bezpieczne hasło' : 'Wpisz swoje hasło'}"
              required minlength="12" maxlength="72">
            <button class="tc-auth-show-password" type="button"
              data-password-target="tc-auth-password" aria-label="Pokaż hasło">Pokaż</button>
          </div>
          ${registering ? '<p class="tc-auth-hint">Hasło musi mieć co najmniej 12 znaków.</p>' : ''}
        </div>

        ${registering ? `
          <div class="tc-auth-field">
            <label for="tc-auth-confirm-password">Powtórz hasło</label>
            <div class="tc-auth-input-wrap">
              <input class="tc-auth-input has-toggle" id="tc-auth-confirm-password"
                name="confirmPassword" type="password" autocomplete="new-password"
                placeholder="Wpisz hasło ponownie" required minlength="12" maxlength="72">
              <button class="tc-auth-show-password" type="button"
                data-password-target="tc-auth-confirm-password" aria-label="Pokaż powtórzone hasło">Pokaż</button>
            </div>
          </div>
        ` : ''}

        <button class="tc-auth-submit" type="submit">
          <span>${registering ? 'Utwórz konto' : 'Zaloguj się'}</span><span aria-hidden="true">→</span>
        </button>
        <p class="tc-auth-feedback" id="tc-auth-feedback" role="status" aria-live="polite"></p>
      `;

      form.querySelector('#tc-auth-email').value = preservedEmail;
      bindPasswordToggles();
    }

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const email = form.querySelector('[name="email"]')?.value || '';
        renderForm(tab.dataset.authMode, email);
      });
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const password = form.querySelector('[name="password"]').value;
      if (mode === 'register') {
        const confirmPassword = form.querySelector('[name="confirmPassword"]').value;
        if (password !== confirmPassword) {
          setFeedback('Podane hasła nie są identyczne.', 'error');
          form.querySelector('[name="confirmPassword"]').focus();
          return;
        }
      }

      submitAuth(mode, new FormData(form), form, modal, setFeedback);
    });

    function close() {
      modal.remove();
      document.removeEventListener('keydown', onKeyDown);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') close();
    }

    modal.querySelector('#tc-auth-close').addEventListener('click', close);
    modal.addEventListener('click', event => {
      if (event.target === modal) close();
    });
    document.addEventListener('keydown', onKeyDown);

    renderForm(mode);
    window.setTimeout(() => form.querySelector('#tc-auth-email')?.focus(), 0);
  }

  async function submitAuth(action, formData, form, modal, setFeedback) {
    if (loading) return;

    const submitButton = form.querySelector('button[type="submit"]');
    const originalLabel = action === 'register' ? 'Utwórz konto' : 'Zaloguj się';
    loading = true;
    submitButton.disabled = true;
    submitButton.innerHTML = '<span>Przetwarzanie…</span><span aria-hidden="true">◌</span>';

    try {
      const data = await request('/api/auth/' + action, {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({
          email: String(formData.get('email') || '').trim().toLowerCase(),
          password: String(formData.get('password') || '')
        })
      });

      if (!data || !data.user) {
        throw new Error('Serwer zwrócił niepoprawną odpowiedź logowania.');
      }

      user = data.user;
      const modalIsConnected = modal && modal.isConnected;
      if (modalIsConnected) modal.remove();
      showMessage(action === 'register'
        ? 'Konto utworzone. Możesz teraz połączyć Discorda.'
        : 'Zalogowano pomyślnie.');
      render();
    } catch (error) {
      const errorMessage = error instanceof Error
        ? error.message
        : 'Wystąpił nieoczekiwany błąd.';
      if (typeof setFeedback === 'function') {
        setFeedback(errorMessage, 'error');
      } else {
        showMessage(errorMessage);
      }
    } finally {
      loading = false;
      if (submitButton && submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.innerHTML = `<span>${originalLabel}</span><span aria-hidden="true">→</span>`;
      }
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
