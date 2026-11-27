(function () {
  if (new URLSearchParams(window.location.search).get('embed') === '1') document.documentElement.classList.add('docs-embedded');
  const sections = Array.from(document.querySelectorAll('.doc-section'));
  const toc = document.getElementById('docsToc');
  const mobileToc = document.getElementById('mobileDocsNav');
  const search = document.getElementById('docsSearch');
  const results = document.getElementById('searchResults');
  const theme = document.getElementById('docsTheme');

  document.documentElement.dataset.theme = localStorage.getItem('sylvex-theme') || 'dark';
  toc.innerHTML = sections.map((section) => '<a href="#' + section.id + '">' + section.dataset.title + '</a>').join('');
  mobileToc.innerHTML = sections.map((section) => '<a href="#' + section.id + '">' + section.dataset.title + '</a>').join('');
  const tocLinks = Array.from(toc.querySelectorAll('a'));
  const mobileTocLinks = Array.from(mobileToc.querySelectorAll('a'));

  function navigateToSection(event) {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    document.querySelector(link.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  toc.addEventListener('click', navigateToSection);
  mobileToc.addEventListener('click', navigateToSection);

  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    tocLinks.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === '#' + visible.target.id));
    mobileTocLinks.forEach((link) => {
      const active = link.getAttribute('href') === '#' + visible.target.id;
      link.classList.toggle('active', active);

    });
  }, { rootMargin: '-18% 0px -65%', threshold: [0, .2, .6] });
  sections.forEach((section) => observer.observe(section));

  function runSearch() {
    const query = search.value.trim().toLocaleLowerCase('ru');
    if (!query) { results.hidden = true; results.innerHTML = ''; return; }
    const matches = sections.filter((section) => section.textContent.toLocaleLowerCase('ru').includes(query)).slice(0, 8);
    results.innerHTML = matches.length ? matches.map((section) => ("<button data-target=\""+(section.id)+"\"><b>"+(section.dataset.title)+"</b><span>"+(section.textContent.trim().replace(/\s+/g, ' ').slice(0, 115))+"…</span></button>")).join('') : "<p data-i18n-text=\"{&quot;0&quot;:{&quot;key&quot;:&quot;ui.480fae1c4bc97f4b&quot;,&quot;before&quot;:&quot;&quot;,&quot;after&quot;:&quot;&quot;}}\">Ничего не найдено</p>";
    results.hidden = false;
  }
  search.addEventListener('input', runSearch);
  results.addEventListener('click', (event) => {
    const button = event.target.closest('[data-target]');
    if (!button) return;
    document.getElementById(button.dataset.target).scrollIntoView({ behavior: 'smooth', block: 'start' });
    results.hidden = true;
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.docs-search') && !event.target.closest('.search-results')) results.hidden = true;
  });
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); search.focus(); }
    if (event.key === 'Escape') { results.hidden = true; search.blur(); }
  });
  theme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('sylvex-theme', next);
  });

  const telegram = window.Telegram && window.Telegram.WebApp;
  if (telegram && telegram.BackButton) {
    telegram.BackButton.show();
    telegram.BackButton.onClick(() => { window.location.href = 'index.html'; });
  }
})();
