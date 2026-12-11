import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import ApexCharts from '../utils/apex.js';
import { apiRequest } from './api.js';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
const number = value => new Intl.NumberFormat('en-IN').format(Number(value) || 0);

document.addEventListener('alpine:init', () => {
  Alpine.data('analyticsComponent', () => ({
    period: '30d',
    isLoading: false,
    targetSaving: false,
    overview: null,
    orderStats: null,
    targetAmount: '',
    revenueChart: null,
    statusChart: null,

    async init() {
      await this.loadOverview();
    },

    async loadOverview() {
      this.isLoading = true;
      try {
        const results = await Promise.all([
          apiRequest('/analytics/overview?period=' + encodeURIComponent(this.period)),
          apiRequest('/orders/stats?summaryRange=30d&range=30')
        ]);
        this.overview = results[0];
        this.orderStats = results[1].stats || {};
        this.targetAmount = String(this.overview.monthlyTarget?.amount || '');
        this.$nextTick(() => this.renderCharts());
      } catch (error) {
        this.showNotification(error.message || 'Unable to load MIZUMI business analytics.', 'error');
      } finally {
        this.isLoading = false;
      }
    },

    renderCharts() {
      const revenueElement = document.getElementById('mizumiRevenueTrend');
      const statusElement = document.getElementById('mizumiOrderStatus');
      if (!revenueElement || !statusElement || !this.overview) return;
      const trend = this.overview.trend || [];
      const revenueOptions = {
        chart: { type: 'area', height: 320, toolbar: { show: false }, animations: { enabled: false } },
        series: [{ name: 'Net revenue', data: trend.map(item => Number(item.revenue) || 0) }],
        xaxis: { categories: trend.map(item => new Date(item.date + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })) },
        yaxis: { labels: { formatter: value => money(value) } },
        dataLabels: { enabled: false },
        stroke: { curve: 'smooth', width: 2 },
        tooltip: { y: { formatter: value => money(value) } },
        noData: { text: 'No paid revenue in this period' }
      };
      const stats = this.orderStats || {};
      const statusOptions = {
        chart: { type: 'donut', height: 260 },
        series: [stats.pendingOrders, stats.confirmedOrders, stats.processingOrders, stats.shippedOrders, stats.deliveredOrders, stats.cancelledOrders].map(value => Number(value) || 0),
        labels: ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'],
        legend: { position: 'bottom' },
        dataLabels: { enabled: false },
        noData: { text: 'No orders recorded' }
      };
      if (!this.revenueChart) {
        this.revenueChart = new ApexCharts(revenueElement, revenueOptions);
        this.revenueChart.render();
      } else this.revenueChart.updateOptions(revenueOptions);
      if (!this.statusChart) {
        this.statusChart = new ApexCharts(statusElement, statusOptions);
        this.statusChart.render();
      } else this.statusChart.updateOptions(statusOptions);
    },

    get summary() {
      return this.overview?.summary || {};
    },

    get monthlyTarget() {
      return this.overview?.monthlyTarget || {};
    },

    formatCurrency(value) {
      return value === null || value === undefined ? 'Unavailable' : money(value);
    },

    formatNumber(value) {
      return number(value);
    },

    formatChange(metric) {
      const change = this.overview?.comparison?.[metric]?.changePercent;
      if (change === null || change === undefined) return 'No previous-period baseline';
      return (change > 0 ? '+' : '') + change + '% vs previous period';
    },

    get targetProgress() {
      const value = Number(this.monthlyTarget.progressPercent);
      return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
    },

    async saveTarget() {
      if (this.targetSaving) return;
      const amount = Number(this.targetAmount);
      if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000) {
        this.showNotification('Enter a valid monthly target between ₹0 and ₹1,00,00,00,000.', 'error');
        return;
      }
      this.targetSaving = true;
      try {
        const result = await apiRequest('/analytics/target', {
          method: 'PUT',
          body: JSON.stringify({ month: this.monthlyTarget.month, amount })
        });
        this.showNotification(result.message || 'Monthly target saved.', 'success');
        await this.loadOverview();
      } catch (error) {
        this.showNotification(error.message || 'Unable to save monthly target.', 'error');
      } finally {
        this.targetSaving = false;
      }
    },

    exportOverview() {
      if (!this.overview) return;
      const content = JSON.stringify(this.overview, null, 2);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      link.download = 'mizumi-business-overview-' + this.period + '.json';
      link.click();
      URL.revokeObjectURL(link.href);
    },

    showNotification(message, type = 'info') {
      Swal.fire({ title: message, icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info', toast: true, position: 'top-end', showConfirmButton: false, timer: 3500 });
    },

    destroy() {
      this.revenueChart?.destroy();
      this.statusChart?.destroy();
    }
  }));
});
