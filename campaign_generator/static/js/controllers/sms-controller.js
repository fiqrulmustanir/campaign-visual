import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class SmsController {
  getSmsBroadcastTime() {
    const st = document.getElementById('smsBroadcastStart').value;
    const en = document.getElementById('smsBroadcastEnd').value;
    if (!st && !en) return '';
    if (st && en) return st + ' - ' + en + ' WIB';
    return (st || en) + ' WIB';
  }

  setSmsBroadcastTime(val) {
    const stEl = document.getElementById('smsBroadcastStart');
    const enEl = document.getElementById('smsBroadcastEnd');
    const pad = t => { const m = String(t).match(/^(\d{1,2})[:.](\d{2})$/); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
    const times = (String(val || '').match(/\d{1,2}[:.]\d{2}/g) || []).map(pad).filter(Boolean);
    stEl.value = times[0] || state.SMS_BROADCAST_DEFAULT_START;
    enEl.value = times[1] || state.SMS_BROADCAST_DEFAULT_END;
  }

  createContentSectionHTML(id, data) {
    data = data || {};
    const rawKeyVisual = String(data.urlKeyVisual || '').trim();
    const isDataUrl = /^data:image\//i.test(rawKeyVisual);
    const wordingLimit = state.userRole === 'sales' ? 130 : 160;
    return `
      <div class="content-section" id="content-section-${id}" data-section-id="${id}">
        <div class="content-section-header">
          <span class="content-section-title">CO${data.label ? ' — ' + actions.escapeHtml(data.label) : ''}</span>
          <div class="content-section-actions">
            <button class="icon-btn" onclick="duplicateContentSection(${id})" title="Duplicate this section">⧉ Duplicate</button>
            <button class="icon-btn danger" onclick="removeContentSection(${id})" title="Remove this section">🗑 Remove</button>
          </div>
        </div>

        <div class="field">
          <label>Key Visual</label>
          <input type="url" class="cc-urlKeyVisual" placeholder="https://example.com/image.jpg" value="${isDataUrl ? '' : actions.escapeAttr(rawKeyVisual)}" oninput="onSmsKeyVisualUrlInput(this)">
          <input type="hidden" class="cc-keyVisualDataUrl" value="${isDataUrl ? actions.escapeAttr(rawKeyVisual) : ''}">
          <div style="display:flex; align-items:center; gap:8px; margin-top:6px; flex-wrap:wrap;">
            <input type="file" class="cc-keyVisualFile" accept="image/*" style="display:none;" onchange="handleSmsKeyVisualFile(this)">
            <button type="button" class="icon-btn cc-uploadKeyVisualBtn" onclick="triggerSmsKeyVisualUpload(this)">📷 Upload Gambar</button>
            <span class="field-hint" style="margin:0;">atau tempel URL gambar di atas</span>
          </div>
          <div class="cc-keyVisualUploadPreview" style="display:${isDataUrl ? 'flex' : 'none'}; align-items:center; gap:10px; margin-top:8px; padding:8px; border:1px solid #dde3ea; border-radius:6px; background:#f8fafc;">
            <img class="cc-keyVisualThumb" src="${isDataUrl ? actions.escapeAttr(rawKeyVisual) : ''}" alt="Preview Key Visual" style="width:48px; height:48px; object-fit:cover; border-radius:4px; border:1px solid #cbd5e1;">
            <span class="cc-keyVisualFileName" style="flex:1; font-size:12px; color:#334155; word-break:break-word;">${isDataUrl ? 'Gambar terunggah' : ''}</span>
            <button type="button" class="icon-btn danger" onclick="clearSmsKeyVisualUpload(this)">Hapus</button>
          </div>
        </div>

        <div class="field">
          <div class="field-header">
            <label>Wording SMS <span class="required">*</span></label>
            <span style="display:flex; align-items:center; gap:6px;">
              <span class="char-count cc-charCountDisplay">0/${wordingLimit}</span>
              <span class="char-warning cc-charWarning">Melebihi batas</span>
            </span>
          </div>
          <textarea class="cc-wordingSms" style="height:80px;" placeholder="Type your SMS message...">${actions.escapeHtml(data.wordingSms)}</textarea>
        </div>

        <div class="field">
          <label>Syarat &amp; Ketentuan <span class="required admin-only-inline">*</span></label>
          <div style="display:flex; gap:6px; margin-bottom:6px;">
            <button type="button" class="icon-btn" onclick="applyListFormat(this, 'bullet')" title="Bullet list">• Bullet</button>
            <button type="button" class="icon-btn" onclick="applyListFormat(this, 'number')" title="Numbered list">1. Number</button>
          </div>
          <textarea class="cc-syaratKetentuan" style="height:100px;" placeholder="List terms and conditions...">${actions.escapeHtml(data.syaratKetentuan)}</textarea>
        </div>

        <div class="field">
          <label>Highlight Text</label>
          <input type="text" class="cc-highlightText" placeholder="e.g. FREE 1 JAM" value="${actions.escapeAttr(data.highlightText)}">
        </div>

        <div class="field">
          <label>Outlet <span class="required">*</span></label>
          <select class="preset-select cc-outlet-preset" style="display:${data.outlet ? 'none' : ''};" onchange="onOutletPresetChange(this)">
            <option value="">Pilih cepat...</option>
            <option value="All Store">All Store</option>
            <option value="__manual__">Isi Manual</option>
          </select>
          <div class="manual-wrap" style="display:${data.outlet ? '' : 'none'};">
            <div style="display:flex; gap:6px; margin-bottom:6px;">
              <button type="button" class="icon-btn" onclick="applyListFormat(this, 'bullet')" title="Bullet list">• Bullet</button>
              <button type="button" class="icon-btn" onclick="applyListFormat(this, 'number')" title="Numbered list">1. Number</button>
            </div>
            <textarea class="cc-outlet" style="height:80px;" placeholder="Outlet pertama&#10;Outlet kedua" onkeydown="handleListContinueKeydown(this, event)">${actions.escapeHtml(data.outlet)}</textarea>
            <div class="field-hint">Satu outlet per baris. Klik Bullet / Number untuk membuat list (opsional).</div>
            <a href="javascript:void(0)" class="preset-back-link" onclick="revertToPresetSelect(this)">↩ Pilih dari daftar</a>
          </div>
        </div>

        <div class="field">
          <label class="checkbox-label">
            <input type="checkbox" class="cc-floatingWaEnabled" onchange="toggleFloatingWaFields(this)" ${data.floatingWaEnabled ? 'checked' : ''}>
            Floating WhatsApp
          </label>
        </div>
        <div class="cc-floatingWaFields" style="display:${data.floatingWaEnabled ? 'block' : 'none'};">
          <div class="field-row">
            <div class="field">
              <label>Nomor WhatsApp</label>
              <input type="text" class="cc-floatingWaNumber" placeholder="e.g. 6281234567890" value="${actions.escapeAttr(data.floatingWaNumber)}">
            </div>
            <div class="field">
              <label>Pretext</label>
              <input type="text" class="cc-floatingWaPretext" placeholder="e.g. Halo, saya mau tanya soal promo ini" value="${actions.escapeAttr(data.floatingWaPretext)}">
            </div>
          </div>
        </div>
      </div>
    `;
  }

  addContentSection(data) {
    state.contentSectionCount += 1;
    const id = state.contentSectionCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createContentSectionHTML(id, data);
    document.getElementById('campaignContentList').appendChild(wrapper.firstElementChild);
    actions.attachContentSectionListeners(id);
    if (data && data.wordingSms) actions.updateCharCount(document.querySelector(`#content-section-${id} .cc-wordingSms`));
    if (data && data.syaratKetentuan) actions.updateTermsCount(document.querySelector(`#content-section-${id} .cc-syaratKetentuan`));
  }

  attachContentSectionListeners(id) {
    const section = document.getElementById('content-section-' + id);
    const wording = section.querySelector('.cc-wordingSms');
    wording.addEventListener('keyup', () => actions.updateCharCount(wording));
    wording.addEventListener('input', () => actions.updateCharCount(wording));
  }

  getSmsSectionKeyVisual(section) {
    const uploaded = section.querySelector('.cc-keyVisualDataUrl')?.value?.trim() || '';
    if (uploaded) return uploaded;
    return section.querySelector('.cc-urlKeyVisual')?.value?.trim() || '';
  }

  triggerSmsKeyVisualUpload(btn) {
    const section = btn.closest('.content-section');
    const fileInput = section ? section.querySelector('.cc-keyVisualFile') : null;
    if (fileInput) {
      fileInput.value = '';
      fileInput.click();
    }
  }

  onSmsKeyVisualUrlInput(input) {
    const section = input.closest('.content-section');
    if (!section) return;
    if (input.value.trim()) {
      const hidden = section.querySelector('.cc-keyVisualDataUrl');
      const preview = section.querySelector('.cc-keyVisualUploadPreview');
      const fileInput = section.querySelector('.cc-keyVisualFile');
      if (hidden) hidden.value = '';
      if (fileInput) fileInput.value = '';
      if (preview) preview.style.display = 'none';
    }
  }

  clearSmsKeyVisualUpload(btn) {
    const section = btn.closest('.content-section');
    if (!section) return;
    const hidden = section.querySelector('.cc-keyVisualDataUrl');
    const preview = section.querySelector('.cc-keyVisualUploadPreview');
    const thumb = section.querySelector('.cc-keyVisualThumb');
    const nameEl = section.querySelector('.cc-keyVisualFileName');
    const fileInput = section.querySelector('.cc-keyVisualFile');
    if (hidden) hidden.value = '';
    if (fileInput) fileInput.value = '';
    if (thumb) thumb.src = '';
    if (nameEl) nameEl.textContent = '';
    if (preview) preview.style.display = 'none';
  }

  async handleSmsKeyVisualFile(fileInput) {
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      alert('Pilih file gambar (JPG, PNG, WEBP, dll).');
      fileInput.value = '';
      return;
    }
    const section = fileInput.closest('.content-section');
    if (!section) return;
    try {
      const dataUrl = await actions.readImageFileAsCompactDataUrl(file);
      const urlInput = section.querySelector('.cc-urlKeyVisual');
      const hidden = section.querySelector('.cc-keyVisualDataUrl');
      const preview = section.querySelector('.cc-keyVisualUploadPreview');
      const thumb = section.querySelector('.cc-keyVisualThumb');
      const nameEl = section.querySelector('.cc-keyVisualFileName');
      if (urlInput) urlInput.value = '';
      if (hidden) hidden.value = dataUrl;
      if (thumb) thumb.src = dataUrl;
      if (nameEl) nameEl.textContent = file.name || 'Gambar terunggah';
      if (preview) preview.style.display = 'flex';
    } catch (err) {
      alert(err.message || 'Gagal memproses gambar.');
    }
  }

  syncSmsRoleUi() {
    document.querySelectorAll('#campaignContentList .cc-wordingSms').forEach(ta => {
      actions.updateCharCount(ta);
    });
  }

  updateCharCount(textarea) {
    const section = textarea.closest('.content-section');
    const limit = state.userRole === 'sales' ? 130 : 160;
    const length = textarea.value.length;
    const countEl = section.querySelector('.cc-charCountDisplay');
    const warnEl = section.querySelector('.cc-charWarning');
    countEl.textContent = `${length}/${limit}`;

    if (length > limit) {
      countEl.classList.add('over');
      warnEl.style.display = 'inline';
      textarea.style.borderColor = '#dc2626';
    } else {
      countEl.classList.remove('over');
      warnEl.style.display = 'none';
      textarea.style.borderColor = '#d1d5db';
    }
  }

  updateTermsCount(textarea) {
    // kept for symmetry; terms char count not displayed per-field anymore but function safe to call
  }

  duplicateContentSection(id) {
    const section = document.getElementById('content-section-' + id);
    const data = {
      urlKeyVisual: actions.getSmsSectionKeyVisual(section),
      wordingSms: section.querySelector('.cc-wordingSms').value,
      syaratKetentuan: section.querySelector('.cc-syaratKetentuan').value,
      highlightText: section.querySelector('.cc-highlightText').value,
      outlet: section.querySelector('.cc-outlet').value
    };
    actions.addContentSection(data);
  }

  removeContentSection(id) {
    const list = document.getElementById('campaignContentList');
    if (list.children.length <= 1) {
      alert('At least one CO section is required.');
      return;
    }
    const section = document.getElementById('content-section-' + id);
    if (section) section.remove();
  }

  selectSmsServiceType(serviceType) {
    state.smsServiceType = serviceType || '';
    const lpBtn = document.getElementById('smsServiceLandingPage');
    const oauthBtn = document.getElementById('smsServiceOAuth');
    if (lpBtn) lpBtn.classList.toggle('active', state.smsServiceType === 'Landing Page');
    if (oauthBtn) oauthBtn.classList.toggle('active', state.smsServiceType === 'SMS OAuth');
  }

  generateCampaign() {
    const isSales = state.userRole === 'sales';
    const brandName = document.getElementById('brandName').value.trim();
    const mid = document.getElementById('mid').value.trim();
    const brandMasking = document.getElementById('brandMasking').value.trim();

    if (!brandName || !mid || !brandMasking) {
      alert('Please fill all required Basic Information fields (marked with *)');
      return;
    }

    const serviceType = state.smsServiceType || '';
    if (!serviceType) {
      alert('Harap pilih salah satu tipe campaign: Landing Page atau SMS OAuth.');
      return;
    }

    const price = document.getElementById('price').value.trim();
    if (!price) {
      alert('Harga wajib diisi.');
      return;
    }

    if (isSales) {
      const brandCheck = actions.validateSalesSpreadsheetBrand('sms');
      if (!brandCheck.valid) {
        alert(brandCheck.message);
        return;
      }
      const dateCheck = actions.validateSalesDateRange('startDate', 'endDate', { showIncomplete: true });
      if (!dateCheck.valid) {
        actions.updateSalesDateRangeFeedback('startDate', 'endDate', 'smsDateHint', { showIncomplete: true });
        alert(dateCheck.message);
        return;
      }
    }

    const contentSections = [];
    const sectionEls = document.querySelectorAll('#campaignContentList .content-section');
    for (const section of sectionEls) {
      const wordingSms = section.querySelector('.cc-wordingSms').value;
      const syaratKetentuan = section.querySelector('.cc-syaratKetentuan').value;
      const outlet = section.querySelector('.cc-outlet').value;
      if (!wordingSms.trim() || (!isSales && !syaratKetentuan.trim()) || !outlet.trim()) {
        alert(isSales
          ? 'Please fill all required fields in each CO section (Wording SMS, Outlet).'
          : 'Please fill all required fields in each CO section (Wording SMS, Syarat & Ketentuan, Outlet).');
        return;
      }
      if (isSales && wordingSms.length > 130) {
        alert('Wording SMS maksimal 130 karakter untuk mode Sales.');
        return;
      }
    }

    sectionEls.forEach(section => {
      contentSections.push({
        url_key_visual: actions.getSmsSectionKeyVisual(section),
        wording_sms: section.querySelector('.cc-wordingSms').value,
        wording_sms_length: section.querySelector('.cc-wordingSms').value.length,
        syarat_ketentuan: section.querySelector('.cc-syaratKetentuan').value,
        highlight_text: section.querySelector('.cc-highlightText').value,
        outlet: section.querySelector('.cc-outlet').value,
        floating_whatsapp: {
          enabled: section.querySelector('.cc-floatingWaEnabled').checked,
          number: section.querySelector('.cc-floatingWaNumber').value,
          pretext: section.querySelector('.cc-floatingWaPretext').value
        }
      });
    });

    const campaign = {
      campaign_type: 'Kuponku SMS',
      service_type: serviceType,
      brand_name: brandName,
      pt_name: document.getElementById('ptName').value.trim(),
      mid: mid,
      brand_masking: brandMasking,
      brand_logo_url: window.smsSelectedLogoUrl || '',
      invoice_number: document.getElementById('invoiceNumber').value,
      payment_method: document.getElementById('paymentMethod').value,
      price: document.getElementById('price').value,
      campaign_period: actions.formatPeriod(document.getElementById('startDate').value, document.getElementById('endDate').value),
      broadcast_time: actions.getSmsBroadcastTime(),
      whitelist: document.getElementById('whitelist').value,
      campaign_contents: contentSections
    };

    if (state.userRole === 'sales') {
      actions.onSalesBriefReady('sms', campaign);
      return;
    }

    actions.renderPreview(campaign);
    window.campaignData = campaign;

    // Auto-generate the PDF in the background: saves to Drive + History (if connected)
    // and caches a blob URL for instant "Preview PDF".
    actions.autoGenerateAndSavePDF('sms', 'preview', campaign);
  }

  buildSmsMockup(campaign) {
    // Use the first campaign content for the visual/landing screens
    const c = (campaign.campaign_contents && campaign.campaign_contents[0]) || {};
    const hasMultipleContents = campaign.campaign_contents && campaign.campaign_contents.length > 1;
    const smsText = c.wording_sms || '';
    const headline = c.highlight_text || 'Promo Spesial';
    const sender = campaign.brand_masking || campaign.brand_name || 'BRAND';
    const brandDisplay = campaign.brand_name || sender;
    const isOAuth = campaign.service_type === 'SMS OAuth';

    let visualHtml;
    if (c.url_key_visual) {
      const imgSrc = actions.toDirectImageUrl(c.url_key_visual);
      visualHtml = `<img src="${actions.escapeAttr(imgSrc)}" class="lp-visual" alt="Key Visual" onerror="handlePreviewImageError(this, 'lp-visual-missing', 'Image not loaded (check Drive sharing)')">`;
    } else {
      visualHtml = `<div class="lp-visual-missing">No key visual</div>`;
    }

    // Brand logo bar — use image from Brand_logo_url column if available
    let logoBarHtml;
    if (campaign.brand_logo_url) {
      const logoSrc = actions.toDirectImageUrl(campaign.brand_logo_url);
      logoBarHtml = `<div class="lp-logo-bar lp-logo-bar-white"><img src="${actions.escapeAttr(logoSrc)}" class="lp-logo-img" alt="Logo" onerror="this.parentNode.classList.remove('lp-logo-bar-white'); this.outerHTML='${actions.escapeHtml(sender)}'"></div>`;
    } else {
      logoBarHtml = `<div class="lp-logo-bar">${actions.escapeHtml(sender)}</div>`;
    }

    const buildLandingPhone = ({ ctaLabel, showShareBtn, caption }) => `
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              ${logoBarHtml}
              <div class="lp-scroll">
                ${visualHtml}
                <div class="lp-headline">${actions.escapeHtml(headline)}</div>
                <div class="lp-timer">
                  <div class="lp-timer-box"><div class="lp-timer-num">0</div><div class="lp-timer-lbl">Days</div></div>
                  <div class="lp-timer-box"><div class="lp-timer-num">5</div><div class="lp-timer-lbl">Hours</div></div>
                  <div class="lp-timer-box"><div class="lp-timer-num">45</div><div class="lp-timer-lbl">Min</div></div>
                  <div class="lp-timer-box"><div class="lp-timer-num">2</div><div class="lp-timer-lbl">Sec</div></div>
                </div>
                ${showShareBtn ? '<div class="lp-outlet">📍 Lokasi Penukaran</div>' : ''}
                <div class="lp-cta">${actions.escapeHtml(ctaLabel)}</div>
                ${showShareBtn ? '<div class="lp-cta-outline">BAGIKAN KUPON</div>' : ''}
                <div class="lp-tnc">Syarat dan Ketentuan Promo ›</div>
              </div>
            </div>
          </div>
          <div class="phone-caption">${actions.escapeHtml(caption)}</div>
        </div>
    `;

    const buildOAuthLoginPhone = (stepNum) => `
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen dark">
              <div class="phone-modal-wrap">
                <div class="phone-modal oauth-modal">
                  <div class="oauth-heading">Silakan login sebagai prosedur keamanan kupon Anda</div>
                  <div class="oauth-subtext">Kupon dari ${actions.escapeHtml(brandDisplay)} memerlukan verifikasi akun Google</div>
                  <div class="oauth-google-btn" aria-label="Google">
                    <svg width="16" height="16" viewBox="0 0 24 24" style="display:block;">
                      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66z"/>
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24z"/>
                      <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11z"/>
                      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11C6.23 6.88 8.88 4.77 12 4.77z"/>
                    </svg>
                  </div>
                  <div class="oauth-google-label">Masuk dengan Google</div>
                  <div class="oauth-terms">Dengan login, Anda menyetujui <span>Syarat &amp; Ketentuan</span></div>
                </div>
              </div>
            </div>
          </div>
          <div class="phone-caption">${stepNum}. Login OAuth</div>
        </div>
    `;

    const stepOffset = isOAuth ? 2 : 0;

    return `
      <div class="mockup-hint">Simulated customer journey${isOAuth ? ' (SMS OAuth)' : ''} — actual timer & data are illustrative.${hasMultipleContents ? ' Mockup reflects CO 1 only.' : ''}</div>
      <div class="mockup-scroll">

        <!-- 1. SMS -->
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="sms-topbar">
                <div class="sms-avatar">👤</div>
                <div class="sms-sender">${actions.escapeHtml(sender)}</div>
              </div>
              <div class="sms-bubble-area">
                <div class="sms-bubble">${actions.escapeHtml(smsText) || 'Your SMS wording will appear here'}</div>
              </div>
            </div>
          </div>
          <div class="phone-caption">1. SMS Diterima</div>
        </div>

        ${isOAuth ? `
          ${buildLandingPhone({ ctaLabel: 'AMBIL KUPON', showShareBtn: true, caption: '2. Ambil Kupon' })}
          ${buildOAuthLoginPhone(3)}
          ${buildLandingPhone({ ctaLabel: 'TUKAR KUPON', showShareBtn: true, caption: '4. Tukar Kupon' })}
        ` : `
          ${buildLandingPhone({ ctaLabel: 'TUKAR KUPON', showShareBtn: false, caption: '2. Landing Page' })}
        `}

        <!-- Masukkan Code Outlet -->
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen dark">
              <div class="phone-modal-wrap">
                <div class="phone-modal">
                  <div class="pm-close">✕</div>
                  <div class="pm-title">Masukkan Code Outlet</div>
                  <div class="kp-grid" style="padding:0; gap:5px;">
                    ${[1,2,3,4,5,6,7,8,9].map(n => `<div class="kp-key" style="font-size:10px;">${n}</div>`).join('')}
                    <div class="kp-key" style="background:#ef4444;color:#fff;font-size:8px;">⌫</div>
                    <div class="kp-key" style="font-size:10px;">0</div>
                    <div class="kp-key" style="background:#22c55e;color:#fff;">✓</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="phone-caption">${3 + stepOffset}. Input Kode</div>
        </div>

        <!-- Validasi Kode -->
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen dark">
              <div class="phone-modal-wrap">
                <div class="phone-modal">
                  <div class="pm-close">✕</div>
                  <div class="pm-row">
                    <div class="pm-check">✓</div>
                    <div class="pm-txt"><strong>Validasi Kode</strong><br>Kode outlet valid</div>
                  </div>
                  <div class="pm-row">
                    <div class="pm-check gray">✓</div>
                    <div class="pm-txt"><strong>Tukar Kupon</strong><br>Lanjutkan dengan panggilan USSD</div>
                  </div>
                  <div class="pm-btn">LANJUTKAN</div>
                  <div class="pm-note">Prosedur berikutnya tidak dikenakan biaya</div>
                </div>
              </div>
            </div>
          </div>
          <div class="phone-caption">${4 + stepOffset}. Validasi</div>
        </div>

        <!-- USSD Dial -->
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="kp-number">*200*1*1234#</div>
              <div class="kp-grid">
                ${['1','2','3','4','5','6','7','8','9','*','0','#'].map(k => `<div class="kp-key">${k}</div>`).join('')}
              </div>
              <div class="kp-call">📞</div>
            </div>
          </div>
          <div class="phone-caption">${5 + stepOffset}. Panggil USSD</div>
        </div>

        <!-- Success -->
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen dark">
              <div class="phone-modal-wrap">
                <div class="phone-modal">
                  <div class="pm-title" style="margin:6px 0;">Tukar Kupon Berhasil</div>
                </div>
              </div>
            </div>
          </div>
          <div class="phone-caption">${6 + stepOffset}. Berhasil</div>
        </div>

      </div>
    `;
  }

  renderPreview(campaign) {
    let contentBlocksHtml = '';
    campaign.campaign_contents.forEach((c, idx) => {
      const overLimit = c.wording_sms_length > 160;
      let visualHtml = '';
      if (c.url_key_visual) {
        const imgSrc = actions.toDirectImageUrl(c.url_key_visual);
        visualHtml = `<img src="${actions.escapeAttr(imgSrc)}" class="key-visual-img" alt="Key Visual ${idx + 1}" onerror="handlePreviewImageError(this, 'key-visual-missing', '⚠️ Image could not be loaded. If this is a Google Drive link, make sure the file is shared as &quot;Anyone with the link&quot;.')">`;
      } else {
        visualHtml = `<div class="key-visual-missing">No key visual provided</div>`;
      }

      contentBlocksHtml += `
        <div class="content-block">
          <div class="content-block-title">CO ${idx + 1}</div>

          ${visualHtml}

          <div class="sms-box">
            <div class="sms-meta">Wording SMS (${c.wording_sms_length} char)${overLimit ? ' <span class="warn">⚠️ OVER 160 CHARS</span>' : ''}</div>
            <div class="sms-text">${actions.escapeHtml(c.wording_sms)}</div>
          </div>

          ${c.highlight_text ? `<div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Highlight Text:</div><span class="highlight-pill">${actions.escapeHtml(c.highlight_text)}</span><div style="margin-top:10px;"></div>` : ''}

          <div style="font-size:13px; color:#6b7280; margin-bottom:6px; margin-top:10px;">Syarat &amp; Ketentuan:</div>
          <div class="terms-box">${actions.escapeHtml(c.syarat_ketentuan) || '-'}</div>

          <table class="preview-table" style="margin-top:10px;">
            <tr><td>Outlet</td><td style="white-space:pre-line;">${actions.escapeHtml(c.outlet)}</td></tr>
          </table>
        </div>
      `;
    });

    const html = `
      <div class="preview-section">
        <div class="preview-section-title">Campaign Type</div>
        <div style="font-size:13px; font-weight:600;">Kuponku SMS</div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Brand Information</div>
        <table class="preview-table">
          <tr><td>Brand Name</td><td>${actions.escapeHtml(campaign.brand_name)}</td></tr>
          <tr><td>Nama PT</td><td>${actions.escapeHtml(campaign.pt_name) || '-'}</td></tr>
          <tr><td>MID</td><td>${actions.escapeHtml(campaign.mid)}</td></tr>
          <tr><td>Brand Masking</td><td>${actions.escapeHtml(campaign.brand_masking)}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Details</div>
        <table class="preview-table">
          <tr><td>Tipe Campaign</td><td>${actions.escapeHtml(campaign.service_type) || '-'}</td></tr>
          <tr><td>Invoice Number</td><td>${actions.escapeHtml(campaign.invoice_number) || '-'}</td></tr>
          <tr><td>Payment Method</td><td>${actions.escapeHtml(campaign.payment_method) || '-'}</td></tr>
          <tr><td>Price</td><td>${actions.escapeHtml(campaign.price) || '-'}</td></tr>
          <tr><td>Campaign Period</td><td>${actions.escapeHtml(campaign.campaign_period)}</td></tr>
          <tr><td>Jam Tayang</td><td>${actions.escapeHtml(campaign.broadcast_time) || '-'}</td></tr>
        </table>
        ${campaign.whitelist ? `<div style="margin-top:10px; font-size:13px;"><strong style="color:#6b7280;">Whitelist:</strong><div style="margin-top:4px; white-space:pre-wrap;">${actions.escapeHtml(campaign.whitelist)}</div></div>` : ''}
      </div>

      <div class="preview-section">
        <div class="preview-section-title">CO (${campaign.campaign_contents.length})</div>
        ${contentBlocksHtml}
      </div>

      <div class="preview-section mockup-section">
        <div class="preview-section-title">Campaign Mockup — Customer Journey</div>
        ${actions.buildSmsMockup(campaign)}
      </div>
    `;

    document.getElementById('preview').innerHTML = html;
  }

  async downloadJSON() {
    await campaignApi.downloadCampaign(window.campaignData);
  }

  copyPreview() {
    const content = document.getElementById('preview').innerText;
    navigator.clipboard.writeText(content).then(() => alert('Preview copied to clipboard!'));
  }

  resetForm() {
    document.getElementById('brandName').value = '';
    document.getElementById('ptName').value = '';
    document.getElementById('mid').value = '';
    document.getElementById('brandMasking').value = '';
    actions.clearSelectedBrand();

    actions.selectSmsServiceType('');
    document.getElementById('invoiceNumber').value = '';
    document.getElementById('paymentMethod').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('paymentMethod'));
    document.getElementById('price').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('price'));
    document.getElementById('startDate').value = '';
    document.getElementById('endDate').value = '';
    actions.updateSalesDateRangeFeedback('startDate', 'endDate', 'smsDateHint');
    actions.setSmsBroadcastTime('');
    document.getElementById('whitelist').value = '';

    document.getElementById('campaignContentList').innerHTML = '';
    state.contentSectionCount = 0;
    actions.addContentSection();

    document.getElementById('preview').innerHTML = '<div class="preview-empty">Preview akan muncul setelah informasi campaign dilengkapi dan Anda memilih Buat preview &amp; generate CV.</div>';
    window.campaignData = null;
  }
}
