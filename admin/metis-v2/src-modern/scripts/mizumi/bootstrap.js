import { adminLogout, getAdminEmail, requireAdminSession } from './api.js';

const NAV_ITEMS = [
  { label: 'Overview', href: './index.html', icon: 'bi-grid-1x2' },
  { label: 'Products', href: './products.html', icon: 'bi-box-seam' },
  { label: 'Orders', href: './orders.html', icon: 'bi-receipt' },
  { label: 'Messages', href: './messages.html', icon: 'bi-chat-left-text' },
  { label: 'Analytics overview', href: './analytics.html', icon: 'bi-bar-chart-line' },
  { label: 'Sales analytics', href: './reports.html', icon: 'bi-graph-up-arrow' },
  { label: 'Customer analytics', href: './users.html', icon: 'bi-people' },
  { label: 'Shipping', href: '../../shipping.html', icon: 'bi-truck' },
  { label: 'Announcement', href: '../../announcement.html', icon: 'bi-megaphone' },
  { label: 'Index Manager', href: '../../index-manager.html', icon: 'bi-layout-text-window' },
  { label: 'Review Manager', href: '../../reviews.html', icon: 'bi-star' },
  { label: 'About Page Manager', href: '../../about.html', icon: 'bi-file-earmark-text' },
  { label: 'Store settings', href: './settings.html', icon: 'bi-gear' }
];

function renderBrand() {
  document.querySelectorAll('.navbar-brand').forEach((brand) => {
    brand.href = './index.html';
    brand.innerHTML = '<img src="../../../backend/img/logo/mizumi_logo_svg.svg" alt="MIZUMI Aquatics" height="30" class="d-inline-block align-text-top me-2"><span class="h5 mb-0 fw-semibold text-primary-emphasis">MIZUMI Aquatics</span>';
  });
}

function renderNavigation() {
  const nav = document.querySelector('#admin-sidebar .sidebar-nav');
  if (!nav) return;
  const current = document.body?.dataset.page || '';
  nav.innerHTML = '<ul class="nav flex-column">' + NAV_ITEMS.map((item) => {
    const active = item.href === `./${current === 'dashboard' ? 'index' : current}.html`
      || (current === 'reports' && item.label === 'Sales analytics')
      || (current === 'users' && item.label === 'Customer analytics');
    return `<li class="nav-item"><a class="nav-link ${active ? 'active' : ''}" href="${item.href}" ${active ? 'aria-current="page"' : ''}><i class="bi ${item.icon}"></i><span>${item.label}</span></a></li>`;
  }).join('') + '</ul>';
}

function bindLogout() {
  document.querySelectorAll('a,button').forEach((element) => {
    if (!/logout/i.test(element.textContent || '') || element.dataset.mizumiLogoutBound) return;
    element.dataset.mizumiLogoutBound = 'true';
    element.addEventListener('click', (event) => {
      event.preventDefault();
      adminLogout();
    });
  });
}

export function initMizumiAdmin() {
  if (document.body?.dataset.page === 'login') return false;
  if (!requireAdminSession()) return false;
  document.title = document.title.replace(/Metis|Modern Bootstrap Admin/gi, 'MIZUMI Aquatics Admin');
  renderBrand();
  renderNavigation();
  bindLogout();
  const email = getAdminEmail();
  document.querySelectorAll('[data-admin-email]').forEach((element) => {
    element.textContent = email || 'Administrator';
  });
  return true;
}
