import { actions, state } from '../runtime.js';

const RANGE_DATE_CONFIGS = {
  performax: { startId: 'performaxStartDate', endId: 'performaxEndDate', hintId: 'performaxDateHint' },
  sms: { startId: 'startDate', endId: 'endDate', hintId: 'smsDateHint' },
  medsos: { startId: 'medsosStartDate', endId: 'medsosEndDate', hintId: 'medsosDateHint' },
};

export class FormController {
  selectCampaignType(type) {
    try { sessionStorage.setItem('kuponku_activeTab', type); } catch (e) {}
    document.querySelectorAll('.workspace-nav .type-btn').forEach(btn => btn.classList.remove('active'));
    const submitSalesBtn = document.getElementById('btn-sales-submissions');
    if (submitSalesBtn) submitSalesBtn.classList.remove('active');
    const btn = document.getElementById('btn-' + type);
    if (btn) btn.classList.add('active');
    document.querySelectorAll('.workspace-nav .type-btn').forEach(item => {
      if (item === btn) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const descriptions = {
      'performax': 'Satu brief untuk beberapa channel. Lengkapi informasi, lalu buat preview campaign.',
      'kuponku-sms': 'Susun pesan SMS, penawaran, dan alur penukaran kupon.',
      'sms-lba': 'Atur pesan, profil penerima, lokasi, dan jadwal pengiriman SMS.',
      'whatsapp-lba': 'Siapkan pesan WhatsApp, materi visual, dan jadwal pengiriman.',
      'medsos': 'Lengkapi materi konten, target audiens, dan tujuan campaign.',
      'history': 'Temukan campaign tersimpan yang sudah di-generate PDF untuk diperiksa, disalin, atau diperbarui.',
      'sales-submissions': 'Daftar brief yang sudah dikirim oleh Sales dan siap diproses menjadi CV/PDF.',
      'add-brand': 'Tambahkan data brand baru langsung ke tab Brandlist di Google Sheets.',
    };
    const title = document.getElementById('workspace-title');
    if (title) {
      if (type === 'sales-submissions') {
        title.textContent = 'Submit Sales';
        document.getElementById('workspace-description').textContent = descriptions[type] || '';
        document.getElementById('workspace-section').textContent = 'Sales Brief';
      } else if (btn) {
        title.textContent = btn.lastElementChild.textContent;
        document.getElementById('workspace-description').textContent = state.userRole === 'sales' && !['history', 'add-brand'].includes(type)
          ? 'Lengkapi data brief campaign untuk diteruskan ke Admin.'
          : (descriptions[type] || '');
        document.getElementById('workspace-section').textContent = ['history', 'add-brand'].includes(type) ? 'Kelola' : 'Campaign';
      }
    }

    document.getElementById('kuponku-sms-form').style.display = 'none';
    document.getElementById('sms-lba-form').style.display = 'none';
    document.getElementById('medsos-form').style.display = 'none';
    document.getElementById('whatsapp-lba-form').style.display = 'none';
    document.getElementById('other-campaign-placeholder').style.display = 'none';
    document.getElementById('history-tab').style.display = 'none';
    const salesSubmissionsTab = document.getElementById('sales-submissions-tab');
    if (salesSubmissionsTab) salesSubmissionsTab.style.display = 'none';
    const addBrandTab = document.getElementById('add-brand-tab');
    if (addBrandTab) addBrandTab.style.display = 'none';
    document.getElementById('performax-panel').style.display = 'none';

    if (type === 'kuponku-sms') {
      document.getElementById('kuponku-sms-form').style.display = 'block';
    } else if (type === 'sms-lba') {
      document.getElementById('sms-lba-form').style.display = 'block';
      actions.selectLbaGlobalSubType(state.lbaSubType || 'LBA');
      if (!document.getElementById('lbaContentList').children.length) actions.addLbaContentSection();
    } else if (type === 'medsos') {
      document.getElementById('medsos-form').style.display = 'block';
      if (!document.getElementById('medsosContentList').children.length) actions.addMedsosContentSection();
    } else if (type === 'whatsapp-lba') {
      document.getElementById('whatsapp-lba-form').style.display = 'block';
      actions.selectWlType(window.wlType || 'LBA');
      actions.selectWlFormat(window.wlFormat || 'Reguler');
      if (!document.getElementById('wlContentList').children.length) actions.addWlContentSection();
    } else if (type === 'performax') {
      document.getElementById('performax-panel').style.display = 'block';
      actions.updatePerformaxSelection();
    } else if (type === 'history') {
      document.getElementById('history-tab').style.display = 'block';
      actions.loadHistoryTab();
    } else if (type === 'sales-submissions') {
      if (salesSubmissionsTab) salesSubmissionsTab.style.display = 'block';
      if (submitSalesBtn) submitSalesBtn.classList.add('active');
      actions.loadSalesSubmissionsTab();
    } else if (type === 'add-brand') {
      if (addBrandTab) addBrandTab.style.display = 'block';
    } else {
      document.getElementById('other-campaign-placeholder').style.display = 'block';
    }

    // Selecting a campaign type is treated as "starting fresh" — clear any active
    // editing session. loadCampaignIntoForm() re-establishes it right afterward
    // when the switch happens as part of loading a saved campaign.
    window.editingHistoryId = { sms: null, lba: null, medsos: null, wl: null, performax: null };
    actions.updateEditingRibbon('sms');
    actions.updateEditingRibbon('lba');
    actions.updateEditingRibbon('medsos');
    actions.updateEditingRibbon('wl');
    actions.updateEditingRibbon('performax');
    actions.closeSalesBriefResult?.();
    actions.syncAllSalesDateHints?.(state.userRole);
    setTimeout(() => document.querySelectorAll('textarea').forEach(actions.autoResizeFlexibleField), 0);
  }

  autoResizeFlexibleField(field) {
    field.style.height = 'auto';
    field.style.height = `${Math.max(field.scrollHeight, 42)}px`;
  }

  medsosLinkRowHTML(value) {
    return `<div class="mc-linkRow" style="display:flex; gap:6px; margin-bottom:6px;">
      <input type="text" class="mc-linkContent" placeholder="https://example.com/content" value="${actions.escapeAttr(value)}" style="flex:1;">
      <button type="button" class="icon-btn danger" onclick="removeMedsosLinkRow(this)" title="Remove this link">🗑</button>
    </div>`;
  }

  medsosLinkRowsHTML(linkContent) {
    const lines = String(linkContent || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) lines.push('');
    return lines.map(actions.medsosLinkRowHTML).join('');
  }

  medsosCtaPlaceholder(t) {
    return t === 'WhatsApp' ? 'e.g. 08123456789'
      : t === 'DM Instagram' ? 'e.g. kuponku.id'
      : t === 'Profil Instagram' ? 'https://instagram.com/namaprofil'
      : 'https://example.com/cta';
  }

  medsosExtraCtaHTML(d) {
    d = d || {};
    const t = state.MEDSOS_CTA_TYPES.includes(d.ctaType) ? d.ctaType : 'URL';
    const opts = state.MEDSOS_CTA_TYPES.map(o => `<option value="${o}"${o === t ? ' selected' : ''}>${o}</option>`).join('');
    return `<div class="mc-extraCta" style="border:1px dashed #d1d5db; border-radius:8px; padding:10px; margin-bottom:8px;">
      <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">
        <span class="mc-extraTitle" style="flex:1; font-size:12px; font-weight:600; color:#374151;">CTA</span>
        <select class="mc-xcta-type" onchange="onMedsosExtraCtaTypeChange(this)" style="width:auto;">${opts}</select>
        <button type="button" class="icon-btn danger" onclick="removeMedsosExtra(this, '.mc-extraCta')" title="Remove this CTA">🗑</button>
      </div>
      <input type="text" class="mc-xcta-value" placeholder="${actions.medsosCtaPlaceholder(t)}" value="${actions.escapeAttr(d.ctaValue)}">
      <textarea class="mc-xcta-pretext" style="height:60px; margin-top:6px; display:${t === 'WhatsApp' ? 'block' : 'none'};" placeholder="Pre-filled WhatsApp message...">${actions.escapeHtml(d.pretext)}</textarea>
    </div>`;
  }

  medsosExtraJourneyHTML(d) {
    d = d || {};
    return `<div class="mc-extraJourney" style="border:1px dashed #d1d5db; border-radius:8px; padding:10px; margin-bottom:8px;">
      <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">
        <span class="mc-extraTitle" style="flex:1; font-size:12px; font-weight:600; color:#374151;">Customer Journey</span>
        <button type="button" class="icon-btn danger" onclick="removeMedsosExtra(this, '.mc-extraJourney')" title="Remove this Customer Journey">🗑</button>
      </div>
      <div class="field">
        <label>Customer Journey — Nama Instagram</label>
        <input type="text" class="mc-xj-name" placeholder="e.g. kuponku.id" value="${actions.escapeAttr(d.instagramName)}">
      </div>
      <div class="field">
        <label>Customer Journey — Key Visual (URL)</label>
        <input type="url" class="mc-xj-keyVisual" placeholder="https://example.com/image.jpg" value="${actions.escapeAttr(d.keyVisual)}">
      </div>
      <div class="field">
        <div class="field-header">
          <label>Customer Journey — Caption</label>
          <span class="char-count mc-xj-count">${(d.caption || '').length}/100</span>
        </div>
        <textarea class="mc-xj-caption" style="height:60px;" maxlength="100" placeholder="Short caption (max 100 characters)..." oninput="this.closest('.mc-extraJourney').querySelector('.mc-xj-count').textContent = this.value.length + '/100'">${actions.escapeHtml(d.caption)}</textarea>
      </div>
    </div>`;
  }

  applyListFormat(btn, type) {
    const field = btn.closest('.field');
    const textarea = field.querySelector('.cc-syaratKetentuan, .cc-outlet, .wl-location, .lc-location, .lc-longLat, #performaxTerms, #wlUatNumber, #wlWhitelistNumber');
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;

    if (['performaxTerms', 'wlUatNumber', 'wlWhitelistNumber'].includes(textarea.id) && !value.trim()) {
      textarea.value = type === 'bullet' ? '- ' : '1. ';
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    let blockStart, blockEnd;
    if (start === end) {
      blockStart = 0;
      blockEnd = value.length;
    } else {
      blockStart = value.lastIndexOf('\n', start - 1) + 1;
      blockEnd = value.indexOf('\n', end);
      if (blockEnd === -1) blockEnd = value.length;
    }

    const before = value.slice(0, blockStart);
    const target = value.slice(blockStart, blockEnd);
    const after = value.slice(blockEnd);

    const lines = target.split('\n');
    let counter = 1;
    const formatted = lines.map(line => {
      const clean = line.replace(/^\s*(\d+[.)]|[-•*])\s+/, '').replace(/\s+$/, '');
      if (clean === '') return '';
      if (type === 'bullet') return '- ' + clean;
      return (counter++) + '. ' + clean;
    }).join('\n');

    textarea.value = before + formatted + after;
    textarea.focus();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('keyup', { bubbles: true }));
  }

  handleListContinueKeydown(textarea, event) {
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

  calendarIconSvg() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>';
  }

  copyFieldValue(btn, fieldClass) {
    const section = btn.closest('.content-section');
    const el = section ? section.querySelector('.' + fieldClass) : null;
    if (!el) return;
    const value = el.value || '';
    if (!value.trim()) {
      btn.textContent = 'Kosong';
      setTimeout(() => { btn.textContent = 'Salin'; }, 1200);
      return;
    }

    const showCopied = () => {
      const original = btn.textContent;
      btn.textContent = 'Tersalin';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = original;
        btn.classList.remove('copied');
      }, 1200);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(showCopied).catch(() => actions.fallbackCopy(value, showCopied));
    } else {
      actions.fallbackCopy(value, showCopied);
    }
  }

  fallbackCopy(text, onDone) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { document.execCommand('copy'); if (onDone) onDone(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  escapeAttr(str) {
    if (!str) return '';
    return String(str).replace(/"/g, '&quot;');
  }

  renderMultilineLinks(value) {
    const lines = String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) return '-';
    return lines.map(line => /^https?:\/\//i.test(line)
      ? `<a href="${actions.escapeAttr(line)}" target="_blank" class="preview-link">🔗 ${actions.escapeHtml(line)}</a>`
      : `<span>${actions.escapeHtml(line)}</span>`
    ).join('<br>');
  }

  formatPeriod(startVal, endVal) {
    // startVal/endVal already come formatted as dd/mm/yyyy from the masked text inputs
    const s = (startVal || '').trim();
    const e = (endVal || '').trim();
    if (!s && !e) return '';
    return `${s} - ${e}`;
  }

  formatRupiahInput(input) {
    // Keep only digits
    let digits = input.value.replace(/[^0-9]/g, '');
    if (digits === '') { input.value = ''; return; }
    // Add thousand separators (dots)
    const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    input.value = 'Rp ' + formatted;
  }

  onPresetSelectChange(selectEl, targetInputId) {
    const input = document.getElementById(targetInputId);
    if (!input) return;
    const wrap = input.closest('.manual-wrap');
    if (selectEl.value === '__manual__') {
      input.value = '';
      if (wrap) wrap.style.display = 'block';
      selectEl.style.display = 'none';
      input.focus();
    } else if (selectEl.value !== '') {
      input.value = selectEl.value; // kept in sync even though the input stays hidden
    }
  }

  handleNumberedListKeydown(el, event) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();

    const before = el.value.slice(0, el.selectionStart);
    const after = el.value.slice(el.selectionEnd);
    // Number the new line by how many numbered lines already precede it, so
    // splitting a list in the middle still produces a sensible next number.
    const nextNum = before.split('\n').filter(l => l.trim() !== '').length + 1;
    const insert = '\n' + nextNum + '. ';

    el.value = before + insert + after;
    const caret = before.length + insert.length;
    el.setSelectionRange(caret, caret);
    actions.renumberNumberedList(el, true);
  }

  renumberNumberedList(el, keepCaretAtEnd) {
    const raw = el.value;
    if (!raw.trim()) { el.value = ''; return; }

    const lines = raw.split('\n')
      .map(l => l.replace(/^\s*\d+\s*[.)]\s*/, '').trim())
      .filter(l => l !== '');

    // "All Store" stands for every outlet rather than being one entry in a list,
    // so it reads wrong as "1. All Store" — leave it on its own, unnumbered.
    if (lines.length === 1 && /^all\s*store$/i.test(lines[0])) {
      el.value = lines[0];
      return;
    }

    const renumbered = lines.map((l, i) => (i + 1) + '. ' + l).join('\n');

    // Preserve a trailing empty numbered line the user is still typing into
    const lastRaw = raw.split('\n').pop();
    const typingNewLine = /^\s*\d+\s*[.)]\s*$/.test(lastRaw);
    el.value = typingNewLine
      ? (renumbered ? renumbered + '\n' : '') + (lines.length + 1) + '. '
      : renumbered;

    if (keepCaretAtEnd !== true) return;
    el.setSelectionRange(el.value.length, el.value.length);
  }

  onOutletPresetChange(selectEl) {
    const section = selectEl.closest('.content-section');
    const input = section ? section.querySelector('.cc-outlet') : null;
    if (!input) return;
    const wrap = input.closest('.manual-wrap');
    if (selectEl.value === '__manual__') {
      input.value = '';
      if (wrap) wrap.style.display = 'block';
      selectEl.style.display = 'none';
      input.focus();
    } else if (selectEl.value !== '') {
      input.value = selectEl.value;
    }
  }

  revertToPresetSelect(linkEl) {
    const wrap = linkEl.closest('.manual-wrap');
    if (!wrap) return;
    const select = wrap.previousElementSibling;
    // Outlet uses a <textarea> here rather than an <input>, so match either.
    const input = wrap.querySelector('input, textarea');
    if (input) input.value = '';
    wrap.style.display = 'none';
    if (select) { select.style.display = ''; select.value = ''; }
  }

  toggleFloatingWaFields(checkboxEl) {
    const section = checkboxEl.closest('.content-section');
    const fields = section ? section.querySelector('.cc-floatingWaFields') : null;
    if (fields) fields.style.display = checkboxEl.checked ? 'block' : 'none';
  }

  syncPresetFieldVisibility(inputEl) {
    const wrap = inputEl.closest('.manual-wrap');
    if (!wrap) return;
    const select = wrap.previousElementSibling;
    if (inputEl.value) {
      wrap.style.display = 'block';
      if (select) select.style.display = 'none';
    } else {
      wrap.style.display = 'none';
      if (select) { select.style.display = ''; select.value = ''; }
    }
  }

  readImageFileAsCompactDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || '');
        if (!rawDataUrl.startsWith('data:image/')) {
          reject(new Error('File yang dipilih bukan gambar yang valid.'));
          return;
        }
        // Keep compact Data URLs intact; compress larger uploads to fit Sheet cell limits.
        if (rawDataUrl.length <= 35000) {
          resolve(rawDataUrl);
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          const tryEncode = (maxDim, qualities) => {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
            canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            let best = null;
            for (const q of qualities) {
              const out = canvas.toDataURL('image/jpeg', q);
              best = out;
              if (out.length <= 35000) return out;
            }
            return best;
          };
          const medium = tryEncode(720, [0.82, 0.68, 0.54, 0.42]);
          if (medium && medium.length <= 35000) { resolve(medium); return; }
          const small = tryEncode(480, [0.55, 0.4]);
          resolve(small && small.length < rawDataUrl.length ? small : (medium || rawDataUrl));
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  getWitaNow(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Makassar',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now).reduce((acc, part) => {
      if (part.type !== 'literal') acc[part.type] = Number(part.value);
      return acc;
    }, {});
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: (parts.hour || 0) % 24,
      minute: parts.minute || 0,
    };
  }

  formatUtcDateParts(utcDate) {
    const y = utcDate.getUTCFullYear();
    const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(utcDate.getUTCDate()).padStart(2, '0');
    return {
      year: y,
      month: Number(m),
      day: Number(d),
      formatted: `${d}/${m}/${y}`,
      iso: `${y}-${m}-${d}`,
      utcMs: utcDate.getTime(),
    };
  }

  parseCalendarDate(value) {
    const m = String(value || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (utcDate.getUTCFullYear() !== year || utcDate.getUTCMonth() !== month - 1 || utcDate.getUTCDate() !== day) {
      return null;
    }
    return this.formatUtcDateParts(utcDate);
  }

  getSalesMinStartDate(now = new Date()) {
    const wita = this.getWitaNow(now);
    const cursor = new Date(Date.UTC(wita.year, wita.month - 1, wita.day));
    const dow = cursor.getUTCDay();
    let requiredWorkingDays;
    if (dow === 6) {
      cursor.setUTCDate(cursor.getUTCDate() + 2);
      requiredWorkingDays = 2;
    } else if (dow === 0) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      requiredWorkingDays = 2;
    } else {
      requiredWorkingDays = wita.hour < 12 ? 2 : 3;
    }
    let workingDays = 0;
    while (workingDays < requiredWorkingDays) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      const day = cursor.getUTCDay();
      if (day >= 1 && day <= 5) workingDays += 1;
    }
    return {
      ...this.formatUtcDateParts(cursor),
      requiredWorkingDays,
      witaHour: wita.hour,
    };
  }

  sanitizeSalesDateInput(input) {
    let digits = input.value.replace(/[^0-9]/g, '').slice(0, 8);
    let rejectedReason = '';
    if (digits.length >= 2) {
      const dd = Number(digits.slice(0, 2));
      if (dd < 1 || dd > 31) {
        digits = digits.slice(0, 1);
        rejectedReason = 'Tanggal harus antara 01–31.';
      }
    }
    if (digits.length >= 4) {
      const mm = Number(digits.slice(2, 4));
      if (mm < 1 || mm > 12) {
        digits = digits.slice(0, 3);
        rejectedReason = 'Bulan harus antara 01–12.';
      }
    }
    let out = digits;
    if (digits.length > 4) {
      out = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
    } else if (digits.length > 2) {
      out = digits.slice(0, 2) + '/' + digits.slice(2);
    }
    input.value = out;
    return rejectedReason;
  }

  formatSalesDateInput(input, kind) {
    if (state.userRole !== 'sales') {
      actions.formatDateInput(input);
      return;
    }
    const rejectedReason = this.sanitizeSalesDateInput(input);
    const cfg = RANGE_DATE_CONFIGS[kind];
    if (cfg) {
      actions.updateSalesDateRangeFeedback(cfg.startId, cfg.endId, cfg.hintId, { rejectedReason });
    }
  }

  formatSalesSingleDateInput(input) {
    if (state.userRole !== 'sales') {
      actions.formatDateInput(input);
      return;
    }
    const rejectedReason = this.sanitizeSalesDateInput(input);
    actions.updateSalesSingleDateFeedback(input, { rejectedReason });
  }

  validateSalesDateRange(startId, endId, options = {}) {
    const { showIncomplete = true } = options;
    const startRaw = (document.getElementById(startId)?.value || '').trim();
    const endRaw = (document.getElementById(endId)?.value || '').trim();
    const minStart = this.getSalesMinStartDate();

    if (!startRaw && !endRaw) {
      return {
        valid: false,
        empty: true,
        minStart,
        message: 'Lengkapi tanggal mulai dan tanggal selesai pada Periode campaign.',
      };
    }

    let startParsed = null;
    if (!startRaw) {
      if (showIncomplete) {
        return { valid: false, field: 'start', minStart, message: 'Tanggal mulai wajib diisi.' };
      }
    } else if (startRaw.length < 10 && !showIncomplete) {
      return { valid: false, incomplete: true, minStart, message: '' };
    } else {
      startParsed = this.parseCalendarDate(startRaw);
      if (!startParsed) {
        return {
          valid: false,
          field: 'start',
          minStart,
          message: 'Tanggal mulai tidak valid sesuai kalender (gunakan format dd/mm/yyyy).',
        };
      }
      if (startParsed.utcMs < minStart.utcMs) {
        return {
          valid: false,
          field: 'start',
          minStart,
          message: `Tanggal mulai minimal ${minStart.formatted} (>1 hari kerja dari hari pengisian; H-2 wajib sebelum 12.00 WITA, Sabtu & Minggu tidak dihitung).`,
        };
      }
    }

    if (!endRaw) {
      return {
        valid: false,
        field: 'end',
        incomplete: !showIncomplete,
        minStart,
        message: showIncomplete ? 'Tanggal selesai wajib diisi.' : '',
      };
    }
    if (endRaw.length < 10 && !showIncomplete) {
      return { valid: false, incomplete: true, minStart, message: '' };
    }

    const endParsed = this.parseCalendarDate(endRaw);
    if (!endParsed) {
      return {
        valid: false,
        field: 'end',
        minStart,
        message: 'Tanggal selesai tidak valid sesuai kalender (gunakan format dd/mm/yyyy).',
      };
    }

    if (!startParsed) {
      return { valid: false, incomplete: true, minStart, message: '' };
    }

    if (startParsed.utcMs > endParsed.utcMs) {
      return {
        valid: false,
        field: 'both',
        minStart,
        message: 'Tanggal mulai tidak boleh lebih jauh dari tanggal selesai.',
      };
    }

    return { valid: true, startParsed, endParsed, minStart };
  }

  updateSalesDateRangeFeedback(startId, endId, hintId, options = {}) {
    const hintEl = document.getElementById(hintId);
    const startEl = document.getElementById(startId);
    const endEl = document.getElementById(endId);
    if (!hintEl || !startEl || !endEl) return;

    if (state.userRole !== 'sales') {
      hintEl.textContent = '';
      hintEl.classList.remove('is-error');
      startEl.style.borderColor = '';
      endEl.style.borderColor = '';
      return;
    }

    const { rejectedReason = '', showIncomplete = false } = options;
    const minStart = this.getSalesMinStartDate();
    const defaultHint = `Minimal tanggal mulai: ${minStart.formatted} (>1 hari kerja; H-2 wajib sebelum 12.00 WITA, Sabtu & Minggu tidak dihitung).`;

    if (rejectedReason) {
      hintEl.textContent = rejectedReason;
      hintEl.classList.add('is-error');
      return;
    }

    const res = this.validateSalesDateRange(startId, endId, { showIncomplete });
    if (res.empty || (res.incomplete && !res.message)) {
      hintEl.textContent = defaultHint;
      hintEl.classList.remove('is-error');
      startEl.style.borderColor = '';
      endEl.style.borderColor = '';
      return;
    }

    if (!res.valid) {
      hintEl.textContent = res.message;
      hintEl.classList.add('is-error');
      startEl.style.borderColor = (res.field === 'start' || res.field === 'both') ? '#dc2626' : '';
      endEl.style.borderColor = (res.field === 'end' || res.field === 'both') ? '#dc2626' : '';
      return;
    }

    hintEl.textContent = defaultHint;
    hintEl.classList.remove('is-error');
    startEl.style.borderColor = '';
    endEl.style.borderColor = '';
  }

  validateSalesSingleDate(value, label = 'Tanggal', options = {}) {
    const { showIncomplete = true } = options;
    const raw = String(value || '').trim();
    const minStart = this.getSalesMinStartDate();

    if (!raw) {
      return {
        valid: false,
        empty: true,
        minStart,
        message: `${label} wajib diisi.`,
      };
    }
    if (raw.length < 10 && !showIncomplete) {
      return { valid: false, incomplete: true, minStart, message: '' };
    }
    const parsed = this.parseCalendarDate(raw);
    if (!parsed) {
      return {
        valid: false,
        minStart,
        message: `${label} tidak valid sesuai kalender (gunakan format dd/mm/yyyy).`,
      };
    }
    if (parsed.utcMs < minStart.utcMs) {
      return {
        valid: false,
        minStart,
        message: `${label} minimal ${minStart.formatted} (>1 hari kerja dari hari pengisian; H-2 wajib sebelum 12.00 WITA, Sabtu & Minggu tidak dihitung).`,
      };
    }
    return { valid: true, parsed, minStart };
  }

  updateSalesSingleDateFeedback(input, options = {}) {
    if (!input) return;
    const isWl = input.classList.contains('wl-date-input');
    const section = input.closest('.content-section');
    if (!section) return;
    const hintEl = section.querySelector(isWl ? '.wl-dateHint' : '.lc-dateHint');
    if (!hintEl) return;

    const inputs = isWl ? Array.from(section.querySelectorAll('.wl-date-input')) : [input];
    if (state.userRole !== 'sales') {
      hintEl.textContent = '';
      hintEl.classList.remove('is-error');
      inputs.forEach(el => { el.style.borderColor = ''; });
      return;
    }

    const { rejectedReason = '', showIncomplete = false } = options;
    const minStart = this.getSalesMinStartDate();
    const label = isWl ? 'Tanggal campaign' : 'Delivery Date';
    const defaultHint = `Minimal ${label.toLowerCase()}: ${minStart.formatted} (>1 hari kerja; H-2 wajib sebelum 12.00 WITA, Sabtu & Minggu tidak dihitung).`;

    if (rejectedReason) {
      hintEl.textContent = rejectedReason;
      hintEl.classList.add('is-error');
      return;
    }

    let firstError = '';
    inputs.forEach(el => {
      const raw = el.value.trim();
      if (!raw && !showIncomplete) {
        el.style.borderColor = '';
        return;
      }
      const res = this.validateSalesSingleDate(raw, label, { showIncomplete });
      if (!res.valid && res.message) {
        el.style.borderColor = '#dc2626';
        if (!firstError) firstError = res.message;
      } else {
        el.style.borderColor = '';
      }
    });

    if (firstError) {
      hintEl.textContent = firstError;
      hintEl.classList.add('is-error');
    } else {
      hintEl.textContent = defaultHint;
      hintEl.classList.remove('is-error');
    }
  }

  syncAllSalesDateHints() {
    Object.values(RANGE_DATE_CONFIGS).forEach(cfg => {
      actions.updateSalesDateRangeFeedback(cfg.startId, cfg.endId, cfg.hintId);
    });
    document.querySelectorAll('#lbaContentList .lc-deliveryDate').forEach(el => {
      actions.updateSalesSingleDateFeedback(el);
    });
    document.querySelectorAll('#wlContentList .wl-content-section').forEach(sec => {
      const firstDate = sec.querySelector('.wl-date-input');
      if (firstDate) actions.updateSalesSingleDateFeedback(firstDate);
    });
  }

  formatDateInput(input) {
    const digits = input.value.replace(/[^0-9]/g, '').slice(0, 8);
    let out = digits;
    if (digits.length > 4) {
      out = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
    } else if (digits.length > 2) {
      out = digits.slice(0, 2) + '/' + digits.slice(2);
    }
    input.value = out;
  }

  openDatePicker(fieldId) {
    const textInput = document.getElementById(fieldId);
    const nativeInput = document.getElementById(fieldId + '_native');
    if (!textInput || !nativeInput) return;

    const parts = (textInput.value || '').trim().split('/');
    if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
      const parsed = this.parseCalendarDate(textInput.value);
      nativeInput.value = parsed ? parsed.iso : '';
    } else {
      nativeInput.value = '';
    }

    if (state.userRole === 'sales') {
      const minStart = this.getSalesMinStartDate();
      const endRange = Object.values(RANGE_DATE_CONFIGS).find(cfg => cfg.endId === fieldId);
      if (endRange) {
        const startParsed = this.parseCalendarDate(document.getElementById(endRange.startId)?.value || '');
        nativeInput.min = (startParsed && startParsed.utcMs > minStart.utcMs) ? startParsed.iso : minStart.iso;
      } else {
        nativeInput.min = minStart.iso;
      }
    } else {
      nativeInput.min = '';
    }

    if (typeof nativeInput.showPicker === 'function') {
      try { nativeInput.showPicker(); return; } catch (e) { /* fall through */ }
    }
    // Fallback for browsers without showPicker() support
    nativeInput.focus();
    nativeInput.click();
  }

  onNativeDatePicked(fieldId) {
    const textInput = document.getElementById(fieldId);
    const nativeInput = document.getElementById(fieldId + '_native');
    if (!textInput || !nativeInput || !nativeInput.value) return;
    const [y, m, d] = nativeInput.value.split('-');
    textInput.value = `${d}/${m}/${y}`;

    const rangeCfg = Object.values(RANGE_DATE_CONFIGS).find(cfg => cfg.startId === fieldId || cfg.endId === fieldId);
    if (rangeCfg) {
      actions.updateSalesDateRangeFeedback(rangeCfg.startId, rangeCfg.endId, rangeCfg.hintId);
    } else if (textInput.classList.contains('lc-deliveryDate') || textInput.classList.contains('wl-date-input')) {
      actions.updateSalesSingleDateFeedback(textInput);
    }
  }
}
