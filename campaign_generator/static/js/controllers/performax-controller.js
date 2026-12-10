import { actions } from '../runtime.js';

export class PerformaxController {
  updatePerformaxSelection() {
    const panel = document.getElementById('performax-panel');
    if (!panel || panel.style.display === 'none') return;
    const selected = actions.getPerformaxSelectedCampaigns();
    document.getElementById('performaxSmsFields').classList.toggle('active', selected.includes('sms'));
    document.getElementById('performaxMetaFields').classList.toggle('active', selected.includes('meta-ads'));
    document.getElementById('performaxTiktokFields').classList.toggle('active', selected.includes('tiktok-ads'));
    document.getElementById('performaxGoogleFields').classList.toggle('active', selected.includes('google-ads'));
    document.getElementById('performaxOpenaiFields').classList.toggle('active', selected.includes('openai-ads'));
    actions.updatePerformaxScheme();
  }

  getPerformaxScheme() {
    const el = document.getElementById('performaxScheme');
    return el && el.value === 'Click' ? 'Click' : 'Redeem';
  }

  updatePerformaxScheme() {
    const show = actions.getPerformaxScheme() === 'Click' ? '' : 'none';
    ['performaxClickCtaField', 'performaxClickMockupField'].forEach(id => {
      const field = document.getElementById(id);
      if (field) field.style.display = show;
    });
  }

  onPerformaxOutletModeChange(selectEl) {
    const wrap = document.getElementById('performaxOutletManualWrap');
    const ta = document.getElementById('performaxSmsOutlet');
    const manual = selectEl.value === 'Selected Store';
    wrap.style.display = manual ? 'block' : 'none';
    if (manual) ta.focus();
  }

  getPerformaxOutletValue() {
    const mode = document.getElementById('performaxOutletMode').value;
    if (mode === 'All Outlet') return 'All Outlet';
    if (mode === 'Selected Store') return document.getElementById('performaxSmsOutlet').value.trim();
    return '';
  }

  setPerformaxOutletValue(value) {
    const modeEl = document.getElementById('performaxOutletMode');
    const ta = document.getElementById('performaxSmsOutlet');
    const v = String(value || '').trim();
    if (!v) {
      modeEl.value = '';
      ta.value = '';
    } else if (/^all\s*(outlet|store)s?$/i.test(v)) {
      modeEl.value = 'All Outlet';
      ta.value = '';
    } else {
      modeEl.value = 'Selected Store';
      ta.value = v;
    }
    actions.onPerformaxOutletModeChange(modeEl);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  updatePerformaxCounter(field, counterId) {
    const counter = document.getElementById(counterId);
    if (!counter) return;
    const limit = Number(field.dataset.limit);
    counter.textContent = `${field.value.length}/${limit}`;
    counter.classList.toggle('over', field.value.length > limit);
  }

  updatePerformaxGoogleCounter(field, counterId) {
    actions.updatePerformaxCounter(field, counterId);
  }

  addPerformaxGoogleField(type, noFocus) {
    const configs = {
      headline: { containerId: 'performaxGoogleHeadlineList', label: 'Headline', limit: 30, rows: 1 },
      'long-headline': { containerId: 'performaxGoogleLongHeadlineList', label: 'Long Headline', limit: 90, rows: 2 },
      description: { containerId: 'performaxGoogleDescriptionList', label: 'Description', limit: 90, rows: 2 }
    };
    const config = configs[type];
    const container = config && document.getElementById(config.containerId);
    if (!config || !container) return;
    const index = container.querySelectorAll(`[data-google-field="${type}"]`).length + 1;
    const uniqueId = `performaxGoogleDynamic${type.replace(/-/g, '')}${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
    const counterId = `${uniqueId}Count`;
    const wrapper = document.createElement('div');
    wrapper.className = 'performax-counted-field';
    wrapper.style.marginTop = '8px';
    wrapper.dataset.performaxDynamic = 'true';
    wrapper.innerHTML = `<textarea id="${uniqueId}" class="performax-auto-field" rows="${config.rows}" data-google-field="${type}" data-limit="${config.limit}" placeholder="${config.label} ${index}" aria-label="Google Ads ${config.label} ${index}"></textarea><span class="char-count" id="${counterId}">0/${config.limit}</span>`;
    const field = wrapper.querySelector('textarea');
    field.addEventListener('input', () => {
      actions.autoResizePerformaxField(field);
      actions.updatePerformaxCounter(field, counterId);
    });
    container.appendChild(wrapper);
    if (!noFocus) field.focus();
  }

  collectPerformaxGoogleValues(type) {
    return Array.from(document.querySelectorAll(`#performaxGoogleFields [data-google-field="${type}"]`))
      .map(field => field.value.trim())
      .filter(Boolean);
  }

  autoResizePerformaxField(field) {
    actions.autoResizeFlexibleField(field);
  }

  collectPerformaxCampaign() {
    const selected = actions.getPerformaxSelectedCampaigns();
    const sharedKeyVisual = document.getElementById('performaxSharedKeyVisual').value.trim();
    const googleHeadlines = actions.collectPerformaxGoogleValues('headline');
    const googleLongHeadlines = actions.collectPerformaxGoogleValues('long-headline');
    const googleDescriptions = actions.collectPerformaxGoogleValues('description');
    return {
      campaign_type: 'Kuponku Performax',
      brand_name: document.getElementById('performaxBrandName').value.trim(),
      brand_logo_url: window.smsSelectedLogoUrl || '',
      mid: document.getElementById('performaxMid').value.trim(),
      brand_masking: document.getElementById('performaxBrandMasking').value.trim(),
      invoice_number: document.getElementById('performaxInvoiceNumber').value.trim(),
      payment_method: document.getElementById('performaxPaymentMethod').value,
      scheme: actions.getPerformaxScheme(),
      campaign_period: actions.formatPeriod(document.getElementById('performaxStartDate').value, document.getElementById('performaxEndDate').value),
      price: document.getElementById('performaxPrice').value.trim(),
      selected_channels: selected,
      key_visual: sharedKeyVisual,
      sms: selected.includes('sms') ? {
        whitelist_numbers: document.getElementById('performaxSmsWhitelist').value.trim(),
        wording: document.getElementById('performaxSmsWording').value.trim(),
        outlet: actions.getPerformaxOutletValue()
      } : null,
      meta_ads: selected.includes('meta-ads') ? {
        key_visual: sharedKeyVisual,
        caption: document.getElementById('performaxMetaCaption').value.trim(),
        mockup_instagram_name: document.getElementById('performaxMetaMockupInstagramName').value.trim(),
        mockup_key_visual: document.getElementById('performaxMetaMockupKeyVisual').value.trim(),
        mockup_caption: document.getElementById('performaxMetaMockupCaption').value.trim()
      } : null,
      tiktok_ads: selected.includes('tiktok-ads') ? {
        key_visual: document.getElementById('performaxTiktokKeyVisual').value.trim(),
        caption: document.getElementById('performaxTiktokCaption').value.trim(),
        account_name: document.getElementById('performaxTiktokAccountName').value.trim(),
        mockup_image: document.getElementById('performaxTiktokMockupImage').value.trim()
      } : null,
      google_ads: selected.includes('google-ads') ? {
        key_visual: sharedKeyVisual,
        website_name: document.getElementById('performaxGoogleWebsiteName').value.trim(),
        headlines: googleHeadlines,
        long_headlines: googleLongHeadlines,
        long_headline: googleLongHeadlines[0] || '',
        descriptions: googleDescriptions
      } : null,
      openai_ads: selected.includes('openai-ads') ? {
        key_visual: document.getElementById('performaxOpenaiKeyVisual').value.trim(),
        title: document.getElementById('performaxOpenaiTitle').value.trim(),
        description: document.getElementById('performaxOpenaiDescription').value.trim()
      } : null,
      customer_journey: {
        key_visual: document.getElementById('performaxJourneyKeyVisual').value.trim(),
        cta_url: actions.getPerformaxScheme() === 'Click' ? document.getElementById('performaxClickCtaUrl').value.trim() : '',
        mockup_url: actions.getPerformaxScheme() === 'Click' ? document.getElementById('performaxClickMockupUrl').value.trim() : '',
        terms: document.getElementById('performaxTerms').value.trim(),
        highlight_text: document.getElementById('performaxHighlight').value.trim()
      }
    };
  }

  buildPerformaxUnifiedMockup(campaign) {
    const channelLabels = { sms:'SMS', 'meta-ads':'Meta Ads', 'tiktok-ads':'TikTok Ads', 'google-ads':'Google Ads', 'openai-ads':'OpenAI Ads' };
    const sourcePhones = campaign.selected_channels.map(key => {
      let body = '';
      if (key === 'sms') {
        body = `<div class="sms-topbar"><div class="sms-avatar">👤</div><div class="sms-sender">${actions.escapeHtml(campaign.brand_masking || campaign.brand_name || 'BRAND')}</div></div><div class="sms-bubble-area"><div class="sms-bubble">${actions.escapeHtml(campaign.sms.wording) || 'Wording SMS'}</div></div>`;
      } else if (key === 'meta-ads') {
        const content = campaign.meta_ads;
        const instagramName = content.mockup_instagram_name || campaign.brand_name || 'yourbrand';
        const visual = content.mockup_key_visual
          ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(content.mockup_key_visual))}" alt="Meta Ads Mockup Key Visual" onerror="this.outerHTML='<div class=&quot;ig-post-image-missing&quot;>Image not loaded (check Drive sharing)</div>'">`
          : '<div class="ig-post-image-missing">No key visual</div>';
        const initial = actions.escapeHtml((instagramName.replace('@', '')[0] || 'B').toUpperCase());
        body = `<div class="ig-header"><div class="ig-avatar">${initial}</div><div class="ig-header-text"><div class="ig-username">${actions.escapeHtml(instagramName)}</div><div class="ig-sponsored">Sponsored</div></div><div class="ig-menu-dots">${actions.igIconMenuDotsH('#1a1a1a')}</div></div><div class="ig-post-image-wrap">${visual}</div><div class="ig-cta-bar"><span>Learn More</span><span>›</span></div><div class="ig-actions-row"><span>${actions.igIconHeart('#1a1a1a')} 6,961</span><span>${actions.igIconComment('#1a1a1a')} 71</span><span>${actions.igIconShare('#1a1a1a')} 1,886</span><span class="ig-bookmark">${actions.igIconBookmark('#1a1a1a')}</span></div><div class="ig-caption"><strong>${actions.escapeHtml(instagramName)}</strong> ${actions.escapeHtml(content.mockup_caption) || 'Caption'} <span class="ig-more">... more</span></div><div class="ig-navbar"><span>${actions.igIconHome('#1a1a1a')}</span><span>${actions.igIconSearch('#1a1a1a')}</span><span>${actions.igIconAddSquare('#1a1a1a')}</span><span>${actions.igIconReels('#1a1a1a')}</span><span class="ig-profile-dot"></span></div>`;
      } else if (key === 'tiktok-ads') {
        const content = campaign.tiktok_ads;
        const brandName = campaign.brand_name || 'Brand';
        const accountName = (content.account_name || brandName).replace(/^@/, '');
        const initial = actions.escapeHtml((accountName[0] || 'B').toUpperCase());
        const mockupImage = content.mockup_image || content.key_visual;
        const visual = mockupImage
          ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(mockupImage))}" alt="TikTok Ads Mockup Image" onerror="this.style.display='none'">`
          : '';
        body = `<div class="tt-media">${visual}</div><div class="tt-top-tabs"><span>Following</span><span>For You</span></div><div class="tt-side-actions"><div class="tt-profile">${initial}</div><div class="tt-action"><span class="tt-action-icon">${actions.igIconHeart('#ffffff')}</span><span>24.8K</span></div><div class="tt-action"><span class="tt-action-icon">${actions.igIconComment('#ffffff')}</span><span>186</span></div><div class="tt-action"><span class="tt-action-icon">${actions.igIconShare('#ffffff')}</span><span>Share</span></div></div><div class="tt-copy"><div class="tt-brand">@${actions.escapeHtml(accountName)}</div><div class="tt-sponsored">Sponsored</div><div class="tt-caption">${actions.escapeHtml(content.caption) || 'Caption TikTok Ads'}</div></div><div class="tt-cta"><span>Learn more</span><span>›</span></div>`;
      } else if (key === 'google-ads') {
        const content = campaign.google_ads;
        const brandName = campaign.brand_name || 'Brand';
        const websiteName = content.website_name || brandName;
        const safeSlug = websiteName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'brand';
        const headlines = content.headlines.filter(Boolean);
        const descriptions = content.descriptions.filter(Boolean);
        const headlineText = headlines.slice(0, 3).map(actions.escapeHtml).join(' · ') || 'Headline Google Ads';
        const descriptionText = descriptions.slice(0, 2).map(actions.escapeHtml).join(' ') || 'Description Google Ads akan tampil di area ini.';
        const visual = content.key_visual
          ? `<div class="ga-visual"><img src="${actions.escapeAttr(actions.toDirectImageUrl(content.key_visual))}" alt="Google Ads Key Visual" onerror="this.parentElement.style.display='none'"></div>`
          : '';
        body = `<div class="ga-browser"><div class="ga-google"><span style="color:#4285f4">G</span><span style="color:#ea4335">o</span><span style="color:#fbbc05">o</span><span style="color:#4285f4">g</span><span style="color:#34a853">l</span><span style="color:#ea4335">e</span></div><div class="ga-searchbar"><span>⌕</span><span>${actions.escapeHtml(campaign.customer_journey.highlight_text || brandName)}</span></div></div><div class="ga-results"><div class="ga-result-count">About 1,240 results</div><div class="ga-ad"><div class="ga-site-row"><div class="ga-favicon">${actions.escapeHtml((websiteName[0] || 'B').toUpperCase())}</div><div><div class="ga-site-name">${actions.escapeHtml(websiteName)}</div><div class="ga-url">https://www.${actions.escapeHtml(safeSlug)}.com › promo</div></div></div><div class="ga-sponsored">Sponsored</div><div class="ga-headline">${headlineText}</div><div class="ga-description">${descriptionText}</div>${visual}<div class="ga-sitelinks"><span>Promo Terbaru</span><span>Lihat Penawaran</span><span>Syarat Promo</span><span>Lokasi Outlet</span></div></div></div>`;
      } else {
        const content = campaign.openai_ads;
        const visual = content.key_visual ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(content.key_visual))}" alt="OpenAI Ads Key Visual" style="width:100%;height:92px;object-fit:cover;display:block;" onerror="this.style.display='none'">` : '<div style="height:92px;background:linear-gradient(135deg,#e8fff6,#dbeafe);display:flex;align-items:center;justify-content:center;color:#64748b;font-size:8px;">Key Visual</div>';
        body = `<div style="min-height:100%;background:#fff;color:#111827;font-size:7px;line-height:1.35;"><div style="padding:12px 12px 9px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e5e7eb;"><strong style="font-size:10px;letter-spacing:-.3px;">OpenAI</strong><span style="font-size:7px;color:#64748b;">Sponsored</span></div><div style="padding:10px 10px 0;"><div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;"><div style="width:18px;height:18px;border-radius:50%;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font-size:8px;">✦</div><strong>${actions.escapeHtml(campaign.brand_name || 'Brand')}</strong></div><div style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;box-shadow:0 2px 7px rgba(15,23,42,.08);">${visual}<div style="padding:9px 9px 10px;"><div style="font-size:10px;font-weight:800;line-height:1.3;margin-bottom:5px;">${actions.escapeHtml(content.title) || 'Title / Headline'}</div><div style="color:#475569;">${actions.escapeHtml(content.description) || 'Description OpenAI Ads akan muncul di sini.'}</div></div></div><div style="margin-top:8px;color:#64748b;font-size:7px;">Promoted content</div></div></div>`;
      }
      const screenClass = key === 'tiktok-ads' ? 'phone-screen tt-screen' : key === 'google-ads' ? 'phone-screen ga-screen' : 'phone-screen';
      return `<div class="phone"><div class="phone-frame"><div class="phone-notch"></div><div class="${screenClass}">${body}</div></div><div class="phone-caption">${channelLabels[key]}</div></div>`;
    });

    const brand = actions.escapeHtml(campaign.brand_name || 'Brand');
    const headline = actions.escapeHtml(campaign.customer_journey.highlight_text || 'Promo Spesial');
    const visual = campaign.customer_journey.key_visual
      ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(campaign.customer_journey.key_visual))}" class="lp-visual" alt="Key Visual">`
      : '<div class="lp-visual-missing">No key visual</div>';
    const timer = '<div class="lp-timer"><div class="lp-timer-box"><div class="lp-timer-num">95</div><div class="lp-timer-lbl">Days</div></div><div class="lp-timer-box"><div class="lp-timer-num">7</div><div class="lp-timer-lbl">Hours</div></div><div class="lp-timer-box"><div class="lp-timer-num">10</div><div class="lp-timer-lbl">Min</div></div><div class="lp-timer-box"><div class="lp-timer-num">16</div><div class="lp-timer-lbl">Sec</div></div></div>';
    const phone = (content, caption) => `<div class="phone"><div class="phone-frame"><div class="phone-notch"></div><div class="phone-screen">${content}</div></div><div class="phone-caption">${caption}</div></div>`;
    const landingLogo = campaign.brand_logo_url
      ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(campaign.brand_logo_url))}" alt="${brand} logo" class="performax-lp-logo" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span class="performax-lp-brand-fallback" style="display:none">${brand}</span>`
      : `<span class="performax-lp-brand-fallback">${brand}</span>`;
    const landingHeader = `<div class="lp-logo-bar lp-logo-bar-white performax-lp-logo-bar">${landingLogo}</div>`;
    const successBrand = campaign.brand_logo_url
      ? `<img src="${actions.escapeAttr(actions.toDirectImageUrl(campaign.brand_logo_url))}" alt="${brand} logo" class="performax-success-logo" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span style="display:none">${brand}</span>`
      : brand;
    const sharedPhones = [
      phone(`${landingHeader}<div class="lp-scroll">${visual}<div class="lp-headline">${headline}</div>${timer}<div class="performax-login-btn">G&nbsp;&nbsp; MASUK DENGAN GOOGLE</div><div class="lp-tnc">Syarat dan Ketentuan Promo ›</div></div>`, '1. Landing Page'),
      phone(`<div class="performax-google-login"><div class="performax-google-logo">G&nbsp; Sign in with Google</div><div class="performax-google-title">Sign in to kuponku.id</div><div class="performax-google-account"><div class="performax-google-avatar">G</div><div><strong>marketing@${actions.escapeHtml((campaign.brand_name || 'brand').toLowerCase().replace(/\s+/g, ''))}.com</strong><br><span style="color:#9ca3af;">Select account</span></div></div><div style="color:#bdc1c6;">Google will allow kuponku.id to access basic profile information.</div><div class="performax-google-actions"><span>Cancel</span><span>Continue</span></div></div>`, '2. Login Google'),
      phone(`${landingHeader}<div class="lp-scroll">${visual}<div class="lp-headline">${headline}</div>${timer}<div class="lp-outlet">📍 Lokasi Penukaran</div><div class="lp-cta">TUKAR KUPON</div><div class="lp-tnc">Syarat dan Ketentuan Promo ›</div></div>`, '3. Landing Page'),
      phone(`${landingHeader}<div class="phone-modal-wrap"><div class="phone-modal"><div class="pm-title">Masukkan Code Outlet</div><div style="font-size:7px;text-align:center;color:#9ca3af;margin-bottom:8px;">Silakan masukkan kode dari kasir outlet</div><div class="performax-code-input">Kode Outlet</div><div class="kp-grid">${[1,2,3,4,5,6,7,8,9].map(n => `<div class="kp-key">${n}</div>`).join('')}</div><div class="performax-code-actions"><span class="performax-code-back">←</span><span class="performax-code-submit">✓</span></div></div></div>`, '4. Input Kode Outlet'),
      phone(`<div class="performax-success-screen"><div class="performax-success-title">Selamat Anda Berhasil<br>Menukarkan Kupon Promo</div><div class="performax-success-brand">${successBrand}</div><div class="performax-success-back">BACK TO PROMO</div></div>`, '5. Berhasil')
    ];
    let journeyPhones = sharedPhones;
    {
      // Skema Click: 4 layar — Landing Page (Ambil Kupon) → Login Google → Landing Page (Tukar Kupon) → halaman tujuan (URL Mockup).
      const pxcVisual = campaign.customer_journey.key_visual
        ? `<img class="pxc-visual-img" src="${actions.escapeAttr(actions.toDirectImageUrl(campaign.customer_journey.key_visual))}" alt="Key Visual" onerror="this.style.display='none';this.parentNode.classList.add('empty')">`
        : '';
      const pxcTimer = [['19','Days'],['13','Hours'],['21','Minutes'],['24','Seconds']]
        .map(([n, l]) => `<div class="pxc-timer-box"><div class="pxc-timer-num">${n}</div><div class="pxc-timer-lbl">${l}</div></div>`).join('');
      const pxcPin = '<svg viewBox="0 0 10 14" xmlns="http://www.w3.org/2000/svg"><path d="M5 0C2.2 0 0 2.2 0 4.9 0 8.6 5 14 5 14s5-5.4 5-9.1C10 2.2 7.8 0 5 0z" fill="#2f6fe4"/><circle cx="5" cy="4.9" r="1.9" fill="#fff"/></svg>';
      const pxcLanding = ctaLabel => `<div class="pxc-screen"><div class="pxc-logo">${landingLogo}</div><div class="pxc-card"><div class="pxc-visual${pxcVisual ? '' : ' empty'}">${pxcVisual}</div><div class="pxc-timer">${pxcTimer}</div><div class="pxc-divider"></div><div class="pxc-text">Ambil voucher <strong>${brand}</strong> sekarang!</div><div class="pxc-loc">${pxcPin}<span>Lokasi Penukaran</span></div><div class="pxc-btn">${ctaLabel}</div><div class="pxc-btn-row"><span class="pxc-btn-outline">BAGIKAN KUPON</span><span class="pxc-info">i</span></div><div class="pxc-tnc">Syarat dan Ketentuan Promo ›</div><div class="pxc-footer">Kuponku adalah mitra <strong>${brand}</strong><br>untuk penyebaran dan validasi kupon<div class="pxc-footer-small">Mau bisnis anda punya iklan seperti ini? <span>Click here</span></div></div></div></div>`;
      const pxcDest = campaign.customer_journey.mockup_url
        ? `<img class="pxc-dest-img" src="${actions.escapeAttr(actions.toDirectImageUrl(campaign.customer_journey.mockup_url))}" alt="URL Mockup" onerror="this.outerHTML='<div style=&quot;padding:60px 10px;text-align:center;font-size:7px;color:#9ca3af;&quot;>Image not loaded (check Drive sharing)</div>'">`
        : '';
      const pxcLogin = phone(`<div class="pxc-login-screen"><div class="pxc-login-modal"><div class="pxc-login-title">Silakan login sebagai prosedur keamanan kupon anda</div><div class="pxc-login-sub">Kuponku adalah Mitra <strong>${brand}</strong><br>untuk penyebaran dan validasi kupon</div><div class="pxc-login-g">G</div><div class="pxc-login-btn">MASUK DENGAN GOOGLE</div><div class="pxc-login-note">Dengan melanjutkan, Anda menyetujui <u>Kebijakan Privasi</u> kami.</div></div></div>`, '2. Login Google');
      const pxcKeys = [1,2,3,4,5,6,7,8,9].map(n => `<div class="pxc-key">${n}</div>`).join('') + '<div class="pxc-key back"><svg viewBox="0 0 24 24"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" fill="#fff"/><path d="M12.5 9.5l5 5m0-5l-5 5" stroke="#2dbfae" stroke-width="2" stroke-linecap="round"/></svg></div><div class="pxc-key">0</div><div class="pxc-key ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
      if (campaign.scheme === 'Click') {
        // Skema Click: Landing Page → Login Google → Landing Page (Tukar) → halaman tujuan (URL Mockup).
        journeyPhones = [
          phone(pxcLanding('AMBIL KUPON'), '1. Landing Page'),
          pxcLogin,
          phone(pxcLanding('TUKAR KUPON'), '3. Landing Page'),
          phone(`<div class="pxc-dest-screen">${pxcDest}</div>`, '4. Halaman Tujuan')
        ];
      } else {
        // Skema Redeem: 5 layar — Landing Page → Login → Landing Page (Tukar) → Input Kode Outlet → Berhasil.
        journeyPhones = [
          phone(pxcLanding('AMBIL KUPON'), '1. Landing Page'),
          pxcLogin,
          phone(pxcLanding('TUKAR KUPON'), '3. Landing Page'),
          phone(`<div class="pxc-code-screen"><div class="pxc-code-card"><div class="pxc-code-title">Masukkan Code Outlet</div><div class="pxc-code-sub">Silahkan minta kode outlet dari kasir untuk validasi</div><div class="pxc-code-input">Kode Outlet</div><div class="pxc-keys">${pxcKeys}</div><div class="pxc-code-back">‹ Back</div></div></div>`, '4. Input Kode Outlet'),
          phone(`<div class="pxc-success-screen"><div class="pxc-success-title">Selamat Anda Berhasil Menukarkan Kupon Promo</div><div class="pxc-success-brand">${successBrand}</div><div class="pxc-success-back">Back To Promo</div></div>`, '5. Berhasil')
        ];
      }
    }
    return `<div class="performax-mockup-stage"><div class="performax-mockup-row">${sourcePhones.join('')}</div><div class="performax-mockup-arrow">↓</div><div class="performax-mockup-row performax-journey-row">${journeyPhones.join('')}</div></div>`;
  }

  generatePerformaxCampaign() {
    const campaign = actions.collectPerformaxCampaign();
    if (!campaign.brand_name || !campaign.mid) { alert('Lengkapi Brand Name dan MID.'); return; }
    if (!campaign.payment_method || !campaign.campaign_period) { alert('Lengkapi Payment Method dan Campaign Period.'); return; }
    if (!campaign.selected_channels.length) { alert('Pilih minimal satu Type Campaign.'); return; }
    const labels = { sms:'SMS', 'meta-ads':'Meta Ads', 'tiktok-ads':'TikTok Ads', 'google-ads':'Google Ads', 'openai-ads':'OpenAI Ads' };
    if (campaign.google_ads) {
      if (campaign.google_ads.headlines.filter(Boolean).length < 3) { alert('Google Ads membutuhkan minimal 3 Headline.'); return; }
      if (campaign.google_ads.long_headlines.filter(Boolean).length < 1) { alert('Google Ads membutuhkan minimal 1 Long Headline.'); return; }
      if (campaign.google_ads.descriptions.filter(Boolean).length < 2) { alert('Google Ads membutuhkan minimal 2 Descriptions.'); return; }
    }
    const channelSections = campaign.selected_channels.map(key => {
      const data = key === 'sms' ? campaign.sms : key === 'meta-ads' ? campaign.meta_ads : key === 'tiktok-ads' ? campaign.tiktok_ads : key === 'google-ads' ? campaign.google_ads : campaign.openai_ads;
      let rows;
      if (key === 'sms') {
        rows = `<tr><td>Whitelist Numbers</td><td style="white-space:pre-line;">${actions.escapeHtml(data.whitelist_numbers) || '-'}</td></tr><tr><td>Wording SMS</td><td>${actions.escapeHtml(data.wording) || '-'}${data.wording ? ` <span style="color:#6b7280;">(${data.wording.length} char)</span>` : ''}${data.wording && data.wording.length > 160 ? ' <span style="color:#dc2626; font-weight:600;">⚠️ OVER 160 CHARS</span>' : ''}</td></tr><tr><td>Outlet</td><td style="white-space:pre-line;">${actions.escapeHtml(data.outlet) || '-'}</td></tr>`;
      } else if (key === 'google-ads') {
        rows = `<tr><td>Headlines</td><td>${data.headlines.map((value, index) => `${index + 1}. ${actions.escapeHtml(value)}`).join('<br>')}</td></tr><tr><td>Long Headlines</td><td>${data.long_headlines.map((value, index) => `${index + 1}. ${actions.escapeHtml(value)}`).join('<br>')}</td></tr><tr><td>Descriptions</td><td>${data.descriptions.map((value, index) => `${index + 1}. ${actions.escapeHtml(value)}`).join('<br>')}</td></tr>`;
      } else if (key === 'meta-ads') {
        rows = `<tr><td>Caption</td><td>${actions.escapeHtml(data.caption) || '-'}</td></tr>`;
      } else if (key === 'tiktok-ads') {
        rows = `<tr><td>Key Visual URL</td><td>${data.key_visual ? `<a class="preview-link" href="${actions.escapeAttr(data.key_visual)}" target="_blank">${actions.escapeHtml(data.key_visual)}</a>` : '-'}</td></tr><tr><td>Caption</td><td>${actions.escapeHtml(data.caption) || '-'}</td></tr>`;
      } else {
        rows = `<tr><td>Key Visual URL</td><td>${data.key_visual ? `<a class="preview-link" href="${actions.escapeAttr(data.key_visual)}" target="_blank">${actions.escapeHtml(data.key_visual)}</a>` : '-'}</td></tr><tr><td>Title / Headline</td><td>${actions.escapeHtml(data.title) || '-'}</td></tr><tr><td>Description</td><td>${actions.escapeHtml(data.description) || '-'}</td></tr>`;
      }
      return `<div class="preview-section"><div class="preview-section-title">${labels[key]}</div><table class="preview-table">${rows}</table></div>`;
    }).join('');
    document.getElementById('performaxPreview').innerHTML = `
      <div class="preview-section"><div class="preview-section-title">Basic Information</div><table class="preview-table"><tr><td>Brand Name</td><td>${actions.escapeHtml(campaign.brand_name)}</td></tr><tr><td>MID</td><td>${actions.escapeHtml(campaign.mid)}</td></tr><tr><td>Brand Masking</td><td>${actions.escapeHtml(campaign.brand_masking) || '-'}</td></tr></table></div>
      <div class="preview-section"><div class="preview-section-title">Campaign Details</div><table class="preview-table"><tr><td>Invoice Number</td><td>${actions.escapeHtml(campaign.invoice_number) || '-'}</td></tr><tr><td>Payment Method</td><td>${actions.escapeHtml(campaign.payment_method)}</td></tr><tr><td>Scheme</td><td>${actions.escapeHtml(campaign.scheme || 'Redeem')}</td></tr><tr><td>Campaign Period</td><td>${actions.escapeHtml(campaign.campaign_period)}</td></tr><tr><td>Price</td><td>${actions.escapeHtml(campaign.price) || '-'}</td></tr></table></div>
      <div class="preview-section"><div class="preview-section-title">Type Campaign</div><div style="display:flex;gap:6px;flex-wrap:wrap;">${campaign.selected_channels.map(key => `<span class="performax-step">${labels[key]}</span>`).join('')}</div><table class="preview-table"><tr><td>Key Visual URL</td><td>${campaign.key_visual ? `<a class="preview-link" href="${actions.escapeAttr(campaign.key_visual)}" target="_blank">${actions.escapeHtml(campaign.key_visual)}</a>` : '-'}</td></tr></table></div>
      ${channelSections}
      <div class="preview-section"><div class="preview-section-title">Landing Page</div><table class="preview-table"><tr><td>URL Key Visual</td><td>${campaign.customer_journey.key_visual ? `<a class="preview-link" href="${actions.escapeAttr(campaign.customer_journey.key_visual)}" target="_blank">${actions.escapeHtml(campaign.customer_journey.key_visual)}</a>` : '-'}</td></tr><tr><td>Syarat &amp; Ketentuan</td><td style="white-space:pre-line;">${actions.escapeHtml(campaign.customer_journey.terms) || '-'}</td></tr><tr><td>Highlight Text</td><td>${actions.escapeHtml(campaign.customer_journey.highlight_text) || '-'}</td></tr>${campaign.scheme === 'Click' ? `<tr><td>URL CTA</td><td>${campaign.customer_journey.cta_url ? `<a class="preview-link" href="${actions.escapeAttr(campaign.customer_journey.cta_url)}" target="_blank">${actions.escapeHtml(campaign.customer_journey.cta_url)}</a>` : '-'}</td></tr>` : ''}</table></div>
      <div class="preview-section mockup-section"><div class="preview-section-title">Campaign Mockup — Customer Journey</div>${actions.buildPerformaxUnifiedMockup(campaign)}</div>`;
    window.performaxCampaignData = campaign;
    actions.autoGenerateAndSavePDF('performax', 'performaxPreview', campaign);
  }

  resetPerformaxForm() {
    window.smsSelectedLogoUrl = '';
    document.querySelectorAll('#performax-panel input, #performax-panel textarea').forEach(el => { if (el.type === 'checkbox') el.checked = false; else el.value = ''; });
    document.getElementById('performaxOutletMode').value = '';
    document.getElementById('performaxOutletManualWrap').style.display = 'none';
    document.querySelectorAll('#performaxGoogleFields [data-performax-dynamic="true"]').forEach(el => el.remove());
    document.querySelectorAll('#performax-panel [data-limit]').forEach(el => {
      const counter = el.parentElement.querySelector('.char-count');
      if (counter) { counter.textContent = `0/${el.dataset.limit}`; counter.classList.remove('over'); }
    });
    document.querySelectorAll('#performax-panel .performax-auto-field').forEach(el => { el.style.height = ''; });
    document.getElementById('performaxPaymentMethod').value = '';
    const schemeEl = document.getElementById('performaxScheme');
    if (schemeEl) schemeEl.value = 'Redeem';
    const pricePreset = document.getElementById('performaxPricePreset');
    const priceInput = document.getElementById('performaxPrice');
    if (pricePreset) { pricePreset.value = ''; pricePreset.style.display = ''; }
    if (priceInput) {
      const priceManualWrap = priceInput.closest('.manual-wrap');
      if (priceManualWrap) priceManualWrap.style.display = 'none';
    }
    document.getElementById('performaxPreview').innerHTML = '<div class="preview-empty">Pilih type campaign dan isi form untuk melihat preview.</div>';
    window.performaxCampaignData = null;
    actions.updatePerformaxSelection();
  }

  updatePerformaxSharedSections(selected, formMap, labelMap) {
    const sharedDetailIds = new Set([
      'invoiceNumber', 'metaInvoiceNumber', 'lbaInvoiceNumber', 'wlInvoiceNumber',
      'startDate', 'endDate', 'metaStartDate', 'metaEndDate',
      'paymentMethod', 'metaPaymentMethod', 'brandMasking', 'metaBrandMasking', 'wlMasking'
    ]);

    Object.entries(formMap).forEach(([key, formId]) => {
      const form = document.getElementById(formId);
      if (!form) return;
      const cards = Array.from(form.querySelectorAll('.form-col > .card'));
      const basicCard = cards.find(card => card.querySelector('.card-title')?.textContent.trim() === 'Basic Information');
      const detailsCard = cards.find(card => {
        const title = card.querySelector('.card-title');
        return title && (title.dataset.originalTitle === 'Campaign Details' || title.textContent.trim() === 'Campaign Details' || title.textContent.trim().endsWith('Details'));
      });

      if (basicCard) basicCard.style.display = '';
      if (detailsCard) {
        detailsCard.style.display = '';
        const title = detailsCard.querySelector('.card-title');
        if (title) {
          if (!title.dataset.originalTitle) title.dataset.originalTitle = 'Campaign Details';
          title.textContent = title.dataset.originalTitle;
        }
        detailsCard.querySelectorAll('[data-performax-shared-hidden="true"]').forEach(field => {
          field.style.display = '';
          delete field.dataset.performaxSharedHidden;
        });
      }
    });

    if (selected.length <= 1) return;
    const primaryKey = selected[0];
    selected.slice(1).forEach(key => {
      const form = document.getElementById(formMap[key]);
      if (!form) return;
      const cards = Array.from(form.querySelectorAll('.form-col > .card'));
      const basicCard = cards.find(card => card.querySelector('.card-title')?.textContent.trim() === 'Basic Information');
      if (basicCard) basicCard.style.display = 'none';

      const detailsCard = cards.find(card => card.querySelector('.card-title')?.dataset.originalTitle === 'Campaign Details' || card.querySelector('.card-title')?.textContent.trim() === 'Campaign Details');
      if (!detailsCard) return;
      detailsCard.querySelector('.card-title').textContent = `${labelMap[key]} Details`;
      detailsCard.querySelectorAll('.field').forEach(field => {
        if (Array.from(field.querySelectorAll('[id]')).some(el => sharedDetailIds.has(el.id))) {
          field.style.display = 'none';
          field.dataset.performaxSharedHidden = 'true';
        }
      });
      const hasChannelFields = Array.from(detailsCard.querySelectorAll('.field')).some(field => field.dataset.performaxSharedHidden !== 'true');
      if (!hasChannelFields) detailsCard.style.display = 'none';
    });

    actions.syncPerformaxSharedInformation(primaryKey);
  }

  syncPerformaxSharedInformation(primaryKey) {
    if (!actions.isPerformaxMode() || actions.getPerformaxSelectedCampaigns().length <= 1) return;
    const idsByChannel = {
      'kuponku-sms': { brand:'brandName', mid:'mid', masking:'brandMasking', invoice:'invoiceNumber', start:'startDate', end:'endDate', payment:'paymentMethod' },
      'kuponku-meta': { brand:'metaBrandName', mid:'metaMid', masking:'metaBrandMasking', invoice:'metaInvoiceNumber', start:'metaStartDate', end:'metaEndDate', payment:'metaPaymentMethod' },
      'sms-lba': { brand:'lbaBrandName', mid:'lbaMid', invoice:'lbaInvoiceNumber' },
      'whatsapp-lba': { brand:'wlBrandName', mid:'wlMid', masking:'wlMasking', invoice:'wlInvoiceNumber' }
    };
    const selected = actions.getPerformaxSelectedCampaigns();
    const primary = primaryKey || selected[0];
    ['brand','mid','masking','invoice','start','end','payment'].forEach(role => {
      const preferredId = idsByChannel[primary] && idsByChannel[primary][role];
      const candidates = [preferredId].concat(selected.map(key => idsByChannel[key] && idsByChannel[key][role])).filter(Boolean);
      const source = candidates.map(id => document.getElementById(id)).find(el => el && el.value.trim());
      if (!source) return;
      selected.forEach(key => {
        const targetId = idsByChannel[key] && idsByChannel[key][role];
        const target = targetId && document.getElementById(targetId);
        if (target && target !== source) target.value = source.value;
      });
    });
  }

  isPerformaxMode() {
    const panel = document.getElementById('performax-panel');
    return !!panel && panel.style.display !== 'none';
  }

  getPerformaxSelectedCampaigns() {
    const panel = document.getElementById('performax-panel');
    return panel ? Array.from(panel.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value) : [];
  }

  buildPerformaxMockup(channelKey, campaign, channelMockupHtml) {
    if (!actions.isPerformaxMode() || !actions.getPerformaxSelectedCampaigns().includes(channelKey)) return channelMockupHtml;

    const parsePhones = html => {
      const host = document.createElement('div');
      host.innerHTML = html;
      return Array.from(host.querySelectorAll('.phone')).map(phone => phone.outerHTML);
    };
    const channelPhones = parsePhones(channelMockupHtml);
    const channelPhone = channelPhones[0] || '';

    const firstContent = (campaign.campaign_contents && campaign.campaign_contents[0]) || {};
    const sharedCampaign = {
      brand_name: campaign.brand_name || 'Brand',
      brand_masking: campaign.brand_masking || campaign.masking || firstContent.sender || campaign.brand_name || 'BRAND',
      brand_logo_url: campaign.brand_logo_url || '',
      campaign_contents: [{
        wording_sms: firstContent.wording_sms || firstContent.wording || (campaign.whatsapp && campaign.whatsapp.campaign_wording) || '',
        highlight_text: firstContent.highlight_text || (campaign.flow && campaign.flow.highlight_text) || 'Promo Spesial',
        outlet: firstContent.outlet || '',
        url_key_visual: firstContent.url_key_visual || (campaign.customer_journey && campaign.customer_journey.key_visual) || (campaign.flow && campaign.flow.campaign_image) || ''
      }]
    };
    const sharedPhones = parsePhones(actions.buildSmsMockup(sharedCampaign)).slice(1);
    const sharedCta = document.getElementById('performaxSharedCta');
    const ctaNote = sharedCta && sharedCta.value.trim()
      ? `<div class="mockup-hint" style="text-align:center;">Semua channel menggunakan CTA yang sama: ${actions.escapeHtml(sharedCta.value.trim())}</div>`
      : '<div class="mockup-hint" style="text-align:center;">Semua channel menggunakan link CTA dan landing page yang sama.</div>';

    return `
      ${ctaNote}
      <div class="performax-mockup-stage">
        <div class="performax-mockup-label">Mockup channel yang digunakan</div>
        <div class="performax-mockup-row">${channelPhone}</div>
        <div class="performax-mockup-arrow">↓</div>
        <div class="performax-mockup-row performax-journey-row">${sharedPhones.join('')}</div>
      </div>`;
  }

  handlePerformaxTermsKeydown(textarea, event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    const value = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const nextBreak = value.indexOf('\n', end);
    const lineEnd = nextBreak === -1 ? value.length : nextBreak;
    const line = value.slice(lineStart, lineEnd);
    const numberMatch = line.match(/^(\s*)(\d+)([.)]\s+)(.*)$/);
    const bulletMatch = line.match(/^(\s*)([-•*])(\s+)(.*)$/);
    if (!numberMatch && !bulletMatch) return;

    event.preventDefault();
    const currentPrefix = numberMatch
      ? numberMatch[1] + numberMatch[2] + numberMatch[3]
      : bulletMatch[1] + bulletMatch[2] + bulletMatch[3];
    const currentText = numberMatch ? numberMatch[4] : bulletMatch[4];

    if (!currentText.trim()) {
      const withoutMarker = value.slice(0, lineStart) + value.slice(lineStart + currentPrefix.length);
      textarea.value = withoutMarker;
      textarea.setSelectionRange(lineStart, lineStart);
    } else {
      const nextPrefix = numberMatch
        ? numberMatch[1] + (Number(numberMatch[2]) + 1) + numberMatch[3]
        : currentPrefix;
      const insert = '\n' + nextPrefix;
      textarea.value = value.slice(0, start) + insert + value.slice(end);
      const caret = start + insert.length;
      textarea.setSelectionRange(caret, caret);
    }
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
