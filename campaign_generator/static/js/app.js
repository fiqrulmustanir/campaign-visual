import { actions, state } from './runtime.js';
import { PdfAssets } from './pdf-assets.js';
import { FormController } from './controllers/form-controller.js';
import { PerformaxController } from './controllers/performax-controller.js';
import { PdfController } from './controllers/pdf-controller.js';
import { HistoryController } from './controllers/history-controller.js';
import { BrandController } from './controllers/brand-controller.js';
import { EmailController } from './controllers/email-controller.js';
import { WhatsappController } from './controllers/whatsapp-controller.js';
import { SmsLbaController } from './controllers/sms-lba-controller.js';
import { SocialController } from './controllers/social-controller.js';
import { SmsController } from './controllers/sms-controller.js';
import { MockupRenderer } from './controllers/mockup-renderer.js';
import { RoleController } from './controllers/role-controller.js';

/** Composition root; only HTML event handlers are exposed on window. */
class CampaignApplication {
  register(controller) {
    for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(controller))) {
      if (name !== 'constructor') actions[name] = controller[name].bind(controller);
    }
  }

  async start() {
    if (!document.getElementById('campaign-workspace')) return;
    const activeUsername = window.APP_CONFIG && window.APP_CONFIG.user && window.APP_CONFIG.user.username;
    if (activeUsername && !window.__kuponkuFetchWrapped) {
      const origFetch = window.fetch.bind(window);
      window.fetch = (input, init = {}) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.startsWith('/api/')) {
          const headers = new Headers(init.headers || {});
          if (!headers.has('X-Account-User')) headers.set('X-Account-User', activeUsername);
          return origFetch(input, { ...init, headers });
        }
        return origFetch(input, init);
      };
      window.__kuponkuFetchWrapped = true;
    }
    await new PdfAssets().load();
    this.register(new FormController());
    this.register(new PerformaxController());
    this.register(new PdfController());
    this.register(new HistoryController());
    this.register(new BrandController());
    this.register(new EmailController());
    this.register(new WhatsappController());
    this.register(new SmsLbaController());
    this.register(new SocialController());
    this.register(new SmsController());
    this.register(new MockupRenderer());
    this.register(new RoleController());

    Object.assign(window, actions);
    window.editingHistoryId = { sms: null, lba: null, medsos: null, wl: null, performax: null };

    document.addEventListener('input', event => {
      if (event.target && event.target.matches('textarea')) actions.autoResizeFlexibleField(event.target);
    });

    document.addEventListener('click', event => {
      const resetButton = event.target.closest('button[onclick*="reset"], button[onclick*="Reset"]');
      if (resetButton) setTimeout(() => document.querySelectorAll('textarea').forEach(actions.autoResizeFlexibleField), 0);
    });

    window.pdfBlobUrl = { sms: null, lba: null, medsos: null, wl: null, performax: null };

    window.pdfAutoSavePromise = { sms: null, lba: null, medsos: null, wl: null, performax: null };

    document.addEventListener('click', function(e) {
      ['brandName', 'performaxBrandName', 'lbaBrandName', 'medsosBrandName', 'wlBrandName'].forEach(id => {
        const input = document.getElementById(id);
        const wrap = input?.closest('.brand-search-wrap');
        const results = wrap?.querySelector('.brand-search-results');
        if (wrap && results && !wrap.contains(e.target)) {
          results.classList.remove('show');
        }
      });
    });

    document.addEventListener('keydown', function(e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA') return;
      if (!(t.classList.contains('wl-wording') || t.classList.contains('wc-promoWording'))) return;
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); actions.waFormat(t, '*'); }
      else if (k === 'i') { e.preventDefault(); actions.waFormat(t, '_'); }
    });

    actions.initUserRole();
    let initialTab = 'performax';
    try {
      const savedTab = sessionStorage.getItem('kuponku_activeTab');
      const allowedTabs = ['performax', 'kuponku-sms', 'sms-lba', 'whatsapp-lba', 'medsos', 'history', 'sales-submissions', 'add-brand'];
      if (savedTab && allowedTabs.includes(savedTab)) {
        if (!(state.userRole === 'sales' && savedTab === 'sales-submissions')) {
          initialTab = savedTab;
        }
      }
    } catch (e) {}
    actions.selectCampaignType(initialTab);

    actions.addContentSection();

    document.querySelectorAll('textarea').forEach(actions.autoResizeFlexibleField);

    new MutationObserver(mutations => {
      mutations.forEach(mutation => mutation.addedNodes.forEach(node => {
        if (!(node instanceof Element)) return;
        if (node.matches('textarea')) actions.autoResizeFlexibleField(node);
        node.querySelectorAll?.('textarea').forEach(actions.autoResizeFlexibleField);
      }));
    }).observe(document.body, { childList:true, subtree:true });

    (function restoreSavedConnections() {
      const cfg = window.APP_CONFIG || {};
      const sheetsUrl = cfg.sheetsUrl || '';
      if (sheetsUrl) {
        state.sheetsUrl = sheetsUrl;
        actions.connectGoogleSheets(true); // silent = no alerts if it fails
      }

      const historyUrl = cfg.historyUrl || '';
      state.useHistoryProxy = Boolean(cfg.useHistoryProxy);
      if (historyUrl || state.useHistoryProxy) {
        state.historyBackendUrl = historyUrl || '/api/history';
        actions.connectHistory(true); // silent
      }
    })();
  }
}

new CampaignApplication().start().catch(error => {
  console.error(error);
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert');
  notice.textContent = 'Aplikasi gagal dimuat. Muat ulang halaman. ' + error.message;
  document.body.prepend(notice);
});
