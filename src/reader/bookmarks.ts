const prefix = 'modernpunk:bookmark:';

export function mountBookmarks() {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-bookmark]');
  const filter = document.querySelector<HTMLButtonElement>('[data-saved-filter]');
  const archive = document.querySelector<HTMLElement>('[data-reading-list]');
  let savedOnly = false;
  function refresh() {
    try {
      let visible = 0;
      for (const button of buttons) {
        const saved = localStorage.getItem(prefix + button.dataset.bookmark) === '1';
        button.hidden = false;
        button.setAttribute('aria-pressed', String(saved));
        button.setAttribute(
          'aria-label',
          (saved ? 'Remove bookmark for ' : 'Save ') + button.dataset.title,
        );
        button.querySelector('span')!.textContent = saved ? 'Saved' : 'Save';
        const item = button.closest('li');
        if (item) item.hidden = savedOnly && !saved;
        if (!item?.hidden) visible++;
      }
      if (filter && archive) {
        filter.hidden = false;
        filter.setAttribute('aria-pressed', String(savedOnly));
        archive.querySelector<HTMLElement>('[data-empty]')!.hidden = !savedOnly || visible > 0;
      }
    } catch {
      // Private storage can be unavailable. The published index still works.
      for (const button of buttons) {
        button.hidden = true;
        if (button.closest('li')) button.closest('li')!.hidden = false;
      }
      if (filter) filter.hidden = true;
      if (archive) archive.querySelector<HTMLElement>('[data-empty]')!.hidden = true;
    }
  }
  for (const button of buttons)
    button.addEventListener('click', () => {
      const key = prefix + button.dataset.bookmark;
      const status = button
        .closest('[data-reading-list], [data-reader-tools]')
        ?.querySelector('[data-notice]');
      try {
        const removing = localStorage.getItem(key) === '1';
        if (removing) localStorage.removeItem(key);
        else localStorage.setItem(key, '1');
        if (status) status.textContent = removing ? 'Bookmark removed.' : 'Saved on this device.';
        refresh();
        if (savedOnly && removing) filter?.focus();
      } catch {
        if (status) status.textContent = 'Your browser could not save this bookmark.';
      }
    });
  filter?.addEventListener('click', () => {
    savedOnly = !savedOnly;
    refresh();
  });
  window.addEventListener('storage', refresh);
  window.addEventListener('pageshow', refresh);
  refresh();
}
