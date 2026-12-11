import Alpine from 'alpinejs';
import Swal from 'sweetalert2';
import { apiRequest } from './api.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dateTime = value => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

document.addEventListener('alpine:init', () => {
  Alpine.data('messagesComponent', () => ({
    conversations: [],
    filteredConversations: [],
    selectedContact: null,
    searchQuery: '',
    statusFilter: 'all',
    replyText: '',
    currentPage: 1,
    itemsPerPage: 20,
    totalContacts: 0,
    totalPages: 1,
    isLoading: false,
    isSending: false,
    searchTimer: null,

    async init() {
      await this.loadContacts(1);
    },

    async loadContacts(page = this.currentPage) {
      this.isLoading = true;
      try {
        const params = new URLSearchParams({ page: String(page), limit: String(this.itemsPerPage), status: this.statusFilter });
        if (this.searchQuery.trim()) params.set('search', this.searchQuery.trim());
        const result = await apiRequest('/contact?' + params.toString());
        this.conversations = result.contacts || [];
        this.filteredConversations = this.conversations;
        this.totalContacts = Number(result.totalContacts) || 0;
        this.totalPages = Math.max(1, Number(result.totalPages) || 1);
        this.currentPage = Number(result.currentPage) || page;
        if (this.selectedContact && this.conversations.some(item => String(item._id) === String(this.selectedContact._id))) {
          const refreshed = this.conversations.find(item => String(item._id) === String(this.selectedContact._id));
          this.selectedContact = { ...this.selectedContact, status: refreshed.status };
        } else if (this.conversations.length) {
          await this.selectConversation(this.conversations[0]);
        } else {
          this.selectedContact = null;
        }
      } catch (error) {
        this.showNotification(error.message || 'Unable to load the MIZUMI inbox.', 'error');
      } finally {
        this.isLoading = false;
      }
    },

    filterConversations() {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.loadContacts(1), 300);
    },

    async selectConversation(conversation) {
      try {
        const result = await apiRequest('/contact/' + encodeURIComponent(conversation._id));
        this.selectedContact = result.contact;
        this.replyText = '';
        if (this.selectedContact.status === 'new') {
          const update = await apiRequest('/contact/' + encodeURIComponent(this.selectedContact._id), {
            method: 'PATCH',
            body: JSON.stringify({ status: 'read' })
          });
          this.selectedContact = update.contact || { ...this.selectedContact, status: 'read' };
          const listItem = this.conversations.find(item => String(item._id) === String(this.selectedContact._id));
          if (listItem) listItem.status = 'read';
        }
      } catch (error) {
        this.showNotification(error.message || 'Unable to open this customer message.', 'error');
      }
    },

    async updateStatus(status) {
      if (!this.selectedContact || !['new', 'read', 'replied'].includes(status)) return;
      try {
        const result = await apiRequest('/contact/' + encodeURIComponent(this.selectedContact._id), {
          method: 'PATCH',
          body: JSON.stringify({ status })
        });
        this.selectedContact = result.contact || { ...this.selectedContact, status };
        const item = this.conversations.find(entry => String(entry._id) === String(this.selectedContact._id));
        if (item) item.status = status;
        this.showNotification(result.message || 'Message status updated.', 'success');
      } catch (error) {
        this.showNotification(error.message || 'Unable to update message status.', 'error');
      }
    },

    async sendMessage() {
      if (!this.selectedContact || this.isSending) return;
      const message = this.replyText.trim();
      if (message.length < 2 || message.length > 5000) {
        this.showNotification('Reply must contain 2–5000 characters.', 'error');
        return;
      }
      this.isSending = true;
      try {
        const result = await apiRequest('/contact/' + encodeURIComponent(this.selectedContact._id) + '/reply', {
          method: 'POST',
          body: JSON.stringify({ message })
        });
        const contactId = this.selectedContact._id;
        const customerEmail = this.selectedContact.email;
        this.selectedContact = result.contact || this.selectedContact;
        this.replyText = '';
        await this.loadContacts(this.currentPage);
        const refreshedContact = this.conversations.find(item => String(item._id) === String(contactId));
        if (refreshedContact) await this.selectConversation(refreshedContact);
        if (result.emailSent) this.showNotification('Reply emailed to ' + customerEmail + '.', 'success');
        else this.showNotification(result.message || 'Reply saved. Email delivery is not confirmed.', 'info');
      } catch (error) {
        await this.selectConversation(this.selectedContact);
        this.showNotification(error.message || 'Reply could not be sent.', 'error');
      } finally {
        this.isSending = false;
      }
    },

    async deleteConversation() {
      if (!this.selectedContact) return;
      const confirmation = await Swal.fire({
        title: 'Delete this message?',
        text: 'This permanently deletes the customer enquiry and its saved replies.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Delete message',
        confirmButtonColor: '#dc3545'
      });
      if (!confirmation.isConfirmed) return;
      try {
        await apiRequest('/contact/' + encodeURIComponent(this.selectedContact._id), { method: 'DELETE' });
        this.selectedContact = null;
        this.showNotification('Customer message deleted.', 'success');
        await this.loadContacts(this.currentPage);
      } catch (error) {
        this.showNotification(error.message || 'Unable to delete this message.', 'error');
      }
    },

    exportContacts() {
      const rows = [['Name', 'Email', 'Phone', 'Topic', 'Status', 'Submitted', 'Message']];
      this.conversations.forEach(item => rows.push([item.name, item.email, item.phone, item.topic, item.status, item.createdAt, item.message]));
      const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'mizumi-inbox-page-' + this.currentPage + '.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    },

    formatDate(value) {
      return dateTime(value);
    },

    get visiblePages() {
      const pages = [];
      for (let page = 1; page <= this.totalPages; page++) {
        if (page === 1 || page === this.totalPages || Math.abs(page - this.currentPage) <= 1) pages.push(page);
        else if (pages[pages.length - 1] !== '...') pages.push('...');
      }
      return pages;
    },

    goToPage(page) {
      if (page >= 1 && page <= this.totalPages && page !== this.currentPage) this.loadContacts(page);
    },

    showNotification(message, type = 'info') {
      Swal.fire({ title: message, icon: type === 'success' ? 'success' : type === 'error' ? 'error' : 'info', toast: true, position: 'top-end', showConfirmButton: false, timer: 3500 });
    },

    destroy() {
      clearTimeout(this.searchTimer);
    }
  }));
});
