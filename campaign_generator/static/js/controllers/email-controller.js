import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class EmailController {
  setSendEmailButtonEnabled(kind, enabled) {
    const btn = document.getElementById('sendEmailBtn-' + kind);
    if (!btn) return;
    btn.disabled = !enabled;
    btn.textContent = enabled ? 'Kirim email' : 'Menyiapkan PDF…';
  }

  getCampaignDataByKind(kind) {
    if (kind === 'meta') return window.metaCampaignData;
    if (kind === 'lba') return window.lbaCampaignData;
    if (kind === 'medsos') return window.medsosCampaignData;
    if (kind === 'wl') return window.wlCampaignData;
    if (kind === 'performax') return window.performaxCampaignData;
    return window.campaignData;
  }

  getPreviewElementId(kind) {
    if (kind === 'meta') return 'metaPreview';
    if (kind === 'lba') return 'lbaPreview';
    if (kind === 'medsos') return 'medsosPreview';
    if (kind === 'wl') return 'wlPreview';
    if (kind === 'performax') return 'performaxPreview';
    return 'preview';
  }

  async sendEmailWithPdf(kind) {
    const campaignData = actions.getCampaignDataByKind(kind);

    if (!campaignData) {
      alert('Generate the campaign first.');
      return;
    }
    if (!state.historyBackendUrl) {
      alert('To send the PDF by email, first connect to Campaign History (paste the Apps Script Web App URL). This uploads the PDF to Drive so it can be shared via link.');
      return;
    }

    // If a Generate-triggered auto-save is still in flight, wait for that SAME
    // generation to finish instead of starting a second, duplicate one from scratch.
    if (window.pdfAutoSavePromise && window.pdfAutoSavePromise[kind]) {
      actions.showToast('⏳ Finishing PDF from Generate — please wait...');
      try { await window.pdfAutoSavePromise[kind]; } catch (e) { /* ignore, fall through below */ }
    }

    // If the PDF was already auto-saved (right after Generate), reuse that Drive link
    // instead of uploading a duplicate copy.
    const cached = state.lastPdfLink[kind];
    if (cached && cached.link) {
      actions.openOutlookComposeForCampaign(campaignData, cached.link);
      return;
    }

    actions.setSendEmailButtonEnabled(kind, false);
    const previewElementId = actions.getPreviewElementId(kind);
    // Generate the PDF, upload it to Drive, then open Outlook compose — no local download needed.
    actions.exportPreviewToPDF(previewElementId, campaignData, 0, 'email')
      .catch(() => { /* errors are already alerted inside exportPreviewToPDF */ })
      .finally(() => actions.setSendEmailButtonEnabled(kind, true));
  }

  showToast(message, isError) {
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.cssText = `position:fixed; bottom:20px; right:20px; background:${isError ? '#dc2626' : '#1a1a1a'}; color:#fff; padding:10px 16px; border-radius:8px; font-size:13px; font-family:'Outfit',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; z-index:100000; box-shadow:0 4px 14px rgba(0,0,0,0.25); opacity:0; transition:opacity 0.25s ease; max-width:280px;`;
    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.opacity = '1'; });
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => { if (toast.parentNode) document.body.removeChild(toast); }, 300);
    }, 2600);
  }

  async openOutlookComposeForCampaign(campaignData, pdfLink) {
    try {
      const draft = await campaignApi.createEmailDraft(campaignData, pdfLink, state.emailCCMap);
      window.location.href = draft.mailto;
    } catch (error) {
      actions.showToast('Draft email gagal dibuat: ' + error.message, true);
    }
  }
}
