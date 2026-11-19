import type { Page } from '@playwright/test';

// Register seven more windows before the desktop mounts, through its ordinary DOM contract.
function addWindows() {
  const workspace = document.querySelector<HTMLElement>('.workspace')!;
  const original = workspace.querySelector<HTMLElement>('[data-window="about"]')!;
  const menu = document.querySelector<HTMLElement>('.start-menu')!;
  const bay = document
    .querySelector<HTMLElement>('[data-window-task="about"]')!
    .closest('.dock-bay')!;
  const vine = document.querySelector('.wing-track .dock-vine')!;
  for (let n = 4; n <= 10; n++) {
    const id = 'fixture-' + n;
    const name = 'Window ' + n;
    const win = original.cloneNode(true) as HTMLElement;
    win.dataset.window = id;
    win.dataset.windowState = 'closed';
    win.setAttribute('aria-label', name);
    win.hidden = true;
    const details = win.querySelector('details')!;
    details.id = id;
    details.replaceChildren(details.querySelector('summary')!);
    workspace.append(win);
    const shortcut = document.createElement('a');
    shortcut.dataset.folder = id;
    shortcut.href = '#' + id;
    shortcut.hidden = true;
    workspace.append(shortcut);
    const item = menu.querySelector('a')!.cloneNode(true) as HTMLAnchorElement;
    item.dataset.windowOpen = id;
    item.href = '#' + id;
    item.replaceChildren(name);
    menu.append(item);

    const copy = bay.cloneNode(true) as HTMLElement;
    const button = copy.querySelector('button')!;
    copy.setAttribute('data-folded', '');
    button.inert = true;
    button.dataset.windowTask = id;
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-controls', id);
    button.title = name;
    vine.before(copy);
  }
}

export async function withTenWindows(page: Page) {
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        '</body>',
        () => `<script>(${addWindows})()</script></body>`,
      );
      await route.fulfill({ response, body });
    },
  );
}
