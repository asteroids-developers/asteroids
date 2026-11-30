export function setupMissionSharing(missionPicker) {
  const button = document.querySelector('#share-mission');
  const fallback = document.querySelector('#mission-link-fallback');
  const link = document.querySelector('#mission-link');
  const status = document.querySelector('#share-status');
  let revision = 0;

  missionPicker.addEventListener('change', () => {
    revision += 1;
    fallback.hidden = true;
    link.value = '';
    status.textContent = '';
  });

  button.addEventListener('click', async () => {
    const currentRevision = ++revision;
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('mission', missionPicker.value);
    fallback.hidden = true;
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(url.href);
      if (currentRevision === revision) status.textContent = 'Ссылка скопирована';
    } catch {
      if (currentRevision !== revision) return;
      link.value = url.href;
      fallback.hidden = false;
      status.textContent = 'Скопируйте ссылку из поля ниже';
      link.focus();
      link.select();
    }
  });
}
