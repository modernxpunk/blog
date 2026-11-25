export async function copyAddress(container: HTMLElement, url: string) {
  const status = container.querySelector<HTMLElement>('[data-notice]')!;
  const field = container.querySelector('input')!;
  try {
    await navigator.clipboard.writeText(url);
    field.hidden = true;
    status.textContent = 'Link copied.';
  } catch {
    field.value = url;
    field.hidden = false;
    field.focus();
    field.select();
    status.textContent = 'Link selected. Use your browser’s Copy command.';
  }
}
