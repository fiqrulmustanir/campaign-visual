import { campaignApi } from '../api.js';
import { actions } from '../runtime.js';

export class MetaController {
  buildMetaMockup(campaign) {
    const cj = campaign.customer_journey || {};
    const instaName = cj.instagram_name || 'yourbrand';
    const caption = cj.caption || '';
    const linkCta = cj.link_cta || '';

    let imageHtml;
    const keyVisual = cj.key_visual;
    if (keyVisual) {
      const imgSrc = actions.toDirectImageUrl(keyVisual);
      imageHtml = `<img src="${actions.escapeAttr(imgSrc)}" alt="Post Image" onerror="this.outerHTML='<div class=&quot;ig-post-image-missing&quot;>Image not loaded (check Drive sharing)</div>'">`;
    } else {
      imageHtml = `<div class="ig-post-image-missing">No key visual</div>`;
    }

    const initial = actions.escapeHtml((instaName.replace('@', '')[0] || 'B').toUpperCase());
    let avatarHtml;
    if (campaign.brand_logo_url) {
      const logoSrc = actions.toDirectImageUrl(campaign.brand_logo_url);
      avatarHtml = `<img src="${actions.escapeAttr(logoSrc)}" alt="Avatar" onerror="this.parentNode.textContent='${initial}'">`;
    } else {
      avatarHtml = initial;
    }

    return `
      <div class="mockup-hint">Simulated customer journey — likes/comments/shares are illustrative.</div>
      <div class="mockup-scroll">
        <div class="phone" style="width:190px;">
          <div class="phone-frame" style="width:190px; height:400px;">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="ig-header">
                <div class="ig-avatar">${avatarHtml}</div>
                <div class="ig-header-text">
                  <div class="ig-username">${actions.escapeHtml(instaName)}</div>
                  <div class="ig-sponsored">Sponsored</div>
                </div>
                <div class="ig-menu-dots">${actions.igIconMenuDotsH('#1a1a1a')}</div>
              </div>
              <div class="ig-post-image-wrap">${imageHtml}</div>
              ${linkCta
                ? `<a href="${actions.escapeAttr(linkCta)}" target="_blank" class="ig-cta-bar" style="text-decoration:none;"><span>Chat On WhatsApp</span><span>›</span></a>`
                : `<div class="ig-cta-bar"><span>Chat On WhatsApp</span><span>›</span></div>`
              }
              <div class="ig-actions-row">
                <span>${actions.igIconHeart('#1a1a1a')} 6,961</span>
                <span>${actions.igIconComment('#1a1a1a')} 71</span>
                <span>${actions.igIconShare('#1a1a1a')} 1,886</span>
                <span class="ig-bookmark">${actions.igIconBookmark('#1a1a1a')}</span>
              </div>
              <div class="ig-caption">
                <strong>${actions.escapeHtml(instaName)}</strong> ${actions.renderWaWordingHtml(caption)} <span class="ig-more">... more</span>
              </div>
              <div class="ig-navbar">
                <span>${actions.igIconHome('#1a1a1a')}</span><span>${actions.igIconSearch('#1a1a1a')}</span><span>${actions.igIconAddSquare('#1a1a1a')}</span><span>${actions.igIconReels('#1a1a1a')}</span><span class="ig-profile-dot"></span>
              </div>
            </div>
          </div>
          <div class="phone-caption">Meta Ads</div>
        </div>

        <div class="mockup-instruction">
          Untuk melihat demo Campaign, silakan klik teks '<strong>Chat on WhatsApp</strong>'. Gunakan kode outlet '<strong>11111</strong>'
        </div>
      </div>
    `;
  }

  generateCampaignMeta() {
    actions.syncPerformaxSharedInformation();
    const brandName = document.getElementById('metaBrandName').value;
    const mid = document.getElementById('metaMid').value;
    const brandMasking = document.getElementById('metaBrandMasking').value;

    if (!brandName || !mid || !brandMasking) {
      alert('Please fill all required Basic Information fields (marked with *)');
      return;
    }

    const waWording = document.getElementById('metaWaWording').value;
    if (waWording.length > 950) {
      alert('WhatsApp Release Content exceeds the 950 character limit. Please shorten it.');
      return;
    }

    const campaign = {
      campaign_type: 'Kuponku Meta',
      brand_name: brandName,
      mid: mid,
      brand_masking: brandMasking,
      campaign_period: actions.formatPeriod(document.getElementById('metaStartDate').value, document.getElementById('metaEndDate').value),
      payment_method: document.getElementById('metaPaymentMethod').value,
      location: document.getElementById('metaLocation').value,
      max_redeem: document.getElementById('metaMaxRedeem').value,
      meta_ads: {
        key_visual: document.getElementById('metaAdsKeyVisual').value,
        caption: document.getElementById('metaAdsCaption').value,
        pretext: document.getElementById('metaAdsPretext').value
      },
      customer_journey: {
        instagram_name: document.getElementById('cjInstagramName').value,
        key_visual: document.getElementById('cjKeyVisual').value,
        caption: document.getElementById('cjCaption').value,
        link_cta: document.getElementById('cjLinkCta').value
      },
      whatsapp: {
        campaign_image: document.getElementById('metaWaImage').value,
        campaign_wording: waWording,
        campaign_wording_length: waWording.length
      },
      flow: {
        campaign_image: document.getElementById('metaFlowImage').value,
        highlight_text: document.getElementById('metaFlowHighlight').value,
        promo_screen_wording: document.getElementById('metaFlowWording').value
      },
      after_validation: {
        validation_success: document.getElementById('metaValidationSuccess').value,
        validation_failed: document.getElementById('metaValidationFailed').value
      }
    };

    actions.renderPreviewMeta(campaign);
    window.metaCampaignData = campaign;

    // Auto-generate the PDF in the background: saves to Drive + History (if connected)
    // and caches a blob URL for instant "Preview PDF".
    actions.autoGenerateAndSavePDF('meta', 'metaPreview', campaign);
  }

  renderPreviewMeta(campaign) {
    const waOverLimit = campaign.whatsapp.campaign_wording_length > 950;

    function visualBlock(url, label) {
      if (!url) return `<div class="key-visual-missing">No ${label} provided</div>`;
      const imgSrc = actions.toDirectImageUrl(url);
      return `<img src="${actions.escapeAttr(imgSrc)}" class="key-visual-img" alt="${actions.escapeAttr(label)}" onerror="this.outerHTML='<div class=&quot;key-visual-missing&quot;>⚠️ Image could not be loaded. If this is a Google Drive link, make sure the file is shared as &quot;Anyone with the link&quot;.</div>'">`;
    }

    const html = `
      <div class="preview-section">
        <div class="preview-section-title">Campaign Type</div>
        <div style="font-size:13px; font-weight:600;">Kuponku Meta</div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Brand Information</div>
        <table class="preview-table">
          <tr><td>Brand Name</td><td>${actions.escapeHtml(campaign.brand_name)}</td></tr>
          <tr><td>MID</td><td>${actions.escapeHtml(campaign.mid)}</td></tr>
          <tr><td>Brand Masking</td><td>${actions.escapeHtml(campaign.brand_masking)}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Details</div>
        <table class="preview-table">
          <tr><td>Campaign Period</td><td>${actions.escapeHtml(campaign.campaign_period)}</td></tr>
          <tr><td>Payment Method</td><td>${actions.escapeHtml(campaign.payment_method) || '-'}</td></tr>
          <tr><td>Location</td><td>${actions.escapeHtml(campaign.location) || '-'}</td></tr>
          <tr><td>Max Redeem</td><td>${actions.escapeHtml(campaign.max_redeem) || '-'}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Meta Ads</div>
        <div class="content-block">
          ${visualBlock(campaign.meta_ads.key_visual, 'Key Visual')}
          ${campaign.meta_ads.caption ? `<div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Caption:</div><div class="sms-text" style="margin-bottom:10px;">${actions.escapeHtml(campaign.meta_ads.caption)}</div>` : ''}
          ${campaign.meta_ads.pretext ? `<div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Pretext:</div><div class="sms-text" style="margin-bottom:10px;">${actions.escapeHtml(campaign.meta_ads.pretext)}</div>` : ''}
        </div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">WhatsApp</div>
        <div class="content-block">
          ${visualBlock(campaign.whatsapp.campaign_image, 'Campaign Image')}
          <div class="sms-box">
            <div class="sms-meta">Release Content (${campaign.whatsapp.campaign_wording_length} char)${waOverLimit ? ' <span class="warn">⚠️ OVER 950 CHARS</span>' : ''}</div>
            <div class="sms-text">${actions.renderWaWordingHtml(campaign.whatsapp.campaign_wording)}</div>
          </div>
        </div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Flow</div>
        <div class="content-block">
          ${visualBlock(campaign.flow.campaign_image, 'Campaign Image')}
          ${campaign.flow.highlight_text ? `<div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Flow Title:</div><span class="highlight-pill">${actions.escapeHtml(campaign.flow.highlight_text)}</span><div style="margin-top:10px;"></div>` : ''}
          ${campaign.flow.promo_screen_wording ? `<div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Flow Description:</div><div class="sms-text">${actions.escapeHtml(campaign.flow.promo_screen_wording)}</div>` : ''}
        </div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">After Validation</div>
        <div class="content-block">
          <div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Redeem Content:</div>
          <div class="sms-text" style="margin-bottom:12px;">${actions.escapeHtml(campaign.after_validation.validation_success) || '-'}</div>
          <div style="font-size:13px; color:#6b7280; margin-bottom:6px;">Expired/Ended Content:</div>
          <div class="sms-text">${actions.escapeHtml(campaign.after_validation.validation_failed) || '-'}</div>
        </div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Customer Journey</div>
        <table class="preview-table">
          <tr><td>Nama Instagram</td><td>${actions.escapeHtml(campaign.customer_journey.instagram_name) || '-'}</td></tr>
          <tr><td>Caption</td><td>${actions.escapeHtml(campaign.customer_journey.caption) || '-'}</td></tr>
        </table>
        ${campaign.customer_journey.key_visual ? `<div style="font-size:13px; color:#6b7280; margin:10px 0 6px;">URL Key Visual:</div><a href="${actions.escapeAttr(campaign.customer_journey.key_visual)}" target="_blank" class="preview-link">🔗 ${actions.escapeHtml(campaign.customer_journey.key_visual)}</a>` : ''}
        ${campaign.customer_journey.link_cta ? `<div style="font-size:13px; color:#6b7280; margin:10px 0 6px;">Link CTA:</div><a href="${actions.escapeAttr(campaign.customer_journey.link_cta)}" target="_blank" class="preview-link">🔗 ${actions.escapeHtml(campaign.customer_journey.link_cta)}</a>` : ''}
      </div>

      <div class="preview-section mockup-section">
        <div class="preview-section-title">Campaign Mockup — Customer Journey</div>
        ${actions.buildPerformaxMockup('kuponku-meta', campaign, actions.buildMetaMockup(campaign))}
      </div>
    `;

    document.getElementById('metaPreview').innerHTML = html;
  }

  async downloadJSONMeta() {
    await campaignApi.downloadCampaign(window.metaCampaignData);
  }

  copyPreviewMeta() {
    const content = document.getElementById('metaPreview').innerText;
    navigator.clipboard.writeText(content).then(() => alert('Preview copied to clipboard!'));
  }

  resetFormMeta() {
    document.getElementById('metaBrandName').value = '';
    document.getElementById('metaMid').value = '';
    document.getElementById('metaBrandMasking').value = '';
    document.getElementById('metaBrandSearchInput').value = '';
    actions.clearSelectedBrandMeta();

    document.getElementById('metaStartDate').value = '';
    document.getElementById('metaEndDate').value = '';
    document.getElementById('metaPaymentMethod').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('metaPaymentMethod'));
    document.getElementById('metaLocation').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('metaLocation'));
    document.getElementById('metaMaxRedeem').value = '';

    document.getElementById('metaAdsKeyVisual').value = '';
    document.getElementById('metaAdsCaption').value = '';
    document.getElementById('metaAdsPretext').value = '';
    document.getElementById('metaAdsPretextCount').textContent = '0/80';

    document.getElementById('cjInstagramName').value = '';
    document.getElementById('cjKeyVisual').value = '';
    document.getElementById('cjCaption').value = '';
    document.getElementById('cjCaptionCount').textContent = '0/44';
    document.getElementById('cjLinkCta').value = '';

    document.getElementById('metaWaImage').value = '';
    document.getElementById('metaWaWording').value = '';
    document.getElementById('metaWaCharCount').textContent = '0/950';
    document.getElementById('metaWaCharCount').classList.remove('over');
    document.getElementById('metaWaCharWarning').style.display = 'none';

    document.getElementById('metaFlowImage').value = '';
    document.getElementById('metaFlowHighlight').value = '';
    document.getElementById('metaFlowWording').value = '';

    document.getElementById('metaValidationSuccess').value = '';
    document.getElementById('metaValidationFailed').value = '';

    document.getElementById('metaPreview').innerHTML = '<div class="preview-empty">Preview akan muncul setelah informasi campaign dilengkapi dan Anda memilih Buat preview.</div>';
    window.metaCampaignData = null;
  }
}
