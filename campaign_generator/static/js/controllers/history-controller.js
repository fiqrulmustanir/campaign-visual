import { actions, state } from '../runtime.js';

export class HistoryController {
  updateEditingRibbon(kind) {
    const ribbonMap = { meta: 'metaEditingRibbon', lba: 'lbaEditingRibbon', medsos: 'medsosEditingRibbon', wl: 'wlEditingRibbon', sms: 'smsEditingRibbon', performax: 'performaxEditingRibbon' };
    const ribbon = document.getElementById(ribbonMap[kind] || 'smsEditingRibbon');
    if (!ribbon) return;
    const isEditing = window.editingHistoryId && window.editingHistoryId[kind];
    ribbon.style.display = isEditing ? 'flex' : 'none';
  }

  stopEditingMode(kind) {
    if (!window.editingHistoryId) window.editingHistoryId = { sms: null, meta: null, lba: null, medsos: null, wl: null, performax: null };
    window.editingHistoryId[kind] = null;
    actions.updateEditingRibbon(kind);
    actions.showToast('Started a new campaign entry — next Generate will save as new.');
  }

  connectHistory(silent) {
    const url = document.getElementById('historyUrl').value.trim();
    if (!url) { if (!silent) alert('Please paste your Apps Script Web App URL'); return; }
    if (state.historyBackendUrl && state.historyBackendUrl !== url) { state.historyFullList = []; actions.clearHistoryCaches(); }
    state.historyBackendUrl = url;
    document.getElementById('historyStatus').classList.add('show');
    document.getElementById('historyStatusText').textContent = '✓ Connected!';

    // Remember this URL so the app auto-reconnects next time it's opened.
    try { localStorage.setItem('kuponku_historyUrl', url); } catch (e) { /* localStorage unavailable — ignore */ }

    // Warm up the Apps Script backend (cold start is the slowest part) and pre-load the list
    // in the background, so the History tab is usually instant when opened.
    actions.fetchHistoryList().catch(() => {});
  }

  getCampaignKind(campaignData) {
    const type = (campaignData && campaignData.campaign_type) || '';
    if (type === 'Kuponku Meta') return 'meta';
    if (type === 'SMS LBA/TGT' || type === 'SMS LBA' || type === 'SMS Targeted') return 'lba';
    if (type === 'Medsos') return 'medsos';
    if (type === 'WhatsApp LBA/TGT' || type === 'WhatsApp LBA' || type === 'WhatsApp Targeted') return 'wl';
    if (type === 'Kuponku Performax') return 'performax';
    return 'sms';
  }

  saveCampaignToHistory(campaignData, pdfBase64, pdfFilename) {
    if (!state.historyBackendUrl) return; // not connected — silently skip
    const key = actions.getCampaignKind(campaignData);
    const updateId = (window.editingHistoryId && window.editingHistoryId[key]) || null;

    return fetch(state.historyBackendUrl, {
      method: 'POST',
      body: JSON.stringify({ campaignData, pdfBase64, pdfFilename, updateId })
    }).then(r => r.json()).then(res => {
      if (res && res.success) {
        for (const k in state.historyCampaignCache) delete state.historyCampaignCache[k];
        actions.fetchHistoryList().catch(() => {}); // keep the History list fresh
      }
      if (res && res.success && res.pdfLink) {
        // Cache the uploaded PDF link so "Send Email" can use it
        state.lastPdfLink[key] = { link: res.pdfLink, filename: pdfFilename, campaign: campaignData };
      }
      // If this save was an explicit revision (updateId was set), keep tracking the
      // same entry so further Generates in this session continue to overwrite it.
      if (res && res.success && updateId) {
        window.editingHistoryId[key] = res.id;
        actions.updateEditingRibbon(key);
      }
      return res;
    }).catch(err => console.warn('Failed to save campaign history:', err));
  }

  readHistoryCache() {
    try {
      const raw = localStorage.getItem(state.HISTORY_CACHE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && obj.url === state.historyBackendUrl && Array.isArray(obj.list)) return obj.list;
    } catch (e) { /* ignore */ }
    return null;
  }

  writeHistoryCache(list) {
    try { localStorage.setItem(state.HISTORY_CACHE_KEY, JSON.stringify({ url: state.historyBackendUrl, ts: Date.now(), list })); } catch (e) { /* quota/unavailable — ignore */ }
  }

  clearHistoryCaches() {
    try { localStorage.removeItem(state.HISTORY_CACHE_KEY); } catch (e) {}
    for (const k in state.historyCampaignCache) delete state.historyCampaignCache[k];
  }

  historyJson(r) {
    return r.text().then(t => {
      try { return JSON.parse(t); }
      catch (e) { const err = new Error(state.HISTORY_BAD_RESPONSE_MSG); err.friendly = true; throw err; }
    });
  }

  historyErrorMessage(err) {
    if (err && err.friendly) return err.message;
    if (err && err.name === 'TypeError') return 'Tidak bisa terhubung ke Apps Script. Cek koneksi internet dan pastikan URL di tab Database sudah benar.';
    return (err && err.message) || 'Unknown error';
  }

  fetchHistoryList() {
    if (!state.historyBackendUrl) return Promise.reject(new Error('Not connected'));
    if (state.historyListPromise) return state.historyListPromise;
    state.historyListPromise = fetch(state.historyBackendUrl + '?action=list')
      .then(actions.historyJson)
      .then(res => {
        if (!res.success) throw new Error(res.error || 'Failed to load history');
        const list = res.list || [];
        state.historyFullList = list;
        actions.writeHistoryCache(list);
        return list;
      })
      .finally(() => { state.historyListPromise = null; });
    return state.historyListPromise;
  }

  fetchHistoryCampaign(id) {
    const hit = state.historyCampaignCache[id];
    if (hit && Date.now() - hit.t < state.HISTORY_CAMPAIGN_TTL) return hit.p;
    const p = fetch(state.historyBackendUrl + '?action=get&id=' + encodeURIComponent(id))
      .then(actions.historyJson)
      .then(res => {
        if (!res.success) throw new Error(res.error || 'Failed to load campaign');
        return res.campaign;
      });
    state.historyCampaignCache[id] = { t: Date.now(), p };
    p.catch(() => { delete state.historyCampaignCache[id]; });
    return p;
  }

  prefetchHistoryCampaign(id) {
    if (!state.historyBackendUrl || !id) return;
    actions.fetchHistoryCampaign(id).catch(() => {});
  }

  setHistoryRefreshing(on) {
    const el = document.getElementById('historyRefreshing');
    if (el) el.style.display = on ? 'block' : 'none';
  }

  loadHistoryTab() {
    if (!state.historyBackendUrl) {
      document.getElementById('historyListContainer').innerHTML = '<div style="text-align:center; color:#9ca3af; padding:30px 0;">Connect to Campaign History first (paste the Apps Script Web App URL above), then reopen this tab.</div>';
      return;
    }
    document.getElementById('historySearchInput').value = '';
    state.historyVisibleCount = state.HISTORY_PAGE_SIZE;
    const container = document.getElementById('historyListContainer');

    // Stale-while-revalidate: show whatever we already have instantly, refresh in the background.
    const cached = state.historyFullList.length ? state.historyFullList : actions.readHistoryCache();
    const hasCached = !!(cached && cached.length);
    if (hasCached) {
      state.historyFullList = cached;
      actions.renderHistoryList(state.historyFullList);
      actions.setHistoryRefreshing(true);
    } else {
      container.innerHTML = '<div style="text-align:center; color:#9ca3af; padding:30px 0;">Loading...</div>';
    }

    actions.fetchHistoryList()
      .then(() => {
        if (document.getElementById('history-tab').style.display !== 'none') actions.filterHistoryList();
      })
      .catch(err => {
        if (hasCached) { actions.showToast('⚠️ Gagal memperbarui history, menampilkan data tersimpan', true); return; }
        container.innerHTML = `<div style="text-align:center; color:#dc2626; padding:30px 20px; line-height:1.5;">⚠️ Gagal memuat history.<br><span style="font-size:12px; color:#6b7280;">${actions.escapeHtml(actions.historyErrorMessage(err))}</span></div>`;
      })
      .finally(() => actions.setHistoryRefreshing(false));
  }

  debouncedFilterHistory() {
    clearTimeout(state.historySearchTimer);
    state.historySearchTimer = setTimeout(() => { state.historyVisibleCount = state.HISTORY_PAGE_SIZE; actions.filterHistoryList(); }, 150);
  }

  showMoreHistory() { state.historyVisibleCount += state.HISTORY_PAGE_SIZE; actions.filterHistoryList(); }

  filterHistoryList() {
    const query = document.getElementById('historySearchInput').value.trim().toLowerCase();
    if (!query) { actions.renderHistoryList(state.historyFullList); return; }

    const filtered = state.historyFullList.filter(item =>
      (item.brand_name || '').toLowerCase().includes(query) ||
      (item.campaign_type || '').toLowerCase().includes(query)
    );
    actions.renderHistoryList(filtered, query);
  }

  renderHistoryList(list, query) {
    const container = document.getElementById('historyListContainer');
    if (!list.length) {
      const msg = query
        ? `No campaigns match "${actions.escapeHtml(query)}".`
        : 'No campaigns saved yet. Generate and download a PDF to start building history.';
      container.innerHTML = `<div style="text-align:center; color:#9ca3af; padding:30px 0;">${msg}</div>`;
      return;
    }

    // Searching (query present) shows every match; the default view is paged to 50 at a time.
    const shownList = query ? list : list.slice(0, state.historyVisibleCount);
    const countText = query
      ? `${list.length} campaign ditemukan`
      : (list.length > shownList.length ? `Menampilkan ${shownList.length} dari ${list.length} campaign` : `${list.length} campaign tersimpan`);
    const countLine = `<div style="font-size:12px; color:#9ca3af; margin-bottom:8px;">${countText}</div>`;
    const moreBtn = (!query && list.length > shownList.length)
      ? `<div style="text-align:center; padding:6px 0 2px;"><button class="icon-btn" onclick="showMoreHistory()">Tampilkan lebih banyak (${list.length - shownList.length})</button></div>`
      : '';
    container.innerHTML = countLine + shownList.map(item => {
      let dateStr = '';
      try {
        const d = new Date(item.timestamp);
        const dd = ('0' + d.getDate()).slice(-2);
        const mm = ('0' + (d.getMonth() + 1)).slice(-2);
        const yyyy = d.getFullYear();
        const hh = ('0' + d.getHours()).slice(-2);
        const min = ('0' + d.getMinutes()).slice(-2);
        dateStr = `${dd}/${mm}/${yyyy} ${hh}:${min}`;
      } catch (e) { dateStr = item.timestamp; }
      return `
        <div style="border:1px solid #e5e7eb; border-radius:10px; padding:12px 14px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:13px; color:#1a1a1a;">${actions.escapeHtml(item.brand_name || 'Untitled')}</div>
            <div style="font-size:12px; color:#6b7280; margin-top:2px;">${actions.escapeHtml(item.campaign_type || '')}${item.campaign_period ? ' &middot; ' + actions.escapeHtml(item.campaign_period) : ''} &middot; ${actions.escapeHtml(dateStr)}</div>
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            ${item.pdf_link ? `<a href="${actions.escapeAttr(item.pdf_link)}" target="_blank" class="icon-btn" style="text-decoration:none;">📄 PDF</a>` : ''}
            <button class="icon-btn" onmouseenter="prefetchHistoryCampaign('${actions.escapeAttr(item.id)}')" ontouchstart="prefetchHistoryCampaign('${actions.escapeAttr(item.id)}')" onclick="duplicateFromHistory('${actions.escapeAttr(item.id)}')">⧉ Duplicate</button>
            <button class="icon-btn" onmouseenter="prefetchHistoryCampaign('${actions.escapeAttr(item.id)}')" ontouchstart="prefetchHistoryCampaign('${actions.escapeAttr(item.id)}')" onclick="editFromHistory('${actions.escapeAttr(item.id)}')">✎ Edit</button>
            <button class="icon-btn danger" onclick="deleteFromHistory('${actions.escapeAttr(item.id)}', '${actions.escapeAttr(item.brand_name || 'this campaign')}')">🗑 Delete</button>
          </div>
        </div>
      `;
    }).join('') + moreBtn;
  }

  editFromHistory(id) {
    if (!state.historyBackendUrl) return;
    actions.showToast('⏳ Memuat campaign…');
    actions.fetchHistoryCampaign(id)
      .then(campaign => actions.loadCampaignIntoForm(campaign, id))
      .catch(err => alert('Failed to load campaign: ' + actions.historyErrorMessage(err)));
  }

  duplicateFromHistory(id) {
    if (!state.historyBackendUrl) return;
    actions.showToast('⏳ Memuat campaign…');
    actions.fetchHistoryCampaign(id)
      .then(campaign => actions.loadCampaignIntoForm(campaign)) // no historyId passed — stays in "new entry" mode
      .catch(err => alert('Failed to load campaign: ' + actions.historyErrorMessage(err)));
  }

  deleteFromHistory(id, brandName) {
    if (!state.historyBackendUrl) return;

    if (!id) {
      alert('This entry has no valid ID (likely leftover legacy data from an older sheet format). Please delete this row manually directly in the Google Sheet instead.');
      return;
    }

    const confirmed = confirm(`Delete the campaign history entry for "${brandName}"?\n\nThis will permanently remove the row from Campaign History and trash its PDF file in Drive. This cannot be undone.`);
    if (!confirmed) return;

    fetch(state.historyBackendUrl, {
      method: 'POST',
      body: JSON.stringify({ deleteId: id })
    })
      .then(actions.historyJson)
      .then(res => {
        if (!res.success) throw new Error(res.error || 'Failed to delete campaign');
        actions.showToast('Campaign dihapus dari riwayat');
        // Remove locally and re-render without a full reload
        state.historyFullList = state.historyFullList.filter(item => item.id !== id);
        delete state.historyCampaignCache[id];
        actions.writeHistoryCache(state.historyFullList);
        actions.filterHistoryList();
      })
      .catch(err => alert('Failed to delete campaign: ' + actions.historyErrorMessage(err)));
  }

  loadCampaignIntoForm(campaign, historyId) {
    if (!campaign || !campaign.campaign_type) { alert('Invalid campaign data'); return; }

    if (campaign.campaign_type === 'Kuponku Meta') {
      actions.selectCampaignType('kuponku-meta');

      document.getElementById('metaBrandName').value = campaign.brand_name || '';
      document.getElementById('metaMid').value = campaign.mid || '';
      document.getElementById('metaBrandMasking').value = campaign.brand_masking || '';

      // campaign_period is "dd/mm/yyyy - dd/mm/yyyy" -> convert back to yyyy-mm-dd for date inputs
      const [pStart, pEnd] = (campaign.campaign_period || '').split(' - ');
      document.getElementById('metaStartDate').value = pStart ? pStart.trim() : '';
      document.getElementById('metaEndDate').value = pEnd ? pEnd.trim() : '';

      document.getElementById('metaPaymentMethod').value = campaign.payment_method || '';
      actions.syncPresetFieldVisibility(document.getElementById('metaPaymentMethod'));
      document.getElementById('metaLocation').value = campaign.location || '';
      actions.syncPresetFieldVisibility(document.getElementById('metaLocation'));
      document.getElementById('metaMaxRedeem').value = campaign.max_redeem || '';

      if (campaign.meta_ads) {
        document.getElementById('metaAdsKeyVisual').value = campaign.meta_ads.key_visual || '';
        document.getElementById('metaAdsCaption').value = campaign.meta_ads.caption || '';
        document.getElementById('metaAdsPretext').value = campaign.meta_ads.pretext || '';
        document.getElementById('metaAdsPretextCount').textContent = (campaign.meta_ads.pretext || '').length + '/80';
      }
      if (campaign.customer_journey) {
        document.getElementById('cjInstagramName').value = campaign.customer_journey.instagram_name || '';
        document.getElementById('cjKeyVisual').value = campaign.customer_journey.key_visual || '';
        document.getElementById('cjCaption').value = campaign.customer_journey.caption || '';
        document.getElementById('cjCaptionCount').textContent = (campaign.customer_journey.caption || '').length + '/44';
        document.getElementById('cjLinkCta').value = campaign.customer_journey.link_cta || '';
      }
      if (campaign.whatsapp) {
        document.getElementById('metaWaImage').value = campaign.whatsapp.campaign_image || '';
        document.getElementById('metaWaWording').value = campaign.whatsapp.campaign_wording || '';
        document.getElementById('metaWaWording').dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (campaign.flow) {
        document.getElementById('metaFlowImage').value = campaign.flow.campaign_image || '';
        document.getElementById('metaFlowHighlight').value = campaign.flow.highlight_text || '';
        document.getElementById('metaFlowWording').value = campaign.flow.promo_screen_wording || '';
      }
      if (campaign.after_validation) {
        document.getElementById('metaValidationSuccess').value = campaign.after_validation.validation_success || '';
        document.getElementById('metaValidationFailed').value = campaign.after_validation.validation_failed || '';
      }

      if (historyId) {
        window.editingHistoryId.meta = historyId;
        actions.updateEditingRibbon('meta');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    } else if (campaign.campaign_type === 'SMS LBA/TGT' || campaign.campaign_type === 'SMS LBA' || campaign.campaign_type === 'SMS Targeted') {
      actions.selectCampaignType('sms-lba');

      document.getElementById('lbaBrandName').value = campaign.brand_name || '';
      document.getElementById('lbaMid').value = campaign.mid || '';

      document.getElementById('lbaInvoiceNumber').value = campaign.invoice_number || '';
      document.getElementById('lbaPriceImpression').value = campaign.price_impression || '';

      // The LBA/Targeted choice is now a single campaign-wide toggle — read it from
      // the first content section (or the old flat format) for backward compatibility.
      const restoredSubType = (Array.isArray(campaign.campaign_contents) && campaign.campaign_contents[0] && campaign.campaign_contents[0].sub_type)
        || campaign.sub_type || 'LBA';
      actions.selectLbaGlobalSubType(restoredSubType);

      // Rebuild Campaign Content sections from saved data
      document.getElementById('lbaContentList').innerHTML = '';
      state.lbaContentSectionCount = 0;
      if (Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length) {
        campaign.campaign_contents.forEach(c => {
          actions.addLbaContentSection({
            sender: c.sender || '',
            wording: c.wording || '',
            arpu: c.arpu || '',
            impression: c.impression || '',
            deliveryDate: c.delivery_date || '',
            deliveryTime: c.delivery_time || '',
            gender: c.gender || '',
            age: c.age || '',
            handphoneOsType: c.handphone_os_type || '',
            householdExpenditure: c.household_expenditure || '',
            maritalStatus: c.marital_status || '',
            lifestyleSegment: c.lifestyle_segment || '',
            religion: c.religion || '',
            location: c.location || '',
            longLat: c.long_lat || '',
            // Fall back to the old top-level fields for campaigns saved before UAT/Whitelist
            // moved to per-section.
            uatNumber: c.uat_number || campaign.uat_number || '',
            whitelistNumber: c.whitelist_number || campaign.whitelist_number || ''
          });
        });
      } else if (campaign.sender || campaign.wording) {
        // Backward-compat with the older single-content flat format
        actions.addLbaContentSection({
          sender: campaign.sender || '',
          wording: campaign.wording || '',
          arpu: campaign.arpu || '',
          impression: campaign.impression || '',
          deliveryDate: campaign.delivery_date || '',
          deliveryTime: campaign.delivery_time || '',
          gender: campaign.gender || '',
          age: campaign.age || '',
          handphoneOsType: campaign.handphone_os_type || '',
          householdExpenditure: campaign.household_expenditure || '',
          maritalStatus: campaign.marital_status || '',
          lifestyleSegment: campaign.lifestyle_segment || '',
          religion: campaign.religion || '',
          location: campaign.location || '',
          longLat: campaign.long_lat || '',
          uatNumber: campaign.uat_number || '',
          whitelistNumber: campaign.whitelist_number || ''
        });
      } else {
        actions.addLbaContentSection();
      }

      if (historyId) {
        window.editingHistoryId.lba = historyId;
        actions.updateEditingRibbon('lba');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    } else if (campaign.campaign_type === 'Medsos') {
      actions.selectCampaignType('medsos');

      document.getElementById('medsosBrandName').value = campaign.brand_name || '';
      document.getElementById('medsosMid').value = campaign.mid || '';

      document.getElementById('medsosInvoiceNumber').value = campaign.invoice_number || '';
      document.getElementById('medsosGoal').value = campaign.goal_campaign || '';
      actions.syncPresetFieldVisibility(document.getElementById('medsosGoal'));
      const [mStart, mEnd] = (campaign.campaign_period || '').split(' - ');
      document.getElementById('medsosStartDate').value = mStart ? mStart.trim() : '';
      document.getElementById('medsosEndDate').value = mEnd ? mEnd.trim() : '';
      document.getElementById('medsosPlacement').value = campaign.placement || '';
      document.getElementById('medsosLinkFanpage').value = campaign.link_fanpage || '';

      // Rebuild Campaign Content sections from saved data
      document.getElementById('medsosContentList').innerHTML = '';
      state.medsosContentSectionCount = 0;
      // Pre-existing campaigns saved before Customer Journey moved to be per-section
      // kept one Key Visual/Caption for the whole campaign — treat that as belonging
      // to the first section when there's no per-section value of its own.
      const legacyCj = campaign.customer_journey || {};
      if (Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length) {
        campaign.campaign_contents.forEach((c, idx) => {
          actions.addMedsosContentSection({
            linkContent: c.link_content || '',
            location: c.location || '',
            budget: c.budget || '',
            budgetDescription: c.budget_description || '',
            gender: c.gender || '',
            age: c.age || '',
            ctaType: c.cta_type || 'URL',
            ctaValue: c.cta_value || '',
            instagramProfileLink: c.instagram_profile_link || '',
            pretext: c.pretext || '',
            keyword: c.keyword || '',
            instagramName: c.instagram_name || (idx === 0 ? legacyCj.instagram_name : '') || '',
            keyVisual: c.key_visual || (idx === 0 ? legacyCj.key_visual : '') || '',
            caption: c.caption || (idx === 0 ? legacyCj.caption : '') || '',
            extraCtas: (c.extra_ctas || []).map(x => ({ ctaType: x.cta_type, ctaValue: x.cta_value, pretext: x.pretext })),
            extraJourneys: (c.extra_journeys || []).map(x => ({ instagramName: x.instagram_name, keyVisual: x.key_visual, caption: x.caption }))
          });
        });
      } else {
        actions.addMedsosContentSection();
      }

      if (historyId) {
        window.editingHistoryId.medsos = historyId;
        actions.updateEditingRibbon('medsos');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    } else if (campaign.campaign_type === 'WhatsApp LBA' || campaign.campaign_type === 'WhatsApp Targeted') {
      actions.selectCampaignType('whatsapp-lba');

      document.getElementById('wlBrandName').value = campaign.brand_name || '';
      document.getElementById('wlMid').value = campaign.mid || '';

      document.getElementById('wlMasking').value = campaign.masking || '';
      actions.syncPresetFieldVisibility(document.getElementById('wlMasking'));

      document.getElementById('wlInvoiceNumber').value = campaign.invoice_number || '';
      document.getElementById('wlPriceImpression').value = campaign.price_impression || '';
      document.getElementById('wlBudget').value = campaign.budget || '';
      document.getElementById('wlImpression').value = campaign.impression || '';

      state.wlDateRowCount = 0;

      document.getElementById('wlUatNumber').value = campaign.uat_number || '';
      document.getElementById('wlWhitelistNumber').value = campaign.whitelist_number || '';

      actions.selectWlType(campaign.wl_type === 'Targeted' ? 'Targeted' : 'LBA');
      actions.selectWlFormat(campaign.format === 'Carrousel' ? 'Carrousel' : 'Reguler');

      if (campaign.profiling) {
        document.getElementById('wlProfilingGender').value = campaign.profiling.gender || '';
        document.getElementById('wlProfilingAge').value = campaign.profiling.age || '';
        document.getElementById('wlProfilingArpu').value = campaign.profiling.arpu || '';
        document.getElementById('wlProfilingOs').value = campaign.profiling.operating_system || '';
        document.getElementById('wlProfilingCardBrand').value = campaign.profiling.card_brand || '';
      }

      // Rebuild the Campaign Content sections.
      // Legacy campaigns (saved before multi-section support) stored one content block
      // flat on the campaign object. Treat that as a single section, but strip the
      // campaign-level `impression` so it doesn't masquerade as a per-section
      // Jumlah Impression (which legacy campaigns simply never had).
      document.getElementById('wlContentList').innerHTML = '';
      state.wlContentSectionCount = 0;
      state.wlCardCount = 0;
      const wlEditContents = Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length
        ? campaign.campaign_contents
        : [Object.assign({}, campaign, { impression: '' })];
      wlEditContents.forEach(ct => {
        const b1 = (ct.buttons && ct.buttons[0]) || {};
        const b2 = (ct.buttons && ct.buttons[1]) || {};
        actions.addWlContentSection({
          keyVisual: ct.key_visual || '',
          wording: ct.wording || '',
          campaignDates: Array.isArray(ct.campaign_dates) && ct.campaign_dates.length
            ? ct.campaign_dates
            : (Array.isArray(campaign.campaign_dates) ? campaign.campaign_dates : []),
          location: ct.location || '',
          longLat: ct.long_lat || '',
          blastTime: ct.blast_time || '',
          impression: ct.impression || '',
          buttonText1: b1.text || '',
          cta1: b1.cta || '',
          buttonText2: b2.text || '',
          cta2: b2.cta || '',
          cards: (ct.cards || []).map(c => {
            const cb1 = (c.buttons && c.buttons[0]) || {};
            const cb2 = (c.buttons && c.buttons[1]) || {};
            return {
              image: c.image || '',
              promoWording: c.promo_wording || '',
              buttonText1: cb1.text || '',
              cta1: cb1.cta || '',
              buttonText2: cb2.text || '',
              cta2: cb2.cta || ''
            };
          })
        });
      });

      if (historyId) {
        window.editingHistoryId.wl = historyId;
        actions.updateEditingRibbon('wl');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    } else if (campaign.campaign_type === 'Kuponku Performax') {
      actions.selectCampaignType('performax');
      actions.resetPerformaxForm(); // bersihkan sisa isian + field Google dinamis sebelum diisi ulang

      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = v || '';
        el.dispatchEvent(new Event('input', { bubbles: true })); // update counter + auto-resize
      };

      setVal('performaxBrandName', campaign.brand_name);
      window.smsSelectedLogoUrl = campaign.brand_logo_url || '';
      setVal('performaxMid', campaign.mid);
      setVal('performaxBrandMasking', campaign.brand_masking);
      setVal('performaxInvoiceNumber', campaign.invoice_number);
      document.getElementById('performaxPaymentMethod').value = campaign.payment_method || '';
      document.getElementById('performaxScheme').value = campaign.scheme === 'Click' ? 'Click' : 'Redeem'; // data lama (tanpa scheme) = Redeem
      actions.updatePerformaxScheme();

      const [prStart, prEnd] = (campaign.campaign_period || '').split(' - ');
      document.getElementById('performaxStartDate').value = prStart ? prStart.trim() : '';
      document.getElementById('performaxEndDate').value = prEnd ? prEnd.trim() : '';

      document.getElementById('performaxPrice').value = campaign.price || '';
      actions.syncPresetFieldVisibility(document.getElementById('performaxPrice'));

      // Channel yang dipilih
      const selectedChannels = Array.isArray(campaign.selected_channels) ? campaign.selected_channels : [];
      document.querySelectorAll('#performax-panel .performax-options input[type="checkbox"]').forEach(cb => {
        cb.checked = selectedChannels.includes(cb.value);
      });
      actions.updatePerformaxSelection();

      // Key Visual bersama (Meta Ads / Google Ads)
      setVal('performaxSharedKeyVisual', campaign.key_visual || (campaign.meta_ads && campaign.meta_ads.key_visual) || (campaign.google_ads && campaign.google_ads.key_visual) || '');

      if (campaign.sms) {
        setVal('performaxSmsWhitelist', campaign.sms.whitelist_numbers);
        setVal('performaxSmsWording', campaign.sms.wording);
        actions.setPerformaxOutletValue(campaign.sms.outlet);
      }
      if (campaign.meta_ads) {
        setVal('performaxMetaCaption', campaign.meta_ads.caption);
        setVal('performaxMetaMockupInstagramName', campaign.meta_ads.mockup_instagram_name);
        setVal('performaxMetaMockupKeyVisual', campaign.meta_ads.mockup_key_visual);
        setVal('performaxMetaMockupCaption', campaign.meta_ads.mockup_caption);
      }
      if (campaign.tiktok_ads) {
        setVal('performaxTiktokKeyVisual', campaign.tiktok_ads.key_visual);
        setVal('performaxTiktokCaption', campaign.tiktok_ads.caption);
        setVal('performaxTiktokAccountName', campaign.tiktok_ads.account_name);
        setVal('performaxTiktokMockupImage', campaign.tiktok_ads.mockup_image);
      }
      if (campaign.google_ads) {
        setVal('performaxGoogleWebsiteName', campaign.google_ads.website_name);
        // Headline / Long Headline / Description bisa lebih dari jumlah field bawaan:
        // tambah field dinamis dulu sampai cukup, lalu isi berurutan.
        const fillGoogleList = (type, values) => {
          const sel = `#performaxGoogleFields [data-google-field="${type}"]`;
          while (document.querySelectorAll(sel).length < values.length) {
            const before = document.querySelectorAll(sel).length;
            actions.addPerformaxGoogleField(type, true);
            if (document.querySelectorAll(sel).length === before) break; // safety
          }
          document.querySelectorAll(sel).forEach((el, i) => {
            el.value = values[i] || '';
            el.dispatchEvent(new Event('input', { bubbles: true }));
          });
        };
        const longList = (Array.isArray(campaign.google_ads.long_headlines) && campaign.google_ads.long_headlines.length)
          ? campaign.google_ads.long_headlines
          : (campaign.google_ads.long_headline ? [campaign.google_ads.long_headline] : []);
        fillGoogleList('headline', campaign.google_ads.headlines || []);
        fillGoogleList('long-headline', longList);
        fillGoogleList('description', campaign.google_ads.descriptions || []);
      }
      if (campaign.openai_ads) {
        setVal('performaxOpenaiKeyVisual', campaign.openai_ads.key_visual);
        setVal('performaxOpenaiTitle', campaign.openai_ads.title);
        setVal('performaxOpenaiDescription', campaign.openai_ads.description);
      }
      if (campaign.customer_journey) {
        setVal('performaxJourneyKeyVisual', campaign.customer_journey.key_visual);
        setVal('performaxClickCtaUrl', campaign.customer_journey.cta_url);
        setVal('performaxClickMockupUrl', campaign.customer_journey.mockup_url);
        setVal('performaxTerms', campaign.customer_journey.terms);
        setVal('performaxHighlight', campaign.customer_journey.highlight_text);
      }

      if (historyId) {
        window.editingHistoryId.performax = historyId;
        actions.updateEditingRibbon('performax');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    } else {
      // Kuponku SMS (default)
      actions.selectCampaignType('kuponku-sms');

      document.getElementById('brandName').value = campaign.brand_name || '';
      document.getElementById('mid').value = campaign.mid || '';
      document.getElementById('brandMasking').value = campaign.brand_masking || '';
      window.smsSelectedLogoUrl = campaign.brand_logo_url || '';

      document.getElementById('invoiceNumber').value = campaign.invoice_number || '';
      document.getElementById('paymentMethod').value = campaign.payment_method || '';
      actions.syncPresetFieldVisibility(document.getElementById('paymentMethod'));
      document.getElementById('price').value = campaign.price || '';
      actions.syncPresetFieldVisibility(document.getElementById('price'));
      actions.setSmsBroadcastTime(campaign.broadcast_time);

      const [pStart, pEnd] = (campaign.campaign_period || '').split(' - ');
      document.getElementById('startDate').value = pStart ? pStart.trim() : '';
      document.getElementById('endDate').value = pEnd ? pEnd.trim() : '';

      document.getElementById('whitelist').value = campaign.whitelist || '';

      // Rebuild Campaign Content sections from saved data
      document.getElementById('campaignContentList').innerHTML = '';
      state.contentSectionCount = 0;
      if (Array.isArray(campaign.campaign_contents) && campaign.campaign_contents.length) {
        campaign.campaign_contents.forEach(c => {
          const fwa = c.floating_whatsapp || {};
          actions.addContentSection({
            urlKeyVisual: c.url_key_visual || '',
            wordingSms: c.wording_sms || '',
            syaratKetentuan: c.syarat_ketentuan || '',
            highlightText: c.highlight_text || '',
            outlet: c.outlet || '',
            floatingWaEnabled: !!fwa.enabled,
            floatingWaNumber: fwa.number || '',
            floatingWaPretext: fwa.pretext || ''
          });
        });
      } else {
        actions.addContentSection();
      }

      if (historyId) {
        window.editingHistoryId.sms = historyId;
        actions.updateEditingRibbon('sms');
      }
      if (historyId) {
        alert('✓ Campaign loaded for editing. Review the fields, then click Generate — this will UPDATE the original entry (Drive file + History row).');
      } else {
        alert('✓ Campaign loaded as a template. Review the fields, then click Generate — this will create a brand NEW entry (original stays untouched).');
      }
    }
  }

  ddmmyyyyToInputDate(d) {
    if (!d) return '';
    const parts = d.trim().split('/');
    if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    return '';
  }
}
