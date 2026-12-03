(() => {
  const body = document.body;
  const themeButton = document.querySelector('.theme-toggle');
  const themeIcon = themeButton?.querySelector('img');
  const logo = document.querySelector('.brand img');
  const menuIcon = document.querySelector('.menu-toggle img');
  const menu = document.querySelector('#mobile-menu');
  const menuButton = document.querySelector('.menu-toggle');
  const toast = document.querySelector('.page-toast');
  let toastTimer;
  let themeTimer;

  const announcementTrack = document.querySelector('.announcement-track');
  const announcementCopy = document.querySelector('.announcement-copy');
  if (announcementTrack && announcementCopy) {
    const clone = announcementCopy.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    announcementTrack.append(clone);
  }

  function setTheme(theme, animate = false) {
    const light = theme === 'light';
    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      body.classList.add('theme-transition');
      window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => body.classList.remove('theme-transition'), 360);
    }
    body.dataset.theme = theme;
    themeButton.setAttribute('aria-label', light ? 'Switch to dark color theme' : 'Switch to light color theme');
    themeIcon.src = light ? '/assets/moon.svg' : '/assets/sun.svg';
    logo.src = light ? '/assets/logo-burgundy.svg' : '/assets/logo.svg';
    menuIcon.src = light ? '/assets/menu-burgundy.svg' : '/assets/menu.svg';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = light ? '#F9F6EC' : '#191919';
  }

  setTheme(body.dataset.theme || 'dark');
  themeButton.addEventListener('click', () => setTheme(body.dataset.theme === 'light' ? 'dark' : 'light', true));

  function setMenu(open) {
    menu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    body.classList.toggle('menu-open', open);
  }

  menuButton.addEventListener('click', () => setMenu(menu.hidden));
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  document.querySelector('.language-button').addEventListener('click', () => {
    toast.textContent = 'Armenian language copy was not included in the supplied package.';
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 4000);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) setMenu(false);
  });

  const filterButtons = [...document.querySelectorAll('[data-news-filter]')];
  const newsCards = [...document.querySelectorAll('[data-news-category]')];
  filterButtons.forEach(button => button.addEventListener('click', () => {
    const category = button.dataset.newsFilter;
    filterButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    newsCards.forEach(card => { card.hidden = category !== 'all' && card.dataset.newsCategory !== category; });
  }));

  document.querySelectorAll('[data-news-toggle]').forEach(button => button.addEventListener('click', () => {
    const details = button.nextElementSibling;
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'CLOSE DETAILS' : 'READ PLACEHOLDER';
    details.hidden = !open;
  }));
})();
