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
      const activeProducts = this.products.filter(item => item.status === 'published');
      this.stats.inStock = activeProducts.filter(item => item.stock > 5).length;
      this.stats.lowStock = activeProducts.filter(item => item.stock > 0 && item.stock <= 5).length;
      this.stats.totalValue = activeProducts.reduce((sum, item) => sum + item.price * item.stock, 0);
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
        const matchesStatus = !this.statusFilter ||
          (this.statusFilter === 'active' && product.status === 'published') ||
          (this.statusFilter === 'archived' && product.status === 'archived');
        return matchesSearch && matchesCategory && matchesStock && matchesStatus;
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
        this.showNotification('Selected products archived from the active catalogue.', 'success');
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
      const confirmation = await Swal.fire({ title: 'Archive this product?', text: product.name + ' will be hidden from the active store catalogue. You can restore it later.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Remove product', confirmButtonColor: '#dc3545' });
      if (!confirmation.isConfirmed) return;
      try {
        await apiRequest('/products/' + encodeURIComponent(product.id), { method: 'DELETE' });
        await this.loadProducts(); this.showNotification('Product archived from the active catalogue.', 'success');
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
    form: {
      name: '', sku: 'Generated automatically', category: '', subcategory: '',
      price: '', stock: '0', description: '', tag: '', size: '', care: 'Beginner',
      specifications: {},
      shipping: {
        shippingType: 'standard', packageWeightKg: '', packageLengthCm: '',
        packageWidthCm: '', packageHeightCm: '', packagingProfileId: ''
      }
    },
    editingId: '',
    imageFile: null,
    galleryFiles: [],
    existingGallery: [],
    existingImage: '',
    isSaving: false,
    errorMessage: '',
    categories: [],
    packagingProfiles: [],

    async init() {
      window.addEventListener('mizumi:edit-product', event => this.loadProduct(event.detail));
      document.getElementById('productModal')?.addEventListener('hidden.bs.modal', () => this.resetForm());
      try {
        const [categoryResult, shippingResult] = await Promise.all([
          apiRequest('/categories'),
          apiRequest('/shipping').catch(() => ({ settings: { packagingProfiles: [] } }))
        ]);
        this.categories = (categoryResult.categories || []).filter(item => item.isLeaf && item.isAvailable);
        this.packagingProfiles = Array.isArray(shippingResult.settings?.packagingProfiles)
          ? shippingResult.settings.packagingProfiles : [];
        const select = document.getElementById('mizumi-product-category');
        if (select) select.innerHTML = '<option value="">Select category</option>' + this.categories.map(item =>
          '<option value="' + escapeHtml(item.slug) + '">' + escapeHtml(item.name) + '</option>'
        ).join('');
      } catch (error) {
        this.errorMessage = error.message || 'Unable to load product categories and shipping profiles.';
      }
    },

    get selectedCategoryFields() {
      const category = this.categories.find(item => item.slug === this.form.category);
      return Array.isArray(category?.fields) ? category.fields.filter(field => field.visible !== false) : [];
    },

    get compatiblePackagingProfiles() {
      const type = this.form.shipping.shippingType;
      const allowed = type === 'live_aquatic' ? ['live_aquatic'] :
        type === 'fragile' ? ['standard', 'fragile'] :
        type === 'oversized' ? ['standard', 'oversized'] : ['standard'];
      return this.packagingProfiles.filter(profile => profile.enabled !== false && allowed.includes(profile.profileType));
    },

    get showPackageFields() {
      return !['live_aquatic', 'manual_quote', 'service'].includes(this.form.shipping.shippingType);
    },

    get shippingHint() {
      const type = this.form.shipping.shippingType;
      if (type === 'live_aquatic') return 'Live aquatic stock: do not enter product-level parcel dimensions. After packing an order, weigh the complete sealed bags and outer thermocol carton and measure the outer carton.';
      if (type === 'manual_quote') return 'This item requires a manual shipping quotation. Parcel details can be entered when the order is prepared.';
      if (type === 'service') return 'Services do not require parcel measurements.';
      return 'Enter the gross weight and external length, width and height of the complete packed parcel, including protective packaging.';
    },

    defaultShippingType(category) {
      return ['fish', 'betta', 'goldfish', 'arowana', 'discus', 'cichlids', 'tetra', 'angel', 'barbs', 'monster', 'other-fish', 'shrimp', 'snail', 'invertebrates', 'plants',
        'carpet-plants', 'midground-plants', 'background-plants', 'floating-plants', 'rhizome-plants', 'aquatic-mosses', 'stem-plants', 'tissue-culture'
      ].includes(String(category || '').toLowerCase()) ? 'live_aquatic' : 'standard';
    },

    onCategoryChange() {
      this.form.specifications = {};
      this.form.shipping.shippingType = this.defaultShippingType(this.form.category);
      this.form.shipping.packagingProfileId = '';
    },

    onShippingTypeChange() {
      if (['manual_quote', 'service'].includes(this.form.shipping.shippingType)) {
        this.form.shipping.packagingProfileId = '';
      }
    },

    resetForm() {
      this.editingId = '';
      this.imageFile = null;
      this.galleryFiles = [];
      this.existingGallery = [];
      this.existingImage = '';
      this.errorMessage = '';
      this.form = {
        name: '', sku: 'Generated automatically', category: '', subcategory: '',
        price: '', stock: '0', description: '', tag: '', size: '', care: 'Beginner',
        specifications: {},
        shipping: { shippingType: 'standard', packageWeightKg: '', packageLengthCm: '', packageWidthCm: '', packageHeightCm: '', packagingProfileId: '' }
      };
      const imageInput = document.getElementById('mizumi-product-image');
      const galleryInput = document.getElementById('mizumi-product-gallery');
      if (imageInput) imageInput.value = '';
      if (galleryInput) galleryInput.value = '';
    },

    loadProduct(product) {
      const raw = product.raw || {};
      this.editingId = product.id;
      this.imageFile = null;
      this.galleryFiles = [];
      this.existingGallery = (raw.gallery || []).map(imageUrl);
      this.existingImage = raw.image ? imageUrl(raw.image) : '';
      this.errorMessage = '';
      const shipping = raw.shipping || {};
      this.form = {
        name: product.name || '',
        sku: product.sku || '',
        category: product.category || '',
        subcategory: raw.subcategory || '',
        price: String(product.price ?? ''),
        stock: String(product.stock ?? 0),
        description: product.description || '',
        tag: product.tag || '',
        size: product.size || '',
        care: product.care || 'Beginner',
        specifications: { ...(raw.specifications || {}) },
        shipping: {
          shippingType: shipping.shippingType || this.defaultShippingType(product.category),
          packageWeightKg: shipping.packageWeightKg ?? '',
          packageLengthCm: shipping.packageLengthCm ?? '',
          packageWidthCm: shipping.packageWidthCm ?? '',
          packageHeightCm: shipping.packageHeightCm ?? '',
          packagingProfileId: shipping.packagingProfileId || ''
        }
      };
    },

    setImage(event) {
      this.imageFile = event.target.files?.[0] || null;
      if (this.imageFile && this.imageFile.size > 5 * 1024 * 1024) {
        this.imageFile = null;
        event.target.value = '';
        this.errorMessage = 'Product image must be 5 MB or smaller.';
      } else this.errorMessage = '';
    },

    setGalleryFiles(event) {
      const files = Array.from(event.target.files || []);
      if (files.length + this.existingGallery.length > 8) {
        event.target.value = '';
        this.galleryFiles = [];
        this.errorMessage = 'The product gallery can contain up to 8 images in total.';
        return;
      }
      const invalid = files.find(file => file.size > 5 * 1024 * 1024);
      if (invalid) {
        event.target.value = '';
        this.galleryFiles = [];
        this.errorMessage = 'Each gallery image must be 5 MB or smaller.';
        return;
      }
      this.galleryFiles = files;
      this.errorMessage = '';
    },

    async removeGalleryImage(index) {
      if (!this.editingId) return;
      const confirmation = await Swal.fire({
        title: 'Remove gallery image?',
        text: 'This image will be removed from the product gallery.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Remove image'
      });
      if (!confirmation.isConfirmed) return;
      try {
        const result = await apiRequest('/products/' + encodeURIComponent(this.editingId) + '/gallery/' + index, { method: 'DELETE' });
        const gallery = result.product?.gallery || [];
        this.existingGallery = gallery.map(imageUrl);
        window.dispatchEvent(new CustomEvent('mizumi:products-changed'));
      } catch (error) {
        this.errorMessage = error.message || 'Unable to remove gallery image.';
      }
    },

    async saveProduct() {
      if (this.isSaving) return;
      if (!this.form.name.trim() || !this.form.category || this.form.price === '' ||
          !Number.isFinite(Number(this.form.price)) || Number(this.form.price) < 0 ||
          !Number.isInteger(Number(this.form.stock)) || Number(this.form.stock) < 0) {
        this.errorMessage = 'Enter a product name, active category, non-negative price and whole-number stock.';
        return;
      }
      const shippingType = this.form.shipping.shippingType;
      const packageKeys = ['packageWeightKg', 'packageLengthCm', 'packageWidthCm', 'packageHeightCm'];
      const packageValues = packageKeys.map(key => String(this.form.shipping[key] ?? '').trim());
      const hasPackageValues = packageValues.some(value => value !== '');
      if (this.showPackageFields && hasPackageValues && packageValues.some(value => value === '')) {
        this.errorMessage = 'Enter packed weight, length, width and height, or leave all four blank.';
        return;
      }
      if (this.showPackageFields && hasPackageValues && packageValues.some(value => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
        this.errorMessage = 'Packed weight and dimensions must all be greater than zero.';
        return;
      }

      this.isSaving = true;
      this.errorMessage = '';
      const shipping = {
        shippingType,
        packageWeightKg: this.showPackageFields && hasPackageValues ? Number(packageValues[0]) : null,
        packageLengthCm: this.showPackageFields && hasPackageValues ? Number(packageValues[1]) : null,
        packageWidthCm: this.showPackageFields && hasPackageValues ? Number(packageValues[2]) : null,
        packageHeightCm: this.showPackageFields && hasPackageValues ? Number(packageValues[3]) : null,
        packagingProfileId: ['manual_quote', 'service'].includes(shippingType) ? '' : (this.form.shipping.packagingProfileId || '')
      };
      const payload = {
        name: this.form.name.trim(),
        category: this.form.category,
        subcategory: this.form.subcategory.trim(),
        price: Number(this.form.price),
        stock: Number(this.form.stock),
        description: this.form.description.trim(),
        tag: this.form.tag.trim(),
        size: this.form.size.trim(),
        care: this.form.care,
        specifications: this.form.specifications || {},
        shipping
      };
      const wasEditing = Boolean(this.editingId);
      try {
        const result = wasEditing
          ? await apiRequest('/products/' + encodeURIComponent(this.editingId), { method: 'PUT', body: JSON.stringify(payload) })
          : await apiRequest('/products', { method: 'POST', body: JSON.stringify(payload) });
        const productId = result.product?._id || this.editingId;
        if (!productId) throw new Error('Product was saved, but its ID was not returned.');
        const uploadErrors = [];
        if (this.imageFile) {
          try {
            const body = new FormData();
            body.append('image', this.imageFile);
            await apiRequest('/products/' + encodeURIComponent(productId) + '/image', { method: 'POST', body });
          } catch (error) { uploadErrors.push('Primary image: ' + error.message); }
        }
        if (this.galleryFiles.length) {
          try {
            const body = new FormData();
            this.galleryFiles.forEach(file => body.append('images', file));
            await apiRequest('/products/' + encodeURIComponent(productId) + '/gallery', { method: 'POST', body });
          } catch (error) { uploadErrors.push('Gallery: ' + error.message); }
        }
        window.dispatchEvent(new CustomEvent('mizumi:products-changed'));
        Modal.getOrCreateInstance(document.getElementById('productModal')).hide();
        if (uploadErrors.length) {
          Swal.fire({ title: 'Product saved; photo upload incomplete', text: uploadErrors.join(' · '), icon: 'warning' });
        } else {
          Swal.fire({ title: wasEditing ? 'Product updated' : 'Product created', text: result.message || 'Product saved successfully.', icon: 'success' });
        }
      } catch (error) {
        this.errorMessage = error.message || 'Unable to save product.';
      } finally {
        this.isSaving = false;
      }
    }
  }));
});
