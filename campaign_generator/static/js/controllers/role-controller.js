import { actions, state } from '../runtime.js';

const SALES_BUTTON_LABELS = {
  'generatePerformaxCampaign()': 'Simpan & Kirim Brief',
  'generateCampaign()': 'Simpan & Kirim Brief',
  'generateCampaignLba()': 'Simpan & Kirim Brief',
  'generateCampaignMedsos()': 'Simpan & Kirim Brief',
  'generateCampaignWl()': 'Simpan & Kirim Brief',
};

export class RoleController {
  initUserRole() {
    const cfg = window.APP_CONFIG || {};
    if (cfg.authLocked && cfg.user && cfg.user.role) {
      this.setUserRole(cfg.user.role, false);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const paramRole = params.get('role');
    let savedRole = null;
    try {
      savedRole = localStorage.getItem('kuponku_userRole');
    } catch (e) { /* ignore */ }
    const initial = (paramRole === 'sales' || paramRole === 'admin')
      ? paramRole
      : (savedRole === 'sales' || savedRole === 'admin') ? savedRole : 'admin';
    this.setUserRole(initial, false);
  }

  setUserRole(role, persist = true) {
    const cfg = window.APP_CONFIG || {};
    const effectiveRole = (cfg.authLocked && cfg.user && cfg.user.role) ? cfg.user.role : role;
    const normalized = effectiveRole === 'sales' ? 'sales' : 'admin';
    state.userRole = normalized;

    document.body.classList.toggle('role-sales', normalized === 'sales');
    document.body.classList.toggle('role-admin', normalized === 'admin');

    document.querySelectorAll('.role-btn').forEach(btn => {
      const isActive = btn.dataset.role === normalized;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    const badge = document.getElementById('workspace-role-badge');
    if (badge) {
      badge.textContent = normalized === 'sales'
        ? 'Mode Sales · Form Brief'
        : 'Mode Admin · Campaign Visual';
    }

    // Update primary submit button labels per role while preserving original Admin labels.
    Object.entries(SALES_BUTTON_LABELS).forEach(([onclickAttr, salesLabel]) => {
      document.querySelectorAll(`button[onclick="${onclickAttr}"]`).forEach(btn => {
        if (!btn.dataset.adminLabel) btn.dataset.adminLabel = btn.textContent;
        btn.textContent = normalized === 'sales' ? salesLabel : btn.dataset.adminLabel;
      });
    });

    const historyBtn = document.getElementById('btn-history');
    if (historyBtn && historyBtn.lastElementChild) {
      historyBtn.lastElementChild.textContent = normalized === 'sales' ? 'Riwayat Submit' : 'Riwayat campaign';
      if (historyBtn.classList.contains('active')) {
        const title = document.getElementById('workspace-title');
        if (title) title.textContent = historyBtn.lastElementChild.textContent;
      }
    }

    if (normalized === 'admin') {
      this.closeSalesBriefResult();
    }

    actions.syncPerformaxRoleUi?.(normalized);
    actions.syncSmsRoleUi?.(normalized);
    actions.syncWlRoleUi?.(normalized);
    actions.syncLbaRoleUi?.(normalized);
    actions.syncAllSalesDateHints?.(normalized);

    if (persist) {
      try { localStorage.setItem('kuponku_userRole', normalized); } catch (e) { /* ignore */ }
    }
  }

  onSalesBriefReady(kind, campaign) {
    const dataVarMap = {
      sms: 'campaignData',
      lba: 'lbaCampaignData',
      medsos: 'medsosCampaignData',
      wl: 'wlCampaignData',
      performax: 'performaxCampaignData',
    };
    const varName = dataVarMap[kind];
    if (varName) window[varName] = campaign;

    state.lastSalesBrief = { kind, campaign };

    const resultEl = document.getElementById('salesBriefResult');
    if (!resultEl) return;

    document.getElementById('salesResultBrand').textContent = campaign.brand_name || '-';
    document.getElementById('salesResultType').textContent = campaign.campaign_type || '-';
    document.getElementById('salesResultMid').textContent = campaign.mid || '-';
    document.getElementById('salesResultPeriod').textContent = campaign.campaign_period || '-';

    resultEl.style.display = 'block';
    resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    if (state.historyBackendUrl && typeof actions.saveCampaignToHistory === 'function') {
      actions.saveCampaignToHistory(campaign, '', '').then(res => {
        if (res && res.success) {
          actions.showToast('Brief tersimpan ke Riwayat & siap diteruskan ke Admin.');
        } else {
          actions.showToast('Brief siap diteruskan ke Admin.');
        }
      });
    } else {
      actions.showToast('Brief campaign siap diteruskan ke Admin.');
    }
  }

  closeSalesBriefResult() {
    const resultEl = document.getElementById('salesBriefResult');
    if (resultEl) resultEl.style.display = 'none';
  }

  formatSalesBriefText(campaign) {
    if (!campaign) return '';
    const lines = [
      `*BRIEF CAMPAIGN - ${campaign.campaign_type || 'Kuponku'}*`,
      `Brand: ${campaign.brand_name || '-'}`,
      ...(campaign.pt_name ? [`Nama PT: ${campaign.pt_name}`] : []),
      `MID: ${campaign.mid || '-'}`,
    ];
    if (campaign.brand_masking) lines.push(`Brand Masking: ${campaign.brand_masking}`);
    if (campaign.invoice_number) lines.push(`Invoice: ${campaign.invoice_number}`);
    if (campaign.payment_method) lines.push(`Metode Pembayaran: ${campaign.payment_method}`);
    if (campaign.campaign_period) lines.push(`Periode: ${campaign.campaign_period}`);
    if (campaign.price) lines.push(`Harga: ${campaign.price}`);
    if (campaign.price_impression) lines.push(`Harga Impression: ${campaign.price_impression}`);
    if (campaign.scheme) lines.push(`Skema: ${campaign.scheme}`);
    if (campaign.selected_channels?.length) {
      lines.push(`Channel: ${campaign.selected_channels.join(', ')}`);
    }
    if (campaign.sms?.broadcast_time) {
      lines.push(`Jam Tayang SMS: ${campaign.sms.broadcast_time}`);
    }
    if (campaign.goal_campaign) lines.push(`Goal: ${campaign.goal_campaign}`);
    if (campaign.placement) lines.push(`Placement: ${campaign.placement}`);
    if (campaign.campaign_contents?.length) {
      lines.push(`Jumlah Konten/Lokasi: ${campaign.campaign_contents.length}`);
    }
    return lines.join('\n');
  }

  async salesDownloadJson() {
    const brief = state.lastSalesBrief;
    if (!brief || !brief.campaign) return;
    const campaign = brief.campaign;
    try {
      const response = await fetch('/api/campaigns/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(campaign),
      });
      if (!response.ok) throw new Error('Gagal ekspor JSON');
      const blob = await response.blob();
      const slug = (campaign.brand_name || 'campaign').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campaign';
      const typeSlug = (campaign.campaign_type || 'brief').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${typeSlug}-${slug}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      actions.showToast('File JSON brief berhasil diunduh.');
    } catch (err) {
      alert(err.message || 'Gagal mengunduh JSON.');
    }
  }

  async salesCopyBrief() {
    const brief = state.lastSalesBrief;
    if (!brief || !brief.campaign) return;
    const text = this.formatSalesBriefText(brief.campaign);
    try {
      await navigator.clipboard.writeText(text);
      actions.showToast('Ringkasan brief disalin ke clipboard.');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      actions.showToast('Ringkasan brief disalin.');
    }
  }

  salesShareWhatsapp() {
    const brief = state.lastSalesBrief;
    if (!brief || !brief.campaign) return;
    const text = encodeURIComponent(this.formatSalesBriefText(brief.campaign));
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener');
  }

  triggerImportJson() {
    const input = document.getElementById('adminImportJsonInput');
    if (input) {
      input.value = '';
      input.click();
    }
  }

  handleImportJsonFile(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const campaign = JSON.parse(String(reader.result || '{}'));
        if (!campaign || !campaign.campaign_type || !campaign.brand_name) {
          throw new Error('Format JSON campaign tidak valid.');
        }
        actions.loadCampaignIntoForm(campaign);
        actions.showToast(`Brief "${campaign.brand_name}" dimuat ke form Admin.`);
      } catch (err) {
        alert(err.message || 'Gagal membaca file JSON.');
      }
    };
    reader.readAsText(file);
  }
}

