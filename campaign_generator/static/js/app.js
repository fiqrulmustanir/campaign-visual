import { actions } from './runtime.js';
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
import { MetaController } from './controllers/meta-controller.js';

/** Composition root; only HTML event handlers are exposed on window. */
class CampaignApplication {
  register(controller) {
    for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(controller))) {
      if (name !== 'constructor') actions[name] = controller[name].bind(controller);
    }
  }

  async start() {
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
    this.register(new MetaController());

    Object.assign(window, actions);
    window.editingHistoryId = { sms: null, meta: null, lba: null, medsos: null, wl: null, performax: null };

    document.addEventListener('input', event => {
      if (event.target && event.target.matches('textarea')) actions.autoResizeFlexibleField(event.target);
      if (event.target && event.target.id) actions.syncPerformaxSharedInformation();
    });

    document.addEventListener('change', event => {
      if (event.target && event.target.id) actions.syncPerformaxSharedInformation();
    });

    document.addEventListener('click', event => {
      const resetButton = event.target.closest('button[onclick*="reset"], button[onclick*="Reset"]');
      if (resetButton) setTimeout(() => document.querySelectorAll('textarea').forEach(actions.autoResizeFlexibleField), 0);
    });

    window.pdfBlobUrl = { sms: null, meta: null, lba: null, medsos: null, wl: null, performax: null };

    window.pdfAutoSavePromise = { sms: null, meta: null, lba: null, medsos: null, wl: null, performax: null };

    document.addEventListener('click', function(e) {
      const smsWrap = document.getElementById('brandSearchInput')?.closest('.brand-search-wrap');
      if (smsWrap && !smsWrap.contains(e.target)) {
        document.getElementById('brandSearchResults').classList.remove('show');
      }
      const metaWrap = document.getElementById('metaBrandSearchInput')?.closest('.brand-search-wrap');
      if (metaWrap && !metaWrap.contains(e.target)) {
        document.getElementById('metaBrandSearchResults').classList.remove('show');
      }
      const lbaWrap = document.getElementById('lbaBrandSearchInput')?.closest('.brand-search-wrap');
      if (lbaWrap && !lbaWrap.contains(e.target)) {
        document.getElementById('lbaBrandSearchResults').classList.remove('show');
      }
      const medsosWrap = document.getElementById('medsosBrandSearchInput')?.closest('.brand-search-wrap');
      if (medsosWrap && !medsosWrap.contains(e.target)) {
        document.getElementById('medsosBrandSearchResults').classList.remove('show');
      }
      const wlWrap = document.getElementById('wlBrandSearchInput')?.closest('.brand-search-wrap');
      if (wlWrap && !wlWrap.contains(e.target)) {
        document.getElementById('wlBrandSearchResults').classList.remove('show');
      }
    });

    document.addEventListener('keydown', function(e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const t = e.target;
      if (!t || t.tagName !== 'TEXTAREA') return;
      if (!(t.classList.contains('wl-wording') || t.classList.contains('wc-promoWording') || t.id === 'metaWaWording')) return;
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); actions.waFormat(t, '*'); }
      else if (k === 'i') { e.preventDefault(); actions.waFormat(t, '_'); }
    });

    document.getElementById('metaWaWording').addEventListener('input', function() {
      const length = this.value.length;
      const countEl = document.getElementById('metaWaCharCount');
      const warnEl = document.getElementById('metaWaCharWarning');
      countEl.textContent = length + '/950';

      if (length > 950) {
        countEl.classList.add('over');
        warnEl.style.display = 'inline';
        this.style.borderColor = '#dc2626';
      } else {
        countEl.classList.remove('over');
        warnEl.style.display = 'none';
        this.style.borderColor = '#d1d5db';
      }
    });

    actions.selectCampaignType('performax');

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
      try {
        const savedSheetsUrl = localStorage.getItem('kuponku_sheetsUrl');
        if (savedSheetsUrl) {
          document.getElementById('sheetsUrl').value = savedSheetsUrl;
          actions.connectGoogleSheets(true); // silent = no alerts if it fails
        }
      } catch (e) { /* localStorage unavailable — ignore */ }

      try {
        const savedHistoryUrl = localStorage.getItem('kuponku_historyUrl');
        if (savedHistoryUrl) {
          document.getElementById('historyUrl').value = savedHistoryUrl;
          actions.connectHistory(true); // silent
        }
      } catch (e) { /* localStorage unavailable — ignore */ }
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
