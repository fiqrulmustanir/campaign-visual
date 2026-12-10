import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class WhatsappController {
  createWlDateRowHTML(sectionId, id, value) {
    return `
      <div class="field-row" id="wl-date-row-${id}" style="align-items:flex-end; margin-bottom:8px;">
        <div class="field" style="flex:1; position:relative; margin-bottom:0;">
          <input type="text" class="wl-date-input" id="wlDate-${id}" placeholder="dd/mm/yyyy" maxlength="10" inputmode="numeric" oninput="formatDateInput(this)" style="padding-right:32px; width:100%;" value="${actions.escapeAttr(value)}">
          <button type="button" class="date-picker-btn" onclick="openDatePicker('wlDate-${id}')" title="Pick a date">📅</button>
          <input type="date" id="wlDate-${id}_native" style="position:absolute; right:8px; top:6px; width:1px; height:1px; opacity:0; border:0; padding:0;" onchange="onNativeDatePicked('wlDate-${id}')" tabindex="-1">
        </div>
        <button type="button" class="icon-btn danger" onclick="removeWlDateRow(${sectionId}, ${id})" title="Remove date" style="margin-bottom:2px;">🗑</button>
      </div>
    `;
  }

  addWlDateRow(sectionId, value) {
    state.wlDateRowCount += 1;
    const id = state.wlDateRowCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createWlDateRowHTML(sectionId, id, value);
    const list = document.getElementById('wl-dates-list-' + sectionId);
    if (list) list.appendChild(wrapper.firstElementChild);
  }

  removeWlDateRow(sectionId, id) {
    const list = document.getElementById('wl-dates-list-' + sectionId);
    if (!list) return;
    if (list.children.length <= 1) {
      alert('At least one campaign date is required.');
      return;
    }
    const row = document.getElementById('wl-date-row-' + id);
    if (row) row.remove();
  }

  selectWlType(wlType) {
    window.wlType = wlType;
    document.getElementById('btn-wl-type-LBA').classList.toggle('active', wlType === 'LBA');
    document.getElementById('btn-wl-type-Targeted').classList.toggle('active', wlType === 'Targeted');
    document.getElementById('wlProfilingSection').style.display = wlType === 'Targeted' ? 'block' : 'none';
    // Long-Lat only means something for LBA (location-based) campaigns, so hide it
    // across every Campaign Content section when the campaign is Targeted.
    document.querySelectorAll('#wlContentList .wl-longLatField').forEach(el => {
      el.style.display = wlType === 'LBA' ? 'block' : 'none';
    });
  }

  selectWlFormat(format) {
    window.wlFormat = format;
    document.getElementById('btn-wl-format-Reguler').classList.toggle('active', format === 'Reguler');
    document.getElementById('btn-wl-format-Carrousel').classList.toggle('active', format === 'Carrousel');
    document.querySelectorAll('#wlContentList .wl-reguler-fields').forEach(el => {
      el.style.display = format === 'Reguler' ? 'block' : 'none';
    });
    document.querySelectorAll('#wlContentList .wl-carrousel-fields').forEach(el => {
      el.style.display = format === 'Carrousel' ? 'block' : 'none';
    });
    if (format === 'Carrousel') {
      // Carrousel needs at least one card per section to be valid — seed any empty one.
      document.querySelectorAll('#wlContentList .wl-content-section').forEach(sec => {
        if (!sec.querySelector('.wl-cards-list').children.length) {
          actions.addWlCard(parseInt(sec.dataset.sectionId, 10));
        }
      });
    }
  }

  updateWlSectionWordingCount(id) {
    const sec = document.getElementById('wl-content-section-' + id);
    if (!sec) return;
    const input = sec.querySelector('.wl-wording');
    const countEl = sec.querySelector('.wl-wordingCount');
    const warnEl = sec.querySelector('.wl-wordingWarning');
    const length = input.value.length;
    countEl.textContent = length + '/980';
    if (length > 980) {
      countEl.classList.add('over');
      warnEl.style.display = 'inline';
      input.style.borderColor = '#dc2626';
    } else {
      countEl.classList.remove('over');
      warnEl.style.display = 'none';
      input.style.borderColor = '';
    }
  }

  toggleWlButton2(id) {
    const sec = document.getElementById('wl-content-section-' + id);
    if (!sec) return;
    const row = sec.querySelector('.wl-button2-row');
    const btn = sec.querySelector('.wl-toggleButton2Btn');
    const showing = row.style.display !== 'none';
    row.style.display = showing ? 'none' : 'block';
    btn.textContent = showing ? '+ Add Second Button' : '- Remove Second Button';
    if (showing) {
      sec.querySelector('.wl-buttonText2').value = '';
      sec.querySelector('.wl-linkCta2').value = '';
    }
  }

  createWlContentSectionHTML(id, data) {
    data = data || {};
    const format = window.wlFormat || 'Reguler';
    const wlType = window.wlType || 'LBA';
    const hasButton2 = !!(data.buttonText2 || data.cta2);
    return `
      <div class="content-section wl-content-section" id="wl-content-section-${id}" data-section-id="${id}">
        <div class="content-section-header">
          <span class="content-section-title">Campaign Content</span>
          <div class="content-section-actions">
            <button class="icon-btn" onclick="duplicateWlContentSection(${id})" title="Duplicate this section">⧉ Duplicate</button>
            <button class="icon-btn danger" onclick="removeWlContentSection(${id})" title="Remove this section">🗑 Remove</button>
          </div>
        </div>

        <div class="wl-reguler-fields" style="display:${format === 'Reguler' ? 'block' : 'none'};">
          <div class="field">
            <label>Key Visual (URL)</label>
            <input type="url" class="wl-keyVisual" placeholder="https://example.com/image.jpg" value="${actions.escapeAttr(data.keyVisual)}">
          </div>
        </div>

        <div class="field">
          <div class="field-header">
            <label>Campaign Wording</label>
            <span>
              <span class="char-count wl-wordingCount">0/980</span>
              <span class="char-warning wl-wordingWarning">Melebihi batas</span>
            </span>
          </div>
          <div class="fmt-toolbar"><button type="button" class="fmt-btn" title="Bold (Ctrl+B)" onmousedown="event.preventDefault()" onclick="waFormat(this,'*')"><strong>B</strong></button><button type="button" class="fmt-btn" title="Italic / miring (Ctrl+I)" onmousedown="event.preventDefault()" onclick="waFormat(this,'_')"><em>I</em></button></div>
          <textarea class="wl-wording" style="height:100px;" maxlength="3000" placeholder="Type the campaign wording... use *text* for bold, _text_ for italic" oninput="updateWlSectionWordingCount(${id})">${actions.escapeHtml(data.wording)}</textarea>
          <div class="field-hint">Tip: blok teks lalu klik <strong>B</strong> (bold) atau <em>I</em> (miring), atau ketik manual <strong>*bold*</strong> dan <em>_miring_</em> — sama seperti format WhatsApp.</div>
        </div>

        <div class="field">
          <label>Periode Campaign <span style="font-weight:400; color:#9ca3af;">(bisa lebih dari 1 tanggal)</span></label>
          <div id="wl-dates-list-${id}"></div>
          <button type="button" class="icon-btn" onclick="addWlDateRow(${id})">+ Add Date</button>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Jumlah Impression</label>
            <input type="text" class="wl-impression" placeholder="e.g. 100000" value="${actions.escapeAttr(data.impression)}">
          </div>
          <div class="field">
            <label>Blast Time</label>
            <input type="text" class="wl-blastTime" placeholder="e.g. 10:00 WIB" value="${actions.escapeAttr(data.blastTime)}">
          </div>
        </div>

        <div class="field">
          <label>Lokasi</label>
          <div style="display:flex; gap:6px; margin-bottom:6px;">
            <button type="button" class="icon-btn" onclick="applyListFormat(this, 'bullet')" title="Bullet list">• Bullet</button>
            <button type="button" class="icon-btn" onclick="applyListFormat(this, 'number')" title="Numbered list">1. Number</button>
          </div>
          <textarea class="wl-location" style="height:70px;" placeholder="Jakarta Selatan&#10;Bandung" onkeydown="handleListContinueKeydown(this, event)">${actions.escapeHtml(data.location)}</textarea>
          <div class="field-hint">Satu lokasi per baris. Klik Bullet / Number untuk membuat list (opsional).</div>
        </div>

        <div class="field wl-longLatField" style="display:${wlType === 'LBA' ? 'block' : 'none'};">
          <label>Long-Lat</label>
          <input type="text" class="wl-longLat" placeholder="e.g. -6.229728, 106.829993" value="${actions.escapeAttr(data.longLat)}">
        </div>

        <div class="wl-reguler-fields" style="display:${format === 'Reguler' ? 'block' : 'none'};">
          <div class="field-row">
            <div class="field">
              <label>Button Text 1</label>
              <input type="text" class="wl-buttonText1" placeholder="e.g. Belanja Sekarang" value="${actions.escapeAttr(data.buttonText1)}">
            </div>
            <div class="field">
              <label>Link CTA 1</label>
              <input type="url" class="wl-linkCta1" placeholder="https://example.com" value="${actions.escapeAttr(data.cta1)}">
            </div>
          </div>
          <div class="wl-button2-row" style="display:${hasButton2 ? 'block' : 'none'};">
            <div class="field-row">
              <div class="field">
                <label>Button Text 2</label>
                <input type="text" class="wl-buttonText2" placeholder="e.g. Info Lebih Lanjut" value="${actions.escapeAttr(data.buttonText2)}">
              </div>
              <div class="field">
                <label>Link CTA 2</label>
                <input type="url" class="wl-linkCta2" placeholder="https://example.com" value="${actions.escapeAttr(data.cta2)}">
              </div>
            </div>
          </div>
          <button type="button" class="icon-btn wl-toggleButton2Btn" onclick="toggleWlButton2(${id})">${hasButton2 ? '- Remove Second Button' : '+ Add Second Button'}</button>
        </div>

        <div class="wl-carrousel-fields" style="display:${format === 'Carrousel' ? 'block' : 'none'};">
          <div class="wl-cards-list"></div>
          <div class="add-section-row">
            <button class="btn-add-section" onclick="addWlCard(${id})">+ Add Card</button>
          </div>
        </div>
      </div>
    `;
  }

  renumberWlContentSections() {
    document.querySelectorAll('#wlContentList .wl-content-section').forEach((sec, idx) => {
      const title = sec.querySelector('.content-section-title');
      if (title) title.textContent = 'Campaign Content ' + (idx + 1);
    });
  }

  addWlContentSection(data) {
    state.wlContentSectionCount += 1;
    const id = state.wlContentSectionCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createWlContentSectionHTML(id, data);
    document.getElementById('wlContentList').appendChild(wrapper.firstElementChild);
    actions.updateWlSectionWordingCount(id);

    const campaignDates = (data && data.campaignDates) || [];
    if (campaignDates.length) {
      campaignDates.forEach(d => actions.addWlDateRow(id, d));
    } else {
      actions.addWlDateRow(id);
    }

    const cards = (data && data.cards) || [];
    if (cards.length) {
      cards.forEach(c => actions.addWlCard(id, c));
    } else if ((window.wlFormat || 'Reguler') === 'Carrousel') {
      actions.addWlCard(id);
    }
    actions.renumberWlContentSections();
  }

  duplicateWlContentSection(id) {
    const sec = document.getElementById('wl-content-section-' + id);
    if (!sec) return;
    const cards = Array.from(sec.querySelectorAll('.wl-card')).map(card => ({
      image: card.querySelector('.wc-image').value,
      promoWording: card.querySelector('.wc-promoWording').value,
      buttonText1: card.querySelector('.wc-buttonText1').value,
      cta1: card.querySelector('.wc-cta1').value,
      buttonText2: card.querySelector('.wc-buttonText2').value,
      cta2: card.querySelector('.wc-cta2').value
    }));
    const campaignDates = Array.from(sec.querySelectorAll('.wl-date-input')).map(el => el.value.trim()).filter(Boolean);
    actions.addWlContentSection({
      keyVisual: sec.querySelector('.wl-keyVisual').value,
      wording: sec.querySelector('.wl-wording').value,
      campaignDates: campaignDates,
      location: sec.querySelector('.wl-location').value,
      longLat: sec.querySelector('.wl-longLat').value,
      blastTime: sec.querySelector('.wl-blastTime').value,
      impression: sec.querySelector('.wl-impression').value,
      buttonText1: sec.querySelector('.wl-buttonText1').value,
      cta1: sec.querySelector('.wl-linkCta1').value,
      buttonText2: sec.querySelector('.wl-buttonText2').value,
      cta2: sec.querySelector('.wl-linkCta2').value,
      cards: cards
    });
  }

  removeWlContentSection(id) {
    const list = document.getElementById('wlContentList');
    if (list.querySelectorAll('.wl-content-section').length <= 1) {
      alert('At least one Campaign Content section is required.');
      return;
    }
    const sec = document.getElementById('wl-content-section-' + id);
    if (sec) sec.remove();
    actions.renumberWlContentSections();
  }

  createWlCardHTML(id, data) {
    data = data || {};
    const hasButton2 = !!(data.buttonText2 || data.cta2);
    return `
      <div class="content-section wl-card" id="wl-card-${id}" data-section-id="${id}">
        <div class="content-section-header">
          <span class="content-section-title">Card</span>
          <div class="content-section-actions">
            <button class="icon-btn" onclick="duplicateWlCard(${id})" title="Duplicate this card">⧉ Duplicate</button>
            <button class="icon-btn danger" onclick="removeWlCard(${id})" title="Remove this card">🗑 Remove</button>
          </div>
        </div>

        <div class="field">
          <label>Campaign Image (URL)</label>
          <input type="url" class="wc-image" placeholder="https://example.com/image.jpg" value="${actions.escapeAttr(data.image)}">
        </div>

        <div class="field">
          <label>Promo Wording</label>
          <div class="fmt-toolbar"><button type="button" class="fmt-btn" title="Bold (Ctrl+B)" onmousedown="event.preventDefault()" onclick="waFormat(this,'*')"><strong>B</strong></button><button type="button" class="fmt-btn" title="Italic / miring (Ctrl+I)" onmousedown="event.preventDefault()" onclick="waFormat(this,'_')"><em>I</em></button></div>
          <textarea class="wc-promoWording" style="height:70px;" placeholder="Promo wording for this card... use *text* for bold, _text_ for italic">${actions.escapeHtml(data.promoWording)}</textarea>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Button Text 1</label>
            <input type="text" class="wc-buttonText1" placeholder="e.g. Belanja Sekarang" value="${actions.escapeAttr(data.buttonText1)}">
          </div>
          <div class="field">
            <label>CTA 1</label>
            <input type="url" class="wc-cta1" placeholder="https://example.com" value="${actions.escapeAttr(data.cta1)}">
          </div>
        </div>
        <div class="wc-button2-row" style="display:${hasButton2 ? 'block' : 'none'};">
          <div class="field-row">
            <div class="field">
              <label>Button Text 2</label>
              <input type="text" class="wc-buttonText2" placeholder="e.g. Info Lebih Lanjut" value="${actions.escapeAttr(data.buttonText2)}">
            </div>
            <div class="field">
              <label>CTA 2</label>
              <input type="url" class="wc-cta2" placeholder="https://example.com" value="${actions.escapeAttr(data.cta2)}">
            </div>
          </div>
        </div>
        <button type="button" class="icon-btn wc-toggleButton2Btn" onclick="toggleWlCardButton2(${id})">${hasButton2 ? '- Remove Second Button' : '+ Add Second Button'}</button>
      </div>
    `;
  }

  renumberWlCards(sec) {
    if (!sec) return;
    sec.querySelectorAll('.wl-card').forEach((card, idx) => {
      const title = card.querySelector('.content-section-title');
      if (title) title.textContent = 'Card ' + (idx + 1);
    });
  }

  addWlCard(sectionId, data) {
    const sec = document.getElementById('wl-content-section-' + sectionId);
    if (!sec) return;
    state.wlCardCount += 1;
    const id = state.wlCardCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createWlCardHTML(id, data);
    sec.querySelector('.wl-cards-list').appendChild(wrapper.firstElementChild);
    actions.renumberWlCards(sec);
  }

  toggleWlCardButton2(id) {
    const card = document.getElementById('wl-card-' + id);
    if (!card) return;
    const row = card.querySelector('.wc-button2-row');
    const btn = card.querySelector('.wc-toggleButton2Btn');
    const showing = row.style.display !== 'none';
    row.style.display = showing ? 'none' : 'block';
    btn.textContent = showing ? '+ Add Second Button' : '- Remove Second Button';
    if (showing) {
      card.querySelector('.wc-buttonText2').value = '';
      card.querySelector('.wc-cta2').value = '';
    }
  }

  duplicateWlCard(id) {
    const card = document.getElementById('wl-card-' + id);
    if (!card) return;
    const sec = card.closest('.wl-content-section');
    if (!sec) return;
    actions.addWlCard(parseInt(sec.dataset.sectionId, 10), {
      image: card.querySelector('.wc-image').value,
      promoWording: card.querySelector('.wc-promoWording').value,
      buttonText1: card.querySelector('.wc-buttonText1').value,
      cta1: card.querySelector('.wc-cta1').value,
      buttonText2: card.querySelector('.wc-buttonText2').value,
      cta2: card.querySelector('.wc-cta2').value
    });
  }

  removeWlCard(id) {
    const card = document.getElementById('wl-card-' + id);
    if (!card) return;
    const sec = card.closest('.wl-content-section');
    if (sec && sec.querySelectorAll('.wl-card').length <= 1) {
      alert('At least one Card is required for Carrousel format.');
      return;
    }
    card.remove();
    actions.renumberWlCards(sec);
  }

  buildWlMockup(campaign) {
    // WhatsApp broadcasts for this channel are actually sent from Telkomsel's
    // verified WhatsApp Business account, not the brand itself — the brand only
    // shows up inside the message content (image/wording). The chat header name
    // reflects the Masking field from Campaign Details, falling back to the
    // Telkomsel default if it was left blank.
    const waSenderName = campaign.masking || 'Telkomsel Promo & Rewards';
    const optOutText = 'Penawaran bermanfaat? Jika tdk, sms stop tselpromorwd ke 8000';
    const avatarHtml = actions.waIconTelkomselAvatar();

    function waImage(url, label) {
      if (!url) return `<div class="wa-card-image-missing">No ${label}</div>`;
      const imgSrc = actions.toDirectImageUrl(url);
      return `<img src="${actions.escapeAttr(imgSrc)}" alt="${actions.escapeAttr(label)}" onerror="this.outerHTML='<div class=&quot;wa-card-image-missing&quot;>Image not loaded (check Drive sharing)</div>'">`;
    }

    function waButtons(buttons) {
      if (!buttons || !buttons.length) return '';
      return `<div class="wa-card-buttons">${buttons.map(b => {
        const label = b.text || 'Learn More';
        return b.cta
          ? `<a href="${actions.escapeAttr(b.cta)}" target="_blank" class="wa-card-button">${actions.waIconLink('#039be5')}<span>${actions.escapeHtml(label)}</span></a>`
          : `<div class="wa-card-button"><span>${actions.escapeHtml(label)}</span></div>`;
      }).join('')}</div>`;
    }

    // Satu body chat per Campaign Content (ct): Reguler = key visual + wording + button,
    // Carrousel = bubble wording + kartu-kartu geser.
    function buildBody(ct) {
      if (campaign.format === 'Carrousel') {
        const cardsHtml = (ct.cards || []).map(c => `
          <div class="wa-carousel-card">
            <div class="wa-card-image">${waImage(c.image, 'Campaign Image')}</div>
            <div class="wa-carousel-caption">${actions.renderWaWordingHtml(c.promo_wording)}</div>
            ${waButtons(c.buttons)}
          </div>
        `).join('');

        return `
          <div class="wa-card wa-card-text-only">
            <div class="wa-card-body">
              <div class="wa-card-wording">${actions.waWordingBlock(ct.wording)}</div>
              <div class="wa-optout">${optOutText}</div>
            </div>
          </div>
          <div class="wa-carousel-scroll">${cardsHtml}</div>
        `;
      }
      // Menampilkan baris CTA hanya bila button benar-benar diisi pada Campaign Content ini;
      // kalau kosong, baris dibiarkan kosong (tidak mengarang link placeholder).
      return `
        <div class="wa-card">
          <div class="wa-card-image">${waImage(ct.key_visual, 'Key Visual')}</div>
          <div class="wa-card-body">
            <div class="wa-card-wording">${actions.waWordingBlock(ct.wording)}</div>
            <div class="wa-optout">${optOutText}</div>
          </div>
          ${waButtons(ct.buttons)}
        </div>
      `;
    }

    // Jumlah mockup mengikuti jumlah Campaign Content. Campaign lama (sebelum multi-content)
    // hanya menyimpan satu konten di level campaign, jadi dianggap satu konten.
    const wlContents = Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length
      ? campaign.campaign_contents
      : [campaign];
    const total = wlContents.length;

    const phonesHtml = wlContents.map((ct, idx) => `
        <div class="phone" style="width:200px;">
          <div class="phone-frame" style="width:200px; height:420px;">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="wa-header">
                <span class="wa-back">${actions.waIconBack('#ffffff')}</span>
                <div class="wa-avatar">${avatarHtml}</div>
                <div class="wa-header-text">${actions.escapeHtml(waSenderName)}${actions.waIconVerifiedBadge()}</div>
                <span class="wa-menu-dots">${actions.waIconMenuDots('#ffffff')}</span>
              </div>
              <div class="wa-chat-bg">
                ${buildBody(ct)}
              </div>
              <div class="wa-input-bar">
                <span>${actions.waIconSmiley('#8e8e8e')}</span><span class="wa-input-field">Message</span><span>${actions.waIconPaperclip('#8e8e8e')}</span><span>${actions.waIconCamera('#8e8e8e')}</span><span class="wa-mic">${actions.waIconMic('#8e8e8e')}</span>
              </div>
            </div>
          </div>
          <div class="phone-caption">${total > 1 ? 'Campaign Content ' + (idx + 1) : 'WhatsApp'}</div>
        </div>`).join('');

    return `
      <div class="mockup-hint">Simulated customer journey — the opt-out line is standard illustrative boilerplate.${total > 1 ? ' Menampilkan ' + total + ' mockup sesuai jumlah Campaign Content.' : ''}</div>
      <div class="mockup-scroll">${phonesHtml}
      </div>
    `;
  }

  generateCampaignWl() {
    actions.syncPerformaxSharedInformation();
    const brandName = document.getElementById('wlBrandName').value;
    const mid = document.getElementById('wlMid').value;

    if (!brandName || !mid) {
      alert('Please fill all required Basic Information fields (Brand Name, MID).');
      return;
    }

    const wlType = window.wlType || 'LBA';
    const format = window.wlFormat || 'Reguler';
    const masking = document.getElementById('wlMasking').value;

    // Profiling (Targeted only) — all fields optional, only stored if at least one is filled
    let profiling = null;
    if (wlType === 'Targeted') {
      const gender = document.getElementById('wlProfilingGender').value;
      const age = document.getElementById('wlProfilingAge').value;
      const arpu = document.getElementById('wlProfilingArpu').value;
      const os = document.getElementById('wlProfilingOs').value;
      const cardBrand = document.getElementById('wlProfilingCardBrand').value;
      if (gender || age || arpu || os || cardBrand) {
        profiling = { gender: gender, age: age, arpu: arpu, operating_system: os, card_brand: cardBrand };
      }
    }

    // Collect every Campaign Content section (one per lokasi). Each carries its own
    // wording, lokasi, Jumlah Impression, and format-specific fields.
    const sectionEls = document.querySelectorAll('#wlContentList .wl-content-section');
    if (sectionEls.length === 0) {
      alert('Please add at least one Campaign Content section.');
      return;
    }

    const contents = [];
    for (let i = 0; i < sectionEls.length; i++) {
      const sec = sectionEls[i];
      const label = 'Campaign Content ' + (i + 1);

      const wording = sec.querySelector('.wl-wording').value;
      if (!wording) {
        alert('Please fill Campaign Wording in ' + label + '.');
        return;
      }
      const location = sec.querySelector('.wl-location').value;
      const longLat = wlType === 'LBA' ? sec.querySelector('.wl-longLat').value : '';
      const blastTime = sec.querySelector('.wl-blastTime').value;
      const impression = sec.querySelector('.wl-impression').value;

      const campaignDates = Array.from(sec.querySelectorAll('.wl-date-input')).map(el => el.value.trim()).filter(Boolean);
      if (campaignDates.length === 0) {
        alert('Please fill at least one Campaign Date in ' + label + '.');
        return;
      }

      if (format === 'Reguler') {
        const keyVisual = sec.querySelector('.wl-keyVisual').value;
        if (!keyVisual) {
          alert('Please fill Key Visual in ' + label + '.');
          return;
        }
        const buttons = [];
        const bt1 = sec.querySelector('.wl-buttonText1').value;
        const cta1 = sec.querySelector('.wl-linkCta1').value;
        if (bt1 || cta1) buttons.push({ text: bt1, cta: cta1 });
        if (sec.querySelector('.wl-button2-row').style.display !== 'none') {
          const bt2 = sec.querySelector('.wl-buttonText2').value;
          const cta2 = sec.querySelector('.wl-linkCta2').value;
          if (bt2 || cta2) buttons.push({ text: bt2, cta: cta2 });
        }
        contents.push({
          key_visual: keyVisual,
          wording: wording,
          wording_length: wording.length,
          campaign_dates: campaignDates,
          location: location,
          long_lat: longLat,
          blast_time: blastTime,
          impression: impression,
          buttons: buttons
        });
      } else {
        const cardEls = sec.querySelectorAll('.wl-card');
        if (cardEls.length === 0) {
          alert('Please add at least one Card in ' + label + '.');
          return;
        }
        const cards = [];
        for (const card of cardEls) {
          const image = card.querySelector('.wc-image').value;
          if (!image.trim()) {
            alert('Please fill Campaign Image for each Card in ' + label + '.');
            return;
          }
          const buttons = [];
          const bt1 = card.querySelector('.wc-buttonText1').value;
          const cta1 = card.querySelector('.wc-cta1').value;
          if (bt1 || cta1) buttons.push({ text: bt1, cta: cta1 });
          if (card.querySelector('.wc-button2-row').style.display !== 'none') {
            const bt2 = card.querySelector('.wc-buttonText2').value;
            const cta2 = card.querySelector('.wc-cta2').value;
            if (bt2 || cta2) buttons.push({ text: bt2, cta: cta2 });
          }
          cards.push({
            image: image,
            promo_wording: card.querySelector('.wc-promoWording').value,
            buttons: buttons
          });
        }
        contents.push({
          wording: wording,
          wording_length: wording.length,
          campaign_dates: campaignDates,
          location: location,
          long_lat: longLat,
          blast_time: blastTime,
          impression: impression,
          cards: cards
        });
      }
    }

    // The mockup builder (and older saved campaigns) read the content fields straight
    // off the campaign object, so keep the first section's fields mirrored at the top
    // level alongside the full campaign_contents array. Its per-section `impression`
    // is dropped from that mirror so it can't overwrite the campaign-level
    // "Jumlah Impression" from Campaign Details.
    const contentData = Object.assign({}, contents[0]);
    delete contentData.impression;

    const campaign = Object.assign({
      campaign_type: wlType === 'LBA' ? 'WhatsApp LBA' : 'WhatsApp Targeted',
      wl_type: wlType,
      format: format,
      brand_name: brandName,
      mid: mid,
      masking: masking,
      invoice_number: document.getElementById('wlInvoiceNumber').value,
      price_impression: document.getElementById('wlPriceImpression').value,
      budget: document.getElementById('wlBudget').value,
      impression: document.getElementById('wlImpression').value,
      // Reused by the History/Drive-folder-by-date logic, which expects a single date —
      // uses the first campaign date of the first Campaign Content section.
      campaign_period: (contents[0].campaign_dates && contents[0].campaign_dates[0]) || '',
      uat_number: document.getElementById('wlUatNumber').value,
      whitelist_number: document.getElementById('wlWhitelistNumber').value,
      profiling: profiling
    }, contentData, { campaign_contents: contents });

    actions.renderPreviewWl(campaign);
    window.wlCampaignData = campaign;

    actions.autoGenerateAndSavePDF('wl', 'wlPreview', campaign);
  }

  renderPreviewWl(campaign) {
    function visualBlockWl(url, label) {
      if (!url) return `<div class="key-visual-missing">No ${label} provided</div>`;
      const imgSrc = actions.toDirectImageUrl(url);
      return `<img src="${actions.escapeAttr(imgSrc)}" class="key-visual-img" alt="${actions.escapeAttr(label)}" onerror="this.outerHTML='<div class=&quot;key-visual-missing&quot;>⚠️ Image could not be loaded. If this is a Google Drive link, make sure the file is shared as &quot;Anyone with the link&quot;.</div>'">`;
    }

    const profilingRows = [];
    if (campaign.profiling) {
      const p = campaign.profiling;
      if (p.gender) profilingRows.push(`<tr><td>Gender</td><td>${actions.escapeHtml(p.gender)}</td></tr>`);
      if (p.age) profilingRows.push(`<tr><td>Usia</td><td>${actions.escapeHtml(p.age)}</td></tr>`);
      if (p.arpu) profilingRows.push(`<tr><td>ARPU</td><td>${actions.escapeHtml(p.arpu)}</td></tr>`);
      if (p.operating_system) profilingRows.push(`<tr><td>Operating System</td><td>${actions.escapeHtml(p.operating_system)}</td></tr>`);
      if (p.card_brand) profilingRows.push(`<tr><td>Card Brand</td><td>${actions.escapeHtml(p.card_brand)}</td></tr>`);
    }

    const buttonsRowsHtml = (buttons) => buttons.map((b, i) => {
      const label = b.text || `Button ${i + 1}`;
      const valueHtml = b.cta
        ? `<a href="${actions.escapeAttr(b.cta)}" target="_blank" class="preview-link">🔗 ${actions.escapeHtml(label)}</a>`
        : (actions.escapeHtml(label) || '-');
      return `<tr><td>Button ${i + 1}</td><td>${valueHtml}</td></tr>`;
    }).join('');

    // Legacy campaigns (saved before multi-section support) only have a single content
    // block stored flat on the campaign object — treat those as a one-item list, minus
    // the campaign-level `impression` so it isn't shown again as a per-section figure.
    const wlContents = Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length
      ? campaign.campaign_contents
      : [Object.assign({}, campaign, { impression: '' })];

    let contentHtml = '';
    wlContents.forEach((ct, idx) => {
      const overLimit = ct.wording_length > 980;
      const heading = `Campaign Content ${idx + 1} — ${actions.escapeHtml(campaign.format)}`;
      const metaRows = `
        <tr><td>Periode Campaign</td><td>${actions.escapeHtml(Array.isArray(ct.campaign_dates) ? ct.campaign_dates.join(', ') : '') || '-'}</td></tr>
        <tr><td>Lokasi</td><td style="white-space:pre-line;">${actions.escapeHtml(ct.location) || '-'}</td></tr>
        ${campaign.wl_type === 'LBA' && ct.long_lat ? `<tr><td>Long-Lat</td><td>${actions.escapeHtml(ct.long_lat)}</td></tr>` : ''}
        <tr><td>Blast Time</td><td>${actions.escapeHtml(ct.blast_time) || '-'}</td></tr>
        <tr><td>Jumlah Impression</td><td>${actions.escapeHtml(ct.impression) || '-'}</td></tr>
      `;

      if (campaign.format === 'Reguler') {
        contentHtml += `
          <div class="preview-section">
            <div class="preview-section-title">${heading}</div>
            ${visualBlockWl(ct.key_visual, 'Key Visual')}
            <div class="sms-box" style="margin-top:10px;">
              <div class="sms-meta">Campaign Wording (${ct.wording_length} char)${overLimit ? ' <span class="warn">⚠️ OVER 980 CHARS</span>' : ''}</div>
              <div class="sms-text">${actions.escapeHtml(ct.wording)}</div>
            </div>
            <table class="preview-table" style="margin-top:10px;">
              ${metaRows}
              ${buttonsRowsHtml(ct.buttons || [])}
            </table>
          </div>
        `;
      } else {
        let cardsHtml = '';
        (ct.cards || []).forEach((c, cIdx) => {
          cardsHtml += `
            <div class="content-block">
              <div class="content-block-title">Card ${cIdx + 1}</div>
              ${visualBlockWl(c.image, 'Campaign Image')}
              <div class="sms-text" style="margin:8px 0;">${actions.escapeHtml(c.promo_wording)}</div>
              <table class="preview-table">
                ${buttonsRowsHtml(c.buttons || [])}
              </table>
            </div>
          `;
        });
        contentHtml += `
          <div class="preview-section">
            <div class="preview-section-title">${heading}</div>
            <div class="sms-box">
              <div class="sms-meta">Campaign Wording (${ct.wording_length} char)${overLimit ? ' <span class="warn">⚠️ OVER 980 CHARS</span>' : ''}</div>
              <div class="sms-text">${actions.escapeHtml(ct.wording)}</div>
            </div>
            <table class="preview-table" style="margin:10px 0;">
              ${metaRows}
            </table>
            ${cardsHtml}
          </div>
        `;
      }
    });

    const html = `
      <div class="preview-section">
        <div class="preview-section-title">Campaign Type</div>
        <div style="font-size:13px; font-weight:600;">${actions.escapeHtml(campaign.campaign_type)} — ${actions.escapeHtml(campaign.format)}</div>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Brand Information</div>
        <table class="preview-table">
          <tr><td>Brand Name</td><td>${actions.escapeHtml(campaign.brand_name)}</td></tr>
          <tr><td>MID</td><td>${actions.escapeHtml(campaign.mid)}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Details</div>
        <table class="preview-table">
          <tr><td>Masking</td><td>${actions.escapeHtml(campaign.masking) || '-'}</td></tr>
          <tr><td>Nomor Invoice</td><td>${actions.escapeHtml(campaign.invoice_number) || '-'}</td></tr>
          <tr><td>Harga Per Impression</td><td>${actions.escapeHtml(campaign.price_impression) || '-'}</td></tr>
          <tr><td>Budget</td><td>${actions.escapeHtml(campaign.budget) || '-'}</td></tr>
          <tr><td>Jumlah Impression</td><td>${actions.escapeHtml(campaign.impression) || '-'}</td></tr>
          <tr><td>Nomor UAT</td><td>${actions.escapeHtml(campaign.uat_number) || '-'}</td></tr>
          <tr><td>Nomor Whitelist</td><td>${actions.escapeHtml(campaign.whitelist_number) || '-'}</td></tr>
        </table>
      </div>

      ${profilingRows.length ? `
      <div class="preview-section">
        <div class="preview-section-title">Profiling</div>
        <table class="preview-table">${profilingRows.join('')}</table>
      </div>` : ''}

      ${contentHtml}

      <div class="preview-section mockup-section">
        <div class="preview-section-title">Campaign Mockup — Customer Journey</div>
        ${actions.buildPerformaxMockup('whatsapp-lba', campaign, actions.buildWlMockup(campaign))}
      </div>
    `;

    document.getElementById('wlPreview').innerHTML = html;
  }

  async downloadJSONWl() {
    await campaignApi.downloadCampaign(window.wlCampaignData);
  }

  copyPreviewWl() {
    const content = document.getElementById('wlPreview').innerText;
    navigator.clipboard.writeText(content).then(() => alert('Preview copied to clipboard!'));
  }

  resetFormWl() {
    document.getElementById('wlBrandName').value = '';
    document.getElementById('wlMid').value = '';
    document.getElementById('wlBrandSearchInput').value = '';
    actions.clearSelectedBrandWl();

    document.getElementById('wlMasking').value = '';
    actions.syncPresetFieldVisibility(document.getElementById('wlMasking'));

    document.getElementById('wlInvoiceNumber').value = '';
    document.getElementById('wlPriceImpression').value = '';
    document.getElementById('wlBudget').value = '';
    document.getElementById('wlImpression').value = '';

    state.wlDateRowCount = 0;

    document.getElementById('wlUatNumber').value = '';
    document.getElementById('wlWhitelistNumber').value = '';

    actions.selectWlType('LBA');
    actions.selectWlFormat('Reguler');

    document.getElementById('wlProfilingGender').value = '';
    document.getElementById('wlProfilingAge').value = '';
    document.getElementById('wlProfilingArpu').value = '';
    document.getElementById('wlProfilingOs').value = '';
    document.getElementById('wlProfilingCardBrand').value = '';

    document.getElementById('wlContentList').innerHTML = '';
    state.wlContentSectionCount = 0;
    state.wlCardCount = 0;
    actions.addWlContentSection();

    document.getElementById('wlPreview').innerHTML = '<div class="preview-empty">Preview akan muncul setelah informasi campaign dilengkapi dan Anda memilih Buat preview.</div>';
    window.wlCampaignData = null;
  }
}
