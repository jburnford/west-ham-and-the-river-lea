// Light or dark, remembered under the same key as jimclifford.ca, so the choice carries between the two.
(() => {
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem('tube-mode'); } catch {}
  root.classList.toggle('dark', saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.mode');
    const label = () => (button.textContent = root.classList.contains('dark') ? 'Light mode' : 'Dark mode');
    button.hidden = false;
    label();
    button.addEventListener('click', () => {
      const dark = root.classList.toggle('dark');
      try { localStorage.setItem('tube-mode', dark ? 'dark' : 'light'); } catch {}
      label();
    });
  });
})();
