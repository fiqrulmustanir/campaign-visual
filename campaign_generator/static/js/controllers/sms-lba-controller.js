import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class SmsLbaController {
  createLbaContentSectionHTML(id, data) {
    data = data || {};
    const subType = state.lbaSubType;
    return `
      <div class="content-section" id="lba-content-section-${id}" data-section-id="${id}">
        <div class="content-section-header">
          <span class="content-section-title">Campaign Content${data.label ? ' — ' + actions.escapeHtml(data.label) : ''}</span>
          <div class="content-section-actions">
            <button class="icon-btn" onclick="duplicateLbaContentSection(${id})" title="Duplicate this section">⧉ Duplicate</button>
            <button class="icon-btn danger" onclick="removeLbaContentSection(${id})" title="Remove this section">🗑 Remove</button>
          </div>
        </div>

        <div class="field">
          <label>Sender <span class="required">*</span></label>
          <input type="text" class="lc-sender" placeholder="e.g. INFO" value="${actions.escapeAttr(data.sender)}">
        </div>

        <div class="field">
          <div class="field-header">
            <label>Wording <span class="required">*</span></label>
            <span class="admin-only-inline">
              <span class="char-count lc-wordingCount">0/160</span>
              <span class="char-warning lc-wordingWarning">Melebihi batas</span>
            </span>
          </div>
          <textarea class="lc-wording" style="height:80px;"${state.userRole === 'sales' ? '' : ' maxlength="500"'} placeholder="Type the SMS message...">${actions.escapeHtml(data.wording)}</textarea>
        </div>

        <div class="field-row">
          <div class="field">
            <label>ARPU</label>
            <input type="text" class="lc-arpu" placeholder="e.g. High" value="${actions.escapeAttr(data.arpu)}">
          </div>
          <div class="field">
            <label>Impression</label>
            <input type="text" class="lc-impression" placeholder="e.g. 100000" value="${actions.escapeAttr(data.impression)}">
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Delivery Date <span class="required sales-only-inline">*</span></label>
            <div style="position:relative;">
              <input type="text" class="lc-deliveryDate" id="lbaDeliveryDate-${id}" placeholder="dd/mm/yyyy" maxlength="10" inputmode="numeric" oninput="formatSalesSingleDateInput(this)" onblur="updateSalesSingleDateFeedback(this, { showIncomplete: true })" style="padding-right:32px; width:100%;" value="${actions.escapeAttr(data.deliveryDate)}">
              <button type="button" class="date-picker-btn" onclick="openDatePicker('lbaDeliveryDate-${id}')" title="Pilih tanggal">${actions.calendarIconSvg()}</button>
              <input type="date" id="lbaDeliveryDate-${id}_native" style="position:absolute; right:8px; top:6px; width:1px; height:1px; opacity:0; border:0; padding:0;" onchange="onNativeDatePicked('lbaDeliveryDate-${id}')" tabindex="-1">
            </div>
            <small class="field-hint sales-only-field lc-dateHint" style="display:block; margin-top:5px;"></small>
          </div>
          <div class="field">
            <label>Delivery Time</label>
            <input type="text" class="lc-deliveryTime" placeholder="e.g. 09:00 - 12:00" value="${actions.escapeAttr(data.deliveryTime)}">
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Gender</label>
            <select class="lc-gender">
              <option value="Pria"${data.gender === 'Pria' ? ' selected' : ''}>Pria</option>
              <option value="Wanita"${data.gender === 'Wanita' ? ' selected' : ''}>Wanita</option>
              <option value="Pria & Wanita"${data.gender === 'Pria & Wanita' ? ' selected' : ''}>Pria & Wanita</option>
            </select>
          </div>
          <div class="field">
            <label>Age</label>
            <input type="text" class="lc-age" placeholder="e.g. 18-35" value="${actions.escapeAttr(data.age)}">
          </div>
        </div>

        <div class="lc-targetedProfileFields" style="display:${subType === 'Targeted' ? 'block' : 'none'};">
          <div class="field-row">
            <div class="field">
              <label>Tipe OS Handphone</label>
              <input type="text" class="lc-handphoneOsType" placeholder="e.g. Android, iOS" value="${actions.escapeAttr(data.handphoneOsType)}">
            </div>
            <div class="field">
              <label>Tingkat Pengeluaran Rumah Tangga</label>
              <input type="text" class="lc-householdExpenditure" placeholder="e.g. Rp 5.000.000 - Rp 10.000.000" value="${actions.escapeAttr(data.householdExpenditure)}">
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label>Status Pernikahan</label>
              <input type="text" class="lc-maritalStatus" placeholder="e.g. Menikah, Belum Menikah" value="${actions.escapeAttr(data.maritalStatus)}">
            </div>
            <div class="field">
              <label>Lifestyle Segment</label>
              <input type="text" class="lc-lifestyleSegment" placeholder="e.g. Family, Traveler, Gamer" value="${actions.escapeAttr(data.lifestyleSegment)}">
            </div>
          </div>

          <div class="field">
            <label>Agama</label>
            <input type="text" class="lc-religion" placeholder="e.g. Islam, Kristen, Hindu, Buddha" value="${actions.escapeAttr(data.religion)}">
          </div>
        </div>

        <div class="field">
          <div class="field-header">
            <label>Location <span class="required sales-only-inline">*</span></label>
            <div style="display:flex; gap:6px;">
              <button type="button" class="icon-btn" onclick="applyListFormat(this, 'bullet')" title="Bullet list">• Bullet</button>
              <button type="button" class="icon-btn" onclick="applyListFormat(this, 'number')" title="Numbered list">1. Number</button>
            </div>
          </div>
          <textarea class="lc-location" style="height:80px;" placeholder="Jakarta Selatan&#10;Bandung" onkeydown="handleListContinueKeydown(this, event)">${actions.escapeHtml(data.location)}</textarea>
          <div class="field-hint">Satu lokasi per baris. Klik Bullet / Number untuk membuat list (opsional).</div>
        </div>

        <div class="field lc-longLatField" style="display:${subType === 'LBA' ? 'block' : 'none'};">
          <div class="field-header">
            <label>Long-Lat</label>
            <button type="button" class="icon-btn" onclick="applyListFormat(this, 'number')" title="Numbered list">1. Number</button>
          </div>
          <textarea class="lc-longLat" style="height:80px;" placeholder="1. -6.229728, 106.829993&#10;2. -6.917464, 107.619123" onkeydown="handleNumberedListKeydown(this, event)" onblur="renumberNumberedList(this)">${actions.escapeHtml(data.longLat)}</textarea>
          <div class="field-hint">Tekan Enter untuk menambah baris — penomoran mengikuti otomatis.</div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Nomor UAT</label>
            <input type="text" class="lc-uatNumber" placeholder="e.g. 08123456789" value="${actions.escapeAttr(data.uatNumber)}">
          </div>
          <div class="field">
            <label>Whitelist</label>
            <input type="text" class="lc-whitelistNumber" placeholder="e.g. 08123456789" value="${actions.escapeAttr(data.whitelistNumber)}">
          </div>
        </div>
      </div>
    `;
  }

  addLbaContentSection(data) {
    state.lbaContentSectionCount += 1;
    const id = state.lbaContentSectionCount;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = actions.createLbaContentSectionHTML(id, data);
    document.getElementById('lbaContentList').appendChild(wrapper.firstElementChild);
    actions.attachLbaContentSectionListeners(id);
    if (data && data.wording) actions.updateLbaContentWordingCount(document.querySelector(`#lba-content-section-${id} .lc-wording`));
    const deliveryEl = document.getElementById(`lbaDeliveryDate-${id}`);
    if (deliveryEl) actions.updateSalesSingleDateFeedback(deliveryEl);
  }

  attachLbaContentSectionListeners(id) {
    const section = document.getElementById('lba-content-section-' + id);
    const wording = section.querySelector('.lc-wording');
    wording.addEventListener('input', () => actions.updateLbaContentWordingCount(wording));
  }

  syncLbaRoleUi(role = state.userRole) {
    const isSales = role === 'sales';
    document.querySelectorAll('#lbaContentList .lc-wording').forEach(ta => {
      if (isSales) ta.removeAttribute('maxlength');
      else ta.setAttribute('maxlength', '500');
      actions.updateLbaContentWordingCount(ta);
    });
  }

  updateLbaContentWordingCount(textarea) {
    const section = textarea.closest('.content-section');
    const length = textarea.value.length;
    const countEl = section.querySelector('.lc-wordingCount');
    const warnEl = section.querySelector('.lc-wordingWarning');
    countEl.textContent = length + '/160';

    if (state.userRole === 'sales') {
      countEl.classList.remove('over');
      warnEl.style.display = 'none';
      textarea.style.borderColor = '';
      return;
    }

    if (length > 160) {
      countEl.classList.add('over');
      warnEl.style.display = 'inline';
      textarea.style.borderColor = '#dc2626';
    } else {
      countEl.classList.remove('over');
      warnEl.style.display = 'none';
      textarea.style.borderColor = '';
    }
  }

  selectLbaGlobalSubType(subType) {
    state.lbaSubType = subType;
    document.getElementById('lbaSubtypeLBA').classList.toggle('active', subType === 'LBA');
    document.getElementById('lbaSubtypeTargeted').classList.toggle('active', subType === 'Targeted');
    document.querySelectorAll('#lbaContentList .lc-longLatField').forEach(el => {
      el.style.display = subType === 'LBA' ? 'block' : 'none';
    });
    document.querySelectorAll('#lbaContentList .lc-targetedProfileFields').forEach(el => {
      el.style.display = subType === 'Targeted' ? 'block' : 'none';
    });
  }

  duplicateLbaContentSection(id) {
    const section = document.getElementById('lba-content-section-' + id);
    const data = {
      sender: section.querySelector('.lc-sender').value,
      wording: section.querySelector('.lc-wording').value,
      arpu: section.querySelector('.lc-arpu').value,
      impression: section.querySelector('.lc-impression').value,
      deliveryDate: section.querySelector('.lc-deliveryDate').value,
      deliveryTime: section.querySelector('.lc-deliveryTime').value,
      gender: section.querySelector('.lc-gender').value,
      age: section.querySelector('.lc-age').value,
      handphoneOsType: section.querySelector('.lc-handphoneOsType').value,
      householdExpenditure: section.querySelector('.lc-householdExpenditure').value,
      maritalStatus: section.querySelector('.lc-maritalStatus').value,
      lifestyleSegment: section.querySelector('.lc-lifestyleSegment').value,
      religion: section.querySelector('.lc-religion').value,
      location: section.querySelector('.lc-location').value,
      longLat: section.querySelector('.lc-longLat').value,
      uatNumber: section.querySelector('.lc-uatNumber').value,
      whitelistNumber: section.querySelector('.lc-whitelistNumber').value
    };
    actions.addLbaContentSection(data);
  }

  removeLbaContentSection(id) {
    const list = document.getElementById('lbaContentList');
    if (list.children.length <= 1) {
      alert('At least one Campaign Content section is required.');
      return;
    }
    const section = document.getElementById('lba-content-section-' + id);
    if (section) section.remove();
  }

  buildSmsLbaMockup(campaign) {
    const contents = campaign.campaign_contents || [];
    const hasMultiple = contents.length > 1;
    const c = contents[0] || {};
    const sender = c.sender || 'SENDER';
    const wording = c.wording || '';

    return `
      <div class="mockup-hint">Simulated customer journey — actual data is illustrative.${hasMultiple ? ' Mockup reflects Campaign Content 1 only.' : ''}</div>
      <div class="mockup-scroll">
        <div class="phone">
          <div class="phone-frame">
            <div class="phone-notch"></div>
            <div class="phone-screen">
              <div class="sms-topbar">
                <div class="sms-avatar">👤</div>
                <div class="sms-sender">${actions.escapeHtml(sender)}</div>
              </div>
              <div class="sms-bubble-area">
                <div class="sms-bubble">${actions.linkifyText(wording) || 'Your SMS wording will appear here'}</div>
              </div>
            </div>
          </div>
          <div class="phone-caption">SMS Diterima</div>
        </div>
      </div>
    `;
  }

  generateCampaignLba() {
    const brandName = document.getElementById('lbaBrandName').value.trim();
    const mid = document.getElementById('lbaMid').value.trim();
    const invoiceNumber = document.getElementById('lbaInvoiceNumber').value.trim();
    const priceImpression = document.getElementById('lbaPriceImpression').value.trim();

    if (!brandName || !mid) {
      alert('Please fill all required Basic Information fields (Brand Name, MID).');
      return;
    }
    if (!invoiceNumber) {
      alert('Nomor Invoice wajib diisi.');
      return;
    }
    if (!priceImpression) {
      alert('Harga Impression wajib diisi.');
      return;
    }

    if (state.userRole === 'sales') {
      const brandCheck = actions.validateSalesSpreadsheetBrand('lba');
      if (!brandCheck.valid) {
        alert(brandCheck.message);
        return;
      }
    }

    const sectionEls = document.querySelectorAll('#lbaContentList .content-section');
    if (sectionEls.length === 0) {
      alert('Please add at least one Campaign Content section.');
      return;
    }
    for (let i = 0; i < sectionEls.length; i++) {
      const section = sectionEls[i];
      const sender = section.querySelector('.lc-sender').value;
      const wording = section.querySelector('.lc-wording').value;
      const locationVal = section.querySelector('.lc-location').value;
      if (!sender.trim() || !wording.trim()) {
        alert('Please fill all required fields in each Campaign Content section (Sender, Wording).');
        return;
      }
      if (state.userRole === 'sales') {
        if (!locationVal.trim()) {
          alert(`Location wajib diisi (Campaign Content ${i + 1}).`);
          return;
        }
        const deliveryEl = section.querySelector('.lc-deliveryDate');
        const dateCheck = actions.validateSalesSingleDate(deliveryEl?.value, `Delivery Date (Campaign Content ${i + 1})`, { showIncomplete: true });
        if (!dateCheck.valid) {
          actions.updateSalesSingleDateFeedback(deliveryEl, { showIncomplete: true });
          alert(dateCheck.message);
          return;
        }
      }
    }

    const contentSections = [];
    sectionEls.forEach(section => {
      const subType = state.lbaSubType;
      const wording = section.querySelector('.lc-wording').value;
      contentSections.push({
        sub_type: subType,
        campaign_type: subType === 'LBA' ? 'SMS LBA' : 'SMS Targeted',
        sender: section.querySelector('.lc-sender').value,
        wording: wording,
        wording_length: wording.length,
        arpu: section.querySelector('.lc-arpu').value,
        impression: section.querySelector('.lc-impression').value,
        delivery_date: section.querySelector('.lc-deliveryDate').value,
        delivery_time: section.querySelector('.lc-deliveryTime').value,
        gender: section.querySelector('.lc-gender').value,
        age: section.querySelector('.lc-age').value,
        handphone_os_type: subType === 'Targeted' ? section.querySelector('.lc-handphoneOsType').value : '',
        household_expenditure: subType === 'Targeted' ? section.querySelector('.lc-householdExpenditure').value : '',
        marital_status: subType === 'Targeted' ? section.querySelector('.lc-maritalStatus').value : '',
        lifestyle_segment: subType === 'Targeted' ? section.querySelector('.lc-lifestyleSegment').value : '',
        religion: subType === 'Targeted' ? section.querySelector('.lc-religion').value : '',
        location: section.querySelector('.lc-location').value,
        long_lat: subType === 'LBA' ? section.querySelector('.lc-longLat').value : '',
        uat_number: section.querySelector('.lc-uatNumber').value,
        whitelist_number: section.querySelector('.lc-whitelistNumber').value
      });
    });

    const campaign = {
      campaign_type: 'SMS LBA/TGT',
      brand_name: brandName,
      pt_name: document.getElementById('lbaPtName').value.trim(),
      mid: mid,
      invoice_number: document.getElementById('lbaInvoiceNumber').value,
      price_impression: document.getElementById('lbaPriceImpression').value,
      // Reused by the History/Drive-folder-by-date logic, which expects this field —
      // uses the first content section's delivery date as the reference date.
      campaign_period: (contentSections[0] && contentSections[0].delivery_date) || '',
      campaign_contents: contentSections
    };

    if (state.userRole === 'sales') {
      actions.onSalesBriefReady('lba', campaign);
      return;
    }

    actions.renderPreviewLba(campaign);
    window.lbaCampaignData = campaign;

    // Auto-generate the PDF in the background: saves to Drive + History (if connected)
    // and caches a blob URL for instant "Preview PDF".
    actions.autoGenerateAndSavePDF('lba', 'lbaPreview', campaign);
  }

  renderPreviewLba(campaign) {
    let contentBlocksHtml = '';
    campaign.campaign_contents.forEach((c, idx) => {
      const overLimit = c.wording_length > 160;
      contentBlocksHtml += `
        <div class="content-block">
          <div class="content-block-title">Campaign Content ${idx + 1} (${actions.escapeHtml(c.campaign_type)})</div>
          <div class="sms-box">
            <div class="sms-meta">Wording (${c.wording_length} char)${overLimit ? ' <span class="warn">⚠️ OVER 160 CHARS</span>' : ''}</div>
            <div class="sms-text">${actions.escapeHtml(c.wording)}</div>
          </div>
          <table class="preview-table" style="margin-top:10px;">
            <tr><td>Sender</td><td>${actions.escapeHtml(c.sender)}</td></tr>
            <tr><td>ARPU</td><td>${actions.escapeHtml(c.arpu) || '-'}</td></tr>
            <tr><td>Impression</td><td>${actions.escapeHtml(c.impression) || '-'}</td></tr>
            <tr><td>Delivery Date</td><td>${actions.escapeHtml(c.delivery_date) || '-'}</td></tr>
            <tr><td>Delivery Time</td><td>${actions.escapeHtml(c.delivery_time) || '-'}</td></tr>
            <tr><td>Gender</td><td>${actions.escapeHtml(c.gender)}</td></tr>
            <tr><td>Age</td><td>${actions.escapeHtml(c.age) || '-'}</td></tr>
            ${c.sub_type === 'Targeted' ? `
              <tr><td>Tipe OS Handphone</td><td>${actions.escapeHtml(c.handphone_os_type) || '-'}</td></tr>
              <tr><td>Tingkat Pengeluaran Rumah Tangga</td><td>${actions.escapeHtml(c.household_expenditure) || '-'}</td></tr>
              <tr><td>Status Pernikahan</td><td>${actions.escapeHtml(c.marital_status) || '-'}</td></tr>
              <tr><td>Lifestyle Segment</td><td>${actions.escapeHtml(c.lifestyle_segment) || '-'}</td></tr>
              <tr><td>Agama</td><td>${actions.escapeHtml(c.religion) || '-'}</td></tr>
            ` : ''}
            <tr><td>Location</td><td style="white-space:pre-line;">${actions.escapeHtml(c.location) || '-'}</td></tr>
            ${c.sub_type === 'LBA' ? `<tr><td>Long-Lat</td><td style="white-space:pre-line;">${actions.escapeHtml(c.long_lat) || '-'}</td></tr>` : ''}
            <tr><td>Nomor UAT</td><td>${actions.escapeHtml(c.uat_number) || '-'}</td></tr>
            <tr><td>Nomor Whitelist</td><td>${actions.escapeHtml(c.whitelist_number) || '-'}</td></tr>
          </table>
        </div>
      `;
    });

    const html = `
      <div class="preview-section">
        <div class="preview-section-title">Campaign Type</div>
        <div style="font-size:13px; font-weight:600;">SMS LBA/TGT</div>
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
          <tr><td>Harga Impression</td><td>${actions.escapeHtml(campaign.price_impression) || '-'}</td></tr>
        </table>
      </div>

      <div class="preview-section">
        <div class="preview-section-title">Campaign Content (${campaign.campaign_contents.length})</div>
        ${contentBlocksHtml}
      </div>

      <div class="preview-section mockup-section">
        <div class="preview-section-title">Campaign Mockup — Customer Journey</div>
        ${actions.buildSmsLbaMockup(campaign)}
      </div>
    `;

    document.getElementById('lbaPreview').innerHTML = html;
  }

  async downloadJSONLba() {
    await campaignApi.downloadCampaign(window.lbaCampaignData);
  }

  copyPreviewLba() {
    const content = document.getElementById('lbaPreview').innerText;
    navigator.clipboard.writeText(content).then(() => alert('Preview copied to clipboard!'));
  }

  resetFormLba() {
    document.getElementById('lbaBrandName').value = '';
    document.getElementById('lbaPtName').value = '';
    document.getElementById('lbaMid').value = '';
    actions.clearSelectedBrandLba();

    document.getElementById('lbaInvoiceNumber').value = '';
    document.getElementById('lbaPriceImpression').value = '';
    actions.selectLbaGlobalSubType('LBA');

    document.getElementById('lbaContentList').innerHTML = '';
    state.lbaContentSectionCount = 0;
    actions.addLbaContentSection();

    document.getElementById('lbaPreview').innerHTML = '<div class="preview-empty">Preview akan muncul setelah informasi campaign dilengkapi dan Anda memilih Buat preview &amp; generate CV.</div>';
    window.lbaCampaignData = null;
  }
}
