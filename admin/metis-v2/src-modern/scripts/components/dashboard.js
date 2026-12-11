// ==========================================================================
// Dashboard Manager - Advanced data visualization and components
// ==========================================================================

import ApexCharts from '../utils/apex.js';
import { apiRequest } from '../mizumi/api.js';
import { categorical, accent, STATUS, SEQUENTIAL_BLUE, axisInk, trackFill } from '../utils/chart-palette.js';
import {
  REALTIME_DASHBOARD_POLL_MS,
  CHART_RESIZE_DEBOUNCE_MS,
  STAT_ANIMATION_DURATION_MS,
  STAT_ANIMATION_STEPS,
} from '../utils/constants.js';

export class DashboardManager {
  constructor() {
    this.charts = new Map();
    this.intervals = new Set();
    this.timeouts = new Set();
    this.cleanupFns = [];
    this.currentPeriod = { count: 12, unit: 'month' };
    this.data = {
      revenue: [],
      users: [],
      orders: [],
      performance: [],
      recentOrders: [],
      salesByLocation: []
    };
    this.init();
  }

  async init() {
    await this.loadDashboardData();

    this.initRevenueChart();
    this.initUserGrowthChart();
    this.initOrderStatusChart();
    this.initStorageChart();
    this.initSalesByLocationChart();
    this.populateRecentOrders();

    this.startRealTimeUpdates();
    this.initInteractiveElements();
  }

  async loadDashboardData() {
    try {
      const [orderStatsResult, overview, firstProducts, recentOrdersResult] = await Promise.all([
        apiRequest('/orders/stats?summaryRange=30d&range=30'),
        apiRequest('/analytics/overview?period=30d'),
        apiRequest('/products?limit=50&page=1&sort=newest'),
        apiRequest('/orders?limit=5&page=1')
      ]);

      const stats = orderStatsResult.stats || {};
      const products = [...(firstProducts.products || [])];
      const totalPages = Math.max(1, Number(firstProducts.totalPages) || 1);
      if (totalPages > 1) {
        const pages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            apiRequest(`/products?limit=50&page=${index + 2}&sort=newest`)
          )
        );
        pages.forEach(page => products.push(...(page.products || [])));
      }

      const categoryCounts = products.reduce((counts, product) => {
        const category = String(product.category || 'uncategorized');
        counts[category] = (counts[category] || 0) + 1;
        return counts;
      }, {});
      const categoryRows = Object.entries(categoryCounts).map(([name, value]) => ({ name, value }));

      this.data.revenue = (overview.trend || []).map(item => ({
        month: new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        revenue: Number(item.revenue) || 0,
        profit: 0
      }));
      this.data.users = categoryRows.map(item => ({
        day: item.name,
        newUsers: item.value,
        activeUsers: item.value
      }));
      this.data.orders = {
        completed: Number(stats.deliveredOrders) || 0,
        processing: Number(stats.processingOrders) || 0,
        pending: Number(stats.pendingOrders) || 0,
        cancelled: Number(stats.cancelledOrders) || 0
      };
      this.data.recentOrders = (recentOrdersResult.orders || []).map(order => {
        const status = String(order.orderStatus || 'pending').toLowerCase();
        const statusClasses = {
          pending: 'bg-warning',
          confirmed: 'bg-primary',
          processing: 'bg-info',
          shipped: 'bg-info',
          delivered: 'bg-success',
          cancelled: 'bg-danger'
        };
        return {
          id: order.orderNumber || String(order._id || '').slice(-8).toUpperCase(),
          customer: order.customer?.name || 'Customer',
          amount: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(order.total) || 0),
          status: { text: status.charAt(0).toUpperCase() + status.slice(1), class: statusClasses[status] || 'bg-secondary' },
          date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '—'
        };
      });
      this.data.salesByLocation = categoryRows;
      this.data.stockHealthPercent = products.length
        ? Math.round(products.filter(product => Number(product.stock) > 5 && product.isActive !== false).length / products.length * 100)
        : 0;

      const formatMoney = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
      const setStat = (key, value) => {
        const element = document.querySelector(`[data-mizumi-stat-value="${key}"]`);
        if (element) element.textContent = value;
      };
      setStat('totalProducts', Number(firstProducts.totalProducts) || products.length);
      setStat('revenue', formatMoney(overview.summary?.revenue));
      setStat('totalOrders', Number(stats.totalOrders) || 0);
      setStat('pendingOrders', Number(stats.pendingOrders) || 0);
      setStat('lowStock', Number(stats.lowStockProducts) || 0);

      const dateRangeLabel = document.querySelector('[data-mizumi-dashboard-range]');
      if (dateRangeLabel) dateRangeLabel.textContent = 'Last 30 days';
    } catch (error) {
      this.data.revenue = [];
      this.data.users = [];
      this.data.orders = { completed: 0, processing: 0, pending: 0, cancelled: 0 };
      this.data.recentOrders = [];
      this.data.salesByLocation = [];
      this.data.stockHealthPercent = 0;
      const chart = document.getElementById('revenueChart');
      if (chart) chart.textContent = error.message || 'Dashboard data could not be loaded.';
      const table = document.getElementById('recent-orders-table');
      if (table) table.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Live order data is unavailable.</td></tr>';
    }
  }

  generateRevenueData() {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map(month => ({
      month,
      revenue: Math.floor(Math.random() * 50000) + 10000,
      profit: Math.floor(Math.random() * 20000) + 5000
    }));
  }

  generateUserData() {
    const days = Array.from({length: 30}, (_, i) => i + 1);
    return days.map(day => ({
      day,
      newUsers: Math.floor(Math.random() * 100) + 20,
      activeUsers: Math.floor(Math.random() * 500) + 200
    }));
  }

  generateOrderData() {
    return {
      completed: 1245,
      pending: 87,
      cancelled: 23,
      processing: 156
    };
  }

  generateRecentOrders() {
    const customers = ['John Doe', 'Jane Smith', 'Mike Johnson', 'Sarah Wilson', 'Bob Brown'];
    const statuses = [
        { text: 'Completed', class: 'bg-success' },
        { text: 'Pending', class: 'bg-warning' },
        { text: 'Shipped', class: 'bg-info' },
        { text: 'Cancelled', class: 'bg-danger' }
    ];
    return Array.from({length: 5}, () => ({
        id: `#${Math.floor(Math.random() * 9000) + 1000}`,
        customer: customers[Math.floor(Math.random() * customers.length)],
        amount: `$${(Math.random() * 500 + 50).toFixed(2)}`,
        status: statuses[Math.floor(Math.random() * statuses.length)],
        date: new Date(Date.now() - Math.random() * 1000 * 60 * 60 * 24 * 7).toLocaleDateString()
    }));
  }

  generateSalesByLocation() {
    return [
        { name: 'United States', value: 2822 },
        { name: 'Canada', value: 1432 },
        { name: 'United Kingdom', value: 980 },
        { name: 'Australia', value: 780 },
        { name: 'Germany', value: 650 },
        { name: 'Brazil', value: 450 },
        { name: 'India', value: 1800 },
        { name: 'China', value: 2100 },
        { name: 'Japan', value: 850 },
        { name: 'Russia', value: 550 }
    ];
  }

  generatePerformanceData() {
    const hours = Array.from({length: 24}, (_, i) => i);
    return hours.map(hour => ({
      hour: `${hour.toString().padStart(2, '0')}:00`,
      responseTime: Math.random() * 2 + 0.5,
      requests: Math.floor(Math.random() * 1000) + 100
    }));
  }

  initRevenueChart() {
    const el = document.getElementById('revenueChart');
    if (!el) return;

    const options = {
      chart: {
        type: 'area',
        height: 320,
        width: '100%',
        toolbar: { show: false },
        zoom: { enabled: false }
      },
      series: [
        { name: 'Revenue', data: this.data.revenue.map(item => item.revenue) }
      ],
      xaxis: {
        categories: this.data.revenue.map(item => item.month),
        axisBorder: { show: false }
      },
      yaxis: {
        labels: {
          formatter: value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
        }
      },
      colors: categorical(2),
      stroke: { curve: 'smooth', width: 2 },
      fill: {
        type: 'gradient',
        gradient: { shadeIntensity: 1, opacityFrom: 0.3, opacityTo: 0.05 }
      },
      dataLabels: { enabled: false },
      legend: { position: 'top' },
      tooltip: {
        y: { formatter: value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value) }
      },
      grid: { borderColor: 'rgba(0,0,0,0.08)', strokeDashArray: 4 }
    };

    const chart = new ApexCharts(el, options);
    chart.render();
    this.charts.set('revenue', chart);

    if ('ResizeObserver' in window) {
      let raf = 0;
      const ro = new ResizeObserver(() => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          chart.updateOptions({ chart: { width: '100%' } }, false, false);
        });
      });
      ro.observe(el);
      this.cleanupFns.push(() => {
        cancelAnimationFrame(raf);
        ro.disconnect();
      });
    }
  }

  initUserGrowthChart() {
    const el = document.getElementById('userGrowthChart');
    if (!el) return;

    const recent = this.data.users.slice(-7);
    const options = {
      chart: { type: 'bar', height: 280, width: '100%', toolbar: { show: false } },
      series: [{ name: 'Products', data: recent.map(item => item.newUsers) }],
      xaxis: {
        categories: recent.map(item => item.day),
        axisBorder: { show: false }
      },
      colors: [accent()],
      plotOptions: { bar: { borderRadius: 6, columnWidth: '55%' } },
      dataLabels: { enabled: false },
      grid: { borderColor: 'rgba(0,0,0,0.08)', strokeDashArray: 4 }
    };

    const chart = new ApexCharts(el, options);
    chart.render();
    this.charts.set('userGrowth', chart);

    if ('ResizeObserver' in window) {
      let raf = 0;
      const ro = new ResizeObserver(() => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          chart.updateOptions({ chart: { width: '100%' } }, false, false);
        });
      });
      ro.observe(el);
      this.cleanupFns.push(() => {
        cancelAnimationFrame(raf);
        ro.disconnect();
      });
    }
  }

  initOrderStatusChart() {
    const el = document.getElementById('orderStatusChart');
    if (!el) return;

    const options = {
      chart: { type: 'donut', height: 280, width: '100%' },
      series: [
        this.data.orders.completed,
        this.data.orders.processing,
        this.data.orders.pending,
        this.data.orders.cancelled
      ],
      labels: ['Completed', 'Processing', 'Pending', 'Cancelled'],
      // Reserved status colours — these four slices are states, not series.
      colors: [STATUS.success, STATUS.info, STATUS.warning, STATUS.danger],
      legend: { position: 'bottom' },
      dataLabels: { enabled: false },
      plotOptions: { pie: { donut: { size: '60%' } } }
    };

    const chart = new ApexCharts(el, options);
    chart.render();
    this.charts.set('orderStatus', chart);
  }

  initStorageChart() {
    const el = document.querySelector('#storageStatusChart');
    if (!el) return;

    const options = {
      chart: { height: 280, width: '100%', type: 'radialBar' },
      series: [this.data.stockHealthPercent || 0],
      // Was an ApexCharts demo config pasted in verbatim: neon green (#20E647)
      // on a navy hollow (#293450) with a drop-shadowed track and white labels —
      // a dark-theme gauge dropped onto a white card, matching nothing else.
      colors: [accent()],
      plotOptions: {
        radialBar: {
          hollow: { margin: 0, size: '70%', background: 'transparent' },
          track: { background: trackFill(), dropShadow: { enabled: false } },
          dataLabels: {
            name: { offsetY: -10, color: axisInk(), fontSize: '12px' },
            value: { color: axisInk(), fontSize: '28px', fontWeight: 600, show: true }
          }
        }
      },
      stroke: { lineCap: 'round' },
      labels: ['Healthy stock']
    };

    const chart = new ApexCharts(el, options);
    chart.render();
    this.charts.set('storage', chart);
  }

  initSalesByLocationChart() {
    const chartElement = document.querySelector('#salesByLocationChart');
    if (!chartElement) return;

    const options = {
      series: [{
        name: 'Sales',
        data: this.data.salesByLocation.map(c => ({ x: c.name, y: c.value }))
      }],
      chart: {
        type: 'treemap',
        height: 350,
        width: '100%',
        toolbar: {
          show: true,
          tools: { download: true, selection: false, zoom: false, zoomin: false, zoomout: false, pan: false, reset: false }
        },
        events: {
          mounted: (chart) => { chart.windowResizeHandler(); }
        }
      },
      dataLabels: {
        enabled: true,
        style: { fontSize: '12px' },
        formatter: (text, op) => [text, op.value],
        offsetY: -4
      },
      plotOptions: {
        treemap: {
          enableShades: true,
          shadeIntensity: 0.5,
          reverseNegativeShade: true,
          colorScale: {
            // Magnitude, so one hue stepped light -> dark. The old ranges were
            // three unrelated hues (sage, olive, slate-blue) for what is a single
            // measure — a reader could not tell bigger from smaller.
            ranges: [
              { from: 0, to: 1000, color: SEQUENTIAL_BLUE[1] },
              { from: 1001, to: 2000, color: SEQUENTIAL_BLUE[3] },
              { from: 2001, to: 3000, color: SEQUENTIAL_BLUE[5] }
            ]
          }
        }
      },
      responsive: [
        { breakpoint: 1200, options: { chart: { height: 350 }, dataLabels: { style: { fontSize: '11px' } } } },
        { breakpoint: 768, options: { chart: { height: 300 }, dataLabels: { style: { fontSize: '10px' } } } }
      ]
    };

    const chart = new ApexCharts(chartElement, options);
    chart.render();
    this.charts.set('salesByLocation', chart);

    const onResize = () => {
      if (!this.charts.has('salesByLocation')) return;
      const t = setTimeout(() => {
        chart.updateOptions({ chart: { width: '100%' } }, false, true);
        this.timeouts.delete(t);
      }, CHART_RESIZE_DEBOUNCE_MS);
      this.timeouts.add(t);
    };
    window.addEventListener('resize', onResize);
    this.cleanupFns.push(() => window.removeEventListener('resize', onResize));
  }

  populateRecentOrders() {
    const tableBody = document.getElementById('recent-orders-table');
    if (!tableBody) return;

    tableBody.replaceChildren();
    for (const order of this.data.recentOrders) {
      const tr = document.createElement('tr');

      const idCell = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = order.id;
      idCell.appendChild(strong);

      const customerCell = document.createElement('td');
      customerCell.textContent = order.customer;

      const amountCell = document.createElement('td');
      amountCell.textContent = order.amount;

      const statusCell = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `badge ${order.status.class}`;
      badge.textContent = order.status.text;
      statusCell.appendChild(badge);

      const dateCell = document.createElement('td');
      dateCell.textContent = order.date;

      tr.append(idCell, customerCell, amountCell, statusCell, dateCell);
      tableBody.appendChild(tr);
    }
  }

  startRealTimeUpdates() {
    // Dashboard figures are refreshed explicitly; never fabricate live activity.
  }

  updateChartsWithRealTimeData() {
    // Intentionally no timer-driven fake data updates.
  }

  updateStatsCards() {
    const statsElements = document.querySelectorAll('[data-stat-value]');
    statsElements.forEach(element => {
      const currentValue = parseInt(element.textContent.replace(/[^0-9]/g, ''));
      const newValue = currentValue + Math.floor(Math.random() * 10) - 5;
      if (newValue > 0) this.animateNumber(element, currentValue, newValue);
    });
  }

  animateNumber(element, start, end) {
    const stepValue = (end - start) / STAT_ANIMATION_STEPS;
    let current = start;
    let step = 0;

    const timer = setInterval(() => {
      current += stepValue;
      step++;

      const formatted = Math.floor(current).toLocaleString();
      element.textContent = element.textContent.replace(/[\d,]+/, formatted);

      if (step >= STAT_ANIMATION_STEPS) {
        clearInterval(timer);
        this.intervals.delete(timer);
        element.textContent = element.textContent.replace(/[\d,]+/, end.toLocaleString());
      }
    }, STAT_ANIMATION_DURATION_MS / STAT_ANIMATION_STEPS);
    this.intervals.add(timer);
  }

  initInteractiveElements() {
    const onPeriodClick = (e) => {
      if (e.target.matches('[data-chart-period]')) {
        const period = e.target.dataset.chartPeriod;
        this.updateChartPeriod(period);
        document.querySelectorAll('[data-chart-period]').forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');
      }
    };
    const onExportClick = (e) => {
      if (e.target.matches('[data-export-chart]')) {
        const chartName = e.target.dataset.exportChart;
        this.exportChart(chartName);
      }
    };

    document.addEventListener('click', onPeriodClick);
    document.addEventListener('click', onExportClick);
    this.cleanupFns.push(() => document.removeEventListener('click', onPeriodClick));
    this.cleanupFns.push(() => document.removeEventListener('click', onExportClick));
  }

  updateChartPeriod(period) {
    const periods = { '7d': '7d', '30d': '30d', '90d': '90d', '1y': '1y' };
    const apiPeriod = periods[period];
    if (!apiPeriod) return;
    try {
      const overview = await apiRequest(`/analytics/overview?period=${apiPeriod}`);
      this.data.revenue = (overview.trend || []).map(item => ({
        month: new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        revenue: Number(item.revenue) || 0,
        profit: 0
      }));
      const chart = this.charts.get('revenue');
      if (chart) chart.updateOptions({
        xaxis: { categories: this.data.revenue.map(item => item.month) },
        series: [{ name: 'Revenue', data: this.data.revenue.map(item => item.revenue) }]
      });
    } catch (error) {
      const chartElement = document.getElementById('revenueChart');
      if (chartElement) chartElement.textContent = error.message || 'Unable to refresh revenue data.';
    }
  }

  buildPeriodLabels(count, unit) {
    const today = new Date();
    if (unit === 'day') {
      return Array.from({ length: count }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (count - 1 - i));
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      });
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (count - 1 - i), 1);
      return months[d.getMonth()];
    });
  }

  exportChart(chartName) {
    const chart = this.charts.get(chartName);
    if (chart && typeof chart.dataURI === 'function') {
      chart.dataURI().then(({ imgURI }) => {
        const link = document.createElement('a');
        link.download = `${chartName}-chart.png`;
        link.href = imgURI;
        link.click();
      });
    }
  }

  destroy() {
    this.intervals.forEach(id => clearInterval(id));
    this.intervals.clear();
    this.timeouts.forEach(id => clearTimeout(id));
    this.timeouts.clear();
    this.cleanupFns.forEach(fn => fn());
    this.cleanupFns = [];
    this.charts.forEach(chart => chart.destroy());
    this.charts.clear();
  }
}
