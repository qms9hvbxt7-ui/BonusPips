const switcher = document.querySelector('.bp-switcher');
if (switcher) {
  const toggle = switcher.querySelector('summary');
  document.addEventListener('pointerdown', event => {
    if (!switcher.contains(event.target)) switcher.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && switcher.open) {
      switcher.open = false;
      toggle.focus();
    }
  });
  switcher.addEventListener('focusout', event => {
    if (event.relatedTarget && !switcher.contains(event.relatedTarget)) switcher.open = false;
  });
  switcher.addEventListener('click', event => {
    if (event.target.closest('a')) switcher.open = false;
  });
  window.addEventListener('pageshow', () => { switcher.open = false; });
}
