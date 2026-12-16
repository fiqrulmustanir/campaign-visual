import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

const BRAND_FIELD_CONFIGS = {
  sms: { nameId: 'brandName', ptId: 'ptName', midId: 'mid', maskingId: 'brandMasking', resultsId: 'brandSearchResults', tagId: 'brandSelectedTag', textId: 'brandSelectedText', selectFn: 'selectBrand', searchFn: 'handleBrandSearch' },
  performax: { nameId: 'performaxBrandName', ptId: 'performaxPtName', midId: 'performaxMid', maskingId: 'performaxBrandMasking', resultsId: 'performaxBrandSearchResults', tagId: 'performaxBrandSelectedTag', textId: 'performaxBrandSelectedText', selectFn: 'selectBrandPerformax', searchFn: 'handleBrandSearchPerformax' },
  lba: { nameId: 'lbaBrandName', ptId: 'lbaPtName', midId: 'lbaMid', resultsId: 'lbaBrandSearchResults', tagId: 'lbaBrandSelectedTag', textId: 'lbaBrandSelectedText', selectFn: 'selectBrandLba', searchFn: 'handleBrandSearchLba' },
  medsos: { nameId: 'medsosBrandName', ptId: 'medsosPtName', midId: 'medsosMid', resultsId: 'medsosBrandSearchResults', tagId: 'medsosBrandSelectedTag', textId: 'medsosBrandSelectedText', selectFn: 'selectBrandMedsos', searchFn: 'handleBrandSearchMedsos' },
  wl: { nameId: 'wlBrandName', ptId: 'wlPtName', midId: 'wlMid', resultsId: 'wlBrandSearchResults', tagId: 'wlBrandSelectedTag', textId: 'wlBrandSelectedText', selectFn: 'selectBrandWl', searchFn: 'handleBrandSearchWl' },
};

export class BrandController {
  async connectGoogleSheets(silent, customUrl) {
    const inputEl = document.getElementById('sheetsUrl');
    const url = (customUrl || (inputEl && inputEl.value) || state.sheetsUrl || '').trim();
    if (!url) { if (!silent) alert('GOOGLE_SHEETS_URL belum dikonfigurasi.'); return; }
    state.sheetsUrl = url;

    try {
      const sheetId = actions.extractSheetId(url);
      if (!sheetId) { if (!silent) alert("Invalid Google Sheets URL. Make sure it's a shareable link."); return; }
      window.currentSheetId = sheetId;

      // Fetch by TAB NAME ("Brandlist") instead of a hardcoded gid, so this keeps working
      // even if you create a new spreadsheet or reorder tabs.
      const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Brandlist`;
      const response = await fetch(csvUrl);
      if (!response.ok) throw new Error('Failed to fetch data. Make sure the sheet is shared publicly and has a tab named exactly "Brandlist".');

      const csv = await response.text();
      // The gviz endpoint returns an HTML error page (not CSV) if the tab name isn't found
      if (csv.trim().startsWith('<')) {
        throw new Error('Could not find a tab named "Brandlist" in this sheet. Check the tab name and sharing settings.');
      }

      state.brandsData = await campaignApi.parseBrands(csv);

      if (state.brandsData.length === 0) {
        if (!silent) alert('No data found. Make sure the Brandlist tab exists with correct columns.');
        return;
      }

      // Also fetch the optional "Email CC" tab in the background (non-blocking).
      // If the tab does not exist, we silently skip it.
      actions.fetchEmailCCTab(sheetId);

      const statusEl = document.getElementById('sheetsStatus');
      const statusTextEl = document.getElementById('sheetsStatusText');
      if (statusEl) statusEl.classList.add('show');
      if (statusTextEl) statusTextEl.textContent = `✓ Connected! Found ${state.brandsData.length} brand(s)`;
    } catch (error) {
      if (!silent) alert('Error: ' + error.message);
      console.error(error);
    }
  }

  async fetchEmailCCTab(sheetId) {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Email%20CC`;
      const resp = await fetch(url);
      if (!resp.ok) { console.warn('Email CC tab: HTTP', resp.status, '— check the sheet has a tab named exactly "Email CC".'); return; }
      const csv = await resp.text();
      if (csv.trim().startsWith('<')) { console.warn('Email CC tab not found (sheet returned an error page). Check the tab is named exactly "Email CC".'); return; }

      state.emailCCMap = await campaignApi.parseEmailCC(csv);
    } catch (e) {
      console.warn('Could not load Email CC tab:', e);
    }
  }

  extractSheetId(url) {
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : null;
  }

  reloadBrandData() { actions.connectGoogleSheets(); }

  refreshBrandDataIfStale(rerenderFn) {
    const sheetsUrlField = document.getElementById('sheetsUrl');
    const url = (sheetsUrlField && sheetsUrlField.value) || state.sheetsUrl;
    if (!url) return; // not connected yet — nothing to refresh
    const now = Date.now();
    if (now - state.lastBrandFetchTime < state.BRAND_STALE_THRESHOLD_MS) return; // still fresh enough
    state.lastBrandFetchTime = now;
    actions.connectGoogleSheets(true).then(() => {
      if (typeof rerenderFn === 'function') rerenderFn();
    });
  }

  handleBrandSearchFor(key) {
    const cfg = BRAND_FIELD_CONFIGS[key];
    if (!cfg) return;
    actions.refreshBrandDataIfStale(actions[cfg.searchFn]);
    const nameEl = document.getElementById(cfg.nameId);
    const resultsBox = document.getElementById(cfg.resultsId);
    const tag = document.getElementById(cfg.tagId);
    if (!nameEl || !resultsBox) return;

    const rawVal = nameEl.value.trim();
    if (nameEl.dataset.selectedBrandName && rawVal !== nameEl.dataset.selectedBrandName) {
      delete nameEl.dataset.selectedBrandName;
      if (tag) tag.classList.remove('show');
      if (key === 'sms' || key === 'performax') {
        window.smsSelectedLogoUrl = '';
      }
    }

    const query = rawVal.toLowerCase();
    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Hubungkan Google Sheets untuk mencari brand dari spreadsheet</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">Brand tidak ditemukan di spreadsheet</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="${cfg.selectFn}(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrandFor(key, idx) {
    const cfg = BRAND_FIELD_CONFIGS[key];
    const brand = state.brandsData[idx];
    if (!cfg || !brand) return;

    const nameEl = document.getElementById(cfg.nameId);
    const ptEl = cfg.ptId ? document.getElementById(cfg.ptId) : null;
    const midEl = document.getElementById(cfg.midId);
    const maskingEl = cfg.maskingId ? document.getElementById(cfg.maskingId) : null;
    const resultsBox = document.getElementById(cfg.resultsId);
    const tag = document.getElementById(cfg.tagId);
    const textEl = document.getElementById(cfg.textId);

    if (nameEl) {
      nameEl.value = brand.name;
      nameEl.dataset.selectedBrandName = brand.name;
    }
    if (ptEl) ptEl.value = brand.pt || '';
    if (midEl) midEl.value = brand.mid;
    if (maskingEl) maskingEl.value = brand.masking || '';
    if (key === 'sms' || key === 'performax') {
      window.smsSelectedLogoUrl = brand.logoUrl || '';
    }
    if (resultsBox) resultsBox.classList.remove('show');
    if (textEl) textEl.textContent = `✓ ${brand.name} (${brand.mid})`;
    if (tag) tag.classList.add('show');
  }

  clearSelectedBrandFor(key) {
    const cfg = BRAND_FIELD_CONFIGS[key];
    if (!cfg) return;
    const nameEl = document.getElementById(cfg.nameId);
    const ptEl = cfg.ptId ? document.getElementById(cfg.ptId) : null;
    const midEl = document.getElementById(cfg.midId);
    const maskingEl = cfg.maskingId ? document.getElementById(cfg.maskingId) : null;
    const resultsBox = document.getElementById(cfg.resultsId);
    const tag = document.getElementById(cfg.tagId);

    if (tag) tag.classList.remove('show');
    if (nameEl) {
      nameEl.value = '';
      delete nameEl.dataset.selectedBrandName;
    }
    if (ptEl) ptEl.value = '';
    if (midEl) midEl.value = '';
    if (maskingEl) maskingEl.value = '';
    if (resultsBox) resultsBox.classList.remove('show');
    if (key === 'sms' || key === 'performax') {
      window.smsSelectedLogoUrl = '';
    }
  }

  validateSalesSpreadsheetBrand(key) {
    if (state.userRole !== 'sales') return { valid: true };
    const cfg = BRAND_FIELD_CONFIGS[key];
    if (!cfg) return { valid: true };
    const nameVal = (document.getElementById(cfg.nameId)?.value || '').trim();
    const midVal = (document.getElementById(cfg.midId)?.value || '').trim();

    if (!state.brandsData.length) {
      return {
        valid: false,
        message: 'Data brand dari spreadsheet belum dimuat. Hubungkan Google Sheets terlebih dahulu.',
      };
    }

    const match = state.brandsData.find(b =>
      b.name.trim().toLowerCase() === nameVal.toLowerCase() &&
      b.mid.trim().toLowerCase() === midVal.toLowerCase()
    );
    if (!match) {
      return {
        valid: false,
        message: 'Brand harus dipilih dari daftar spreadsheet. Ketik nama brand lalu pilih dari hasil pencarian (atau tambahkan dulu di menu Tambah Brand).',
      };
    }
    return { valid: true, brand: match };
  }

  handleBrandSearch() { this.handleBrandSearchFor('sms'); }
  selectBrand(idx) { this.selectBrandFor('sms', idx); }
  clearSelectedBrand() { this.clearSelectedBrandFor('sms'); }

  handleBrandSearchPerformax() { this.handleBrandSearchFor('performax'); }
  selectBrandPerformax(idx) { this.selectBrandFor('performax', idx); }
  clearSelectedBrandPerformax() { this.clearSelectedBrandFor('performax'); }

  handleBrandSearchLba() { this.handleBrandSearchFor('lba'); }
  selectBrandLba(idx) { this.selectBrandFor('lba', idx); }
  clearSelectedBrandLba() { this.clearSelectedBrandFor('lba'); }

  handleBrandSearchMedsos() { this.handleBrandSearchFor('medsos'); }
  selectBrandMedsos(idx) { this.selectBrandFor('medsos', idx); }
  clearSelectedBrandMedsos() { this.clearSelectedBrandFor('medsos'); }

  handleBrandSearchWl() { this.handleBrandSearchFor('wl'); }
  selectBrandWl(idx) { this.selectBrandFor('wl', idx); }
  clearSelectedBrandWl() { this.clearSelectedBrandFor('wl'); }

  resetNewBrandForm() {
    ['newBrandPt', 'newBrandName', 'newBrandMid', 'newBrandDisplay', 'newBrandMasking', 'newBrandLogoUrl'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  }

  async saveNewBrand() {
    const pt = (document.getElementById('newBrandPt')?.value || '').trim();
    const name = (document.getElementById('newBrandName')?.value || '').trim();
    const mid = (document.getElementById('newBrandMid')?.value || '').trim();
    const display = (document.getElementById('newBrandDisplay')?.value || '').trim() || name;
    const masking = (document.getElementById('newBrandMasking')?.value || '').trim() || display;
    const logoUrl = (document.getElementById('newBrandLogoUrl')?.value || '').trim();

    if (!name || !mid) {
      alert('Nama Brand dan MID wajib diisi.');
      return;
    }
    if (!state.historyBackendUrl && !state.useHistoryProxy) {
      alert('HISTORY_APPS_SCRIPT_URL belum dikonfigurasi.');
      return;
    }

    const btn = document.getElementById('saveNewBrandBtn');
    const prevText = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    try {
      const targetUrl = state.useHistoryProxy ? '/api/brands/add' : state.historyBackendUrl;
      const payload = state.useHistoryProxy
        ? { brand: { pt, name, mid, display, logoUrl, masking } }
        : { action: 'addBrand', brand: { pt, name, mid, display, logoUrl, masking } };
      const headers = state.useHistoryProxy ? { 'Content-Type': 'application/json' } : undefined;
      const resp = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const res = await resp.json();
      if (!res || !res.success) {
        throw new Error((res && res.error) || 'Gagal menyimpan brand ke Google Sheet.');
      }
      state.brandsData.push({ pt, name, mid, display, logoUrl, masking });
      this.resetNewBrandForm();
      actions.showToast(`Brand "${name}" tersimpan ke Google Sheet.`);
    } catch (err) {
      alert('Gagal menyimpan brand: ' + (err.message || err));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevText || 'Simpan Brand'; }
    }
  }
}
