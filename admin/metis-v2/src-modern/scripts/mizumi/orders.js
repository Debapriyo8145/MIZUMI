import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import ApexCharts from '../utils/apex.js';
import { apiRequest } from './api.js';

const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dateKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const dateLabel = value => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function dateRange(filter) {
  if (!filter) return {};
  const end = new Date();
  const start = new Date(end);
  if (filter === 'today') start.setHours(0, 0, 0, 0);
  else if (filter === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    start.setHours(0, 0, 0, 0);
  } else if (filter === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  }
  return { startDate: dateKey(start), endDate: dateKey(end) };
}

document.addEventListener('alpine:init', () => {
  Alpine.data('orderTable', () => ({
    orders: [], filteredOrders: [], selectedOrders: [],
    currentPage: 1, itemsPerPage: 10, totalOrders: 0, totalPages: 1,
    searchQuery: '', statusFilter: '', dateFilter: '',
    sortField: 'createdAt', sortDirection: 'desc',
    isLoading: false,
    stats: { total: 0, pending: 0, shipped: 0, revenue: 0 },
    statusStats: [], trendChart: null, statusChart: null, searchTimer: null, statsRange: 30,

    async init() {
      await Promise.all([this.fetchOrders(1), this.loadStats(30)]);
    },

    async fetchOrders(page = this.currentPage) {
      this.isLoading = true;
      try {
        const params = new URLSearchParams({ page: String(page), limit: String(this.itemsPerPage) });
        if (this.searchQuery.trim()) params.set('search', this.searchQuery.trim());
        if (this.statusFilter) params.set('status', this.statusFilter);
        Object.entries(dateRange(this.dateFilter)).forEach(([key, value]) => params.set(key, value));
        const result = await apiRequest('/orders?' + params.toString());
        this.orders = (result.orders || []).map(order => this.mapOrder(order));
        this.filteredOrders = [...this.orders];
        this.totalOrders = Number(result.totalOrders) || 0;
        this.totalPages = Math.max(1, Number(result.totalPages) || 1);
        this.currentPage = Number(result.currentPage) || page;
        this.selectedOrders = [];
        this.sortCurrentPage();
      } catch (error) {
        this.orders = [];
        this.filteredOrders = [];
        this.totalOrders = 0;
        this.totalPages = 1;
        this.showNotification(error.message || 'Unable to load MIZUMI orders.', 'error');
      } finally {
        this.isLoading = false;
      }
    },

    mapOrder(order) {
      const items = Array.isArray(order.items) ? order.items : [];
      const customer = order.customer || {};
      const address = order.shippingAddress || {};
      return {
        id: String(order._id),
        orderNumber: order.orderNumber || String(order._id || '').slice(-8).toUpperCase(),
        customer: {
          name: customer.name || 'Customer',
          email: customer.email || '—',
          phone: customer.phone || '—',
          avatar: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2248%22 height=%2248%22 viewBox=%220 0 48 48%22%3E%3Crect width=%2248%22 height=%2248%22 rx=%2224%22 fill=%22%23e5ebdf%22/%3E%3Ccircle cx=%2224%22 cy=%2218%22 r=%228%22 fill=%22%2378947b%22/%3E%3Cpath d=%22M9 43c1-9 7-14 15-14s14 5 15 14%22 fill=%22%2378947b%22/%3E%3C/svg%3E'
        },
        items: items.map(item => ({
          name: item.name || 'Product',
          sku: item.sku || '',
          quantity: Number(item.quantity) || 0,
          price: Number(item.price) || 0,
          subtotal: Number(item.subtotal) || (Number(item.price) || 0) * (Number(item.quantity) || 0),
          shippingType: item.shippingType || 'standard'
        })),
        itemCount: items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
        total: Number(order.total) || 0,
        status: String(order.orderStatus || 'pending').toLowerCase(),
        orderDate: order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '—',
        createdAt: order.createdAt,
        shippingAddress: [address.addressLine1, address.addressLine2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(', '),
        raw: order
      };
    },

    async loadStats(range = this.statsRange) {
      this.statsRange = range;
      try {
        const result = await apiRequest('/orders/stats?summaryRange=30d&range=' + range);
        const stats = result.stats || {};
        this.stats = {
          total: Number(stats.totalOrders) || 0,
          pending: Number(stats.pendingOrders) || 0,
          shipped: Number(stats.shippedOrders) || 0,
          revenue: Number(stats.revenue) || 0
        };
        const counts = [
          ['Pending', stats.pendingOrders], ['Confirmed', stats.confirmedOrders],
          ['Processing', stats.processingOrders], ['Shipped', stats.shippedOrders],
          ['Delivered', stats.deliveredOrders], ['Cancelled', stats.cancelledOrders]
        ];
        this.statusStats = counts.map(([name, count]) => ({
          name, count: Number(count) || 0,
          percentage: stats.totalOrders ? Math.round((Number(count) || 0) / stats.totalOrders * 100) : 0
        }));
        this.renderCharts(stats.insights?.daily || []);
      } catch (error) {
        this.showNotification(error.message || 'Unable to load order statistics.', 'error');
      }
    },

    renderCharts(daily) {
      const trendElement = document.getElementById('orderTrendsChart');
      const statusElement = document.getElementById('statusChart');
      if (!trendElement || !statusElement) return;
      const labels = daily.map(item => new Date(item.date + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }));
      const trendOptions = {
        chart: { type: 'line', height: 300, toolbar: { show: false }, animations: { enabled: false } },
        series: [
          { name: 'Orders', type: 'column', data: daily.map(item => Number(item.orders) || 0) },
          { name: 'Sales', type: 'line', data: daily.map(item => Number(item.sales) || 0) }
        ],
        stroke: { width: [0, 3], curve: 'smooth' },
        plotOptions: { bar: { columnWidth: '45%', borderRadius: 4 } },
        xaxis: { categories: labels },
        yaxis: [{ title: { text: 'Orders' } }, { opposite: true, title: { text: 'Sales (₹)' }, labels: { formatter: value => money(value) } }],
        dataLabels: { enabled: false },
        legend: { position: 'top' },
        noData: { text: 'No order activity in this period' }
      };
      const statusOptions = {
        chart: { type: 'donut', height: 200 },
        series: this.statusStats.map(item => item.count),
        labels: this.statusStats.map(item => item.name),
        legend: { show: false },
        dataLabels: { enabled: false },
        noData: { text: 'No orders yet' }
      };
      if (!this.trendChart) {
        this.trendChart = new ApexCharts(trendElement, trendOptions);
        this.trendChart.render();
      } else this.trendChart.updateOptions(trendOptions);
      if (!this.statusChart) {
        this.statusChart = new ApexCharts(statusElement, statusOptions);
        this.statusChart.render();
      } else this.statusChart.updateOptions(statusOptions);
    },

    filterOrders() {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.fetchOrders(1), 300);
    },

    sortBy(field) {
      if (this.sortField === field) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
      else {
        this.sortField = field;
        this.sortDirection = field === 'total' ? 'desc' : 'asc';
      }
      this.sortCurrentPage();
    },

    sortCurrentPage() {
      const field = this.sortField === 'orderDate' ? 'createdAt' : this.sortField;
      this.filteredOrders.sort((a, b) => {
        const left = field === 'total' ? a.total : String(a[field] || '');
        const right = field === 'total' ? b.total : String(b[field] || '');
        if (left === right) return 0;
        const result = left < right ? -1 : 1;
        return this.sortDirection === 'asc' ? result : -result;
      });
    },

    toggleAll(checked) {
      this.selectedOrders = checked ? this.paginatedOrders.map(order => order.id) : [];
    },

    async bulkAction(status) {
      if (!STATUSES.includes(status) || !this.selectedOrders.length) return;
      const selected = this.orders.filter(order => this.selectedOrders.includes(order.id));
      const confirmation = await Swal.fire({
        title: 'Update selected orders?',
        text: 'The server validates each transition. Orders that cannot move to this status will remain unchanged.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Update orders'
      });
      if (!confirmation.isConfirmed) return;
      let updated = 0;
      const failures = [];
      for (const order of selected) {
        try {
          await apiRequest('/orders/' + encodeURIComponent(order.id) + '/status', {
            method: 'PATCH',
            body: JSON.stringify({ orderStatus: status, note: 'Bulk status update from MIZUMI admin.' })
          });
          updated++;
        } catch (error) {
          failures.push(order.orderNumber + ': ' + error.message);
        }
      }
      this.selectedOrders = [];
      await Promise.all([this.fetchOrders(this.currentPage), this.loadStats(this.statsRange)]);
      if (failures.length) {
        Swal.fire({
          title: updated + ' updated, ' + failures.length + ' unchanged',
          html: '<ul class="text-start">' + failures.map(item => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>',
          icon: updated ? 'warning' : 'error'
        });
      } else this.showNotification(updated + ' order(s) updated.', 'success');
    },

    getNextStatuses(order) {
      const statuses = TRANSITIONS[order.status] || [];
      const needsParcelShipping = order.items.some(item => item.shippingType !== 'service');
      return statuses.filter(status => status !== 'shipped' || !needsParcelShipping || order.raw.shippingStatus === 'confirmed');
    },

    async changeOrderStatus(order, status) {
      if (!this.getNextStatuses(order).includes(status)) {
        this.showNotification('This order cannot move to that status yet.', 'error');
        return;
      }
      const confirmation = await Swal.fire({
        title: 'Change order status?',
        text: order.orderNumber + ' will move from ' + order.status + ' to ' + status + '.',
        input: 'textarea',
        inputLabel: 'Optional status note',
        inputPlaceholder: 'Add a note for the order history',
        showCancelButton: true,
        confirmButtonText: 'Confirm update',
        icon: status === 'cancelled' ? 'warning' : 'question'
      });
      if (!confirmation.isConfirmed) return;
      try {
        await apiRequest('/orders/' + encodeURIComponent(order.id) + '/status', {
          method: 'PATCH',
          body: JSON.stringify({ orderStatus: status, note: confirmation.value || '' })
        });
        await Promise.all([this.fetchOrders(this.currentPage), this.loadStats(this.statsRange)]);
        this.showNotification('Order status updated.', 'success');
      } catch (error) {
        this.showNotification(error.message || 'Unable to update order status.', 'error');
      }
    },

    async viewOrder(order) {
      let detail = order.raw;
      try {
        const result = await apiRequest('/orders/' + encodeURIComponent(order.id));
        detail = result.order || detail;
      } catch (error) {
        this.showNotification(error.message || 'Unable to load order details.', 'error');
        return;
      }
      const items = (detail.items || []).map(item =>
        '<tr><td>' + escapeHtml(item.name) + '<br><small class="text-muted">' + escapeHtml(item.sku) +
        '</small></td><td>' + Number(item.quantity || 0) + '</td><td>' + money(item.price) +
        '</td><td>' + money(item.subtotal) + '</td></tr>'
      ).join('');
      const history = (detail.statusHistory || []).map(entry =>
        '<li><strong>' + escapeHtml(entry.status) + '</strong> — ' + escapeHtml(entry.note) +
        '<br><small class="text-muted">' + escapeHtml(dateLabel(entry.changedAt)) + '</small></li>'
      ).join('');
      const address = detail.shippingAddress || {};
      const addressText = [address.addressLine1, address.addressLine2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(', ');
      await Swal.fire({
        title: 'Order ' + escapeHtml(detail.orderNumber),
        width: 900,
        confirmButtonText: 'Close',
        html: '<div class="text-start"><div class="row g-3 mb-3"><div class="col-md-6"><strong>Customer</strong><br>' +
          escapeHtml(detail.customer?.name) + '<br>' + escapeHtml(detail.customer?.email) + '<br>' +
          escapeHtml(detail.customer?.phone) + '</div><div class="col-md-6"><strong>Shipping address</strong><br>' +
          escapeHtml(addressText || 'Not available') + '</div></div><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Subtotal</th></tr></thead><tbody>' +
          items + '</tbody><tfoot><tr><th colspan="3" class="text-end">Total</th><th>' + money(detail.total) +
          '</th></tr></tfoot></table></div><div class="row g-3"><div class="col-md-6"><strong>Payment</strong><br>' +
          escapeHtml(detail.paymentStatus) + ' · ' + escapeHtml(detail.paymentMethod) + '</div><div class="col-md-6"><strong>Shipping</strong><br>' +
          escapeHtml(detail.shippingStatus) + (detail.shippingLabel?.trackingNumber ? '<br>Tracking: ' + escapeHtml(detail.shippingLabel.trackingNumber) : '') +
          '</div></div><hr><strong>Status history</strong><ul class="mt-2">' + (history || '<li>No status history recorded.</li>') + '</ul></div>'
      });
    },

    trackOrder(order) {
      const label = order.raw.shippingLabel || {};
      const packages = order.raw.shippingPackages || [];
      const details = [
        'Order status: ' + order.status,
        'Shipping status: ' + (order.raw.shippingStatus || 'pending'),
        label.carrierName ? 'Carrier: ' + label.carrierName : '',
        label.trackingNumber ? 'Tracking number: ' + label.trackingNumber : '',
        packages.length ? 'Packages: ' + packages.length : ''
      ].filter(Boolean).join('\n');
      Swal.fire({ title: 'Shipping details', text: details, icon: 'info' });
    },

    printInvoice(order) {
      const popup = window.open('', '_blank', 'width=900,height=700');
      if (!popup) {
        this.showNotification('Allow pop-ups to print the invoice.', 'error');
        return;
      }
      const items = order.items.map(item => '<tr><td>' + escapeHtml(item.name) + '</td><td>' + item.quantity +
        '</td><td>' + money(item.price) + '</td><td>' + money(item.subtotal) + '</td></tr>').join('');
      popup.document.write('<!doctype html><html><head><title>Invoice ' + escapeHtml(order.orderNumber) +
        '</title><style>body{font:14px Arial,sans-serif;padding:32px;color:#222}h1{margin:0 0 8px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;margin-top:24px;font-size:18px}</style></head><body><h1>MIZUMI Aquatics</h1><p>Order invoice</p><h2>' +
        escapeHtml(order.orderNumber) + '</h2><p>' + escapeHtml(order.customer.name) + '<br>' +
        escapeHtml(order.customer.email) + '<br>' + escapeHtml(order.shippingAddress) + '</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Subtotal</th></tr></thead><tbody>' +
        items + '</tbody></table><p class="total">Total: ' + money(order.total) + '</p></body></html>');
      popup.document.close();
      popup.focus();
      popup.print();
    },

    async cancelOrder(order) {
      await this.changeOrderStatus(order, 'cancelled');
    },

    exportOrders() {
      const rows = [['Order Number', 'Customer', 'Email', 'Phone', 'Items', 'Total INR', 'Payment Status', 'Order Status', 'Date']];
      this.filteredOrders.forEach(order => rows.push([
        order.orderNumber, order.customer.name, order.customer.email, order.customer.phone,
        order.itemCount, order.total, order.raw.paymentStatus, order.status, order.orderDate
      ]));
      const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'mizumi-orders-page-' + this.currentPage + '.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    },

    showNotification(message, type = 'info') {
      Swal.fire({
        title: message,
        icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3500
      });
    },

    get paginatedOrders() { return this.filteredOrders; },
    get visiblePages() {
      const pages = [];
      for (let page = 1; page <= this.totalPages; page++) {
        if (page === 1 || page === this.totalPages || Math.abs(page - this.currentPage) <= 1) pages.push(page);
        else if (pages[pages.length - 1] !== '...') pages.push('...');
      }
      return pages;
    },
    goToPage(page) {
      if (page >= 1 && page <= this.totalPages && page !== this.currentPage) this.fetchOrders(page);
    },

    destroy() {
      clearTimeout(this.searchTimer);
      this.trendChart?.destroy();
      this.statusChart?.destroy();
    }
  }));
});
