import { actions, state } from '../runtime.js';

export class HistoryController {
  updateEditingRibbon(kind) {
    const ribbonMap = { lba: 'lbaEditingRibbon', medsos: 'medsosEditingRibbon', wl: 'wlEditingRibbon', sms: 'smsEditingRibbon', performax: 'performaxEditingRibbon' };
    const ribbon = document.getElementById(ribbonMap[kind] || 'smsEditingRibbon');
    if (!ribbon) return;
    const isEditing = window.editingHistoryId && window.editingHistoryId[kind];
    ribbon.style.display = isEditing ? 'flex' : 'none';
  }

  stopEditingMode(kind) {
    if (!window.editingHistoryId) window.editingHistoryId = { sms: null, lba: null, medsos: null, wl: null, performax: null };
    window.editingHistoryId[kind] = null;
    actions.updateEditingRibbon(kind);
    actions.showToast('Started a new campaign entry — next Generate will save as new.');
  }

  connectHistory(silent, customUrl) {
    const inputEl = document.getElementById('historyUrl');
    const url = (customUrl || (inputEl && inputEl.value) || state.historyBackendUrl || '').trim();
    if (!url) { if (!silent) alert('HISTORY_APPS_SCRIPT_URL belum dikonfigurasi.'); return; }
    if (state.historyBackendUrl && state.historyBackendUrl !== url) { state.historyFullList = []; actions.clearHistoryCaches(); }
    state.historyBackendUrl = url;
    const statusEl = document.getElementById('historyStatus');
    const statusTextEl = document.getElementById('historyStatusText');
    if (statusEl) statusEl.classList.add('show');
    if (statusTextEl) statusTextEl.textContent = '✓ Connected!';

    // Warm up the Apps Script backend (cold start is the slowest part) and pre-load the list
    // in the background, so the History tab is usually instant when opened.
    actions.fetchHistoryList().then(() => {
      const historyTab = document.getElementById('history-tab');
      if (historyTab && historyTab.classList.contains('active')) actions.filterHistoryList();
      const salesTab = document.getElementById('sales-submissions-tab');
      if (salesTab && salesTab.classList.contains('active')) actions.filterSalesSubmissionsList();
    }).catch(() => {});
    actions.startHistoryBackgroundSync();
  }

  startHistoryBackgroundSync() {
    if (state._historySyncTimer) return;
    state._historySyncTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (!state.historyBackendUrl && !state.useHistoryProxy) return;
      if (state.historyListPromise) return;
      actions.fetchHistoryList().then(() => {
        const historyTab = document.getElementById('history-tab');
        if (historyTab && historyTab.classList.contains('active')) {
          actions.filterHistoryList();
        }
        const salesTab = document.getElementById('sales-submissions-tab');
        if (salesTab && salesTab.classList.contains('active')) {
          actions.filterSalesSubmissionsList();
        }
      }).catch(() => {});
    }, 25000);
  }

  getCampaignKind(campaignData) {
    const type = (campaignData && campaignData.campaign_type) || '';
    if (type === 'SMS LBA/TGT' || type === 'SMS LBA' || type === 'SMS Targeted') return 'lba';
    if (type === 'Medsos') return 'medsos';
    if (type === 'WhatsApp LBA/TGT' || type === 'WhatsApp LBA' || type === 'WhatsApp Targeted') return 'wl';
    if (type === 'Kuponku Performax') return 'performax';
    return 'sms';
  }

  saveCampaignToHistory(campaignData, pdfBase64, pdfFilename) {
    if (!state.historyBackendUrl && !state.useHistoryProxy) return; // not connected — silently skip
    const key = actions.getCampaignKind(campaignData);
    const updateId = (window.editingHistoryId && window.editingHistoryId[key]) || null;

    const targetUrl = state.useHistoryProxy ? '/api/history' : state.historyBackendUrl;
    const fetchOpts = state.useHistoryProxy
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ campaignData, pdfBase64, pdfFilename, updateId }) }
      : { method: 'POST', body: JSON.stringify({ campaignData, pdfBase64, pdfFilename, updateId }) };

    return fetch(targetUrl, fetchOpts).then(r => r.json()).then(res => {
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
    if (!state.historyBackendUrl && !state.useHistoryProxy) return Promise.reject(new Error('Not connected'));
    if (state.historyListPromise) return state.historyListPromise;
    const listUrl = state.useHistoryProxy ? '/api/history' : (state.historyBackendUrl + '?action=list');
    state.historyListPromise = fetch(listUrl)
      .then(actions.historyJson)
      .then(res => {
        if (!res.success) throw new Error(res.error || 'Failed to load history');
        const list = res.list || [];
        state.historyFullList = list;
        actions.writeHistoryCache(list);
        actions.updateSalesSubmissionsBadge();
        return list;
      })
      .finally(() => { state.historyListPromise = null; });
    return state.historyListPromise;
  }

  fetchHistoryCampaign(id) {
    const hit = state.historyCampaignCache[id];
    if (hit && Date.now() - hit.t < state.HISTORY_CAMPAIGN_TTL) return hit.p;
    const getUrl = state.useHistoryProxy
      ? ('/api/history/get?id=' + encodeURIComponent(id))
      : (state.historyBackendUrl + '?action=get&id=' + encodeURIComponent(id));
    const p = fetch(getUrl)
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

  currentAccountStorageSuffix() {
    const user = window.APP_CONFIG && window.APP_CONFIG.user;
    return (user && user.username) ? user.username.toLowerCase() : state.userRole || 'default';
  }

  readIdSetFromStorage(prefix) {
    try {
      const raw = localStorage.getItem(prefix + actions.currentAccountStorageSuffix());
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch (e) {
      return new Set();
    }
  }

  writeIdSetToStorage(prefix, set) {
    try {
      localStorage.setItem(prefix + actions.currentAccountStorageSuffix(), JSON.stringify(Array.from(set)));
    } catch (e) { /* ignore */ }
  }

  isCampaignPinned(id) {
    return actions.readIdSetFromStorage('kuponku_pinned_').has(String(id));
  }

  togglePinCampaign(id) {
    if (!id) return;
    const key = String(id);
    const set = actions.readIdSetFromStorage('kuponku_pinned_');
    if (set.has(key)) set.delete(key);
    else set.add(key);
    actions.writeIdSetToStorage('kuponku_pinned_', set);
    if (document.getElementById('history-tab')?.style.display !== 'none') actions.filterHistoryList();
    if (document.getElementById('sales-submissions-tab')?.style.display !== 'none') actions.filterSalesSubmissionsList();
  }

  isCampaignOpened(id) {
    return actions.readIdSetFromStorage('kuponku_opened_').has(String(id));
  }

  markCampaignOpened(id) {
    if (!id) return;
    const key = String(id);
    const set = actions.readIdSetFromStorage('kuponku_opened_');
    if (set.has(key)) return;
    set.add(key);
    actions.writeIdSetToStorage('kuponku_opened_', set);
    document.querySelectorAll(`.campaign-list-card[data-campaign-id="${CSS.escape(key)}"]`).forEach(card => {
      card.classList.remove('brief-unread');
      card.querySelector('.brief-unread-tag')?.remove();
    });
  }

  sortWithPinnedFirst(list) {
    const pinnedSet = actions.readIdSetFromStorage('kuponku_pinned_');
    if (!pinnedSet.size) return list;
    const pinned = [];
    const others = [];
    list.forEach(item => (pinnedSet.has(String(item.id)) ? pinned : others).push(item));
    return pinned.concat(others);
  }

  hasGeneratedPdf(item) {
    return Boolean(item && item.pdf_link && String(item.pdf_link).trim());
  }

  getHistoryTabItems() {
    if (state.userRole === 'admin') {
      return state.historyFullList.filter(item => actions.hasGeneratedPdf(item));
    }
    return state.historyFullList;
  }

  getSalesSubmissionsItems() {
    return state.historyFullList.filter(item => !actions.hasGeneratedPdf(item));
  }

  updateSalesSubmissionsBadge() {
    const badge = document.getElementById('salesSubmissionsBadge');
    if (!badge) return;
    const count = actions.getSalesSubmissionsItems().length;
    badge.textContent = String(count);
    badge.style.display = count > 0 ? 'inline-flex' : 'none';
  }

  setHistoryRefreshing(on) {
    const el = document.getElementById('historyRefreshing');
    if (el) el.style.display = on ? 'block' : 'none';
  }

  setSalesSubmissionsRefreshing(on) {
    const el = document.getElementById('salesSubmissionsRefreshing');
    if (el) el.style.display = on ? 'block' : 'none';
  }

  loadHistoryTab() {
    if (!state.historyBackendUrl && !state.useHistoryProxy) {
      document.getElementById('historyListContainer').innerHTML = '<div style="text-align:center; color:#9ca3af; padding:30px 0;">Variabel environment <code>HISTORY_APPS_SCRIPT_URL</code> belum dikonfigurasi.</div>';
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
      actions.updateSalesSubmissionsBadge();
      actions.renderHistoryList(actions.getHistoryTabItems());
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

  loadSalesSubmissionsTab() {
    const container = document.getElementById('salesSubmissionsListContainer');
    if (!container) return;
    if (!state.historyBackendUrl && !state.useHistoryProxy) {
      container.innerHTML = '<div style="text-align:center; color:#9ca3af; padding:30px 0;">Variabel environment <code>HISTORY_APPS_SCRIPT_URL</code> belum dikonfigurasi.</div>';
      return;
    }
    const searchInput = document.getElementById('salesSubmissionsSearchInput');
    if (searchInput) searchInput.value = '';
    state.historyVisibleCount = state.HISTORY_PAGE_SIZE;

    const cached = state.historyFullList.length ? state.historyFullList : actions.readHistoryCache();
    const hasCached = !!(cached && cached.length);
    if (hasCached) {
      state.historyFullList = cached;
      actions.updateSalesSubmissionsBadge();
      actions.renderSalesSubmissionsList(actions.getSalesSubmissionsItems());
      actions.setSalesSubmissionsRefreshing(true);
    } else {
      container.innerHTML = '<div style="text-align:center; color:#9ca3af; padding:30px 0;">Loading...</div>';
    }

    actions.fetchHistoryList()
      .then(() => {
        const tab = document.getElementById('sales-submissions-tab');
        if (tab && tab.style.display !== 'none') actions.filterSalesSubmissionsList();
      })
      .catch(err => {
        if (hasCached) { actions.showToast('⚠️ Gagal memperbarui data Submit Sales, menampilkan cache', true); return; }
        container.innerHTML = `<div style="text-align:center; color:#dc2626; padding:30px 20px; line-height:1.5;">⚠️ Gagal memuat Submit Sales.<br><span style="font-size:12px; color:#6b7280;">${actions.escapeHtml(actions.historyErrorMessage(err))}</span></div>`;
      })
      .finally(() => actions.setSalesSubmissionsRefreshing(false));
  }

  debouncedFilterHistory() {
    clearTimeout(state.historySearchTimer);
    state.historySearchTimer = setTimeout(() => { state.historyVisibleCount = state.HISTORY_PAGE_SIZE; actions.filterHistoryList(); }, 150);
  }

  debouncedFilterSalesSubmissions() {
    clearTimeout(state.historySearchTimer);
    state.historySearchTimer = setTimeout(() => { state.historyVisibleCount = state.HISTORY_PAGE_SIZE; actions.filterSalesSubmissionsList(); }, 150);
  }

  showMoreHistory() { state.historyVisibleCount += state.HISTORY_PAGE_SIZE; actions.filterHistoryList(); }

  filterHistoryList() {
    const baseList = actions.getHistoryTabItems();
    const query = document.getElementById('historySearchInput').value.trim().toLowerCase();
    if (!query) { actions.renderHistoryList(baseList); return; }

    const filtered = baseList.filter(item =>
      (item.brand_name || '').toLowerCase().includes(query) ||
      (item.campaign_type || '').toLowerCase().includes(query) ||
      (item.created_by || '').toLowerCase().includes(query) ||
      (item.created_by_name || '').toLowerCase().includes(query)
    );
    actions.renderHistoryList(filtered, query);
  }

  filterSalesSubmissionsList() {
    const baseList = actions.getSalesSubmissionsItems();
    const searchEl = document.getElementById('salesSubmissionsSearchInput');
    const query = (searchEl ? searchEl.value : '').trim().toLowerCase();
    if (!query) { actions.renderSalesSubmissionsList(baseList); return; }

    const filtered = baseList.filter(item =>
      (item.brand_name || '').toLowerCase().includes(query) ||
      (item.campaign_type || '').toLowerCase().includes(query) ||
      (item.created_by || '').toLowerCase().includes(query) ||
      (item.created_by_name || '').toLowerCase().includes(query)
    );
    actions.renderSalesSubmissionsList(filtered, query);
  }

  renderCampaignListHtml(list, query, emptyMsg, countNoun, editLabel, moreHandler) {
    if (!list.length) {
      const msg = query ? `Tidak ada data yang cocok dengan "${actions.escapeHtml(query)}".` : emptyMsg;
      return `<div style="text-align:center; color:#9ca3af; padding:30px 0;">${msg}</div>`;
    }

    const sortedList = actions.sortWithPinnedFirst(list);
    const shownList = query ? sortedList : sortedList.slice(0, state.historyVisibleCount);
    const countText = query
      ? `${sortedList.length} ${countNoun} ditemukan`
      : (sortedList.length > shownList.length ? `Menampilkan ${shownList.length} dari ${sortedList.length} ${countNoun}` : `${sortedList.length} ${countNoun} tersimpan`);
    const countLine = `<div style="font-size:12px; color:#9ca3af; margin-bottom:8px;">${countText}</div>`;
    const moreBtn = (!query && sortedList.length > shownList.length && moreHandler)
      ? `<div style="text-align:center; padding:6px 0 2px;"><button class="icon-btn" onclick="${moreHandler}">Tampilkan lebih banyak (${sortedList.length - shownList.length})</button></div>`
      : '';
    return countLine + shownList.map(item => {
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
      const senderLabel = item.created_by_name && item.created_by && item.created_by_name.toLowerCase() !== item.created_by.toLowerCase()
        ? `${item.created_by_name} (${item.created_by})`
        : (item.created_by_name || item.created_by || '');
      const isPinned = actions.isCampaignPinned(item.id);
      const isUnreadBrief = !actions.hasGeneratedPdf(item) && !actions.isCampaignOpened(item.id);
      const metaParts = [
        actions.escapeHtml(item.campaign_type || ''),
        item.campaign_period ? actions.escapeHtml(item.campaign_period) : '',
        actions.escapeHtml(dateStr),
      ].filter(Boolean).join(' &middot; ');
      const cardClasses = [
        'campaign-list-card',
        isUnreadBrief ? 'brief-unread' : '',
        isPinned ? 'is-pinned' : '',
      ].filter(Boolean).join(' ');
      const safeId = actions.escapeAttr(item.id);
      return `
        <div class="${cardClasses}" data-campaign-id="${safeId}">
          <div class="campaign-list-main" onclick="markCampaignOpened('${safeId}')">
            <div class="campaign-list-title-row">
              <strong style="font-size:13px; color:#1a1a1a;">${actions.escapeHtml(item.brand_name || 'Untitled')}</strong>
              ${senderLabel ? `<span class="brief-sender-tag">Oleh: ${actions.escapeHtml(senderLabel)}</span>` : ''}
              ${isUnreadBrief ? `<span class="brief-unread-tag">Belum dibuka</span>` : ''}
            </div>
            <div style="font-size:12px; color:#6b7280; margin-top:3px;">${metaParts}</div>
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0; flex-wrap:wrap;">
            <button type="button" class="icon-btn pin-btn${isPinned ? ' active' : ''}" onclick="togglePinCampaign('${safeId}')" title="${isPinned ? 'Lepas pin' : 'Sematkan di atas'}">${isPinned ? '📌 Pinned' : '📌 Pin'}</button>
            ${item.pdf_link ? `<a href="${actions.escapeAttr(item.pdf_link)}" target="_blank" class="icon-btn" style="text-decoration:none;" onclick="markCampaignOpened('${safeId}')">📄 PDF</a>` : ''}
            <button class="icon-btn" onmouseenter="prefetchHistoryCampaign('${safeId}')" ontouchstart="prefetchHistoryCampaign('${safeId}')" onclick="markCampaignOpened('${safeId}'); duplicateFromHistory('${safeId}')">⧉ Duplicate</button>
            <button class="icon-btn" onmouseenter="prefetchHistoryCampaign('${safeId}')" ontouchstart="prefetchHistoryCampaign('${safeId}')" onclick="markCampaignOpened('${safeId}'); editFromHistory('${safeId}')">${editLabel}</button>
            <button class="icon-btn danger" onclick="deleteFromHistory('${safeId}', '${actions.escapeAttr(item.brand_name || 'this campaign')}')">🗑 Delete</button>
          </div>
        </div>
      `;
    }).join('') + moreBtn;
  }

  renderHistoryList(list, query) {
    const container = document.getElementById('historyListContainer');
    const emptyMsg = state.userRole === 'admin'
      ? 'Belum ada CV yang sudah di-generate PDF-nya.'
      : 'Belum ada brief yang disubmit.';
    container.innerHTML = actions.renderCampaignListHtml(list, query, emptyMsg, 'campaign', '✎ Edit', 'showMoreHistory()');
  }

  renderSalesSubmissionsList(list, query) {
    const container = document.getElementById('salesSubmissionsListContainer');
    if (!container) return;
    container.innerHTML = actions.renderCampaignListHtml(
      list,
      query,
      'Belum ada brief dari Sales yang menunggu diproses.',
      'brief',
      '✎ Proses / Edit',
      ''
    );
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

    const delUrl = state.useHistoryProxy ? '/api/history/delete' : state.historyBackendUrl;
    const delOpts = state.useHistoryProxy
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deleteId: id }) }
      : { method: 'POST', body: JSON.stringify({ deleteId: id }) };
    fetch(delUrl, delOpts)
      .then(actions.historyJson)
      .then(res => {
        if (!res.success) throw new Error(res.error || 'Failed to delete campaign');
        actions.showToast('Campaign dihapus dari riwayat');
        // Remove locally and re-render without a full reload
        state.historyFullList = state.historyFullList.filter(item => item.id !== id);
        delete state.historyCampaignCache[id];
        actions.writeHistoryCache(state.historyFullList);
        actions.updateSalesSubmissionsBadge();
        actions.filterHistoryList();
        actions.filterSalesSubmissionsList();
      })
      .catch(err => alert('Failed to delete campaign: ' + actions.historyErrorMessage(err)));
  }

  loadCampaignIntoForm(campaign, historyId) {
    if (!campaign || !campaign.campaign_type) { alert('Invalid campaign data'); return; }

    if (campaign.campaign_type === 'Kuponku Meta') {
      alert('Campaign Kuponku Meta sudah dihapus dan tidak tersedia lagi.');
      return;
    } else if (campaign.campaign_type === 'SMS LBA/TGT' || campaign.campaign_type === 'SMS LBA' || campaign.campaign_type === 'SMS Targeted') {
      actions.selectCampaignType('sms-lba');

      document.getElementById('lbaBrandName').value = campaign.brand_name || '';
      document.getElementById('lbaPtName').value = campaign.pt_name || '';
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

      actions.syncLbaRoleUi?.(state.userRole);
      actions.syncAllSalesDateHints?.(state.userRole);

      if (historyId) {
        window.editingHistoryId.lba = historyId;
        actions.updateEditingRibbon('lba');
      }
      this.notifyHistoryLoaded(historyId);
    } else if (campaign.campaign_type === 'Medsos') {
      actions.selectCampaignType('medsos');

      document.getElementById('medsosBrandName').value = campaign.brand_name || '';
      document.getElementById('medsosPtName').value = campaign.pt_name || '';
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

      actions.syncAllSalesDateHints?.(state.userRole);

      if (historyId) {
        window.editingHistoryId.medsos = historyId;
        actions.updateEditingRibbon('medsos');
      }
      this.notifyHistoryLoaded(historyId);
    } else if (campaign.campaign_type === 'WhatsApp LBA' || campaign.campaign_type === 'WhatsApp Targeted') {
      actions.selectCampaignType('whatsapp-lba');

      document.getElementById('wlBrandName').value = campaign.brand_name || '';
      document.getElementById('wlPtName').value = campaign.pt_name || '';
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
        document.getElementById('wlProfilingReligion').value = campaign.profiling.religion || '';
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

      actions.syncWlRoleUi?.(state.userRole);
      actions.syncAllSalesDateHints?.(state.userRole);

      if (historyId) {
        window.editingHistoryId.wl = historyId;
        actions.updateEditingRibbon('wl');
      }
      this.notifyHistoryLoaded(historyId);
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
      setVal('performaxPtName', campaign.pt_name);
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
      actions.updatePerformaxDateFeedback?.();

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
        actions.setPerformaxSmsBroadcastTime(campaign.sms.broadcast_time);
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

      actions.syncPerformaxRoleUi?.(state.userRole);

      if (historyId) {
        window.editingHistoryId.performax = historyId;
        actions.updateEditingRibbon('performax');
      }
      this.notifyHistoryLoaded(historyId);
    } else {
      // Kuponku SMS (default)
      actions.selectCampaignType('kuponku-sms');

      document.getElementById('brandName').value = campaign.brand_name || '';
      document.getElementById('ptName').value = campaign.pt_name || '';
      document.getElementById('mid').value = campaign.mid || '';
      document.getElementById('brandMasking').value = campaign.brand_masking || '';
      window.smsSelectedLogoUrl = campaign.brand_logo_url || '';

      actions.selectSmsServiceType(campaign.service_type || '');
      document.getElementById('invoiceNumber').value = campaign.invoice_number || '';
      document.getElementById('paymentMethod').value = campaign.payment_method || '';
      actions.syncPresetFieldVisibility(document.getElementById('paymentMethod'));
      document.getElementById('price').value = campaign.price || '';
      actions.syncPresetFieldVisibility(document.getElementById('price'));
      actions.setSmsBroadcastTime(campaign.broadcast_time);

      const [pStart, pEnd] = (campaign.campaign_period || '').split(' - ');
      document.getElementById('startDate').value = pStart ? pStart.trim() : '';
      document.getElementById('endDate').value = pEnd ? pEnd.trim() : '';
      actions.syncAllSalesDateHints?.();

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

      actions.syncSmsRoleUi?.(state.userRole);
      actions.syncAllSalesDateHints?.(state.userRole);

      if (historyId) {
        window.editingHistoryId.sms = historyId;
        actions.updateEditingRibbon('sms');
      }
      this.notifyHistoryLoaded(historyId);
    }
  }

  notifyHistoryLoaded(historyId) {
    if (historyId) {
      alert('✓ Campaign dimuat untuk diedit. Periksa kembali isian, lalu klik Buat preview & generate CV untuk memperbarui entri asli (file Drive + baris History).');
    } else {
      alert('✓ Campaign dimuat sebagai template. Periksa kembali isian, lalu klik Buat preview & generate CV untuk membuat entri baru.');
    }
  }

  ddmmyyyyToInputDate(d) {
    if (!d) return '';
    const parts = d.trim().split('/');
    if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    return '';
  }
}
