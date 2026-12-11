import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import ApexCharts from '../utils/apex.js';
import { apiRequest } from './api.js';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
const number = value => new Intl.NumberFormat('en-IN').format(Number(value) || 0);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dateLabel = value => value ? new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';

document.addEventListener('alpine:init', () => {
  Alpine.data('customerAnalytics', () => ({
    dateRange: '30d',
    searchQuery: '',
    isLoading: false,
    customers: [],
    filteredCustomers: [],
    summary: { totalCustomers: 0, newCustomers: 0, returningCustomers: 0, repeatPurchaseRate: null, averageLifetimeValue: 0, lifetimeRevenue: 0, periodRevenue: 0, ordersInPeriod: 0 },
    notes: {},
    charts: {},

    async init() {
      await this.loadCustomers();
    },

    async loadCustomers() {
      this.isLoading = true;
      try {
        const result = await apiRequest('/analytics/customers?period=' + encodeURIComponent(this.dateRange));
        this.summary = result.summary || this.summary;
        this.customers = result.topCustomers || [];
        this.notes = result.notes || {};
        this.filterCustomers();
        this.$nextTick(() => this.renderCharts());
      } catch (error) {
        this.customers = [];
        this.filteredCustomers = [];
        this.showNotification(error.message || 'Unable to load MIZUMI customer analytics.', 'error');
      } finally {
        this.isLoading = false;
      }
    },

    filterCustomers() {
      const query = this.searchQuery.trim().toLowerCase();
      this.filteredCustomers = this.customers.filter(customer =>
        !query ||
        String(customer.name || '').toLowerCase().includes(query) ||
        String(customer.email || '').toLowerCase().includes(query) ||
        String(customer.phone || '').toLowerCase().includes(query)
      );
    },

    renderCharts() {
      const mixElement = document.getElementById('customerMixChart');
      const spendElement = document.getElementById('customerSpendChart');
      if (!mixElement || !spendElement) return;
      const mixOptions = {
        chart: { type: 'donut', height: 260 },
        series: [Number(this.summary.newCustomers) || 0, Number(this.summary.returningCustomers) || 0],
        labels: ['New customers', 'Returning customers'],
        legend: { position: 'bottom' },
        dataLabels: { enabled: false },
        noData: { text: 'No customer purchases in this period' }
      };
      const spendOptions = {
        chart: { type: 'bar', height: 260, toolbar: { show: false } },
        series: [{ name: 'Period spend', data: this.customers.slice(0, 8).map(customer => Number(customer.periodSpend) || 0) }],
        xaxis: { categories: this.customers.slice(0, 8).map(customer => customer.name || 'Customer') },
        yaxis: { labels: { formatter: value => money(value) } },
        plotOptions: { bar: { horizontal: true, borderRadius: 3 } },
        dataLabels: { enabled: false },
        tooltip: { y: { formatter: value => money(value) } },
        noData: { text: 'No customer spending data' }
      };
      if (!this.charts.mix) {
        this.charts.mix = new ApexCharts(mixElement, mixOptions);
        this.charts.mix.render();
      } else this.charts.mix.updateOptions(mixOptions);
      if (!this.charts.spend) {
        this.charts.spend = new ApexCharts(spendElement, spendOptions);
        this.charts.spend.render();
      } else this.charts.spend.updateOptions(spendOptions);
    },

    formatCurrency(value) {
      return money(value);
    },

    formatNumber(value) {
      return number(value);
    },

    formatRate(value) {
      return value === null || value === undefined ? '—' : Number(value).toFixed(1) + '%';
    },

    async viewPurchaseHistory(customer) {
      try {
        const result = await apiRequest('/analytics/customers/history', {
          method: 'POST',
          body: JSON.stringify({ customerKey: customer.customerKey })
        });
        const orders = result.orders || [];
        const rows = orders.map(order => {
          const products = (order.items || []).map(item => escapeHtml(item.name) + ' × ' + Number(item.quantity || 0)).join('<br>');
          return '<tr><td>' + escapeHtml(order.orderNumber) + '<br><small class="text-muted">' + escapeHtml(dateLabel(order.date)) +
            '</small></td><td>' + products + '</td><td>' + escapeHtml(order.orderStatus) + '</td><td>' + money(order.total) +
            '</td><td>' + money(order.refundAmount) + '</td><td>' + money(order.netTotal) + '</td></tr>';
        }).join('');
        await Swal.fire({
          title: 'Purchase history — ' + escapeHtml(customer.name),
          width: 1000,
          confirmButtonText: 'Close',
          html: '<div class="text-start mb-3"><strong>' + escapeHtml(customer.email || customer.phone || 'Customer') +
            '</strong><div class="text-muted small">' + number(result.summary?.orders || 0) + ' orders · Gross ' +
            money(result.summary?.grossSpend) + ' · Refunds ' + money(result.summary?.refunds) + ' · Net ' +
            money(result.summary?.netSpend) + '</div></div><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Order</th><th>Items</th><th>Status</th><th>Gross</th><th>Refund</th><th>Net</th></tr></thead><tbody>' +
            (rows || '<tr><td colspan="6" class="text-center text-muted">No purchase history found.</td></tr>') +
            '</tbody></table></div>'
        });
      } catch (error) {
        this.showNotification(error.message || 'Unable to retrieve purchase history.', 'error');
      }
    },

    exportCustomers() {
      const rows = [['Name', 'Email', 'Phone', 'Customer Type', 'Orders in Period', 'Lifetime Orders', 'Period Spend INR', 'Lifetime Spend INR']];
      this.filteredCustomers.forEach(customer => rows.push([
        customer.name, customer.email, customer.phone, customer.customerType,
        customer.ordersInPeriod, customer.lifetimeOrders, customer.periodSpend, customer.lifetimeSpend
      ]));
      const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'mizumi-top-customers-' + this.dateRange + '.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    },

    showNotification(message, type = 'info') {
      Swal.fire({ title: message, icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info', toast: true, position: 'top-end', showConfirmButton: false, timer: 3500 });
    },

    destroy() {
      Object.values(this.charts).forEach(chart => chart?.destroy());
      this.charts = {};
    }
  }));
});
