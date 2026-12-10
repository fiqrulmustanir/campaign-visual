import { actions } from '../runtime.js';

export class MockupRenderer {
  igIconMenuDotsH(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="14" height="14" fill="${color}"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>`;
  }

  igIconHeart(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5S3 14.8 3 8.9C3 5.9 5.3 4 7.8 4c1.7 0 3.3.9 4.2 2.4C13 4.9 14.6 4 16.3 4 18.8 4 21 5.9 21 8.9c0 5.9-9 11.6-9 11.6z"/></svg>`;
  }

  igIconComment(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8 8 0 01-8.4 8.5 8.6 8.6 0 01-3.6-.7L3 21l1.8-5.2A8 8 0 1121 11.5z"/></svg>`;
  }

  igIconShare(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L3 10.5l7 2.7 2.7 7z"/></svg>`;
  }

  igIconBookmark(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12a1 1 0 011 1V21l-7-4-7 4V4.5a1 1 0 011-1z"/></svg>`;
  }

  igIconHome(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5L12 4l8 7.5"/><path d="M6 10v9.5a1 1 0 001 1h10a1 1 0 001-1V10"/></svg>`;
  }

  igIconSearch(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><line x1="20" y1="20" x2="15.3" y2="15.3"/></svg>`;
  }

  igIconAddSquare(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
  }

  igIconReels(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 8.5l6 3.5-6 3.5z" fill="${color}" stroke="none"/></svg>`;
  }

  buildWaMeLink(number, pretext) {
    const digits = String(number || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    const withCountryCode = digits.startsWith('0') ? '62' + digits.slice(1) : digits;
    const text = pretext ? '?text=' + encodeURIComponent(pretext) : '';
    return `https://wa.me/${withCountryCode}${text}`;
  }

  buildInstagramProfileLink(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    const username = raw.replace(/^@/, '').replace(/^instagram\.com\//i, '').replace(/\/$/, '');
    return username ? `https://instagram.com/${encodeURIComponent(username)}` : '';
  }

  waIconBack(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>`;
  }

  waIconMenuDots(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="14" height="14" fill="${color}"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>`;
  }

  waIconSmiley(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="8.6" cy="10" r="1" fill="${color}" stroke="none"/><circle cx="15.4" cy="10" r="1" fill="${color}" stroke="none"/><path d="M8 14.5c1.1 1.3 2.5 2 4 2s2.9-.7 4-2"/></svg>`;
  }

  waIconPaperclip(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-9.19 9.19a4.5 4.5 0 01-6.36-6.36l9.19-9.19a3 3 0 014.24 4.24l-9.2 9.19a1.5 1.5 0 01-2.12-2.12l8.49-8.49"/></svg>`;
  }

  waIconCamera(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8a2 2 0 012-2h1.2l.9-1.5A1.5 1.5 0 019.4 4h5.2a1.5 1.5 0 011.3.8L16.8 6H18a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2V8z"/><circle cx="12" cy="13" r="3.3"/></svg>`;
  }

  waIconMic(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0014 0"></path><line x1="12" y1="18" x2="12" y2="21"></line><line x1="9" y1="21" x2="15" y2="21"></line></svg>`;
  }

  waIconLink(color) {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15l6-6"></path><path d="M11 5.5l1-1a4 4 0 015.6 5.6l-1.6 1.6"></path><path d="M13 18.5l-1 1a4 4 0 01-5.6-5.6l1.6-1.6"></path></svg>`;
  }

  waFormat(btnOrTa, marker) {
    const ta = (btnOrTa.tagName === 'TEXTAREA') ? btnOrTa : btnOrTa.closest('.field').querySelector('textarea');
    if (!ta) return;
    const v = ta.value;
    let a = ta.selectionStart, b = ta.selectionEnd;
    const m = marker, ml = m.length;
    let out, newA, newB;
    if (a === b) {
      out = v.slice(0, a) + m + m + v.slice(b);
      newA = newB = a + ml;
    } else {
      // ignore trailing newline/space in the selection
      while (b > a && /[\s]/.test(v[b - 1])) b--;
      const sel = v.slice(a, b);
      const wrappedOutside = v.slice(a - ml, a) === m && v.slice(b, b + ml) === m;
      const wrappedInside = sel.length > 2 * ml && sel.startsWith(m) && sel.endsWith(m) && sel.indexOf('\n') === -1;
      if (wrappedOutside) {
        out = v.slice(0, a - ml) + sel + v.slice(b + ml);
        newA = a - ml; newB = b - ml;
      } else if (wrappedInside) {
        const inner = sel.slice(ml, -ml);
        out = v.slice(0, a) + inner + v.slice(b);
        newA = a; newB = a + inner.length;
      } else {
        const wrapped = sel.split('\n').map(line => {
          if (line.trim() === '') return line;
          const lead = line.match(/^\s*/)[0], trail = line.match(/\s*$/)[0];
          return lead + m + line.trim() + m + trail;
        }).join('\n');
        out = v.slice(0, a) + wrapped + v.slice(b);
        newA = a; newB = a + wrapped.length;
      }
    }
    ta.value = out;
    ta.focus();
    ta.setSelectionRange(newA, newB);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  renderWaWordingHtml(text) {
    const escaped = actions.escapeHtml(text || '');
    return escaped
      .replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
      .replace(/(^|[^A-Za-z0-9])_([^_\n]+)_(?![A-Za-z0-9])/g, '$1<em>$2</em>');
  }

  truncateWaWording(text, maxLen) {
    let cut = text.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > maxLen * 0.6) cut = cut.slice(0, lastSpace);
    const asteriskCount = (cut.match(/\*/g) || []).length;
    if (asteriskCount % 2 === 1) cut = cut.slice(0, cut.lastIndexOf('*'));
    const underscoreCount = (cut.match(/(^|[^A-Za-z0-9])_(?=[^_\s])/g) || []).length
      - (cut.match(/[^\s_]_(?![A-Za-z0-9])/g) || []).length;
    if (underscoreCount > 0) cut = cut.slice(0, cut.lastIndexOf('_'));
    return cut.replace(/\s+$/, '');
  }

  waWordingBlock(text) {
    const full = text || '';
    const maxLen = 140;
    if (full.length <= maxLen) return actions.renderWaWordingHtml(full);
    const truncated = actions.truncateWaWording(full, maxLen);
    return actions.renderWaWordingHtml(truncated) + '… <span class="wa-readmore">Read more</span>';
  }

  waIconVerifiedBadge() {
    return `<svg class="wa-icon" viewBox="0 0 24 24" width="9" height="9" style="margin-left:2px; vertical-align:middle; flex-shrink:0;"><circle cx="12" cy="12" r="11" fill="#34b7f1"/><path d="M7 12.5l3 3 7-7.5" stroke="#ffffff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  waIconTelkomselAvatar() {
    return `<svg viewBox="0 0 546.38213 749.99997" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs>
        <linearGradient id="tselFlameStops">
          <stop offset="0" style="stop-color:#ffcc00;stop-opacity:1"/>
          <stop offset="0.60435557" style="stop-color:#ff0015;stop-opacity:1"/>
          <stop offset="1" style="stop-color:#c6000f;stop-opacity:1"/>
        </linearGradient>
        <radialGradient id="tselFlameGrad" xlink:href="#tselFlameStops" href="#tselFlameStops" cx="118.5562" cy="320.02252" fx="118.5562" fy="320.02252" r="83.7994" gradientTransform="matrix(5.1899738,-2.7817921,2.3691345,4.4200801,-1293.2326,-514.82443)" gradientUnits="userSpaceOnUse"/>
      </defs>
      <path fill="url(#tselFlameGrad)" d="M 239.18524,8.122638e-4 C 237.00921,0.03699893 234.21299,1.0099311 234.18531,4.7381027 c -0.0261,3.7281715 3.83341,11.6683073 3.61981,29.8897263 -0.22201,18.932079 -4.55988,31.807717 -30.99303,64.197093 L 102.03332,227.21363 C 41.402212,301.5068 0.19031833,335.38515 6.4806583e-4,416.42779 -0.1890222,497.47042 41.434291,537.07248 102.07697,585.88555 c 60.64265,48.81307 139.20175,112.18605 200.31649,161.82617 1.38715,1.12671 3.11518,2.3237 5.29123,2.28745 2.17603,-0.0362 4.973,-1.00912 4.99993,-4.73729 0.0261,-3.7282 -4.1438,-7.38948 -3.9302,-25.6109 0.22201,-18.93208 2.06124,-30.31757 28.65762,-62.57306 L 447.42999,523.65075 C 508.43548,449.66474 546.19206,416.58 546.38147,336.50664 546.57088,256.43329 504.5964,212.70914 450.86143,171.03009 380.17574,116.20339 298.01497,47.074182 244.47648,2.2882657 243.10578,1.1416375 241.36129,-0.035407 239.18524,8.122638e-4 Z"/>
      <path fill="#ffffff" d="m 148.446,274.50713 v 32.98937 h 93.19812 v 215.18002 c 0,30.21052 21.52656,43.99121 42.6123,43.99121 21.08574,-3e-5 34.46011,-7.02226 34.46011,-7.02226 0,0 -12.85901,-10.41042 -12.91457,-56.67914 -0.0541,-44.8745 -0.005,-186.37462 0,-206.33283 0.005,-19.95819 -23.26089,-55.89411 -61.54365,-55.89401 l -59.1671,1.8e-4 c -19.39177,8e-5 -36.64521,15.79437 -36.64521,33.76746 z m 136.87333,-33.76764 c -1.22227,0 -2.20563,0.98337 -2.20563,2.20562 0,1.22228 1.2261,2.12897 2.20563,2.85999 4.05896,3.02919 16.70962,11.99788 22.75067,24.26826 6.04104,12.27036 6.18525,23.40585 10.11027,29.83819 3.92504,6.4323 10.33071,7.58495 17.10558,7.58495 h 48.70888 c 10.76298,0 14.99251,-7.2338 14.99251,-15.81376 v -50.94325 z"/>
    </svg>`;
  }

  linkifyText(text) {
    if (!text) return '';
    const escaped = actions.escapeHtml(text);
    const urlPattern = /((https?:\/\/[^\s<]+)|(www\.[^\s<]+)|(\b[a-zA-Z0-9-]+\.(?:ly|id|com|co|net|org|info)\/[^\s<]*))/g;
    return escaped.replace(urlPattern, (match) => {
      const href = match.startsWith('http') ? match : 'https://' + match;
      return `<a href="${actions.escapeAttr(href)}" target="_blank" class="sms-inline-link">${match}</a>`;
    });
  }
}
