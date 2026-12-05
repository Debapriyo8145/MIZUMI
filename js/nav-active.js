/* MIZUMI — active navigation state */
(() => {
  'use strict';
  const applyActiveNavigation = () => {
    const path = location.pathname.split('/').pop() || 'index.html';
    const category = (new URLSearchParams(location.search).get('category') || '').toLowerCase();
    const categoryText = {
      fish: 'freshwater fish',
      plants: 'aquatic plants',
      equipment: 'equipment',
      food: 'fish food',
      hardscape: 'hardscape',
      corals: 'corals'
    };

    document.querySelectorAll('.nav-links').forEach(nav => {
      const links = [...nav.querySelectorAll('a[href]')];
      links.forEach(a => {
        a.classList.remove('active');
        a.removeAttribute('aria-current');
      });

      let active = null;
      if (path === 'shop.html' && category) {
        active = links.find(a => {
          const u = new URL(a.getAttribute('href'), location.href);
          return u.pathname.split('/').pop() === 'shop.html'
            && (u.searchParams.get('category') || '').toLowerCase() === category;
        });
        if (!active && categoryText[category]) {
          active = links.find(a => a.textContent.trim().toLowerCase() === categoryText[category]);
        }
      }

      if (!active && path === 'product_view.html') {
        active = links.find(a => new URL(a.href, location.href).pathname.endsWith('/shop.html')
          && !new URL(a.href, location.href).search);
      }
      if (!active && !category) {
        active = links.find(a => {
          const u = new URL(a.href, location.href);
          return u.pathname.split('/').pop() === path && !u.search && !u.hash;
        });
      }

      if (active) {
        active.classList.add('active');
        active.setAttribute('aria-current', 'page');
      }
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyActiveNavigation, { once: true });
  } else {
    applyActiveNavigation();
  }
  window.addEventListener('pageshow', applyActiveNavigation);
})();
