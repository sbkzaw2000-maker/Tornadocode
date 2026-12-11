
const minecraftSection = document.createElement('section');
minecraftSection.className = 'tc-account-section';
minecraftSection.setAttribute('aria-label', 'Połączenie konta Minecraft');
minecraftSection.innerHTML = `
  <h3>Konto Minecraft</h3>
  <p id="tc-account-minecraft-status" role="status" aria-live="polite"
     style="margin:8px 0 12px;color:#91a9ba;font-size:12px;line-height:1.6">
    Sprawdzam połączenie...
  </p>
  <form id="tc-account-minecraft-form" hidden style="display:grid;gap:10px">
    <label for="tc-account-minecraft-code">Kod wygenerowany w grze przez /strona</label>
    <input id="tc-account-minecraft-code" name="code" type="text" maxlength="14"
      autocomplete="one-time-code" placeholder="TM-ABCDE-FGHIJ" required
      style="width:100%;min-width:0;box-sizing:border-box;border:1px solid #31566b;border-radius:9px;background:#07131d;color:#fff;padding:13px 14px;font:800 16px/1.3 Consolas,monospace;letter-spacing:1.5px;text-align:center;text-transform:uppercase">
    <button id="tc-account-minecraft-submit" class="tc-account-action tc-account-action-primary"
      type="submit" style="width:100%">Połącz konto Minecraft</button>
  </form>
`;

const accountInfoSection = modal.querySelector('.tc-account-section');
if (accountInfoSection) {
  accountInfoSection.insertAdjacentElement('afterend', minecraftSection);
} else {
  modal.querySelector('.tc-account-pro-card').appendChild(minecraftSection);
}

const minecraftStatus = minecraftSection.querySelector('#tc-account-minecraft-status');
const minecraftForm = minecraftSection.querySelector('#tc-account-minecraft-form');
const minecraftInput = minecraftSection.querySelector('#tc-account-minecraft-code');
const minecraftSubmit = minecraftSection.querySelector('#tc-account-minecraft-submit');

// Pobierz aktualny status konta Minecraft.
request('/api/minecraft/status', { method: 'GET', cache: 'no-store' })
  .then((data) => {
    if (!minecraftSection.isConnected) return;

    if (data.linked && data.minecraft) {
      minecraftStatus.textContent = 'Połączono z kontem Minecraft: '
        + (data.minecraft.username || data.minecraft.uuid) + '.';
      minecraftStatus.style.color = '#63e6a3';
      minecraftForm.hidden = true;
    } else {
      minecraftStatus.textContent = 'Nie połączono jeszcze konta Minecraft. W grze wpisz /strona, kliknij zieloną wełnę, a otrzymany kod wpisz tutaj.';
      minecraftForm.hidden = false;
    }
  })
  .catch((error) => {
    if (!minecraftSection.isConnected) return;
    minecraftStatus.textContent = error instanceof Error
      ? error.message
      : 'Nie udało się pobrać statusu konta Minecraft.';
    minecraftStatus.style.color = '#ffb36b';
    minecraftForm.hidden = false;
  });

// Automatycznie formatuj kod jako TM-ABCDE-FGHIJ.
minecraftInput.addEventListener('input', () => {
  const raw = minecraftInput.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^TM/, '')
    .slice(0, 10);

  minecraftInput.value = raw
    ? 'TM-' + raw.slice(0, 5) + (raw.length > 5 ? '-' + raw.slice(5) : '')
    : '';
});

minecraftForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = minecraftInput.value.trim().toUpperCase();

  if (!/^TM-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/.test(code)) {
    minecraftStatus.textContent = 'Wpisz kod w formacie TM-XXXXX-XXXXX.';
    minecraftStatus.style.color = '#ffb36b';
    return;
  }

  minecraftSubmit.disabled = true;
  minecraftSubmit.textContent = 'Łączenie konta...';
  minecraftStatus.textContent = 'Weryfikuję kod...';
  minecraftStatus.style.color = '#91a9ba';

  try {
    const result = await request('/api/minecraft/link', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ code })
    });

    const minecraft = result.minecraft || {};
    minecraftStatus.textContent = 'Połączono z kontem Minecraft: '
      + (minecraft.username || minecraft.uuid || 'konto Minecraft') + '.';
    minecraftStatus.style.color = '#63e6a3';
    minecraftInput.value = '';
    minecraftForm.hidden = true;
  } catch (error) {
    minecraftStatus.textContent = error instanceof Error
      ? error.message
      : 'Nie udało się połączyć konta Minecraft.';
    minecraftStatus.style.color = '#ffb36b';
  } finally {
    if (minecraftSubmit.isConnected) {
      minecraftSubmit.disabled = false;
      minecraftSubmit.textContent = 'Połącz konto Minecraft';
    }
  }
});
