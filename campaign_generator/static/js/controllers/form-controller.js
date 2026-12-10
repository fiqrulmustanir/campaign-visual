import { actions, state } from '../runtime.js';

export class FormController {
  selectCampaignType(type) {
    document.querySelectorAll('.type-btn').forEach(btn => btn.classList.remove('active'));
    const btn = document.getElementById('btn-' + type);
    if (btn) btn.classList.add('active');
    document.querySelectorAll('.workspace-nav .type-btn').forEach(item => {
      if (item === btn) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const descriptions = {
      'performax': 'Satu brief untuk beberapa channel. Lengkapi informasi, lalu buat preview campaign.',
      'kuponku-sms': 'Susun pesan SMS, penawaran, dan alur penukaran kupon.',
      'kuponku-meta': 'Siapkan materi iklan Meta dan alur pelanggan ke WhatsApp.',
      'sms-lba': 'Atur pesan, profil penerima, lokasi, dan jadwal pengiriman SMS.',
      'whatsapp-lba': 'Siapkan pesan WhatsApp, materi visual, dan jadwal pengiriman.',
      'medsos': 'Lengkapi materi konten, target audiens, dan tujuan campaign.',
      'history': 'Temukan campaign tersimpan untuk diperiksa, disalin, atau diperbarui.',
      'database': 'Hubungkan daftar brand dan penyimpanan campaign yang digunakan tim.',
    };
    const title = document.getElementById('workspace-title');
    if (title && btn) {
      title.textContent = btn.lastElementChild.textContent;
      document.getElementById('workspace-description').textContent = descriptions[type] || '';
      document.getElementById('workspace-section').textContent = ['history', 'database'].includes(type) ? 'Kelola' : 'Campaign';
    }

    document.getElementById('kuponku-sms-form').style.display = 'none';
    document.getElementById('kuponku-meta-form').style.display = 'none';
    document.getElementById('sms-lba-form').style.display = 'none';
    document.getElementById('medsos-form').style.display = 'none';
    document.getElementById('whatsapp-lba-form').style.display = 'none';
    document.getElementById('other-campaign-placeholder').style.display = 'none';
    document.getElementById('history-tab').style.display = 'none';
    document.getElementById('database-tab').style.display = 'none';
    document.getElementById('performax-panel').style.display = 'none';

    if (type === 'kuponku-sms') {
      document.getElementById('kuponku-sms-form').style.display = 'block';
    } else if (type === 'kuponku-meta') {
      document.getElementById('kuponku-meta-form').style.display = 'block';
    } else if (type === 'sms-lba') {
      document.getElementById('sms-lba-form').style.display = 'block';
      if (!document.getElementById('lbaContentList').children.length) actions.addLbaContentSection();
    } else if (type === 'medsos') {
      document.getElementById('medsos-form').style.display = 'block';
      if (!document.getElementById('medsosContentList').children.length) actions.addMedsosContentSection();
    } else if (type === 'whatsapp-lba') {
      document.getElementById('whatsapp-lba-form').style.display = 'block';
      if (!window.wlType) actions.selectWlType('LBA');
      if (!window.wlFormat) actions.selectWlFormat('Reguler');
      if (!document.getElementById('wlContentList').children.length) actions.addWlContentSection();
    } else if (type === 'performax') {
      document.getElementById('performax-panel').style.display = 'block';
      actions.updatePerformaxSelection();
    } else if (type === 'history') {
      document.getElementById('history-tab').style.display = 'block';
      actions.loadHistoryTab();
    } else if (type === 'database') {
      document.getElementById('database-tab').style.display = 'block';
    } else {
      document.getElementById('other-campaign-placeholder').style.display = 'block';
    }

    // Selecting a campaign type is treated as "starting fresh" — clear any active
    // editing session. loadCampaignIntoForm() re-establishes it right afterward
    // when the switch happens as part of loading a saved campaign.
    window.editingHistoryId = { sms: null, meta: null, lba: null, medsos: null, wl: null, performax: null };
    actions.updateEditingRibbon('sms');
    actions.updateEditingRibbon('meta');
    actions.updateEditingRibbon('lba');
    actions.updateEditingRibbon('medsos');
    actions.updateEditingRibbon('wl');
    actions.updateEditingRibbon('performax');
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
    const textarea = field.querySelector('.cc-syaratKetentuan, .cc-outlet, .wl-location, .lc-location, .lc-longLat, #performaxTerms');
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;

    if (textarea.id === 'performaxTerms' && !value.trim()) {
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
    return actions.handlePerformaxTermsKeydown(textarea, event);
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
      nativeInput.value = `${parts[2]}-${parts[1]}-${parts[0]}`;
    } else {
      nativeInput.value = '';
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
  }
}
