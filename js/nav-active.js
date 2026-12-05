/* MIZUMI — Consistent primary navigation active state */
(() => {
  'use strict';

  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  const params = new URLSearchParams(window.location.search);
  const category = (params.get('category') || '').trim().toLowerCase();
  const hash = window.location.hash;

  const categoryLabels = {
    fish: ['freshwater fish'],
    plants: ['aquatic plants'],
    equipment: ['equipment'],
    food: ['fish food', 'food'],
    hardscape: ['hardscape'],
    corals: ['corals']
  };

  function normalizePath(value) {
    try {
      const url = new URL(value, window.location.href);
      return url.pathname.split('/').pop() || 'index.html';
    } catch {
      return '';
    }
  }

  document.querySelectorAll('.nav-links').forEach(nav => {
    const links = [...nav.querySelectorAll('a[href]')];
    links.forEach(link => {
      link.classList.remove('active');
      link.removeAttribute('aria-current');
    });

    let selected = null;

    if (currentPath === 'shop.html' && category) {
      const labels = categoryLabels[category] || [];
      selected = links.find(link => {
        const url = new URL(link.href, window.location.href);
        return normalizePath(link.href) === 'shop.html'
          && (url.searchParams.get('category') || '').toLowerCase() === category;
      }) || links.find(link => labels.includes(link.textContent.trim().toLowerCase()));
    }

    if (!selected && hash) {
      selected = links.find(link => {
        const url = new URL(link.href, window.location.href);
        return url.hash === hash && normalizePath(link.href) === currentPath;
      });
    }

    if (!selected) {
      const targetPath = currentPath === 'product_view.html' ? 'shop.html' : currentPath;
      selected = links.find(link => normalizePath(link.href) === targetPath
        && !new URL(link.href, window.location.href).search);
    }

    if (selected) {
      selected.classList.add('active');
      selected.setAttribute('aria-current', 'page');
    }
  });
})();
