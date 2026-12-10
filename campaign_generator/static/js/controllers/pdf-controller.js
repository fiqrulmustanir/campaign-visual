import { actions, state, assets } from '../runtime.js';

export class PdfController {
  previewPerformaxPDF() {
    actions.previewPDF('performax');
  }

  autoGenerateAndSavePDF(kind, previewElementId, campaignData) {
    window.pdfBlobUrl[kind] = null; // reset while (re)generating
    actions.setSendEmailButtonEnabled(kind, false); // block Send Email until this finishes
    const p = actions.exportPreviewToPDF(previewElementId, campaignData, 0, 'auto').then(res => {
      if (res && res.blobUrl) window.pdfBlobUrl[kind] = res.blobUrl; // Preview PDF is usable now
      // Keep this promise (and the disabled Send Email button) alive until the Drive upload settles.
      return (res && res.uploadPromise) ? res.uploadPromise.then(() => res, () => res) : res;
    }).catch(err => {
      console.warn('Auto PDF generation failed:', err);
    }).finally(() => {
      window.pdfAutoSavePromise[kind] = null;
      actions.setSendEmailButtonEnabled(kind, true);
    });
    window.pdfAutoSavePromise[kind] = p;
    return p;
  }

  previewPDF(kind) {
    const campaignData = actions.getCampaignDataByKind(kind);
    if (!campaignData) { alert('Generate the campaign first.'); return; }

    const cachedBlob = window.pdfBlobUrl[kind];
    if (cachedBlob) {
      window.open(cachedBlob, '_blank');
      return;
    }

    const previewElementId = actions.getPreviewElementId(kind);
    actions.exportPreviewToPDF(previewElementId, campaignData, 0, 'auto').then(res => {
      if (res && res.blobUrl) {
        window.pdfBlobUrl[kind] = res.blobUrl;
        window.open(res.blobUrl, '_blank');
      } else {
        alert('Could not generate PDF preview. Please try again.');
      }
    }).catch(() => alert('Could not generate PDF preview. Please try again.'));
  }

  isImageUrl(url) {
    if (!url) return false;
    return /\.(jpg|jpeg|png|gif|webp|svg)(\?.*)?$/i.test(url) || url.includes('googleusercontent.com') || url.includes('drive.google.com');
  }

  toDirectImageUrl(url) {
    if (!url) return url;

    // Google Drive: /file/d/XXXX/view  OR  open?id=XXXX  OR  uc?id=XXXX
    let driveId = null;
    let m = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m) driveId = m[1];
    if (!driveId) {
      m = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      if (m && url.includes('google.com')) driveId = m[1];
    }
    if (driveId) {
      // The thumbnail endpoint still allows <img> embedding (uc?export=view is now blocked)
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
    }
    return url;
  }

  async fetchImageAsDataURL(url) {
    if (!url) return null;
    const direct = actions.toDirectImageUrl(url);
    // images.weserv.nl is a free image proxy that returns CORS-enabled images.
    // It expects the URL without protocol.
    const proxied = 'https://images.weserv.nl/?url=' + encodeURIComponent(direct.replace(/^https?:\/\//, ''));

    const tryFetch = async (fetchUrl) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000); // don't let one slow image stall the PDF
      try {
        const resp = await fetch(fetchUrl, { mode: 'cors', signal: ctrl.signal });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const blob = await resp.blob();
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } finally { clearTimeout(timer); }
    };

    try {
      return await tryFetch(proxied);
    } catch (e1) {
      try {
        return await tryFetch(direct); // fallback: direct (works for already-CORS-enabled images)
      } catch (e2) {
        console.warn('Image fetch failed:', url, e2);
        return null;
      }
    }
  }

  async inlineImagesAsDataURLs(container, cache) {
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (src.startsWith('data:')) return; // already inlined (e.g. Kuponku logo)
      const dataUrl = (cache && cache[src]) || await actions.fetchImageAsDataURL(src);
      if (dataUrl) {
        img.setAttribute('src', dataUrl);
      } else {
        // Replace broken image with a small placeholder so layout stays intact
        const ph = document.createElement('div');
        ph.style.cssText = 'padding:8px; font-size:10px; color:#9ca3af; background:#f3f4f6; border-radius:4px; text-align:center;';
        ph.textContent = 'Image not available';
        if (img.parentNode) img.parentNode.replaceChild(ph, img);
      }
    }));
  }

  getJsPDFCtor() {
    if (window.jspdf && window.jspdf.jsPDF) return window.jspdf.jsPDF;
    if (window.jsPDF) return window.jsPDF;
    return null;
  }

  exportPreviewToPDF(previewElementId, campaignData, _retry, mode) {
    mode = mode || 'download'; // 'download' legacy, 'email' = upload+compose, 'auto' = silent generate+save (used right after Generate)
    return new Promise((resolve, reject) => {
      const JsPDF = actions.getJsPDFCtor();
      const ready = JsPDF && typeof html2canvas !== 'undefined';

      if (!ready) {
        const attempt = _retry || 0;
        if (attempt < 20) {
          setTimeout(() => {
            actions.exportPreviewToPDF(previewElementId, campaignData, attempt + 1, mode).then(resolve).catch(reject);
          }, 500);
          return;
        }
        if (mode !== 'auto') alert('PDF libraries failed to load. Please check your internet connection and refresh the page.');
        reject(new Error('PDF libraries failed to load'));
        return;
      }
      if (!campaignData) {
        if (mode !== 'auto') alert('Generate the campaign first before exporting to PDF.');
        reject(new Error('No campaign data'));
        return;
      }

      if (mode === 'email' && !state.historyBackendUrl) {
        alert('To send the PDF by email, first connect Campaign History (paste the Apps Script Web App URL). This uploads the PDF to Drive so it can be shared via link.');
        reject(new Error('History not connected'));
        return;
      }

      let overlay = null;
      if (mode === 'auto') {
        actions.showToast('Menyimpan PDF…');
      } else {
        overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:99999; display:flex; align-items:center; justify-content:center;';
        overlay.innerHTML = `<div style="background:#fff; padding:18px 26px; border-radius:10px; font-family:'Outfit',sans-serif; font-size:14px; color:#1a1a1a;">${mode === 'email' ? 'Preparing email, please wait...' : 'Generating PDF, please wait...'}</div>`;
        document.body.appendChild(overlay);
      }

      // Collect all image URLs to embed as pictures in the text body
      const imageUrls = [];
      if (campaignData.brand_logo_url) imageUrls.push(campaignData.brand_logo_url);
      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach(c => {
          if (c.url_key_visual) imageUrls.push(c.url_key_visual);
          // WhatsApp LBA/TGT: every Campaign Content section has its own Key Visual / Card images.
          // The top-level key_visual/cards below only mirror section 1, so sections 2+ must be collected here.
          if (c.key_visual) imageUrls.push(c.key_visual);
          if (Array.isArray(c.cards)) c.cards.forEach(cd => { if (cd && cd.image) imageUrls.push(cd.image); });
        });
      }
      if (campaignData.meta_ads && campaignData.meta_ads.key_visual) imageUrls.push(campaignData.meta_ads.key_visual);
      if (campaignData.whatsapp && campaignData.whatsapp.campaign_image) imageUrls.push(campaignData.whatsapp.campaign_image);
      if (campaignData.flow && campaignData.flow.campaign_image) imageUrls.push(campaignData.flow.campaign_image);
      if (campaignData.key_visual) imageUrls.push(campaignData.key_visual); // WhatsApp LBA/TGT Reguler
      if (campaignData.customer_journey && campaignData.customer_journey.mockup_url) imageUrls.push(campaignData.customer_journey.mockup_url); // Performax skema Click (hanya untuk gambar mockup)
      if (campaignData.customer_journey && campaignData.customer_journey.key_visual) imageUrls.push(campaignData.customer_journey.key_visual);
      if (Array.isArray(campaignData.cards)) {
        campaignData.cards.forEach(c => { if (c.image) imageUrls.push(c.image); }); // WhatsApp LBA/TGT Carrousel
      }

      const imageMap = {};
      Promise.all(Array.from(new Set(imageUrls)).map(async (u) => {
        const data = await actions.fetchImageAsDataURL(u);
        if (data) {
          imageMap[u] = data;
          // Also cache under the converted (direct) URL — the mockup's <img src> uses
          // this converted form, so caching both keys lets the mockup step reuse this
          // fetch instead of downloading the same image again.
          imageMap[actions.toDirectImageUrl(u)] = data;
        }
      })).then(() => {
        actions.buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject);
      }).catch(err => {
        console.error(err);
        actions.buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject);
      });
    });
  }

  buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject) {
    const brandName = campaignData.brand_name || 'Campaign';
    const campaignType = campaignData.campaign_type || '';
    const campaignPeriod = (campaignData.campaign_period && campaignData.campaign_period.trim() !== '-') ? campaignData.campaign_period : '';
    const now = new Date();
    const dateStr = ('0' + now.getDate()).slice(-2) + '/' + ('0' + (now.getMonth() + 1)).slice(-2) + '/' + now.getFullYear();

    const fileSafe = brandName.replace(/[^a-zA-Z0-9-_ ]/g, '').trim();
    const typeSafe = campaignType.replace(/[^a-zA-Z0-9-_ ]/g, '').trim();
    const periodSafe = campaignPeriod ? ('_' + campaignPeriod.replace(/\//g, '-')) : '';
    const pdfFilename = `CV ${fileSafe}_${typeSafe}${periodSafe}.pdf`;

    const pdf = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    // Register Outfit (broader Unicode coverage than the built-in Helvetica) so
    // common symbols/emoji-like characters have a better chance of rendering instead
    // of showing up blank. Full-color emoji still won't render — PDF text fonts can't
    // display color bitmap glyphs — but many monochrome symbols will.
    try {
      pdf.addFileToVFS('Outfit.ttf', assets.OUTFIT_REGULAR);
      pdf.addFont('Outfit.ttf', 'Outfit', 'normal');
      pdf.addFileToVFS('Outfit-Bold.ttf', assets.OUTFIT_BOLD);
      pdf.addFont('Outfit-Bold.ttf', 'Outfit', 'bold');
    } catch (e) { console.warn('Could not register Outfit font, falling back to Helvetica:', e); }
    // Register a monochrome emoji font (outline/black-and-white glyphs, Noto Emoji)
    // covering ~850 common emoji/symbols. Text containing these characters is drawn
    // with drawMixedText()/drawTokenRun(), which switch to this font only for those
    // glyphs (see EMOJI_FONT_CHARS below for the exact supported set).
    try {
      pdf.addFileToVFS('NotoEmojiMono.ttf', assets.NOTO_EMOJI_MONO);
      pdf.addFont('NotoEmojiMono.ttf', 'NotoEmojiMono', 'normal');
    } catch (e) { console.warn('Could not register NotoEmojiMono font:', e); }
    const PW = 210, PH = 297, M = 18;
    const TOP = 30;      // safe top (below header)
    const BOTTOM = 18;   // safe bottom (above footer)
    const CW = PW - M * 2;
    let y = TOP;
    let pageNum = 1;
    let kvZebra = false;
    const TOTAL_PAGES_PLACEHOLDER = '###TOTAL_PAGES###';

    // ===== Design tokens (kept minimal/neutral, just applied consistently) =====
    const ACCENT = [37, 99, 235];        // brand blue, used sparingly for hierarchy cues
    const TEXT_DARK = [26, 26, 26];
    const TEXT_GRAY = [107, 114, 128];
    const TEXT_LIGHT_GRAY = [150, 150, 150];
    const LINE_COLOR = [230, 233, 238];
    const ZEBRA_BG = [249, 250, 252];    // near-white, just enough to guide the eye across rows
    const SP = { xs: 3, sm: 6, md: 9, lg: 14, label: 3, card: 4 }; // consistent spacing rhythm
    // SP.label is the gap directly under a small caption-style label (e.g. "Caption:",
    // "Pretext:") before its content starts — kept tighter than SP.sm on purpose, since
    // that one is shared with unrelated things like section-title underlines and
    // between-block spacing that still need the roomier value.
    const CARD_PAD = 3;                  // gap between a card's border and its content
    const CARD_RADIUS = 2.5;
    const CARD_BORDER = [225, 229, 236];

    // Used by the repeatable Campaign Content sections to mark where each one starts.
    // Dark navy, matching the form's field labels.
    const SECTION_ACCENT = [52, 65, 80];

    // Characters covered by the embedded NotoEmojiMono font, split by Unicode plane
    // because that distinction decides how they must be drawn.
    //
    // BMP emoji (U+0000–U+FFFF) can be handed to jsPDF as-is. Emoji above U+FFFF
    // (most of them: 🔥 🎉 🎁 📍 …) are stored in JS as surrogate pairs, and jsPDF's
    // text encoder only ever looks up single 16-bit code units — so those characters
    // resolve to no glyph and get silently dropped from the PDF. To work around that,
    // the embedded font carries a second cmap entry for every one of these emoji at a
    // Private Use Area code point (U+E000 onwards, assigned in the order below), which
    // IS addressable by jsPDF. EMOJI_PUA_MAP translates each astral emoji to its PUA
    // stand-in right before the text is drawn; the glyph is identical either way.
    //
    // Both lists are derived from the embedded font's own cmap, minus everything below
    // U+2000 — the font also maps space, '#', '*' and the digits (leftovers from keycap
    // sequences like 1️⃣), and routing those to the emoji font would render ordinary
    // text and numbers in it.
    const EMOJI_FONT_BMP_STR = '‍‼⁉⃣™ℹ↔↕↖↗↘↙↩↪⌚⌛⌨⏏⏩⏪⏫⏬⏭⏮⏯⏰⏱⏲⏳⏸⏹⏺Ⓜ▪▫▶◀◻◼◽◾☀☁☂☃☄☎☑☔☘☢☣☦☪☮☯☸♀♂♈♉♊♋♌♍♎♏♐♑♒♓♟♠♣♥♦♨♻♾♿⚒⚔⚕⚖⚗⚙⚛⚜⚠⚡⚧⚪⚫⚰⚱⚽⚾⛄⛅⛈⛎⛏⛑⛓⛔⛰⛳⛸✂✅✉✏✒✔✖✝✡✨✳✴❄❇❌❎❓❔❕❗❤➕➖➗➡➰➿⤴⤵⬅⬆⬇⬛⬜⭐⭕〰〽㊗㊙️';
    const EMOJI_FONT_ASTRAL_STR = '🀄🃏🅰🅱🅾🅿🆎🆑🆒🆓🆔🆕🆖🆗🆘🆙🆚🈁🈂🈚🈯🈲🈳🈴🈵🈶🈷🈸🈹🈺🉐🉑🌀🌂🌄🌅🌈🌊🌋🌌🌍🌎🌏🌐🌑🌒🌓🌔🌕🌖🌗🌘🌙🌚🌛🌜🌝🌞🌟🌠🌡🌤🌥🌦🌧🌨🌩🌪🌫🌬🌱🌲🌳🌴🌵🌷🌸🌹🌺🌻🌼🌾🌿🍀🍁🍂🍃🍄🍽🎀🎁🎂🎃🎄🎆🎇🎈🎉🎊🎋🎍🎎🎏🎐🎑🎒🎓🎖🎗🎙🎚🎛🎞🎟🎣🎤🎥🎦🎧🎨🎩🎫🎬🎭🎮🎯🎰🎱🎲🎳🎴🎵🎶🎷🎸🎹🎺🎻🎼🎽🎾🎿🏀🏅🏆🏈🏉🏏🏐🏑🏒🏓🏔🏖🏜🏝🏞🏠🏧🏮🏵🏷🏸🏹🏺🐀🐁🐂🐃🐄🐅🐆🐇🐈🐉🐊🐋🐌🐍🐎🐏🐐🐑🐒🐓🐔🐕🐖🐗🐘🐙🐚🐛🐜🐝🐞🐟🐠🐡🐢🐣🐤🐥🐦🐧🐨🐩🐪🐫🐬🐭🐮🐯🐰🐱🐲🐳🐴🐵🐶🐷🐸🐹🐺🐻🐼🐽🐾🐿👁👆👇👈👉👍👎👑👒👓👔👕👖👗👘👙👚👛👜👝👞👟👠👡👢👾💄💉💊💌💍💎💐💙💚💛💜💟💠💡💣💥💧💪💬💭💮💯💰💱💲💳💴💵💶💷💸💹💻💼💽💾💿📀📁📂📃📄📅📆📇📈📉📊📋📌📍📎📏📐📑📒📓📔📕📖📗📘📙📚📛📜📝📞📟📠📡📢📣📤📥📦📧📨📩📪📫📬📭📮📯📰📱📲📳📴📵📶📷📸📹📺📻📼📽📿🔀🔁🔂🔃🔄🔅🔆🔇🔈🔉🔊🔋🔌🔍🔎🔏🔐🔑🔒🔓🔔🔕🔖🔗🔘🔙🔚🔛🔜🔝🔞🔟🔠🔡🔢🔣🔤🔥🔦🔧🔨🔩🔫🔬🔭🔮🔯🔰🔱🔲🔳🔴🔵🔶🔷🔸🔹🔺🔻🔼🔽🕉🕊🕎🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛🕜🕝🕞🕟🕠🕡🕢🕣🕤🕥🕦🕧🕯🕰🕳🕶🕷🕸🕹🖇🖊🖋🖌🖍🖤🖥🖨🖱🖲🖼🗂🗃🗄🗑🗒🗓🗜🗝🗞🗡🗨🗯🗳😊😍🙈🙉🙊🙏🚀🚪🚫🚬🚭🚮🚯🚰🚱🚳🚷🚸🚹🚺🚻🚼🚽🚾🚿🛁🛂🛃🛄🛅🛋🛍🛎🛏🛐🛑🛒🛗🛜🛠🛡🛰🛷🛹🛼🟠🟡🟢🟣🟤🟥🟦🟧🟨🟩🟪🟫🟰🤍🤎🤝🤩🤿🥀🥁🥅🥇🥈🥉🥊🥋🥌🥍🥎🥏🥳🥻🥼🥽🥾🥿🦀🦁🦂🦃🦄🦅🦆🦇🦈🦉🦊🦋🦌🦍🦎🦏🦐🦑🦒🦓🦔🦕🦖🦗🦘🦙🦚🦛🦜🦝🦞🦟🦠🦡🦢🦣🦤🦥🦦🦧🦨🦩🦪🦫🦬🦭🦮🦯🦺🧑🧒🧡🧢🧣🧤🧥🧦🧧🧨🧩🧪🧫🧬🧮🧯🧰🧱🧲🧳🧴🧵🧶🧷🧸🧹🧺🧻🧼🧽🧾🧿🩰🩱🩲🩳🩴🩵🩶🩷🩹🩺🩻🪀🪁🪃🪄🪅🪆🪇🪈🪐🪑🪒🪓🪔🪕🪖🪗🪘🪙🪚🪛🪜🪝🪞🪟🪠🪡🪢🪣🪤🪥🪦🪧🪨🪩🪪🪫🪬🪭🪮🪯🪰🪱🪲🪳🪴🪵🪶🪷🪸🪹🪺🪻🪼🪽🪿🫎🫏🫧';
    const EMOJI_PUA_START = 0xe000;

    const EMOJI_FONT_CHARS = new Set([
      ...Array.from(EMOJI_FONT_BMP_STR),
      ...Array.from(EMOJI_FONT_ASTRAL_STR)
    ]);
    const EMOJI_PUA_MAP = new Map(
      Array.from(EMOJI_FONT_ASTRAL_STR).map((ch, i) => [ch, String.fromCharCode(EMOJI_PUA_START + i)])
    );

    // Returns the code point jsPDF should actually draw for an emoji character.
    function toEmojiFontChar(ch) {
      return EMOJI_PUA_MAP.get(ch) || ch;
    }

    // Splits a line of text into alternating normal/emoji segments so each can be
    // drawn with the right font.
    function splitTextForEmojiFont(text) {
      const segments = [];
      let current = '';
      let currentIsEmoji = false;
      const chars = Array.from(String(text)); // iterate by code point (handles surrogate pairs)
      for (const ch of chars) {
        const isEmoji = EMOJI_FONT_CHARS.has(ch);
        // Emoji get swapped for their PUA stand-in here, since that's the form jsPDF
        // can actually resolve to a glyph (see EMOJI_PUA_MAP above).
        const out = isEmoji ? toEmojiFontChar(ch) : ch;
        if (current === '') { current = out; currentIsEmoji = isEmoji; }
        else if (isEmoji === currentIsEmoji) { current += out; }
        else { segments.push({ text: current, emoji: currentIsEmoji }); current = out; currentIsEmoji = isEmoji; }
      }
      if (current) segments.push({ text: current, emoji: currentIsEmoji });
      return segments;
    }

    // Draws a line of text at (x, y), automatically switching to the monochrome
    // emoji font for any of the covered emoji characters, then restores baseFont/style.
    function drawMixedText(text, x, y, baseFont, baseStyle, fontSize) {
      const str = String(text);
      if (!/[\u{2000}-\u{1FAFF}]/u.test(str)) {
        // Fast path: no relevant emoji present, draw normally (avoids per-char overhead)
        pdf.setFont(baseFont, baseStyle); pdf.setFontSize(fontSize);
        pdf.text(str, x, y);
        return;
      }
      const segments = splitTextForEmojiFont(str);
      let curX = x;
      segments.forEach(seg => {
        pdf.setFont(seg.emoji ? 'NotoEmojiMono' : baseFont, seg.emoji ? 'normal' : baseStyle);
        pdf.setFontSize(fontSize);
        pdf.text(seg.text, curX, y);
        curX += pdf.getTextWidth(seg.text);
      });
      pdf.setFont(baseFont, baseStyle); // restore for whatever draws next
    }

    function drawHeader() {
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(20); pdf.setTextColor(37, 99, 235);
      pdf.text('Campaign Visual', M, 16);
      try {
        const props = pdf.getImageProperties(assets.KUPONKU_LOGO);
        const ratio = props.height / props.width;
        let lw = 32, lh = lw * ratio;
        pdf.addImage(assets.KUPONKU_LOGO, 'PNG', PW - M - lw, 7, lw, lh);
      } catch (e) { /* ignore */ }
      pdf.setDrawColor(37, 99, 235); pdf.setLineWidth(0.6);
      pdf.line(M, 21, PW - M, 21);
    }

    function drawFooter() {
      const footerPageW = pdf.internal.pageSize.getWidth();
      const footerPageH = pdf.internal.pageSize.getHeight();
      pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]); pdf.setLineWidth(0.3);
      pdf.line(M, footerPageH - 12, footerPageW - M, footerPageH - 12);
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(8); pdf.setTextColor(TEXT_LIGHT_GRAY[0], TEXT_LIGHT_GRAY[1], TEXT_LIGHT_GRAY[2]);
      pdf.text('Generated ' + dateStr, M, footerPageH - 7);
      pdf.text('Halaman ' + pageNum + ' dari ' + TOTAL_PAGES_PLACEHOLDER, footerPageW / 2, footerPageH - 7, { align: 'center' });
      pdf.text('Powered by Kuponku.id', footerPageW - M, footerPageH - 7, { align: 'right' });
    }

    function ensureSpace(h) {
      if (y + h > PH - BOTTOM) {
        // A card in progress has to be closed off at the bottom of this page and
        // reopened on the next one, otherwise its border would be drawn as a single
        // box spanning a page break.
        closeCardSegment(PH - BOTTOM + CARD_PAD);
        drawFooter();
        pdf.addPage();
        pageNum++;
        drawHeader();
        y = TOP;
        if (openCard) openCard.top = TOP - CARD_PAD;
      }
    }

    // Cards wrap a whole Campaign Content section in a bordered box. The border can
    // only be drawn once the section's height is known, so the box is stroked at
    // endCard() — after the content, which is fine because it's an outline with no
    // fill and therefore doesn't cover anything. Sections that run across a page
    // break produce one box per page (see ensureSpace above).
    let openCard = null;

    function beginCard() {
      // beginCard() is always immediately followed by a sectionTitle() call, which
      // does its own ensureSpace(26) — so this has to clear CARD_PAD *plus* that 26,
      // or the two checks fight each other: this one succeeds with, say, 26mm left,
      // CARD_PAD eats 5 of it, and sectionTitle's own check then fails and breaks the
      // page immediately, leaving an empty sliver of card behind on the page above.
      ensureSpace(CARD_PAD + 26 + 4);
      y += CARD_PAD;
      openCard = { top: y - CARD_PAD, segments: [] };
    }

    function closeCardSegment(bottom) {
      if (!openCard) return;
      openCard.segments.push({ page: pageNum, top: openCard.top, bottom: bottom });
    }

    function endCard() {
      if (!openCard) return;
      y += CARD_PAD;
      closeCardSegment(y);
      const segments = openCard.segments;
      openCard = null;

      const currentPage = pageNum;
      pdf.setDrawColor(CARD_BORDER[0], CARD_BORDER[1], CARD_BORDER[2]);
      pdf.setLineWidth(0.3);
      segments.forEach(seg => {
        const h = seg.bottom - seg.top;
        if (h < 8) return; // skip slivers left behind by an awkward page break
        pdf.setPage(seg.page);
        pdf.roundedRect(M - CARD_PAD, seg.top, CW + CARD_PAD * 2, h, CARD_RADIUS, CARD_RADIUS, 'S');
      });
      pdf.setPage(currentPage);
    }

    function sectionTitle(txt, accent) {
      // Reserve room for the title AND a first row of content together (not just the
      // title on its own), so a section heading is never stranded alone at the bottom
      // of a page while everything under it gets pushed to the next one.
      ensureSpace(26);
      y += SP.label; // breathing room above the title so it never sticks to previous content
      kvZebra = false; // each section starts its own fresh striping pattern
      // Small accent square as a consistent visual anchor for every section heading.
      // Repeatable Campaign Content sections pass SECTION_ACCENT so each block start is
      // easy to spot; everything else falls back to the single brand accent.
      const col = accent || ACCENT;
      pdf.setFillColor(col[0], col[1], col[2]);
      pdf.rect(M, y - 3, 2.2, 2.2, 'F');
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(9);
      if (accent) pdf.setTextColor(col[0], col[1], col[2]);
      else pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text(txt.toUpperCase(), M + 4.5, y);
      y += SP.sm;
      pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]); pdf.setLineWidth(0.3);
      pdf.line(M, y, PW - M, y);
      y += SP.label; // gap from the underline to the first label/row below it
    }

    function kvRow(label, value, fontSize, colWidth, boldLabel, valueWeight) {
      const fs = fontSize || 10;
      const cw = colWidth || 60;
      value = (value === undefined || value === null || value === '') ? '-' : String(value);
      const labelStyle = boldLabel ? 'bold' : 'normal';
      const valueStyle = valueWeight === 'normal' ? 'normal' : 'bold';
      const labelColor = boldLabel ? TEXT_DARK : TEXT_GRAY;
      pdf.setFont('Outfit', labelStyle); pdf.setFontSize(fs); pdf.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
      const labelLines = pdf.splitTextToSize(label, cw - 5);
      pdf.setFont('Outfit', valueStyle); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      const valueLines = pdf.splitTextToSize(value, CW - cw);
      const lineH = fs * 0.5;
      const rowH = Math.max(labelLines.length, valueLines.length) * lineH + 2;
      ensureSpace(rowH);
      if (kvZebra) {
        pdf.setFillColor(ZEBRA_BG[0], ZEBRA_BG[1], ZEBRA_BG[2]);
        pdf.rect(M - 2, y - 1, CW + 4, rowH, 'F');
      }
      kvZebra = !kvZebra;
      pdf.setFont('Outfit', labelStyle); pdf.setFontSize(fs); pdf.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
      pdf.text(labelLines, M, y + 4);
      pdf.setFontSize(fs); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      valueLines.forEach((vl, i) => {
        drawMixedText(vl, M + cw, y + 4 + i * lineH, 'Outfit', valueStyle, fs);
      });
      y += rowH;
    }

    function paragraph(label, text) {
      if (!text) return;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10);
      const lines = pdf.splitTextToSize(text, CW);
      // Reserve space for the label AND its first line together, so the label
      // never gets stranded alone at the bottom of a page (see embedImageWithLabel
      // for the same pattern applied to images).
      ensureSpace(SP.xs + SP.label + 5);
      y += SP.xs; // space above the label
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(9); pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text(label, M, y); y += SP.label;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      for (let i = 0; i < lines.length; i++) {
        if (i > 0) ensureSpace(5);
        pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
        drawMixedText(lines[i], M, y + 4, 'Outfit', 'normal', 10);
        y += 5;
      }
      y += SP.sm; // space below the block
    }

    // Like paragraph(), but reserves room for the ENTIRE block (label + every line)
    // up front instead of just the label + first line — so this specific field is
    // pushed to the next page as a whole rather than split mid-paragraph. Used only
    // for Kuponku SMS's "Wording SMS" (per explicit request); every other paragraph
    // field keeps the normal per-line behavior above.
    function paragraphNoSplit(label, text) {
      if (!text) return;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10);
      const lines = pdf.splitTextToSize(text, CW);
      ensureSpace(SP.xs + SP.label + lines.length * 5 + SP.sm);
      y += SP.xs;
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(9); pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text(label, M, y); y += SP.label;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      for (let i = 0; i < lines.length; i++) {
        pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
        drawMixedText(lines[i], M, y + 4, 'Outfit', 'normal', 10);
        y += 5;
      }
      y += SP.sm;
    }

    function paragraphRich(label, text) {
      if (!text) return;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10);
      const rawLines = String(text).split('\n');
      ensureSpace(SP.xs + SP.label + 5);
      y += SP.xs; // space above the label
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(9); pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text(label, M, y); y += SP.label;
      pdf.setFont('Outfit', 'normal'); pdf.setFontSize(10); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      let isFirstLine = true;
      rawLines.forEach(raw => {
        const line = raw.replace(/\s+$/, '');
        if (line.trim() === '') { y += 2; return; }
        const numMatch = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        const bulMatch = line.match(/^\s*[-•*]\s+(.*)$/);
        let marker = '', body = line, indent = 0;
        if (numMatch) { marker = numMatch[1] + '.'; body = numMatch[2]; indent = 8; }
        else if (bulMatch) { marker = '•'; body = bulMatch[1]; indent = 6; }
        const wrapW = CW - indent;
        const bodyLines = pdf.splitTextToSize(body, wrapW);
        bodyLines.forEach((bl, i) => {
          if (!isFirstLine) ensureSpace(5);
          isFirstLine = false;
          // Re-assert style each line so page-break header changes don't leak in
          pdf.setFontSize(10); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
          if (i === 0 && marker) {
            pdf.setFont('Outfit', 'normal');
            pdf.text(marker, M, y + 4);
          }
          drawMixedText(bl, M + indent, y + 4, 'Outfit', 'normal', 10);
          y += 5;
        });
      });
      y += SP.sm; // space below the block
    }

    // Splits a wording string on WhatsApp-style *bold* markers into
    // { text, bold } segments. Markers don't cross line breaks.
    function parseBoldSegments(str, bold, italic) {
      bold = !!bold; italic = !!italic;
      const segments = [];
      // *bold* and _italic_ (underscore only at word boundaries so URLs / snake_case stay intact).
      const regex = /\*([^*\n]+)\*|(?<![A-Za-z0-9])_([^_\n]+)_(?![A-Za-z0-9])/g;
      let lastIndex = 0;
      let m;
      while ((m = regex.exec(str)) !== null) {
        if (m.index > lastIndex) segments.push({ text: str.slice(lastIndex, m.index), bold: bold, italic: italic });
        if (m[1] !== undefined) parseBoldSegments(m[1], true, italic).forEach(x => segments.push(x));
        else parseBoldSegments(m[2], bold, true).forEach(x => segments.push(x));
        lastIndex = regex.lastIndex;
      }
      if (lastIndex < str.length) segments.push({ text: str.slice(lastIndex), bold: bold, italic: italic });
      return segments;
    }

    // Measures a single word/space token in the correct weight (used for manual
    // word-wrapping that needs to know bold vs normal widths before drawing).
    function measureToken(tok, fontSize) {
      pdf.setFont('Outfit', tok.bold ? 'bold' : 'normal');
      pdf.setFontSize(fontSize);
      return pdf.getTextWidth(tok.text);
    }

    // Draws one token, switching to the monochrome emoji font for any covered
    // emoji within it (reuses the same NotoEmojiMono handling as drawMixedText),
    // and to Outfit bold/normal for the rest. Returns the width consumed.
    function drawTokenRun(tok, x, yPos, fontSize) {
      const baseStyle = tok.bold ? 'bold' : 'normal';
      const segments = splitTextForEmojiFont(tok.text);
      let curX = x;
      // Outfit ships no italic face, so italic is a shear (about the baseline)
      // applied to the text only; glyph widths stay the same as upright text.
      const slant = tok.italic && !/^\s+$/.test(tok.text);
      if (slant) {
        const kk = pdf.internal.scaleFactor;
        const basePt = (pdf.internal.pageSize.getHeight() - yPos) * kk;
        const SHEAR = 0.2;
        pdf.saveGraphicsState();
        pdf.setCurrentTransformationMatrix(new pdf.Matrix(1, 0, SHEAR, 1, -SHEAR * basePt, 0));
      }
      segments.forEach(seg => {
        pdf.setFont(seg.emoji ? 'NotoEmojiMono' : 'Outfit', seg.emoji ? 'normal' : baseStyle);
        pdf.setFontSize(fontSize);
        pdf.text(seg.text, curX, yPos);
        curX += pdf.getTextWidth(seg.text);
      });
      if (slant) pdf.restoreGraphicsState();
      return curX - x;
    }

    // Like paragraph(), but understands WhatsApp-style *bold* markers inside the
    // wording text and renders those spans in bold instead of showing the
    // literal asterisks. Wraps manually at the word level so bold/normal runs
    // can be mixed within a single wrapped line.
    function paragraphWording(label, text) {
      if (!text) return;
      const fontSize = 10;
      ensureSpace(SP.xs + SP.label + 5);
      y += SP.xs;
      pdf.setFont('Outfit', 'bold'); pdf.setFontSize(9); pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text(label, M, y); y += SP.label;
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);

      const hardLines = String(text).split(/\r?\n/);
      let isFirstLine = true;
      hardLines.forEach(hardLine => {
        if (hardLine.trim() === '') {
          if (!isFirstLine) ensureSpace(5);
          y += 5; isFirstLine = false; return;
        }
        const segments = parseBoldSegments(hardLine);
        const tokens = [];
        segments.forEach(seg => {
          (seg.text.split(/(\s+)/) || []).forEach(p => { if (p.length > 0) tokens.push({ text: p, bold: seg.bold, italic: seg.italic }); });
        });

        const wrappedLines = [];
        let currentTokens = [];
        let currentWidth = 0;
        tokens.forEach(tok => {
          const isSpace = /^\s+$/.test(tok.text);
          const w = measureToken(tok, fontSize);
          if (currentWidth + w > CW && currentTokens.length > 0 && !isSpace) {
            wrappedLines.push(currentTokens);
            currentTokens = []; currentWidth = 0;
          }
          if (currentTokens.length === 0 && isSpace) return; // don't start a line with a space
          currentTokens.push(tok);
          currentWidth += w;
        });
        if (currentTokens.length) wrappedLines.push(currentTokens);
        if (wrappedLines.length === 0) wrappedLines.push([]);

        wrappedLines.forEach(lineTokens => {
          if (!isFirstLine) ensureSpace(5);
          isFirstLine = false;
          pdf.setFontSize(fontSize); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
          let curX = M;
          lineTokens.forEach(tok => { curX += drawTokenRun(tok, curX, y + 4, fontSize); });
          y += 5;
        });
      });
      y += SP.sm;
    }

    function embedImage(url, maxWmm) {
      const data = imageMap[url];
      if (!data) return;
      try {
        const props = pdf.getImageProperties(data);
        const fmt = (props.fileType || 'JPEG').toUpperCase();
        const ratio = props.height / props.width;
        let w = Math.min(maxWmm, CW);
        let h = w * ratio;
        const maxH = 80;
        if (h > maxH) { h = maxH; w = h / ratio; }
        ensureSpace(h + 4);
        pdf.addImage(data, fmt, M, y, w, h, undefined, 'FAST');
        pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]); pdf.setLineWidth(0.25);
        pdf.rect(M, y, w, h);
        y += h + 4;
      } catch (e) { console.warn('embedImage failed', e); }
    }

    // Draws a small gray label (e.g. "Key Visual:") directly followed by its image,
    // reserving space for BOTH together up front. This prevents the label being
    // stranded at the bottom of one page while the image gets pushed to the next.
    function embedImageWithLabel(url, label, maxWmm) {
      const data = imageMap[url];
      if (!data) return;
      try {
        const props = pdf.getImageProperties(data);
        const fmt = (props.fileType || 'JPEG').toUpperCase();
        const ratio = props.height / props.width;
        let w = Math.min(maxWmm, CW);
        let h = w * ratio;
        const maxH = 80;
        if (h > maxH) { h = maxH; w = h / ratio; }

        ensureSpace(SP.label + h + 4);

        pdf.setFont('Outfit', 'bold'); pdf.setFontSize(8); pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
        pdf.text(label.toUpperCase(), M, y + 3); y += SP.label + 2;

        pdf.addImage(data, fmt, M, y, w, h, undefined, 'FAST');
        pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]); pdf.setLineWidth(0.25);
        pdf.rect(M, y, w, h);
        y += h + 4;
      } catch (e) { console.warn('embedImageWithLabel failed', e); }
    }

    // ===== HEADER (page 1) =====
    drawHeader();
    y = TOP;

    // ===== Brand logo (right side) + brand name & campaign meta (left) =====
    const brandBlockTop = y;

    // Brand logo on the right, if available
    if (campaignData.brand_logo_url && imageMap[campaignData.brand_logo_url]) {
      try {
        const data = imageMap[campaignData.brand_logo_url];
        const props = pdf.getImageProperties(data);
        const fmt = (props.fileType || 'PNG').toUpperCase();
        const ratio = props.height / props.width;
        let lw = 34, lh = lw * ratio;
        const maxLH = 18;
        if (lh > maxLH) { lh = maxLH; lw = lh / ratio; }
        pdf.addImage(data, fmt, PW - M - lw, brandBlockTop - 3, lw, lh, undefined, 'FAST');
      } catch (e) { /* ignore */ }
    }

    // Brand name + campaign meta line
    pdf.setFont('Outfit', 'bold'); pdf.setFontSize(17); pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
    pdf.text(brandName, M, y); y += 7;
    pdf.setFont('Outfit', 'bold'); pdf.setFontSize(10); pdf.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    let tagLine = campaignType + (campaignPeriod ? ('   |   ' + campaignPeriod) : '');
    pdf.text(tagLine, M, y); y += 5;

    // Make sure we clear the logo height before the divider
    y = Math.max(y, brandBlockTop + 16);
    y += 3;
    pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]); pdf.line(M, y, PW - M, y); y += 2;

    // ===== Brand Information ===== (skipped for SMS LBA/Targeted, Medsos, and WhatsApp LBA/TGT, which have their own dedicated sections below)
    const isLbaType = campaignData.campaign_type === 'SMS LBA/TGT' || campaignData.campaign_type === 'SMS LBA' || campaignData.campaign_type === 'SMS Targeted';
    const isMedsosType = campaignData.campaign_type === 'Medsos';
    const isWlType = campaignData.campaign_type === 'WhatsApp LBA' || campaignData.campaign_type === 'WhatsApp Targeted';
    const skipGenericSections = isLbaType || isMedsosType || isWlType;
    if (!skipGenericSections) {
      beginCard();
      sectionTitle('Brand Information');
      kvRow('Brand Name', campaignData.brand_name);
      kvRow('MID', campaignData.mid);
      kvRow('Brand Masking', campaignData.brand_masking);
      endCard();
      y += SP.card;

      // ===== Campaign Details =====
      beginCard();
      sectionTitle('Campaign Details');
      if (campaignData.invoice_number !== undefined) kvRow('Invoice Number', campaignData.invoice_number);
      kvRow('Payment Method', campaignData.payment_method);
      if (campaignType === 'Kuponku Performax') kvRow('Scheme', campaignData.scheme || 'Redeem');
      if (campaignData.price !== undefined) kvRow('Price', campaignData.price);
      kvRow('Campaign Period', campaignPeriod);
      if (campaignData.broadcast_time) kvRow('Jam Tayang', campaignData.broadcast_time);
      if (campaignData.location) kvRow('Location', campaignData.location);
      if (campaignData.max_redeem) kvRow('Max Redeem', campaignData.max_redeem);
      if (campaignData.whitelist) paragraph('Whitelist:', campaignData.whitelist);
      endCard();
      y += SP.card;
    }

    // ===== Campaign Content (SMS type) =====
    if (!skipGenericSections && Array.isArray(campaignData.campaign_contents)) {
      campaignData.campaign_contents.forEach((c, idx) => {
        beginCard();
        sectionTitle('CO ' + (idx + 1), SECTION_ACCENT);
        if (c.url_key_visual) {
          embedImageWithLabel(c.url_key_visual, 'Key Visual:', 75);
        }
        paragraphNoSplit('Wording SMS (' + (c.wording_sms ? c.wording_sms.length : 0) + ' char):', c.wording_sms);
        if (c.highlight_text) paragraph('Highlight Text:', c.highlight_text);
        paragraphRich('Syarat & Ketentuan:', c.syarat_ketentuan);
        kvRow('Outlet', c.outlet, 9, 28, true);
        if (c.floating_whatsapp && c.floating_whatsapp.enabled) {
          kvRow('Floating WhatsApp', c.floating_whatsapp.number, 9, 45);
          if (c.floating_whatsapp.pretext) paragraph('Pretext:', c.floating_whatsapp.pretext);
        }
        endCard();
        y += SP.card;
      });
    }

    // ===== Meta type sections =====
    if (campaignData.meta_ads && campaignType !== 'Kuponku Performax') {
      beginCard();
      sectionTitle('Meta Ads');
      if (campaignData.meta_ads.key_visual) {
        embedImageWithLabel(campaignData.meta_ads.key_visual, 'Key Visual:', 75);
      }
      paragraph('Caption:', campaignData.meta_ads.caption);
      paragraph('Pretext:', campaignData.meta_ads.pretext);
      endCard();
      y += SP.card;
    }
    // Performax can contain several checked campaign types in one campaign.
    // Render every selected type and its content explicitly in the PDF.
    if (campaignType === 'Kuponku Performax' && Array.isArray(campaignData.selected_channels)) {
      const labels = { sms: 'SMS', 'meta-ads': 'Meta Ads', 'tiktok-ads': 'TikTok Ads', 'google-ads': 'Google Ads', 'openai-ads': 'OpenAI Ads' };
      beginCard();
      sectionTitle('Type Campaign');
      kvRow('Tipe yang dipilih', campaignData.selected_channels.map(key => labels[key] || key).join(', '), 10, 60, false, 'normal');
      // Key Visual bersama Meta Ads / Google Ads ditampilkan di sini (sama seperti di web app).
      kvRow('Key Visual URL', campaignData.key_visual, 10, 60, false, 'normal');
      endCard();
      y += SP.card;
      campaignData.selected_channels.forEach(key => {
        const data = key === 'sms' ? campaignData.sms : key === 'meta-ads' ? campaignData.meta_ads : key === 'tiktok-ads' ? campaignData.tiktok_ads : key === 'google-ads' ? campaignData.google_ads : campaignData.openai_ads;
        if (!data) return;
        beginCard();
        sectionTitle(labels[key] || key);
        if (key === 'sms') {
          paragraph('Whitelist Numbers:', data.whitelist_numbers);
          paragraph('Wording SMS (' + (data.wording ? data.wording.length : 0) + ' char):', data.wording);
          paragraph('Outlet:', data.outlet);
        } else if (key === 'meta-ads') {
          paragraph('Caption:', data.caption);
        } else if (key === 'tiktok-ads') {
          kvRow('Key Visual URL', data.key_visual);
          paragraph('Caption:', data.caption);
        } else if (key === 'google-ads') {
          const numbered = values => (values || [])
            .map(value => String(value || '').trim())
            .filter(Boolean)
            .map((value, index) => `${index + 1}. ${value}`)
            .join('\n');
          paragraph('Headline', numbered(data.headlines));
          paragraph('Long Headline', numbered(data.long_headlines));
          paragraph('Description', numbered(data.descriptions));
        } else if (key === 'openai-ads') {
          kvRow('Key Visual URL', data.key_visual);
          paragraph('Title / Headline:', data.title);
          paragraph('Description:', data.description);
        }
        endCard();
        y += SP.card;
      });
      if (campaignData.customer_journey) {
        beginCard();
        sectionTitle('Landing Page', SECTION_ACCENT);
        kvRow('URL Key Visual', campaignData.customer_journey.key_visual);
        paragraphRich('Syarat & Ketentuan:', campaignData.customer_journey.terms);
        kvRow('Highlight Text', campaignData.customer_journey.highlight_text);
        if (campaignData.scheme === 'Click') kvRow('URL CTA', campaignData.customer_journey.cta_url);
        endCard();
        y += SP.card;
      }
    }
    if (campaignData.whatsapp) {
      beginCard();
      sectionTitle('WhatsApp');
      if (campaignData.whatsapp.campaign_image) {
        embedImageWithLabel(campaignData.whatsapp.campaign_image, 'Campaign Image:', 75);
      }
      paragraphWording('Release Content (' + (campaignData.whatsapp.campaign_wording ? campaignData.whatsapp.campaign_wording.length : 0) + ' char):', campaignData.whatsapp.campaign_wording);
      endCard();
      y += SP.card;
    }
    if (campaignData.flow) {
      beginCard();
      sectionTitle('Flow');
      if (campaignData.flow.campaign_image) {
        embedImageWithLabel(campaignData.flow.campaign_image, 'Campaign Image:', 75);
      }
      if (campaignData.flow.highlight_text) paragraph('Flow Title:', campaignData.flow.highlight_text);
      paragraph('Flow Description:', campaignData.flow.promo_screen_wording);
      endCard();
      y += SP.card;
    }
    if (campaignData.after_validation) {
      beginCard();
      sectionTitle('After Validation');
      paragraph('Redeem Content:', campaignData.after_validation.validation_success);
      paragraph('Expired/Ended Content:', campaignData.after_validation.validation_failed);
      endCard();
      y += SP.card;
    }
    // Note: Customer Journey data fields are intentionally NOT shown as text in the
    // PDF (per request) — the visual "Campaign Mockup — Customer Journey" phone
    // screenshot further down still represents this section.

    // ===== SMS LBA / Targeted type =====
    if (isLbaType) {
      beginCard();
      sectionTitle('Brand Information');
      kvRow('Brand Name', campaignData.brand_name);
      kvRow('MID', campaignData.mid);
      endCard();
      y += SP.card;

      beginCard();
      sectionTitle('Campaign Details');
      kvRow('Nomor Invoice', campaignData.invoice_number);
      kvRow('Harga Impression', campaignData.price_impression);
      endCard();
      y += SP.card;

      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach((c, idx) => {
          beginCard();
          sectionTitle('Campaign Content ' + (idx + 1) + ' (' + c.campaign_type + ')', SECTION_ACCENT);
          kvRow('Sender', c.sender);
          paragraphNoSplit('Wording (' + (c.wording_length || 0) + ' char):', c.wording);
          kvRow('ARPU', c.arpu);
          kvRow('Impression', c.impression);
          kvRow('Delivery Date', c.delivery_date);
          kvRow('Delivery Time', c.delivery_time);
          kvRow('Gender', c.gender);
          kvRow('Age', c.age);
          kvRow('Location', c.location);
          if (c.sub_type === 'LBA') kvRow('Long-Lat', c.long_lat);
          kvRow('Nomor UAT', c.uat_number);
          kvRow('Nomor Whitelist', c.whitelist_number);
          endCard();
          y += SP.card;
        });
      }
    }

    // ===== Medsos type =====
    if (isMedsosType) {
      beginCard();
      sectionTitle('Brand Information');
      kvRow('Brand Name', campaignData.brand_name);
      kvRow('MID', campaignData.mid);
      endCard();
      y += SP.card;

      beginCard();
      sectionTitle('Campaign Details');
      kvRow('Nomor Invoice', campaignData.invoice_number);
      kvRow('Goal Campaign', campaignData.goal_campaign);
      kvRow('Campaign Period', campaignPeriod);
      kvRow('Placement', campaignData.placement);
      if (campaignData.link_fanpage) paragraph('Link Fanpage:', campaignData.link_fanpage);
      endCard();
      y += SP.card;
      // Note: each Campaign Content section's Customer Journey (Key Visual/Caption) is
      // intentionally NOT shown as text here — it's mockup-only data; the "Campaign
      // Mockup — Customer Journey" phones further down (one per section) represent it
      // visually instead.

      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach((c, idx) => {
          beginCard();
          sectionTitle('Campaign Content ' + (idx + 1), SECTION_ACCENT);
          if (c.link_content) paragraph('Link Content:', c.link_content);
          kvRow('Location', c.location);
          kvRow('Budget', c.budget);
          if (c.budget_description) paragraph('Keterangan Budget:', c.budget_description);
          kvRow('Gender', c.gender);
          kvRow('Age', c.age);
          kvRow('CTA Type', c.cta_type);
          if (c.cta_type === 'Profil Instagram') kvRow('Link Profil Instagram', c.instagram_profile_link);
          else kvRow('CTA Value', c.cta_value);
          if (c.cta_type === 'WhatsApp' && c.pretext) paragraph('Pretext:', c.pretext);
          (c.extra_ctas || []).forEach((x, i) => {
            kvRow('CTA ' + (i + 2) + ' Type', x.cta_type);
            kvRow('CTA ' + (i + 2) + ' Value', x.cta_value);
            if (x.cta_type === 'WhatsApp' && x.pretext) paragraph('CTA ' + (i + 2) + ' Pretext:', x.pretext);
          });
          kvRow('Keyword', c.keyword);
          endCard();
          y += SP.card;
        });
      }
    }

    // ===== WhatsApp LBA/TGT type =====
    if (isWlType) {
      beginCard();
      sectionTitle('Brand Information');
      kvRow('Brand Name', campaignData.brand_name);
      kvRow('MID', campaignData.mid);
      endCard();
      y += SP.card;

      beginCard();
      sectionTitle('Campaign Details');
      kvRow('Masking', campaignData.masking);
      kvRow('Nomor Invoice', campaignData.invoice_number);
      kvRow('Harga Per Impression', campaignData.price_impression);
      kvRow('Budget', campaignData.budget);
      kvRow('Jumlah Impression', campaignData.impression);
      kvRow('Nomor UAT', campaignData.uat_number);
      kvRow('Nomor Whitelist', campaignData.whitelist_number);
      endCard();
      y += SP.card;

      // Profiling — only shown if present, and only individual fields that are non-empty
      if (campaignData.profiling) {
        const p = campaignData.profiling;
        const hasAny = p.gender || p.age || p.arpu || p.operating_system || p.card_brand;
        if (hasAny) {
          beginCard();
          sectionTitle('Profiling');
          if (p.gender) kvRow('Gender', p.gender);
          if (p.age) kvRow('Usia', p.age);
          if (p.arpu) kvRow('ARPU', p.arpu);
          if (p.operating_system) kvRow('Operating System', p.operating_system);
          if (p.card_brand) kvRow('Card Brand', p.card_brand);
          endCard();
          y += SP.card;
        }
      }

      // Legacy campaigns (saved before multi-section support) stored a single content
      // block flat on the campaign object — render those as a one-item list, minus the
      // campaign-level `impression` so it isn't repeated as a per-section figure.
      const wlContents = Array.isArray(campaignData.campaign_contents) && campaignData.campaign_contents.length
        ? campaignData.campaign_contents
        : [Object.assign({}, campaignData, { impression: '' })];

      wlContents.forEach((ct, idx) => {
        beginCard();
        sectionTitle('Campaign Content ' + (idx + 1) + ' — ' + (campaignData.format || 'Reguler'), SECTION_ACCENT);

        if (campaignData.format === 'Carrousel') {
          paragraphWording('Campaign Wording (' + (ct.wording_length || 0) + ' char):', ct.wording);
          kvRow('Periode Campaign', Array.isArray(ct.campaign_dates) ? ct.campaign_dates.join(', ') : '');
          kvRow('Lokasi', ct.location);
          if (campaignData.wl_type === 'LBA' && ct.long_lat) kvRow('Long-Lat', ct.long_lat);
          kvRow('Blast Time', ct.blast_time);
          kvRow('Jumlah Impression', ct.impression);
          y += 4;

          (ct.cards || []).forEach((c, cIdx) => {
            sectionTitle('Card ' + (cIdx + 1));
            if (c.image) {
              embedImageWithLabel(c.image, 'Campaign Image:', 75);
            }
            paragraphWording('Promo Wording:', c.promo_wording);
            (c.buttons || []).forEach((b, i) => {
              kvRow('Button ' + (i + 1) + ' Text', b.text);
              if (b.cta) paragraph('Button ' + (i + 1) + ' CTA:', b.cta);
            });
            y += 4;
          });
        } else {
          if (ct.key_visual) {
            embedImageWithLabel(ct.key_visual, 'Key Visual:', 75);
          }
          paragraphWording('Campaign Wording (' + (ct.wording_length || 0) + ' char):', ct.wording);
          kvRow('Periode Campaign', Array.isArray(ct.campaign_dates) ? ct.campaign_dates.join(', ') : '');
          kvRow('Lokasi', ct.location);
          if (campaignData.wl_type === 'LBA' && ct.long_lat) kvRow('Long-Lat', ct.long_lat);
          kvRow('Blast Time', ct.blast_time);
          kvRow('Jumlah Impression', ct.impression);
          (ct.buttons || []).forEach((b, i) => {
            kvRow('Button ' + (i + 1) + ' Text', b.text);
            if (b.cta) paragraph('Button ' + (i + 1) + ' CTA:', b.cta);
          });
          y += 4;
        }
        endCard();
        y += SP.card;
      });
    }

    function finishSaveTextOnly() {
      drawFooter();
      try { pdf.putTotalPages(TOTAL_PAGES_PLACEHOLDER); } catch (e) { console.warn('putTotalPages failed', e); }

      if (mode === 'email') {
        // Email mode: skip local download, upload to Drive, then open Outlook compose
        try {
          const pdfBase64 = pdf.output('datauristring').split(',')[1];
          actions.saveCampaignToHistory(campaignData, pdfBase64, pdfFilename).then(res => {
            if (overlay && overlay.parentNode) document.body.removeChild(overlay);
            if (res && res.success && res.pdfLink) {
              actions.openOutlookComposeForCampaign(campaignData, res.pdfLink);
              resolve({ driveLink: res.pdfLink });
            } else {
              alert('Failed to upload PDF to Drive. Please check your Campaign History connection and try again.');
              reject(new Error('Upload failed'));
            }
          });
        } catch (e) {
          console.warn('Could not prepare campaign for email:', e);
          if (overlay && overlay.parentNode) document.body.removeChild(overlay);
          alert('Failed to prepare the PDF for email.');
          reject(e);
        }
        return;
      }

      if (mode === 'auto') {
        // Silent mode: no local download. Cache a blob URL for instant "Preview PDF",
        // and (if Campaign History is connected) upload to Drive + append to History in the background.
        let blobUrl = null;
        try { blobUrl = pdf.output('bloburl'); } catch (e) { console.warn('Could not create blob URL', e); }

        let driveLinkPromise = Promise.resolve(null);
        if (state.historyBackendUrl) {
          try {
            const pdfBase64 = pdf.output('datauristring').split(',')[1];
            driveLinkPromise = actions.saveCampaignToHistory(campaignData, pdfBase64, pdfFilename).then(res => {
              if (res && res.success && res.pdfLink) {
                actions.showToast('Tersimpan ke Drive & Riwayat');
                return res.pdfLink;
              }
              actions.showToast('Gagal menyimpan ke Riwayat Campaign', true);
              return null;
            }).catch(() => { actions.showToast('Gagal menyimpan ke Riwayat Campaign', true); return null; });
          } catch (e) { console.warn('Could not prepare campaign for auto-save:', e); }
        }

        // Resolve right away so "Preview PDF" is instant; the Drive upload keeps running in the
        // background and is exposed as uploadPromise (autoGenerateAndSavePDF waits on it for Send Email).
        resolve({ blobUrl, uploadPromise: driveLinkPromise });
        return;
      }

      // Legacy 'download' mode: save file locally + auto-save to history in the background
      pdf.save(pdfFilename);
      try {
        const pdfBase64 = pdf.output('datauristring').split(',')[1];
        actions.saveCampaignToHistory(campaignData, pdfBase64, pdfFilename);
      } catch (e) { console.warn('Could not prepare campaign for history save:', e); }
      if (overlay && overlay.parentNode) document.body.removeChild(overlay);
      resolve({});
    }

    // ===== Customer Journey mockup as an image on a new page =====
    const sourceEl = document.getElementById(previewElementId);
    const mockupEl = sourceEl ? sourceEl.querySelector('.mockup-section') : null;

    if (!mockupEl) { finishSaveTextOnly(); return; }

    // Record each phone frame's natural on-screen height (as the user sees it in the
    // live Customer Journey preview) BEFORE we override heights in the clone below.
    // We restore these as a floor later, so the flattened PDF snapshot keeps the same
    // proportions as the preview instead of collapsing to just the text height.
    const originalFrameHeights = Array.from(mockupEl.querySelectorAll('.phone-frame'))
      .map(el => el.offsetHeight);

    const mockupHost = document.createElement('div');
    mockupHost.style.cssText = 'position:absolute; top:0; left:0; width:794px; z-index:99998; background:#ffffff; padding:4px 10px; font-family:\'Outfit\',-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;';
    const clone = mockupEl.cloneNode(true);
    const isPerformaxSnapshot = !!clone.querySelector('.performax-mockup-stage');
    // Tighten spacing inside the cloned mockup section
    clone.style.margin = '0';
    clone.style.padding = '0';
    clone.style.border = 'none';
    const ms = clone.querySelector('.mockup-scroll');
    if (ms) {
      ms.style.overflowX = 'visible';
      ms.style.flexWrap = 'wrap';
      ms.style.justifyContent = 'flex-start';
      ms.style.alignItems = 'flex-start';
      ms.style.paddingTop = '0';
    }
    const hint = clone.querySelector('.mockup-hint');
    if (hint) hint.style.marginBottom = '4px';
    // Phone mockups use a fixed-height screen with internal overflow:auto scroll
    // areas (wa-chat-bg, sms-bubble-area, lp-scroll) so they behave like a real
    // phone on screen. html2canvas only captures what's within the visible
    // scroll position though — if the wording is long, content below the fold
    // (including a CTA button at the end of the card) gets silently cut out of
    // the PDF. For this flattened snapshot we want everything visible instead,
    // so let every phone frame/screen and inner scroll area grow to fit its
    // full content rather than clipping or scrolling.
    // IMPORTANT: keep .phone-screen's overflow:hidden (don't override it) —
    // that's what clips its square-cornered children (header bar, input bar)
    // to the screen's rounded corners, matching the phone bezel. Only its fixed
    // height needs to go; with height:auto there's nothing left to clip anyway.
    if (isPerformaxSnapshot) {
      // The Performax preview intentionally keeps every screen at 150 × 310 with
      // scroll/clipping inside the phone. Expanding the inner scroll area while
      // retaining a fixed frame made PDF text spill onto nearby elements.
      // Render at natural phone size for html2canvas; 5 × 150 + 4 × 6 = 774px,
      // which fits inside the 794px snapshot host without CSS zoom.
      clone.querySelectorAll('.performax-mockup-stage .phone').forEach(el => { el.style.zoom = '1'; });
      clone.querySelectorAll('.performax-mockup-row').forEach(el => { el.style.gap = '6px'; });
      const journeyRow = clone.querySelector('.performax-journey-row');
      if (journeyRow) journeyRow.style.overflow = 'visible';
    } else {
      clone.querySelectorAll('.phone-frame').forEach(el => { el.style.height = 'auto'; });
      clone.querySelectorAll('.phone-screen').forEach(el => { el.style.height = 'auto'; });
      clone.querySelectorAll('.wa-chat-bg, .sms-bubble-area, .lp-scroll').forEach(el => {
        el.style.overflow = 'visible'; el.style.maxHeight = 'none'; el.style.flex = 'none';
      });
    }
    mockupHost.appendChild(clone);
    document.body.appendChild(mockupHost);
    window.scrollTo(0, 0);

    actions.inlineImagesAsDataURLs(mockupHost, imageMap)
      .then(() => {
        // Convert any emoji characters typed into the wording/caption text (e.g.
        // 🏆🎉📅🎁) into real <img> tags via Twemoji before screenshotting. Color
        // emoji glyphs drawn straight from a system font are exactly what
        // html2canvas struggles to rasterize reliably across browsers/OSes —
        // swapping them for actual images guarantees they show up in the PDF
        // no matter which emoji the user typed. Run this AFTER
        // inlineImagesAsDataURLs (not before), since that function replaces any
        // <img> it can't resolve via the campaign's image cache with an "Image
        // not available" placeholder — we don't want it doing that to the
        // Twemoji images it knows nothing about.
        if (window.twemoji) {
          try {
            window.twemoji.parse(clone, {
              base: 'https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/',
              folder: 'svg',
              ext: '.svg'
            });
            clone.querySelectorAll('img.emoji').forEach(img => {
              img.style.width = '1em'; img.style.height = '1em';
              img.style.display = 'inline'; img.style.verticalAlign = '-.1em';
            });
          } catch (e) { console.warn('Twemoji parse failed:', e); }
        }
      })
      .then(() => new Promise(r => setTimeout(r, 100)))
      .then(() => {
        // Give every phone frame a concrete height, then stretch its screen to fill it.
        //
        // Heights were set to 'auto' above so long content (wording, tall key visuals)
        // can't get clipped out of the snapshot. But 'auto' also means a phone with
        // little content collapses to just that content's height — leaving the screen
        // shorter than the bezel drawn around it, which reads as an empty black gap
        // at the bottom of the phone. So for each frame we take whichever is taller:
        // its content height, or the height it had in the live preview. That keeps
        // short mockups looking exactly like the preview while still letting tall
        // ones grow.
        //
        // Then all frames are levelled to the tallest of those, so multi-phone
        // journeys (e.g. Kuponku SMS's 6-step flow) wrap into an evenly-aligned grid
        // instead of a jagged one. Finally each .phone-screen goes back to height:100%
        // so the white/dark screen fills its bezel edge to edge.
        const frames = Array.from(clone.querySelectorAll('.phone-frame'));
        if (frames.length) {
          const targetH = Math.max(...frames.map((el, i) => Math.max(
            el.offsetHeight,
            originalFrameHeights[i] || 0
          )));
          frames.forEach((el, i) => {
            // Keep Performax's five journey phones at their original 150:310 ratio.
            // Long landing-page content must scroll/clip inside the screen, not
            // stretch every phone vertically in the exported PDF.
            // Semua hp Performax (baris channel + baris journey) dipaksa sama: 310px.
            const isPerformaxPhone = !!el.closest('.performax-mockup-stage');
            el.style.height = (isPerformaxPhone ? 310 : targetH) + 'px';
            const screen = el.querySelector('.phone-screen');
            if (screen) screen.style.height = '100%';
          });
        }
      })
      .then(() => {
        // Measure every clickable link's position now, while the mockup is still
        // attached to the DOM and its layout has settled (images loaded, etc.).
        // We'll use these to overlay real clickable regions on top of the flattened
        // screenshot below, since html2canvas produces a static (non-clickable) image.
        const hostRect = mockupHost.getBoundingClientRect();
        const linkRects = Array.from(mockupHost.querySelectorAll('a[href]')).map(el => {
          const r = el.getBoundingClientRect();
          return {
            href: el.getAttribute('href'),
            x: r.left - hostRect.left,
            y: r.top - hostRect.top,
            w: r.width,
            h: r.height
          };
        });
        return html2canvas(mockupHost, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false })
          .then(canvas => ({ canvas, hostRect, linkRects }));
      })
      .then(({ canvas, hostRect, linkRects }) => {
        const imgData = canvas.toDataURL('image/jpeg', 0.92);
        pdf.addPage();
        drawHeader();
        let yy = TOP - 6; // tighter: sit closer to the header
        const availH = (PH - BOTTOM) - yy;
        const imgW = PW - M * 2;
        let drawW = imgW;
        let drawH = canvas.height * drawW / canvas.width;
        if (drawH > availH) { drawH = availH; drawW = canvas.width * drawH / canvas.height; }
        pdf.addImage(imgData, 'JPEG', M, yy, drawW, drawH);

        // Overlay real clickable regions (e.g. "Chat On WhatsApp", WhatsApp CTA
        // buttons, auto-linked URLs in SMS wording) on top of the screenshot, mapped
        // proportionally from their measured DOM position into PDF mm coordinates.
        linkRects.forEach(lr => {
          if (!lr.href || lr.href === '#' || !hostRect.width || !hostRect.height) return;
          const px = M + (lr.x / hostRect.width) * drawW;
          const py = yy + (lr.y / hostRect.height) * drawH;
          const pw = (lr.w / hostRect.width) * drawW;
          const ph = (lr.h / hostRect.height) * drawH;
          try { pdf.link(px, py, pw, ph, { url: lr.href }); } catch (e) { console.warn('Could not add PDF link overlay:', e); }
        });

        if (mockupHost.parentNode) document.body.removeChild(mockupHost);
        finishSaveTextOnly();
      })
      .catch(err => {
        console.error(err);
        if (mockupHost.parentNode) document.body.removeChild(mockupHost);
        finishSaveTextOnly();
      });
  }

  downloadPDF() {
    if (!window.campaignData) { alert('Generate campaign first'); return; }
    actions.exportPreviewToPDF('preview', window.campaignData);
  }

  downloadPDFMeta() {
    if (!window.metaCampaignData) { alert('Generate campaign first'); return; }
    actions.exportPreviewToPDF('metaPreview', window.metaCampaignData);
  }
}
