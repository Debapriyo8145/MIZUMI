import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import { apiRequest } from './api.js';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

document.addEventListener('alpine:init', () => {
  Alpine.data('settingsComponent', () => ({
    isLoading: false,
    isSaving: false,
    errorMessage: '',
    form: {
      storeName: '',
      tagline: '',
      email: '',
      phone: '',
      whatsapp: '',
      addressLine: '',
      city: '',
      district: '',
      state: '',
      postalCode: '',
      country: '',
      minimumPurchaseAmount: 0,
      businessHours: {},
      socialLinks: {},
      checkout: { cashOnDeliveryEnabled: false }
    },

    async init() {
      await this.loadSettings();
    },

    async loadSettings() {
      this.isLoading = true;
      this.errorMessage = '';
      try {
        const result = await apiRequest('/settings');
        const settings = result.settings || {};
        this.form = {
          storeName: settings.storeName || '',
          tagline: settings.tagline || '',
          email: settings.email || '',
          phone: settings.phone || '',
          whatsapp: settings.whatsapp || '',
          addressLine: settings.addressLine || '',
          city: settings.city || '',
          district: settings.district || '',
          state: settings.state || '',
          postalCode: settings.postalCode || '',
          country: settings.country || '',
          minimumPurchaseAmount: Number(settings.minimumPurchaseAmount) || 0,
          businessHours: Object.fromEntries(DAYS.map(day => [day, settings.businessHours?.[day] || ''])),
          socialLinks: {
            instagram: settings.socialLinks?.instagram || '',
            facebook: settings.socialLinks?.facebook || '',
            youtube: settings.socialLinks?.youtube || '',
            whatsapp: settings.socialLinks?.whatsapp || ''
          },
          checkout: { cashOnDeliveryEnabled: settings.checkout?.cashOnDeliveryEnabled === true }
        };
      } catch (error) {
        this.errorMessage = error.message || 'Unable to load store settings.';
        this.showNotification(this.errorMessage, 'error');
      } finally {
        this.isLoading = false;
      }
    },

    async saveSettings() {
      if (this.isSaving) return;
      const amount = Number(this.form.minimumPurchaseAmount);
      if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100) {
        this.errorMessage = 'Minimum purchase amount must be zero or a valid amount with up to two decimal places.';
        return;
      }
      this.isSaving = true;
      this.errorMessage = '';
      const payload = {
        storeName: this.form.storeName,
        tagline: this.form.tagline,
        email: this.form.email,
        phone: this.form.phone,
        whatsapp: this.form.whatsapp,
        addressLine: this.form.addressLine,
        city: this.form.city,
        district: this.form.district,
        state: this.form.state,
        postalCode: this.form.postalCode,
        country: this.form.country,
        minimumPurchaseAmount: amount,
        businessHours: Object.fromEntries(DAYS.map(day => [day, String(this.form.businessHours[day] || '')])),
        socialLinks: {
          instagram: this.form.socialLinks.instagram || '',
          facebook: this.form.socialLinks.facebook || '',
          youtube: this.form.socialLinks.youtube || '',
          whatsapp: this.form.socialLinks.whatsapp || ''
        },
        checkout: { cashOnDeliveryEnabled: Boolean(this.form.checkout.cashOnDeliveryEnabled) }
      };
      try {
        const result = await apiRequest('/settings', { method: 'PUT', body: JSON.stringify(payload) });
        this.showNotification(result.message || 'Store settings saved successfully.', 'success');
        await this.loadSettings();
      } catch (error) {
        this.errorMessage = error.message || 'Unable to save store settings.';
        this.showNotification(this.errorMessage, 'error');
      } finally {
        this.isSaving = false;
      }
    },

    exportSettings() {
      const blob = new Blob([JSON.stringify(this.form, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'mizumi-store-settings.json';
      link.click();
      URL.revokeObjectURL(link.href);
    },

    showNotification(message, type = 'info') {
      Swal.fire({ title: message, icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info', toast: true, position: 'top-end', showConfirmButton: false, timer: 3500 });
    }
  }));
});
