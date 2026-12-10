import { campaignApi } from '../api.js';
import { actions, state } from '../runtime.js';

export class BrandController {
  async connectGoogleSheets(silent) {
    const url = document.getElementById('sheetsUrl').value;
    if (!url) { if (!silent) alert('Please paste a Google Sheets URL'); return; }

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

      document.getElementById('sheetsStatus').classList.add('show');
      document.getElementById('sheetsStatusText').textContent = `✓ Connected! Found ${state.brandsData.length} brand(s)`;

      // Remember this URL so the app auto-reconnects next time it's opened.
      try { localStorage.setItem('kuponku_sheetsUrl', url); } catch (e) { /* localStorage unavailable — ignore */ }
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
    if (!sheetsUrlField || !sheetsUrlField.value) return; // not connected yet — nothing to refresh
    const now = Date.now();
    if (now - state.lastBrandFetchTime < state.BRAND_STALE_THRESHOLD_MS) return; // still fresh enough
    state.lastBrandFetchTime = now;
    actions.connectGoogleSheets(true).then(() => {
      if (typeof rerenderFn === 'function') rerenderFn();
    });
  }

  handleBrandSearch() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearch);
    const query = document.getElementById('brandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('brandSearchResults');

    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">No matching brand found</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b, idx) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="selectBrand(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrand(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;

    document.getElementById('brandName').value = brand.name;
    document.getElementById('mid').value = brand.mid;
    document.getElementById('brandMasking').value = brand.masking;
    window.smsSelectedLogoUrl = brand.logoUrl || '';

    document.getElementById('brandSearchInput').value = '';
    document.getElementById('brandSearchResults').classList.remove('show');

    const tag = document.getElementById('brandSelectedTag');
    document.getElementById('brandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    tag.classList.add('show');
  }

  clearSelectedBrand() {
    document.getElementById('brandSelectedTag').classList.remove('show');
    document.getElementById('brandName').value = '';
    document.getElementById('mid').value = '';
    document.getElementById('brandMasking').value = '';
    window.smsSelectedLogoUrl = '';
  }

  handleBrandSearchPerformax() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearchPerformax);
    const query = document.getElementById('performaxBrandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('performaxBrandSearchResults');
    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }
    const filtered = query ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query)) : state.brandsData;
    resultsBox.innerHTML = filtered.length ? filtered.slice(0, 30).map(b => {
      const realIdx = state.brandsData.indexOf(b);
      return `<div class="brand-result-item" onclick="selectBrandPerformax(${realIdx})"><div class="b-name">${actions.escapeHtml(b.name)}</div><div class="b-mid">${actions.escapeHtml(b.mid)}</div></div>`;
    }).join('') : '<div class="brand-no-result">No matching brand found</div>';
    resultsBox.classList.add('show');
  }

  selectBrandPerformax(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;
    document.getElementById('performaxBrandName').value = brand.name;
    document.getElementById('performaxMid').value = brand.mid;
    document.getElementById('performaxBrandMasking').value = brand.masking || '';
    window.smsSelectedLogoUrl = brand.logoUrl || '';
    document.getElementById('performaxBrandSearchInput').value = '';
    document.getElementById('performaxBrandSearchResults').classList.remove('show');
    document.getElementById('performaxBrandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    document.getElementById('performaxBrandSelectedTag').classList.add('show');
  }

  clearSelectedBrandPerformax() {
    document.getElementById('performaxBrandSelectedTag').classList.remove('show');
    document.getElementById('performaxBrandName').value = '';
    document.getElementById('performaxMid').value = '';
    document.getElementById('performaxBrandMasking').value = '';
    window.smsSelectedLogoUrl = '';
  }

  handleBrandSearchLba() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearchLba);
    const query = document.getElementById('lbaBrandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('lbaBrandSearchResults');

    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">No matching brand found</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b, idx) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="selectBrandLba(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrandLba(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;

    document.getElementById('lbaBrandName').value = brand.name;
    document.getElementById('lbaMid').value = brand.mid;

    document.getElementById('lbaBrandSearchInput').value = '';
    document.getElementById('lbaBrandSearchResults').classList.remove('show');

    const tag = document.getElementById('lbaBrandSelectedTag');
    document.getElementById('lbaBrandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    tag.classList.add('show');
  }

  clearSelectedBrandLba() {
    document.getElementById('lbaBrandSelectedTag').classList.remove('show');
    document.getElementById('lbaBrandName').value = '';
    document.getElementById('lbaMid').value = '';
  }

  handleBrandSearchMedsos() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearchMedsos);
    const query = document.getElementById('medsosBrandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('medsosBrandSearchResults');

    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">No matching brand found</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="selectBrandMedsos(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrandMedsos(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;

    document.getElementById('medsosBrandName').value = brand.name;
    document.getElementById('medsosMid').value = brand.mid;

    document.getElementById('medsosBrandSearchInput').value = '';
    document.getElementById('medsosBrandSearchResults').classList.remove('show');

    const tag = document.getElementById('medsosBrandSelectedTag');
    document.getElementById('medsosBrandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    tag.classList.add('show');
  }

  clearSelectedBrandMedsos() {
    document.getElementById('medsosBrandSelectedTag').classList.remove('show');
    document.getElementById('medsosBrandName').value = '';
    document.getElementById('medsosMid').value = '';
  }

  handleBrandSearchWl() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearchWl);
    const query = document.getElementById('wlBrandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('wlBrandSearchResults');

    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">No matching brand found</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="selectBrandWl(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrandWl(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;

    document.getElementById('wlBrandName').value = brand.name;
    document.getElementById('wlMid').value = brand.mid;

    document.getElementById('wlBrandSearchInput').value = '';
    document.getElementById('wlBrandSearchResults').classList.remove('show');

    const tag = document.getElementById('wlBrandSelectedTag');
    document.getElementById('wlBrandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    tag.classList.add('show');
  }

  clearSelectedBrandWl() {
    document.getElementById('wlBrandSelectedTag').classList.remove('show');
    document.getElementById('wlBrandName').value = '';
    document.getElementById('wlMid').value = '';
  }

  handleBrandSearchMeta() {
    actions.refreshBrandDataIfStale(actions.handleBrandSearchMeta);
    const query = document.getElementById('metaBrandSearchInput').value.trim().toLowerCase();
    const resultsBox = document.getElementById('metaBrandSearchResults');

    if (!state.brandsData.length) {
      resultsBox.innerHTML = '<div class="brand-no-result">Connect Google Sheets first to search brands</div>';
      resultsBox.classList.add('show');
      return;
    }

    const filtered = query
      ? state.brandsData.filter(b => b.name.toLowerCase().includes(query) || b.mid.toLowerCase().includes(query))
      : state.brandsData;

    if (filtered.length === 0) {
      resultsBox.innerHTML = '<div class="brand-no-result">No matching brand found</div>';
    } else {
      resultsBox.innerHTML = filtered.slice(0, 30).map((b) => {
        const realIdx = state.brandsData.indexOf(b);
        return `<div class="brand-result-item" onclick="selectBrandMeta(${realIdx})">
          <div class="b-name">${actions.escapeHtml(b.name)}</div>
          <div class="b-mid">${actions.escapeHtml(b.mid)}</div>
        </div>`;
      }).join('');
    }
    resultsBox.classList.add('show');
  }

  selectBrandMeta(idx) {
    const brand = state.brandsData[idx];
    if (!brand) return;

    document.getElementById('metaBrandName').value = brand.name;
    document.getElementById('metaMid').value = brand.mid;
    document.getElementById('metaBrandMasking').value = brand.masking;

    document.getElementById('metaBrandSearchInput').value = '';
    document.getElementById('metaBrandSearchResults').classList.remove('show');

    const tag = document.getElementById('metaBrandSelectedTag');
    document.getElementById('metaBrandSelectedText').textContent = `✓ ${brand.name} (${brand.mid})`;
    tag.classList.add('show');
  }

  clearSelectedBrandMeta() {
    document.getElementById('metaBrandSelectedTag').classList.remove('show');
    document.getElementById('metaBrandName').value = '';
    document.getElementById('metaMid').value = '';
    document.getElementById('metaBrandMasking').value = '';
  }
}
