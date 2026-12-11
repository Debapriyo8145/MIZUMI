import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import { Modal } from 'bootstrap';
import { apiRequest, API_BASE_URL } from './api.js';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function imageUrl(value) {
  if (!value) return 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2264%22 height=%2264%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 rx=%228%22 fill=%22%23e5ebdf%22/%3E%3Cpath d=%22M12 44l12-14 8 9 8-11 12 16H12z%22 fill=%22%2378947b%22/%3E%3Ccircle cx=%2222%22 cy=%2220%22 r=%225%22 fill=%22%23b59a68%22/%3E%3C/svg%3E';
  if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value;
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return new URL(value.startsWith('/') ? value : '/' + value, origin).href;
}

document.addEventListener('alpine:init', () => {
  Alpine.data('productTable', () => ({
    products: [], filteredProducts: [], selectedProducts: [], categories: [],
    currentPage: 1, itemsPerPage: 10, searchQuery: '', categoryFilter: '', stockFilter: '',
    sortField: 'name', sortDirection: 'asc', isLoading: false, chartsInitialized: true,
    stats: { total: 0, inStock: 0, lowStock: 0, totalValue: 0 }, categoryStats: [],

    async init() {
      this.isLoading = true;
      try {
        const results = await Promise.all([apiRequest('/products/admin?limit=100&page=1&sort=newest&status=all'), apiRequest('/categories')]);
        this.categories = (results[1].categories || []).filter(item => item.isLeaf && item.isAvailable);
        this.populateCategoryFilters();
        await this.applyProductResults(results[0]);
      } catch (error) {
        this.showNotification(error.message || 'Unable to load MIZUMI products.', 'error');
      } finally { this.isLoading = false; }
      window.addEventListener('mizumi:products-changed', () => this.loadProducts());
    },

    populateCategoryFilters() {
      const filter = document.getElementById('mizumi-category-filter');
      if (filter) filter.innerHTML = '<option value="">All Categories</option>' + this.categories.map(item =>
        '<option value="' + escapeHtml(item.slug) + '">' + escapeHtml(item.name) + '</option>').join('');
    },

    async applyProductResults(firstPage) {
      const raw = [...(firstPage.products || [])];
      const pages = Math.max(1, Number(firstPage.totalPages) || 1);
      if (pages > 1) {
        const results = await Promise.all(Array.from({ length: pages - 1 }, (_, index) =>
          apiRequest('/products/admin?limit=100&page=' + (index + 2) + '&sort=newest&status=all')));
        results.forEach(result => raw.push(...(result.products || [])));
      }
      this.products = raw.map(product => ({
        id: String(product._id), name: product.name || '', sku: product.sku || '',
        category: product.category || '', categoryName: this.categories.find(item => item.slug === product.category)?.name || product.category || '', price: Number(product.price) || 0,
        stock: Number(product.stock) || 0, status: product.isActive === false ? 'archived' : 'published',
        created: product.createdAt ? new Date(product.createdAt).toLocaleDateString('en-IN') : '—',
        image: imageUrl(product.image), description: product.description || '', tag: product.tag || '',
        size: product.size || '', care: product.care || 'Beginner', raw: product
      }));
      this.filterProducts();
      this.calculateStats();
    },

    async loadProducts() {
      this.isLoading = true;
      try { await this.applyProductResults(await apiRequest('/products/admin?limit=100&page=1&sort=newest&status=all')); }
      catch (error) { this.showNotification(error.message || 'Unable to refresh products.', 'error'); }
      finally { this.isLoading = false; }
    },

    calculateStats() {
      this.stats.total = this.products.length;
      this.stats.inStock = this.products.filter(item => item.stock > 5).length;
      this.stats.lowStock = this.products.filter(item => item.stock > 0 && item.stock <= 5).length;
      this.stats.totalValue = this.products.reduce((sum, item) => sum + item.price * item.stock, 0);
      const counts = {};
      this.products.forEach(item => { counts[item.category] = (counts[item.category] || 0) + 1; });
      this.categoryStats = Object.entries(counts).map(([slug, count]) => ({
        name: this.categories.find(item => item.slug === slug)?.name || slug,
        count, percentage: this.products.length ? Math.round(count / this.products.length * 100) : 0,
        color: this.getCategoryColor(slug)
      }));
    },

    getCategoryColor(category) {
      const palette = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#dc2626', '#0891b2'];
      const index = Math.abs(String(category).split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % palette.length;
      return palette[index];
    },

    filterProducts() {
      this.filteredProducts = this.products.filter(product => {
        const query = this.searchQuery.toLowerCase();
        const matchesSearch = !query || product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query);
        const matchesCategory = !this.categoryFilter || product.category === this.categoryFilter;
        const matchesStock = !this.stockFilter ||
          (this.stockFilter === 'in-stock' && product.stock > 5) ||
          (this.stockFilter === 'low-stock' && product.stock > 0 && product.stock <= 5) ||
          (this.stockFilter === 'out-of-stock' && product.stock === 0);
        return matchesSearch && matchesCategory && matchesStock;
      });
      this.sortProducts(); this.currentPage = 1; this.selectedProducts = []; this.calculateStats();
    },

    sortProducts() {
      this.filteredProducts.sort((a, b) => {
        let left = a[this.sortField], right = b[this.sortField];
        if (this.sortField === 'price' || this.sortField === 'stock') { left = Number(left); right = Number(right); }
        else if (this.sortField === 'created') { left = new Date(left); right = new Date(right); }
        else { left = String(left || '').toLowerCase(); right = String(right || '').toLowerCase(); }
        if (left === right) return 0;
        return this.sortDirection === 'asc' ? (left < right ? -1 : 1) : (left > right ? -1 : 1);
      });
    },

    sortBy(field) {
      if (this.sortField === field) this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
      else { this.sortField = field; this.sortDirection = 'asc'; }
      this.filterProducts();
    },

    toggleAll(checked) { this.selectedProducts = checked ? this.paginatedProducts.map(item => item.id) : []; },

    async bulkAction(action) {
      if (!this.selectedProducts.length) return;
      if (action !== 'delete') { this.showNotification('MIZUMI does not expose bulk publish/unpublish operations.', 'info'); return; }
      const confirmation = await Swal.fire({ title: 'Remove selected products?', text: 'This removes ' + this.selectedProducts.length + ' product(s) from the active catalogue.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Remove products', confirmButtonColor: '#dc3545' });
      if (!confirmation.isConfirmed) return;
      try {
        for (const id of [...this.selectedProducts]) await apiRequest('/products/' + encodeURIComponent(id), { method: 'DELETE' });
        this.selectedProducts = []; await this.loadProducts();
        this.showNotification('Selected products removed from the active catalogue.', 'success');
      } catch (error) { await this.loadProducts(); this.showNotification(error.message || 'Some products could not be removed.', 'error'); }
    },

    editProduct(product) {
      window.dispatchEvent(new CustomEvent('mizumi:edit-product', { detail: product }));
      const modal = document.getElementById('productModal');
      if (modal) Modal.getOrCreateInstance(modal).show();
    },

    viewProduct(product) {
      Swal.fire({ title: product.name, html: '<div class="text-start"><p><strong>SKU:</strong> ' + escapeHtml(product.sku) +
        '</p><p><strong>Category:</strong> ' + escapeHtml(product.category) + '</p><p><strong>Price:</strong> ' +
        money(product.price) + '</p><p><strong>Stock:</strong> ' + product.stock + '</p><p>' +
        escapeHtml(product.description) + '</p></div>', confirmButtonText: 'Close' });
    },

    async duplicateProduct(product) {
      try {
        const raw = product.raw || {};
        await apiRequest('/products', { method: 'POST', body: JSON.stringify({
          name: product.name + ' (Copy)', category: product.category, price: product.price, stock: product.stock,
          description: product.description, tag: product.tag, size: product.size, care: product.care,
          specifications: raw.specifications || {}, shipping: raw.shipping || {}
        }) });
        await this.loadProducts(); this.showNotification('Product duplicated successfully.', 'success');
      } catch (error) { this.showNotification(error.message || 'Unable to duplicate product.', 'error'); }
    },


    async restoreProduct(product) {
      const confirmation = await Swal.fire({
        title: 'Restore this product?',
        text: product.name + ' will become visible in the active store catalogue again.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Restore product'
      });
      if (!confirmation.isConfirmed) return;
      try {
        await apiRequest('/products/' + encodeURIComponent(product.id) + '/restore', { method: 'PATCH' });
        await this.loadProducts();
        this.showNotification('Product restored to the active catalogue.', 'success');
      } catch (error) {
        this.showNotification(error.message || 'Unable to restore product.', 'error');
      }
    },

    async deleteProduct(product) {
      const confirmation = await Swal.fire({ title: 'Remove this product?', text: product.name + ' will be removed from the active catalogue.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Remove product', confirmButtonColor: '#dc3545' });
      if (!confirmation.isConfirmed) return;
      try {
        await apiRequest('/products/' + encodeURIComponent(product.id), { method: 'DELETE' });
        await this.loadProducts(); this.showNotification('Product removed from the active catalogue.', 'success');
      } catch (error) { this.showNotification(error.message || 'Unable to remove product.', 'error'); }
    },

    exportProducts() {
      const rows = [['Name', 'SKU', 'Category', 'Price INR', 'Stock', 'Status', 'Created']];
      this.filteredProducts.forEach(item => rows.push([item.name, item.sku, item.category, item.price, item.stock, item.status, item.created]));
      const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'mizumi-products.csv'; link.click(); URL.revokeObjectURL(link.href);
    },

    showNotification(message, type = 'info') {
      Swal.fire({ title: message, icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info', toast: true, position: 'top-end', showConfirmButton: false, timer: 3500 });
    },

    initCharts() {},
    updateCharts() {},
    get totalPages() { return Math.max(1, Math.ceil(this.filteredProducts.length / this.itemsPerPage)); },
    get paginatedProducts() { const start = (this.currentPage - 1) * this.itemsPerPage; return this.filteredProducts.slice(start, start + this.itemsPerPage); },
    get visiblePages() {
      const pages = [];
      for (let page = 1; page <= this.totalPages; page++) {
        if (page === 1 || page === this.totalPages || Math.abs(page - this.currentPage) <= 1) pages.push(page);
        else if (pages[pages.length - 1] !== '...') pages.push('...');
      }
      return pages;
    },
    goToPage(page) { if (page >= 1 && page <= this.totalPages) this.currentPage = page; }
  }));

  Alpine.data('productForm', () => ({
    form: { name: '', sku: 'Generated automatically', category: '', price: '', stock: '0', description: '', tag: '', size: '', care: 'Beginner' },
    editingId: '', imageFile: null, isSaving: false, errorMessage: '', categories: [],

    async init() {
      try {
        const result = await apiRequest('/categories');
        this.categories = (result.categories || []).filter(item => item.isLeaf && item.isAvailable);
        const select = document.getElementById('mizumi-product-category');
        if (select) select.innerHTML = '<option value="">Select category</option>' + this.categories.map(item =>
          '<option value="' + escapeHtml(item.slug) + '">' + escapeHtml(item.name) + '</option>').join('');
      } catch (error) { this.errorMessage = error.message || 'Unable to load product categories.'; }
      window.addEventListener('mizumi:edit-product', event => this.loadProduct(event.detail));
      document.getElementById('productModal')?.addEventListener('hidden.bs.modal', () => this.resetForm());
    },

    resetForm() {
      this.editingId = ''; this.imageFile = null; this.errorMessage = '';
      this.form = { name: '', sku: 'Generated automatically', category: '', price: '', stock: '0', description: '', tag: '', size: '', care: 'Beginner' };
    },

    loadProduct(product) {
      this.editingId = product.id; this.imageFile = null; this.errorMessage = '';
      this.form = { name: product.name || '', sku: product.sku || '', category: product.category || '',
        price: String(product.price ?? ''), stock: String(product.stock ?? 0), description: product.description || '',
        tag: product.tag || '', size: product.size || '', care: product.care || 'Beginner' };
    },

    setImage(event) { this.imageFile = event.target.files?.[0] || null; },

    async saveProduct() {
      if (this.isSaving) return;
      if (!this.form.name.trim() || !this.form.category || this.form.price === '' ||
          !Number.isFinite(Number(this.form.price)) || Number(this.form.price) < 0 ||
          !Number.isInteger(Number(this.form.stock)) || Number(this.form.stock) < 0) {
        this.errorMessage = 'Enter a product name, active category, non-negative price and whole-number stock.'; return;
      }
      this.isSaving = true; this.errorMessage = '';
      const payload = { name: this.form.name.trim(), category: this.form.category, price: Number(this.form.price),
        stock: Number(this.form.stock), description: this.form.description.trim(), tag: this.form.tag.trim(),
        size: this.form.size.trim(), care: this.form.care };
      const wasEditing = Boolean(this.editingId);
      try {
        const result = wasEditing
          ? await apiRequest('/products/' + encodeURIComponent(this.editingId), { method: 'PUT', body: JSON.stringify(payload) })
          : await apiRequest('/products', { method: 'POST', body: JSON.stringify(payload) });
        const productId = result.product?._id || this.editingId;
        let imageError = null;
        if (this.imageFile && productId) {
          try {
            const body = new FormData(); body.append('image', this.imageFile);
            await apiRequest('/products/' + encodeURIComponent(productId) + '/image', { method: 'POST', body });
          } catch (error) {
            imageError = error;
          }
        }
        window.dispatchEvent(new CustomEvent('mizumi:products-changed'));
        Modal.getOrCreateInstance(document.getElementById('productModal')).hide();
        if (imageError) {
          Swal.fire({ title: 'Product saved; image upload failed', text: imageError.message || 'Upload the image again from the product editor.', icon: 'warning' });
        } else {
          Swal.fire({ title: wasEditing ? 'Product updated' : 'Product created', text: result.message || 'Product saved successfully.', icon: 'success' });
        }
      } catch (error) { this.errorMessage = error.message || 'Unable to save product.'; }
      finally { this.isSaving = false; }
    }
  }));
});
