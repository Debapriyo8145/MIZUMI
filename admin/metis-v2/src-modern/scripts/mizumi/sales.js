import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import ApexCharts from '../utils/apex.js';
import { apiRequest } from './api.js';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
const number = value => new Intl.NumberFormat('en-IN').format(Number(value) || 0);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

document.addEventListener('alpine:init', () => {
  Alpine.data('reportsComponent', () => ({
    dateRange: '30d',
    exportFormat: 'csv',
    isLoading: false,
    charts: {},
    kpis: { netSales: 0, orders: 0, unitsSold: 0, averageOrderValue: 0, refunds: 0 },
    comparisons: {},
    trend: [],
    topProducts: [],
    bestProducts: [],
    categories: [],
    slowProducts: [],
    notes: {},

    async init() {
      await this.loadAnalytics();
    },

    async loadAnalytics() {
      this.isLoading = true;
      try {
        const result = await apiRequest('/analytics/sales?period=' + encodeURIComponent(this.dateRange));
        const summary = result.summary || {};
        this.kpis = {
          netSales: Number(summary.netSales) || 0,
          orders: Number(summary.orders) || 0,
          unitsSold: Number(summary.unitsSold) || 0,
          averageOrderValue: Number(summary.averageOrderValue) || 0,
          refunds: Number(summary.refunds) || 0
        };
        this.comparisons = result.comparison || {};
        this.trend = result.trend || [];
        this.bestProducts = result.bestSellingProducts || [];
        this.topProducts = this.bestProducts.slice(0, 5).map(product => ({
          name: product.name || 'Product',
          sku: product.sku || '',
          category: product.category || 'uncategorized',
          quantity: Number(product.quantity) || 0,
          revenue: Number(product.revenue) || 0,
          units: number(product.quantity) + ' sold'
        }));
        this.categories = result.categories || [];
        this.slowProducts = (result.slowestSellingProducts || []).slice(0, 8);
        this.notes = result.notes || {};
        this.$nextTick(() => this.renderCharts());
      } catch (error) {
        this.showNotification(error.message || 'Unable to load MIZUMI sales analytics.', 'error');
      } finally {
        this.isLoading = false;
      }
    },

    updateDateRange() {
      this.loadAnalytics();
    },

    applyFilters() {
      this.loadAnalytics();
    },

    formatCurrency(value) {
      return money(value);
    },

    formatNumber(value) {
      return number(value);
    },

    formatChange(metric) {
      const change = this.comparisons[metric]?.changePercent;
      if (change === null || change === undefined) return 'No previous-period baseline';
      return (change > 0 ? '+' : '') + change + '% vs previous period';
    },

    renderCharts() {
      this.renderTrendChart();
      this.renderTopProductsChart();
      this.renderCategoryChart();
      this.renderSlowProductsChart();
    },

    renderTrendChart() {
      const element = document.getElementById('revenueTrendsChart');
      if (!element) return;
      const options = {
        chart: { type: 'area', height: 350, toolbar: { show: true }, animations: { enabled: false } },
        series: [{ name: 'Net sales', data: this.trend.map(item => Number(item.sales) || 0) }],
        xaxis: { categories: this.trend.map(item => new Date(item.date + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })) },
        yaxis: { labels: { formatter: value => money(value) } },
        dataLabels: { enabled: false },
        stroke: { curve: 'smooth', width: 2 },
        tooltip: { y: { formatter: value => money(value) } },
        noData: { text: 'No paid sales in this period' }
      };
      if (!this.charts.trend) {
        this.charts.trend = new ApexCharts(element, options);
        this.charts.trend.render();
      } else this.charts.trend.updateOptions(options);
    },

    renderTopProductsChart() {
      const element = document.getElementById('topProductsChart');
      if (!element) return;
      const options = {
        chart: { type: 'donut', height: 200 },
        series: this.topProducts.map(item => item.quantity),
        labels: this.topProducts.map(item => item.name),
        legend: { show: false },
        dataLabels: { enabled: false },
        tooltip: { y: { formatter: value => number(value) + ' units' } },
        noData: { text: 'No product sales in this period' }
      };
      if (!this.charts.topProducts) {
        this.charts.topProducts = new ApexCharts(element, options);
        this.charts.topProducts.render();
      } else this.charts.topProducts.updateOptions(options);
    },

    renderCategoryChart() {
      const element = document.getElementById('customerAcquisitionChart');
      if (!element) return;
      const options = {
        chart: { type: 'bar', height: 250, toolbar: { show: false } },
        series: [{ name: 'Product sales', data: this.categories.map(item => Number(item.revenue) || 0) }],
        xaxis: { categories: this.categories.map(item => item.category) },
        yaxis: { labels: { formatter: value => money(value) } },
        plotOptions: { bar: { horizontal: true, borderRadius: 3 } },
        dataLabels: { enabled: false },
        tooltip: { y: { formatter: value => money(value) } },
        noData: { text: 'No category sales in this period' }
      };
      if (!this.charts.categories) {
        this.charts.categories = new ApexCharts(element, options);
        this.charts.categories.render();
      } else this.charts.categories.updateOptions(options);
    },

    renderSlowProductsChart() {
      const element = document.getElementById('regionSalesChart');
      if (!element) return;
      const options = {
        chart: { type: 'bar', height: 250, toolbar: { show: false } },
        series: [{ name: 'Units sold', data: this.slowProducts.map(item => Number(item.quantity) || 0) }],
        xaxis: { categories: this.slowProducts.map(item => item.name) },
        plotOptions: { bar: { horizontal: true, borderRadius: 3 } },
        dataLabels: { enabled: false },
        tooltip: { y: { formatter: value => number(value) + ' units' } },
        noData: { text: 'No product sales in this period' }
      };
      if (!this.charts.slowProducts) {
        this.charts.slowProducts = new ApexCharts(element, options);
        this.charts.slowProducts.render();
      } else this.charts.slowProducts.updateOptions(options);
    },

    exportData() {
      const rows = [['Product', 'SKU', 'Category', 'Units Sold', 'Net Sales INR']];
      this.topProducts.concat(this.slowProducts).forEach(item => {
        rows.push([item.name, item.sku || '', item.category || '', item.quantity || 0, item.revenue || 0]);
      });
      const summary = [
        ['Metric', 'Value'],
        ['Period', this.dateRange],
        ['Net sales INR', this.kpis.netSales],
        ['Orders', this.kpis.orders],
        ['Units sold', this.kpis.unitsSold],
        ['Average order value INR', this.kpis.averageOrderValue],
        ['Refunds INR', this.kpis.refunds]
      ];
      let content, type, extension;
      if (this.exportFormat === 'json') {
        content = JSON.stringify({ period: this.dateRange, summary: this.kpis, comparison: this.comparisons, trend: this.trend, categories: this.categories, bestSellingProducts: this.bestProducts, slowestSellingProducts: this.slowProducts }, null, 2);
        type = 'application/json';
        extension = 'json';
      } else {
        content = summary.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n') +
          '\n\n' + rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
        type = 'text/csv;charset=utf-8';
        extension = 'csv';
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type }));
      link.download = 'mizumi-sales-' + this.dateRange + '.' + extension;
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
