import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class SocialController {
  createMedsosContentSectionHTML(id, data) {
    data = data || {};
    const ctaType = data.ctaType || 'URL';
    return `
      <div class="content-section" id="medsos-content-section-${id}" data-section-id="${id}" data-ctatype="${ctaType}">
        <div class="content-section-header">
          <span class="content-section-title">Campaign Content${data.label ? ' — ' + actions.escapeHtml(data.label) : ''}</span>
          <div class="content-section-actions">
            <button class="icon-btn" onclick="duplicateMedsosContentSection(${id})" title="Duplicate this section">⧉ Duplicate</button>
            <button class="icon-btn danger" onclick="removeMedsosContentSection(${id})" title="Remove this section">🗑 Remove</button>
          </div>
        </div>

        <div class="field">
          <label>Link Content (URL)</label>
          <div class="mc-linkList">${actions.medsosLinkRowsHTML(data.linkContent)}</div>
          <button type="button" class="btn-add-inline" onclick="addMedsosLinkRow(${id})">+ Add Link</button>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Budget <span class="required">*</span></label>
            <input type="text" class="mc-budget" placeholder="e.g. Rp 5.000.000" oninput="formatRupiahInput(this)" value="${actions.escapeAttr(data.budget)}">
          </div>
          <div class="field">
            <label>Keterangan Budget</label>
            <textarea class="mc-budgetDescription" rows="2" placeholder="Tambahkan keterangan untuk budget">${actions.escapeHtml(data.budgetDescription)}</textarea>
          </div>
        </div>

        <div class="field">
          <label>Location</label>
          <textarea class="mc-location" rows="2" placeholder="Masukkan satu atau beberapa lokasi (tekan Enter untuk baris baru)">${actions.escapeHtml(data.location)}</textarea>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Gender</label>
            <select class="mc-gender">
              <option value="Pria"${data.gender === 'Pria' ? ' selected' : ''}>Pria</option>
              <option value="Wanita"${data.gender === 'Wanita' ? ' selected' : ''}>Wanita</option>
              <option value="Pria & Wanita"${data.gender === 'Pria & Wanita' ? ' selected' : ''}>Pria & Wanita</option>
            </select>
          </div>
          <div class="field">
            <label>Age</label>
            <input type="text" class="mc-age" placeholder="e.g. 18-35" value="${actions.escapeAttr(data.age)}">
          </div>
        </div>

        <div class="field">
          <label>CTA</label>
          <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
            <button type="button" class="type-btn mc-cta-URL${ctaType === 'URL' ? ' active' : ''}" onclick="selectMedsosContentCtaType(${id}, 'URL')" style="flex:1;">🔗 URL</button>
            <button type="button" class="type-btn mc-cta-WhatsApp${ctaType === 'WhatsApp' ? ' active' : ''}" onclick="selectMedsosContentCtaType(${id}, 'WhatsApp')" style="flex:1;">💬 WhatsApp</button>
            <button type="button" class="type-btn mc-cta-DMInstagram${ctaType === 'DM Instagram' ? ' active' : ''}" onclick="selectMedsosContentCtaType(${id}, 'DM Instagram')" style="flex:1;">📩 DM Instagram</button>
            <button type="button" class="type-btn mc-cta-InstagramProfile${ctaType === 'Profil Instagram' ? ' active' : ''}" onclick="selectMedsosContentCtaType(${id}, 'Profil Instagram')" style="flex:1 1 180px;">👤 Profil Instagram</button>
          </div>
          <div class="mc-ctaValueField" style="display:${ctaType === 'Profil Instagram' ? 'none' : 'block'};">
            <input type="text" class="mc-ctaValue" placeholder="${ctaType === 'WhatsApp' ? 'e.g. 08123456789' : ctaType === 'DM Instagram' ? 'e.g. kuponku.id' : 'https://example.com/cta'}" value="${actions.escapeAttr(data.ctaValue)}">
          </div>
        </div>

        <div class="field mc-instagramProfileField" style="display:${ctaType === 'Profil Instagram' ? 'block' : 'none'};">
          <label>Link Profil Instagram</label>
          <input type="url" class="mc-instagramProfileLink" placeholder="https://instagram.com/namaprofil" value="${actions.escapeAttr(data.instagramProfileLink)}">
        </div>

        <div class="field mc-pretextField" style="display:${ctaType === 'WhatsApp' ? 'block' : 'none'};">
          <label>Pretext</label>
          <textarea class="mc-pretext" style="height:60px;" placeholder="Pre-filled WhatsApp message...">${actions.escapeHtml(data.pretext)}</textarea>
        </div>

        <div class="field">
          <div class="mc-extraCtaList">${(data.extraCtas || []).map(actions.medsosExtraCtaHTML).join('')}</div>
          <button type="button" class="btn-add-inline" onclick="addMedsosExtraCta(${id})">+ Add CTA</button>
        </div>

        <div class="field">
          <label>Keyword</label>
          <input type="text" class="mc-keyword" placeholder="e.g. PROMO2026" value="${actions.escapeAttr(data.keyword)}">
        </div>

        <!-- Customer Journey (mockup-only — not shown as text in the PDF, see the
             "Campaign Mockup — Customer Journey" phone screenshot instead) -->
        <div class="admin-only-field">
          <div class="field">
            <label>Customer Journey — Nama Instagram</label>
            <input type="text" class="mc-instagramName" placeholder="e.g. kuponku.id" value="${actions.escapeAttr(data.instagramName)}">
          </div>
          <div class="field">
            <label>Customer Journey — Key Visual (URL)</label>
            <input type="url" class="mc-keyVisual" placeholder="https://example.com/image.jpg" value="${actions.escapeAttr(data.keyVisual)}">
          </div>
          <div class="field">
            <div class="field-header">
              <label>Customer Journey — Caption</label>
              <span class="char-count mc-captionCount">${(data.caption || '').length}/100</span>
            </div>
            <textarea class="mc-caption" style="height:60px;" maxlength="100" placeholder="Short caption (max 100 characters)..." oninput="this.closest('.content-section').querySelector('.mc-captionCount').textContent = this.value.length + '/100'">${actions.escapeHtml(data.caption)}</textarea>
          </div>
          <div class="field">
            <div class="mc-extraJourneyList">${(data.extraJourneys || []).map(actions.medsosExtraJourneyHTML).join('')}</div>
            <button type="button" class="btn-add-inline" onclick="addMedsosExtraJourney(${id})">+ Add Customer Journey</button>
          </div>
        </div>
      </div>
    `;
  }

  addMedsosLinkRow(id) {
    const section = document.getElementById('medsos-content-section-' + id);
    const wrap = document.createElement('div');
    wrap.innerHTML = actions.medsosLinkRowHTML('');
    const row = wrap.firstElementChild;
    section.querySelector('.mc-linkList').appendChild(row);
    row.querySelector('input').focus();
  }

  removeMedsosLinkRow(btn) {
    const row = btn.closest('.mc-linkRow');
    const list = row.parentNode;
    if (list.children.length <= 1) { row.querySelector('input').value = ''; return; }
    row.remove();
  }

  collectMedsosLinks(section) {
    return Array.from(section.querySelectorAll('.mc-linkContent')).map(i => i.value.trim()).filter(Boolean).join('\n');
  }

  onMedsosExtraCtaTypeChange(sel) {
    const box = sel.closest('.mc-extraCta');
    box.querySelector('.mc-xcta-value').placeholder = actions.medsosCtaPlaceholder(sel.value);
    box.querySelector('.mc-xcta-pretext').style.display = sel.value === 'WhatsApp' ? 'block' : 'none';
  }

  renumberMedsosExtras(section) {
    section.querySelectorAll('.mc-extraCta').forEach((el, i) => { el.querySelector('.mc-extraTitle').textContent = 'CTA ' + (i + 2); });
    section.querySelectorAll('.mc-extraJourney').forEach((el, i) => { el.querySelector('.mc-extraTitle').textContent = 'Customer Journey ' + (i + 2); });
  }

  addMedsosExtraCta(id) {
    const section = document.getElementById('medsos-content-section-' + id);
    const wrap = document.createElement('div');
    wrap.innerHTML = actions.medsosExtraCtaHTML({});
    const el = wrap.firstElementChild;
    section.querySelector('.mc-extraCtaList').appendChild(el);
    actions.renumberMedsosExtras(section);
    el.querySelector('.mc-xcta-value').focus();
  }

  addMedsosExtraJourney(id) {
    const section = document.getElementById('medsos-content-section-' + id);
    const wrap = document.createElement('div');
    wrap.innerHTML = actions.medsosExtraJourneyHTML({});
    const el = wrap.firstElementChild;
    section.querySelector('.mc-extraJourneyList').appendChild(el);
    actions.renumberMedsosExtras(section);
    el.querySelector('.mc-xj-name').focus();
  }

  removeMedsosExtra(btn, selector) {
    const section = btn.closest('.content-section');
    btn.closest(selector).remove();
    actions.renumberMedsosExtras(section);
  }

  collectMedsosExtraCtas(section) {
    return Array.from(section.querySelectorAll('.mc-extraCta')).map(el => {
      const t = el.querySelector('.mc-xcta-type').value;
      return {
        cta_type: t,
        cta_value: el.querySelector('.mc-xcta-value').value.trim(),
        pretext: t === 'WhatsApp' ? el.querySelector('.mc-xcta-pretext').value : ''
      };
    }).filter(x => x.cta_value);
  }

  collectMedsosExtraJourneys(section) {
    return Array.from(section.querySelectorAll('.mc-extraJourney')).map(el => ({
      instagram_name: el.querySelector('.mc-xj-name').value.trim(),
      key_visual: el.querySelector('.mc-xj-keyVisual').value.trim(),
      caption: el.querySelector('.mc-xj-caption').value
    })).filter(x => x.instagram_name || x.key_visual || x.caption);
  }

  addMedsosContentSection(data) {
    state.medsosContentSectionCount += 1;
    const id = state.medsosContentSectionCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createMedsosContentSectionHTML(id, data);
    const addedSection = wrapper.firstElementChild;
    document.getElementById('medsosContentList').appendChild(addedSection);
    actions.renumberMedsosExtras(addedSection);
  }

  selectMedsosContentCtaType(id, ctaType) {
    const section = document.getElementById('medsos-content-section-' + id);
    section.dataset.ctatype = ctaType;
    section.querySelector('.mc-cta-URL').classList.toggle('active', ctaType === 'URL');
    section.querySelector('.mc-cta-WhatsApp').classList.toggle('active', ctaType === 'WhatsApp');
    section.querySelector('.mc-cta-DMInstagram').classList.toggle('active', ctaType === 'DM Instagram');
    section.querySelector('.mc-cta-InstagramProfile').classList.toggle('active', ctaType === 'Profil Instagram');
    section.querySelector('.mc-pretextField').style.display = ctaType === 'WhatsApp' ? 'block' : 'none';
    section.querySelector('.mc-ctaValueField').style.display = ctaType === 'Profil Instagram' ? 'none' : 'block';
    section.querySelector('.mc-instagramProfileField').style.display = ctaType === 'Profil Instagram' ? 'block' : 'none';
    section.querySelector('.mc-ctaValue').placeholder = ctaType === 'WhatsApp'
      ? 'e.g. 08123456789'
      : ctaType === 'DM Instagram'
        ? 'e.g. kuponku.id'
        : 'https://example.com/cta';
  }

  duplicateMedsosContentSection(id) {
    const section = document.getElementById('medsos-content-section-' + id);
    const data = {
      linkContent: actions.collectMedsosLinks(section),
      location: section.querySelector('.mc-location').value,
      budget: section.querySelector('.mc-budget').value,
      budgetDescription: section.querySelector('.mc-budgetDescription').value,
      gender: section.querySelector('.mc-gender').value,
      age: section.querySelector('.mc-age').value,
      ctaType: section.dataset.ctatype || 'URL',
      ctaValue: section.querySelector('.mc-ctaValue').value,
      instagramProfileLink: section.querySelector('.mc-instagramProfileLink').value,
      pretext: section.querySelector('.mc-pretext').value,
      keyword: section.querySelector('.mc-keyword').value,
      instagramName: section.querySelector('.mc-instagramName').value,
      keyVisual: section.querySelector('.mc-keyVisual').value,
      caption: section.querySelector('.mc-caption').value,
      extraCtas: actions.collectMedsosExtraCtas(section).map(x => ({ ctaType: x.cta_type, ctaValue: x.cta_value, pretext: x.pretext })),
      extraJourneys: actions.collectMedsosExtraJourneys(section).map(x => ({ instagramName: x.instagram_name, keyVisual: x.key_visual, caption: x.caption }))
    };
    actions.addMedsosContentSection(data);
  }

  removeMedsosContentSection(id) {
    const list = document.getElementById('medsosContentList');
    if (list.children.length <= 1) {
      alert('At least one Campaign Content section is required.');
      return;
    }
    const section = document.getElementById('medsos-content-section-' + id);
    if (section) section.remove();
  }

  buildOneMedsosPhone(igName, avatarHtml, c, idx, labelOverride) {
    let imageHtml;
    if (c.key_visual) {
      const imgSrc = actions.toDirectImageUrl(c.key_visual);
      imageHtml = `<img src="${actions.escapeAttr(imgSrc)}" alt="Post Image" onerror="handlePreviewImageError(this, 'ig-post-image-missing', 'Image not loaded (check Drive sharing)')">`;
    } else {
      imageHtml = `<div class="ig-post-image-missing">No key visual</div>`;
    }

    let ctaLabel = 'Learn More';
    let ctaLink = '';
    if (c.cta_type === 'WhatsApp' && c.cta_value) {
      ctaLabel = 'Chat On WhatsApp';
      ctaLink = actions.buildWaMeLink(c.cta_value, c.pretext);
    } else if (c.cta_type === 'DM Instagram') {
      ctaLabel = 'Kunjungi Profil';
      ctaLink = actions.buildInstagramProfileLink(c.cta_value || c.instagram_name);
    } else if (c.cta_type === 'Profil Instagram') {
      ctaLabel = 'Kunjungi Profil Instagram';
      ctaLink = actions.buildInstagramProfileLink(c.instagram_profile_link);
    } else if (c.cta_type === 'URL' && c.cta_value) {
      ctaLabel = 'Learn More';
      ctaLink = c.cta_value;
    }

    const captionText = c.caption || '';

    return `
        <div class="phone" style="width:190px;">
          <div class="phone-frame" style="width:190px; height:400px;">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="ig-header">
                <div class="ig-avatar">${avatarHtml}</div>
                <div class="ig-header-text">
                  <div class="ig-username">${actions.escapeHtml(igName)}</div>
                  <div class="ig-sponsored">Sponsored</div>
                </div>
                <div class="ig-menu-dots">${actions.igIconMenuDotsH('#1a1a1a')}</div>
              </div>
              <div class="ig-post-image-wrap">${imageHtml}</div>
              ${ctaLink
                ? `<a href="${actions.escapeAttr(ctaLink)}" target="_blank" class="ig-cta-bar" style="text-decoration:none;"><span>${actions.escapeHtml(ctaLabel)}</span><span>›</span></a>`
                : `<div class="ig-cta-bar"><span>${actions.escapeHtml(ctaLabel)}</span><span>›</span></div>`
              }
              <div class="ig-actions-row">
                <span>${actions.igIconHeart('#1a1a1a')} 6,961</span>
                <span>${actions.igIconComment('#1a1a1a')} 71</span>
                <span>${actions.igIconShare('#1a1a1a')} 1,886</span>
                <span class="ig-bookmark">${actions.igIconBookmark('#1a1a1a')}</span>
              </div>
              <div class="ig-caption">
                <strong>${actions.escapeHtml(igName)}</strong> ${captionText ? actions.escapeHtml(captionText) + ' ' : ''}<span class="ig-more">... more</span>
              </div>
              <div class="ig-navbar">
                <span>${actions.igIconHome('#1a1a1a')}</span><span>${actions.igIconSearch('#1a1a1a')}</span><span>${actions.igIconAddSquare('#1a1a1a')}</span><span>${actions.igIconReels('#1a1a1a')}</span><span class="ig-profile-dot"></span>
              </div>
            </div>
          </div>
          <div class="phone-caption">${actions.escapeHtml(labelOverride || ('Content ' + (idx + 1)))}</div>
        </div>
    `;
  }

  buildMedsosMockup(campaign) {
    const contents = campaign.campaign_contents || [];
    // One phone per Customer Journey: the section's primary journey plus any extras
    // added with "+ Add Customer Journey". Extras reuse the section's primary CTA.
    const phonesHtml = contents.map((c, idx) => {
      const journeys = [c].concat((c.extra_journeys || []).map(j => Object.assign({}, c, {
        instagram_name: j.instagram_name,
        key_visual: j.key_visual,
        caption: j.caption
      })));
      return journeys.map((jc, j) => {
        const igName = jc.instagram_name || campaign.brand_name || 'yourbrand';
        const initial = actions.escapeHtml((igName[0] || 'B').toUpperCase());
        let avatarHtml;
        if (campaign.brand_logo_url) {
          const logoSrc = actions.toDirectImageUrl(campaign.brand_logo_url);
          avatarHtml = `<img src="${actions.escapeAttr(logoSrc)}" alt="Avatar" onerror="this.parentNode.textContent='${initial}'">`;
        } else {
          avatarHtml = initial;
        }
        const label = journeys.length > 1 ? `Content ${idx + 1} · Journey ${j + 1}` : null;
        return actions.buildOneMedsosPhone(igName, avatarHtml, jc, idx, label);
      }).join('');
    }).join('');
    const anyClickable = contents.some(c =>
      (c.cta_type === 'WhatsApp' && c.cta_value) ||
      (c.cta_type === 'URL' && c.cta_value) ||
      (c.cta_type === 'DM Instagram' && (c.cta_value || c.instagram_name)) ||
      (c.cta_type === 'Profil Instagram' && c.instagram_profile_link)
    );

    return `
      <div class="mockup-hint">Simulated customer journey — likes/comments/shares are illustrative. Each phone reflects its own Campaign Content section.</div>
      ${anyClickable ? `<div class="mockup-instruction" style="max-width:100%; margin:0 0 8px;">Untuk melihat demo Campaign, silakan klik tombol CTA di tiap HP.</div>` : ''}
      <div class="mockup-scroll">
        ${phonesHtml}
      </div>
    `;
  }

  generateCampaignMedsos() {
    const isSales = state.userRole === 'sales';
    const brandName = document.getElementById('medsosBrandName').value.trim();
    const mid = document.getElementById('medsosMid').value.trim();
    const invoiceNumber = document.getElementById('medsosInvoiceNumber').value.trim();
    const linkFanpage = document.getElementById('medsosLinkFanpage').value.trim();

    if (!brandName || !mid) {
      alert('Please fill all required Basic Information fields (Brand Name, MID).');
      return;
    }
    if (!invoiceNumber) {
      alert('Nomor Invoice wajib diisi.');
      return;
    }

    if (isSales) {
      const brandCheck = actions.validateSalesSpreadsheetBrand('medsos');
      if (!brandCheck.valid) {
        alert(brandCheck.message);
        return;
      }
      const dateCheck = actions.validateSalesDateRange('medsosStartDate', 'medsosEndDate', { showIncomplete: true });
      if (!dateCheck.valid) {
        actions.updateSalesDateRangeFeedback('medsosStartDate', 'medsosEndDate', 'medsosDateHint', { showIncomplete: true });
        alert(dateCheck.message);
        return;
      }
      if (!linkFanpage.trim()) {
        alert('Link Fanpage wajib diisi.');
        return;
      }
    }

    const sectionEls = document.querySelectorAll('#medsosContentList .content-section');
    if (sectionEls.length === 0) {
      alert('Please add at least one Campaign Content section.');
      return;
    }
    for (const section of sectionEls) {
      const linkContent = actions.collectMedsosLinks(section);
      const budget = section.querySelector('.mc-budget').value.trim();
      if (!linkContent.trim() || !budget) {
        alert('Please fill all required fields in each Campaign Content section (Link Content, Budget).');
        return;
      }
    }

    const contentSections = [];
    sectionEls.forEach(section => {
      const ctaType = section.dataset.ctatype || 'URL';
      contentSections.push({
        link_content: actions.collectMedsosLinks(section),
        location: section.querySelector('.mc-location').value,
        budget: section.querySelector('.mc-budget').value,
        budget_description: section.querySelector('.mc-budgetDescription').value,
        gender: section.querySelector('.mc-gender').value,
        age: section.querySelector('.mc-age').value,
        cta_type: ctaType,
        cta_value: section.querySelector('.mc-ctaValue').value,
        instagram_profile_link: section.querySelector('.mc-instagramProfileLink').value,
        pretext: ctaType === 'WhatsApp' ? section.querySelector('.mc-pretext').value : '',
        extra_ctas: actions.collectMedsosExtraCtas(section),
        keyword: section.querySelector('.mc-keyword').value,
        instagram_name: isSales ? '' : section.querySelector('.mc-instagramName').value,
        key_visual: isSales ? '' : section.querySelector('.mc-keyVisual').value,
        caption: isSales ? '' : section.querySelector('.mc-caption').value,
        extra_journeys: isSales ? [] : actions.collectMedsosExtraJourneys(section)
      });
    });

    const startDate = document.getElementById('medsosStartDate').value;
    const endDate = document.getElementById('medsosEndDate').value;

    const campaign = {
      campaign_type: 'Medsos',
      brand_name: brandName,
      pt_name: document.getElementById('medsosPtName').value.trim(),
      mid: mid,
      invoice_number: document.getElementById('medsosInvoiceNumber').value,
      goal_campaign: document.getElementById('medsosGoal').value,
      campaign_period: actions.formatPeriod(startDate, endDate),
      placement: document.getElementById('medsosPlacement').value,
      link_fanpage: linkFanpage,
      campaign_contents: contentSections
    };

    if (state.userRole === 'sales') {
      actions.onSalesBriefReady('medsos', campaign);
      return;
    }

    actions.renderPreviewMedsos(campaign);
    window.medsosCampaignData = campaign;

    // Auto-generate the PDF in the background: saves to Drive + History (if connected)
    // and caches a blob URL for instant "Preview PDF".
    actions.autoGenerateAndSavePDF('medsos', 'medsosPreview', campaign);
  }

  renderPreviewMedsos(campaign) {
    let contentBlocksHtml = '';
    campaign.campaign_contents.forEach((c, idx) => {
      contentBlocksHtml += `
        <div class="content-block">
          <div class="content-block-title">Campaign Content ${idx + 1}</div>
          <table class="preview-table">
            <tr><td>Link Content</td><td>${actions.renderMultilineLinks(c.link_content)}</td></tr>
            <tr><td>Location</td><td style="white-space:pre-line;">${actions.escapeHtml(c.location) || '-'}</td></tr>
            <tr><td>Budget</td><td>${actions.escapeHtml(c.budget) || '-'}</td></tr>
            <tr><td>Keterangan Budget</td><td style="white-space:pre-line;">${actions.escapeHtml(c.budget_description) || '-'}</td></tr>
            <tr><td>Gender</td><td>${actions.escapeHtml(c.gender)}</td></tr>
            <tr><td>Age</td><td>${actions.escapeHtml(c.age) || '-'}</td></tr>
            <tr><td>CTA Type</td><td>${actions.escapeHtml(c.cta_type)}</td></tr>
            ${c.cta_type === 'Profil Instagram'
              ? `<tr><td>Link Profil Instagram</td><td>${actions.renderMultilineLinks(c.instagram_profile_link)}</td></tr>`
              : `<tr><td>CTA Value</td><td>${actions.escapeHtml(c.cta_value) || '-'}</td></tr>`}
            ${c.cta_type === 'WhatsApp' ? `<tr><td>Pretext</td><td>${actions.escapeHtml(c.pretext) || '-'}</td></tr>` : ''}
            ${(c.extra_ctas || []).map((x, i) => `
              <tr><td>CTA ${i + 2} Type</td><td>${actions.escapeHtml(x.cta_type)}</td></tr>
              <tr><td>CTA ${i + 2} Value</td><td>${x.cta_type === 'Profil Instagram' ? actions.renderMultilineLinks(x.cta_value) : (actions.escapeHtml(x.cta_value) || '-')}</td></tr>
              ${x.cta_type === 'WhatsApp' && x.pretext ? `<tr><td>CTA ${i + 2} Pretext</td><td>${actions.escapeHtml(x.pretext)}</td></tr>` : ''}
            `).join('')}
            <tr><td>Keyword</td><td>${actions.escapeHtml(c.keyword) || '-'}</td></tr>
            <tr><td>Nama Instagram</td><td>${actions.escapeHtml(c.instagram_name) || '-'}</td></tr>
            ${(c.extra_journeys || []).map((x, i) => `<tr><td>Nama Instagram (Journey ${i + 2})</td><td>${actions.escapeHtml(x.instagram_name) || '-'}</td></tr>`).join('')}
          </table>
        </div>
      `;
    });

    const html = `
      <div class="preview-section">
        <div class="preview-section-title">Campaign Type</div>
        <div style="font-size:13px; font-weight:600;">Medsos</div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Brand Information</div>
        <table class="preview-table">
          <tr><td>Brand Name</td><td>${actions.escapeHtml(campaign.brand_name)}</td></tr>
          <tr><td>Nama PT</td><td>${actions.escapeHtml(campaign.pt_name) || '-'}</td></tr>
          <tr><td>MID</td><td>${actions.escapeHtml(campaign.mid)}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Details</div>
        <table class="preview-table">
          <tr><td>Nomor Invoice</td><td>${actions.escapeHtml(campaign.invoice_number) || '-'}</td></tr>
          <tr><td>Goal Campaign</td><td>${actions.escapeHtml(campaign.goal_campaign) || '-'}</td></tr>
          <tr><td>Campaign Period</td><td>${actions.escapeHtml(campaign.campaign_period) || '-'}</td></tr>
          <tr><td>Placement</td><td>${actions.escapeHtml(campaign.placement) || '-'}</td></tr>
          <tr><td>Link Fanpage</td><td>${campaign.link_fanpage ? `<a href="${actions.escapeAttr(campaign.link_fanpage)}" target="_blank" class="preview-link">🔗 ${actions.escapeHtml(campaign.link_fanpage)}</a>` : '-'}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Content (${campaign.campaign_contents.length})</div>
        ${contentBlocksHtml}
      </div>

      <div class="preview-section mockup-section">
        <div class="preview-section-title">Campaign Mockup — Customer Journey</div>
        ${actions.buildMedsosMockup(campaign)}
      </div>
    `;

    document.getElementById('medsosPreview').innerHTML = html;
  }

  async downloadJSONMedsos() {
    await campaignApi.downloadCampaign(window.medsosCampaignData);
  }

  copyPreviewMedsos() {
    const content = document.getElementById('medsosPreview').innerText;
    navigator.clipboard.writeText(content).then(() => alert('Preview copied to clipboard!'));
  }

  resetFormMedsos() {
    document.getElementById('medsosBrandName').value = '';
    document.getElementById('medsosPtName').value = '';
    document.getElementById('medsosMid').value = '';
    actions.clearSelectedBrandMedsos();

    document.getElementById('medsosInvoiceNumber').value = '';
    document.getElementById('medsosGoal').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('medsosGoal'));
    document.getElementById('medsosStartDate').value = '';
    document.getElementById('medsosEndDate').value = '';
    actions.updateSalesDateRangeFeedback('medsosStartDate', 'medsosEndDate', 'medsosDateHint');
    document.getElementById('medsosPlacement').value = '';
    document.getElementById('medsosLinkFanpage').value = '';

    document.getElementById('medsosContentList').innerHTML = '';
    state.medsosContentSectionCount = 0;
    actions.addMedsosContentSection();

    document.getElementById('medsosPreview').innerHTML = '<div class="preview-empty">Preview akan muncul setelah informasi campaign dilengkapi dan Anda memilih Buat preview &amp; generate CV.</div>';
    window.medsosCampaignData = null;
  }
}
