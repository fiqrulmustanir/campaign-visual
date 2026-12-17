import { actions, state, assets } from "../runtime.js";

export class PdfController {
  previewPerformaxPDF() {
    actions.previewPDF("performax");
  }

  autoGenerateAndSavePDF(kind, previewElementId, campaignData) {
    window.pdfBlobUrl[kind] = null; // reset while (re)generating
    actions.setSendEmailButtonEnabled(kind, false); // block Send Email until this finishes
    const p = actions
      .exportPreviewToPDF(previewElementId, campaignData, 0, "auto")
      .then((res) => {
        if (res && res.blobUrl) window.pdfBlobUrl[kind] = res.blobUrl; // Preview PDF is usable now
        // Keep this promise (and the disabled Send Email button) alive until the Drive upload settles.
        return res && res.uploadPromise
          ? res.uploadPromise.then(
              () => res,
              () => res,
            )
          : res;
      })
      .catch((err) => {
        console.warn("Auto PDF generation failed:", err);
      })
      .finally(() => {
        window.pdfAutoSavePromise[kind] = null;
        actions.setSendEmailButtonEnabled(kind, true);
      });
    window.pdfAutoSavePromise[kind] = p;
    return p;
  }

  previewPDF(kind) {
    const campaignData = actions.getCampaignDataByKind(kind);
    if (!campaignData) {
      alert("Generate the campaign first.");
      return;
    }

    const cachedBlob = window.pdfBlobUrl[kind];
    if (cachedBlob) {
      window.open(cachedBlob, "_blank");
      return;
    }

    const previewElementId = actions.getPreviewElementId(kind);
    actions
      .exportPreviewToPDF(previewElementId, campaignData, 0, "auto")
      .then((res) => {
        if (res && res.blobUrl) {
          window.pdfBlobUrl[kind] = res.blobUrl;
          window.open(res.blobUrl, "_blank");
        } else {
          alert("Could not generate PDF preview. Please try again.");
        }
      })
      .catch(() => alert("Could not generate PDF preview. Please try again."));
  }

  extractGoogleDriveId(url) {
    const raw = String(url || "").trim();
    if (!raw) return null;
    let m = raw.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    m = raw.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    if (raw.includes("google.com")) {
      m = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      if (m) return m[1];
    }
    return null;
  }

  toDirectImageUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return raw;
    if (raw.startsWith("data:")) return raw;

    const driveId = actions.extractGoogleDriveId(raw);
    if (driveId) {
      // The thumbnail endpoint still allows <img> embedding (uc?export=view is now blocked)
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`;
    }
    return raw;
  }

  handlePreviewImageError(img, fallbackClass, fallbackText) {
    if (!img) return;
    const currentSrc = img.getAttribute("src") || "";
    if (!img.dataset.proxyTried && currentSrc && !currentSrc.startsWith("data:") && !currentSrc.startsWith("/api/image-proxy")) {
      img.dataset.proxyTried = "1";
      img.dataset.origSrc = img.dataset.origSrc || currentSrc;
      img.src = "/api/image-proxy?url=" + encodeURIComponent(img.dataset.origSrc);
      return;
    }
    const div = document.createElement("div");
    if (fallbackClass) div.className = fallbackClass;
    div.textContent = fallbackText || "Image not loaded (check Drive sharing)";
    if (img.parentNode) img.parentNode.replaceChild(div, img);
  }

  async normalizeImageDataUrl(dataUrl) {
    const raw = String(dataUrl || "").trim();
    if (!raw.startsWith("data:image/")) return null;
    const isJpegOrPng = /^data:image\/(jpe?g|png);/i.test(raw);
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          resolve(null);
          return;
        }
        if (isJpegOrPng) {
          resolve(raw);
          return;
        }
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch (e) {
          console.warn("Image canvas conversion failed:", e);
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = raw;
    });
  }

  async blobToSupportedImageDataUrl(blob) {
    if (!blob || !blob.size) return null;
    const mime = String(blob.type || "").toLowerCase();
    if (mime.startsWith("text/") || mime.includes("html") || mime.includes("json") || mime.includes("xml")) {
      if (!mime.includes("svg")) return null;
    }

    if (/^image\/(jpe?g|png)$/i.test(mime)) {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      return await actions.normalizeImageDataUrl(dataUrl);
    }

    // For webp, avif, gif, svg, or octet-stream: decode via objectURL and re-encode as PNG
    // so jsPDF.addImage() always receives a supported format.
    const objectUrl = URL.createObjectURL(blob);
    try {
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          if (!img.naturalWidth || !img.naturalHeight) {
            resolve(null);
            return;
          }
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/png"));
          } catch (e) {
            console.warn("Blob canvas conversion failed:", e);
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = objectUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  getCachedImage(cache, url) {
    if (!cache || !url) return null;
    const raw = String(url);
    const trimmed = raw.trim();
    const direct = actions.toDirectImageUrl(trimmed);
    return cache[raw] || cache[trimmed] || cache[direct] || null;
  }

  async fetchImageAsDataURL(url) {
    const raw = String(url || "").trim();
    if (!raw) return null;
    if (raw.startsWith("data:image/")) return await actions.normalizeImageDataUrl(raw);

    if (!this._inFlightImageFetches) this._inFlightImageFetches = new Map();
    if (this._inFlightImageFetches.has(raw)) {
      return await this._inFlightImageFetches.get(raw);
    }

    const promise = (async () => {
      const direct = actions.toDirectImageUrl(raw);
      const isRelative = raw.startsWith("/") && !raw.startsWith("//");
      const isSameOrigin = isRelative || raw.startsWith(window.location.origin + "/");

      const tryFetch = async (fetchUrl, mode) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12000); // don't let one slow image stall the PDF
        try {
          const resp = await fetch(fetchUrl, { mode: mode || "cors", signal: ctrl.signal });
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          const blob = await resp.blob();
          const normalized = await actions.blobToSupportedImageDataUrl(blob);
          if (!normalized) throw new Error("Invalid or unsupported image response");
          return normalized;
        } finally {
          clearTimeout(timer);
        }
      };

      const candidates = [];
      if (isSameOrigin) {
        candidates.push({ url: raw, mode: "same-origin" });
      } else {
        // Prefer same-origin Flask proxy first: avoids CORS failures and retries Google Drive endpoints cleanly.
        candidates.push({ url: "/api/image-proxy?url=" + encodeURIComponent(raw), mode: "same-origin" });
        candidates.push({ url: "https://images.weserv.nl/?url=" + encodeURIComponent(direct.replace(/^https?:\/\//, "")) + "&output=png", mode: "cors" });
        candidates.push({ url: direct, mode: "cors" });
        const driveId = actions.extractGoogleDriveId(raw);
        if (driveId) {
          candidates.push({ url: "https://images.weserv.nl/?url=" + encodeURIComponent(`lh3.googleusercontent.com/d/${driveId}=w1600`) + "&output=png", mode: "cors" });
        }
      }

      for (const candidate of candidates) {
        try {
          const data = await tryFetch(candidate.url, candidate.mode);
          if (data) return data;
        } catch (err) {
          // Try next candidate
        }
      }

      console.warn("Image fetch failed across all fallbacks:", raw);
      return null;
    })();

    this._inFlightImageFetches.set(raw, promise);
    try {
      return await promise;
    } finally {
      this._inFlightImageFetches.delete(raw);
    }
  }

  async inlineImagesAsDataURLs(container, cache) {
    const imgs = Array.from(container.querySelectorAll("img"));
    await Promise.all(
      imgs.map(async (img) => {
        const src = img.getAttribute("src") || "";
        const origSrc = img.dataset.origSrc || "";
        if (src.startsWith("data:")) {
          img.removeAttribute("onerror");
          const normalized = await actions.normalizeImageDataUrl(src);
          if (normalized) img.setAttribute("src", normalized);
          return;
        }
        const lookupUrl = origSrc || (src.startsWith("/api/image-proxy?url=") ? decodeURIComponent(src.slice("/api/image-proxy?url=".length)) : src);
        const dataUrl = actions.getCachedImage(cache, lookupUrl) || actions.getCachedImage(cache, src) || (await actions.fetchImageAsDataURL(lookupUrl || src));
        if (dataUrl) {
          img.removeAttribute("onerror");
          img.setAttribute("src", dataUrl);
        } else {
          // Replace broken image with a small placeholder so layout stays intact
          const ph = document.createElement("div");
          ph.style.cssText = "padding:8px; font-size:10px; color:#9ca3af; background:#f3f4f6; border-radius:4px; text-align:center;";
          ph.textContent = "Image not available";
          if (img.parentNode) img.parentNode.replaceChild(ph, img);
        }
      }),
    );
  }

  async waitForImages(container) {
    const imgs = Array.from(container.querySelectorAll("img"));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              if (typeof img.decode === "function") {
                img.decode().then(resolve, resolve);
              } else {
                resolve();
              }
              return;
            }
            const timer = setTimeout(resolve, 4000);
            const done = () => {
              clearTimeout(timer);
              if (typeof img.decode === "function") {
                img.decode().then(resolve, resolve);
              } else {
                resolve();
              }
            };
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", () => { clearTimeout(timer); resolve(); }, { once: true });
          }),
      ),
    );
  }

  getJsPDFCtor() {
    if (window.jspdf && window.jspdf.jsPDF) return window.jspdf.jsPDF;
    if (window.jsPDF) return window.jsPDF;
    return null;
  }

  exportPreviewToPDF(previewElementId, campaignData, _retry, mode) {
    mode = mode || "download"; // 'download' legacy, 'email' = upload+compose, 'auto' = silent generate+save (used right after Generate)
    return new Promise((resolve, reject) => {
      const JsPDF = actions.getJsPDFCtor();
      const ready = JsPDF && typeof html2canvas !== "undefined";

      if (!ready) {
        const attempt = _retry || 0;
        if (attempt < 20) {
          setTimeout(() => {
            actions
              .exportPreviewToPDF(previewElementId, campaignData, attempt + 1, mode)
              .then(resolve)
              .catch(reject);
          }, 500);
          return;
        }
        if (mode !== "auto") alert("PDF libraries failed to load. Please check your internet connection and refresh the page.");
        reject(new Error("PDF libraries failed to load"));
        return;
      }
      if (!campaignData) {
        if (mode !== "auto") alert("Generate the campaign first before exporting to PDF.");
        reject(new Error("No campaign data"));
        return;
      }

      if (mode === "email" && !state.historyBackendUrl) {
        alert("To send the PDF by email, first connect Campaign History (paste the Apps Script Web App URL). This uploads the PDF to Drive so it can be shared via link.");
        reject(new Error("History not connected"));
        return;
      }

      let overlay = null;
      if (mode === "auto") {
        actions.showToast("Menyimpan PDF…");
      } else {
        overlay = document.createElement("div");
        overlay.style.cssText = "position:fixed; inset:0; background:rgba(0,0,0,0.55); z-index:99999; display:flex; align-items:center; justify-content:center;";
        overlay.innerHTML = `<div style="background:#fff; padding:18px 26px; border-radius:10px; font-family:Arial,Helvetica,sans-serif; font-size:14px; color:#1a1a1a;">${mode === "email" ? "Preparing email, please wait..." : "Generating PDF, please wait..."}</div>`;
        document.body.appendChild(overlay);
      }

      // Collect all image URLs to embed as pictures in the text body
      const imageUrls = [];
      if (campaignData.brand_logo_url) imageUrls.push(campaignData.brand_logo_url);
      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach((c) => {
          if (c.url_key_visual) imageUrls.push(c.url_key_visual);
          // WhatsApp LBA/TGT: every Campaign Content section has its own Key Visual / Card images.
          // The top-level key_visual/cards below only mirror section 1, so sections 2+ must be collected here.
          if (c.key_visual) imageUrls.push(c.key_visual);
          if (Array.isArray(c.extra_journeys)) {
            c.extra_journeys.forEach((ej) => {
              if (ej && ej.key_visual) imageUrls.push(ej.key_visual);
            });
          }
          if (Array.isArray(c.cards))
            c.cards.forEach((cd) => {
              if (cd && cd.image) imageUrls.push(cd.image);
            });
        });
      }
      if (campaignData.key_visual) imageUrls.push(campaignData.key_visual); // WhatsApp LBA/TGT Reguler / Performax shared visual
      if (campaignData.meta_ads && campaignData.meta_ads.mockup_key_visual) imageUrls.push(campaignData.meta_ads.mockup_key_visual);
      if (campaignData.tiktok_ads && campaignData.tiktok_ads.key_visual) imageUrls.push(campaignData.tiktok_ads.key_visual);
      if (campaignData.tiktok_ads && campaignData.tiktok_ads.mockup_image) imageUrls.push(campaignData.tiktok_ads.mockup_image);
      if (campaignData.openai_ads && campaignData.openai_ads.key_visual) imageUrls.push(campaignData.openai_ads.key_visual);
      if (campaignData.customer_journey && campaignData.customer_journey.mockup_url) imageUrls.push(campaignData.customer_journey.mockup_url); // Performax skema Click (hanya untuk gambar mockup)
      if (campaignData.customer_journey && campaignData.customer_journey.key_visual) imageUrls.push(campaignData.customer_journey.key_visual);
      if (Array.isArray(campaignData.cards)) {
        campaignData.cards.forEach((c) => {
          if (c.image) imageUrls.push(c.image);
        }); // WhatsApp LBA/TGT Carrousel
      }

      const imageMap = {};
      Promise.all(
        Array.from(new Set(imageUrls.map((u) => String(u || "").trim()).filter(Boolean))).map(async (u) => {
          const data = await actions.fetchImageAsDataURL(u);
          if (data) {
            imageMap[u] = data;
            // Also cache under the converted (direct) URL — the mockup's <img src> uses
            // this converted form, so caching both keys lets the mockup step reuse this
            // fetch instead of downloading the same image again.
            imageMap[actions.toDirectImageUrl(u)] = data;
          }
        }),
      )
        .then(() => {
          actions.buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject);
        })
        .catch((err) => {
          console.error(err);
          actions.buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject);
        });
    });
  }

  buildPdfDocument(campaignData, imageMap, overlay, JsPDF, previewElementId, mode, resolve, reject) {
    const brandName = campaignData.brand_name || "Campaign";
    const campaignType = campaignData.campaign_type || "";
    const campaignPeriod = campaignData.campaign_period && campaignData.campaign_period.trim() !== "-" ? campaignData.campaign_period : "";
    const now = new Date();
    const dateStr = ("0" + now.getDate()).slice(-2) + "/" + ("0" + (now.getMonth() + 1)).slice(-2) + "/" + now.getFullYear();

    const fileSafe = brandName.replace(/[^a-zA-Z0-9-_ ]/g, "").trim();
    const typeSafe = campaignType.replace(/[^a-zA-Z0-9-_ ]/g, "").trim();
    const periodSafe = campaignPeriod ? "_" + campaignPeriod.replace(/\//g, "-") : "";
    const pdfFilename = `CV ${fileSafe}_${typeSafe}${periodSafe}.pdf`;

    const pdf = new JsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    // Register Arial (broader Unicode coverage than the built-in Helvetica) so
    // common symbols/emoji-like characters have a better chance of rendering instead
    // of showing up blank. Full-color emoji still won't render — PDF text fonts can't
    // display color bitmap glyphs — but many monochrome symbols will.
    const PDF_FONT = "Arial";
    let pdfFont = PDF_FONT;
    try {
      pdf.addFileToVFS("Arial.ttf", assets.ARIAL_REGULAR);
      pdf.addFont("Arial.ttf", PDF_FONT, "normal");
      pdf.addFileToVFS("Arial-Bold.ttf", assets.ARIAL_BOLD);
      pdf.addFont("Arial-Bold.ttf", PDF_FONT, "bold");
      pdf.addFileToVFS("Arial-Italic.ttf", assets.ARIAL_ITALIC);
      pdf.addFont("Arial-Italic.ttf", PDF_FONT, "italic");
      pdf.addFileToVFS("Arial-BoldItalic.ttf", assets.ARIAL_BOLD_ITALIC);
      pdf.addFont("Arial-BoldItalic.ttf", PDF_FONT, "bolditalic");
    } catch (e) {
      pdfFont = "helvetica";
      console.warn("Could not register Arial font, falling back to Helvetica:", e);
    }
    // Register a monochrome emoji font (outline/black-and-white glyphs, Noto Emoji)
    // covering ~850 common emoji/symbols. Text containing these characters is drawn
    // with drawMixedText()/drawTokenRun(), which switch to this font only for those
    // glyphs (see EMOJI_FONT_CHARS below for the exact supported set).
    try {
      pdf.addFileToVFS("NotoEmojiMono.ttf", assets.NOTO_EMOJI_MONO);
      pdf.addFont("NotoEmojiMono.ttf", "NotoEmojiMono", "normal");
    } catch (e) {
      console.warn("Could not register NotoEmojiMono font:", e);
    }
    const PW = 210,
      PH = 297,
      M = 18;
    const TOP = 24; // safe top (below header)
    const BOTTOM = 16; // clean bottom margin (no footer)
    const CW = PW - M * 2;
    let y = TOP;
    let pageNum = 1;

    // ===== Design tokens (clean boxed sections, rounded corners, uniform margins, left-aligned) =====
    const ACCENT = [29, 113, 185]; // Kuponku blue (#1d71b9) for section titles & metadata
    const TEXT_DARK = [22, 26, 32]; // primary ink (#161a20)
    const TEXT_GRAY = [100, 110, 124]; // muted label gray
    const LINE_COLOR = [221, 227, 234]; // subtle inner divider (#dde3ea)
    const BOX_BORDER = [203, 213, 225]; // crisp text box border (#cbd5e1)
    const BOX_RADIUS = 2.5; // rounded corner radius (mm) for all section cards
    const BOX_PAD_X = 4.5; // horizontal padding inside each section box
    const BOX_PAD_TOP = 3.5; // top padding inside each section box
    const BOX_PAD_BOTTOM = 3; // bottom padding inside each section box
    const INNER_X = M + BOX_PAD_X;
    const INNER_CW = CW - BOX_PAD_X * 2;
    const SP = { xs: 4.5, sm: 5, md: 9, lg: 14, label: 2, card: 4.5 };
    // SP.label is the gap directly under a small caption-style label (e.g. "Caption:",
    // "Pretext:") before its content starts — kept tighter than SP.sm on purpose, since
    // that one is shared with unrelated things like between-block spacing that still
    // need the roomier value.

    // Used by repeatable Campaign Content sections (keeps the same clean blue accent).
    const SECTION_ACCENT = ACCENT;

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
    const EMOJI_FONT_BMP_STR =
      "‍‼⁉⃣™ℹ↔↕↖↗↘↙↩↪⌚⌛⌨⏏⏩⏪⏫⏬⏭⏮⏯⏰⏱⏲⏳⏸⏹⏺Ⓜ▪▫▶◀◻◼◽◾☀☁☂☃☄☎☑☔☘☢☣☦☪☮☯☸♀♂♈♉♊♋♌♍♎♏♐♑♒♓♟♠♣♥♦♨♻♾♿⚒⚔⚕⚖⚗⚙⚛⚜⚠⚡⚧⚪⚫⚰⚱⚽⚾⛄⛅⛈⛎⛏⛑⛓⛔⛰⛳⛸✂✅✉✏✒✔✖✝✡✨✳✴❄❇❌❎❓❔❕❗❤➕➖➗➡➰➿⤴⤵⬅⬆⬇⬛⬜⭐⭕〰〽㊗㊙️";
    const EMOJI_FONT_ASTRAL_STR =
      "🀄🃏🅰🅱🅾🅿🆎🆑🆒🆓🆔🆕🆖🆗🆘🆙🆚🈁🈂🈚🈯🈲🈳🈴🈵🈶🈷🈸🈹🈺🉐🉑🌀🌂🌄🌅🌈🌊🌋🌌🌍🌎🌏🌐🌑🌒🌓🌔🌕🌖🌗🌘🌙🌚🌛🌜🌝🌞🌟🌠🌡🌤🌥🌦🌧🌨🌩🌪🌫🌬🌱🌲🌳🌴🌵🌷🌸🌹🌺🌻🌼🌾🌿🍀🍁🍂🍃🍄🍽🎀🎁🎂🎃🎄🎆🎇🎈🎉🎊🎋🎍🎎🎏🎐🎑🎒🎓🎖🎗🎙🎚🎛🎞🎟🎣🎤🎥🎦🎧🎨🎩🎫🎬🎭🎮🎯🎰🎱🎲🎳🎴🎵🎶🎷🎸🎹🎺🎻🎼🎽🎾🎿🏀🏅🏆🏈🏉🏏🏐🏑🏒🏓🏔🏖🏜🏝🏞🏠🏧🏮🏵🏷🏸🏹🏺🐀🐁🐂🐃🐄🐅🐆🐇🐈🐉🐊🐋🐌🐍🐎🐏🐐🐑🐒🐓🐔🐕🐖🐗🐘🐙🐚🐛🐜🐝🐞🐟🐠🐡🐢🐣🐤🐥🐦🐧🐨🐩🐪🐫🐬🐭🐮🐯🐰🐱🐲🐳🐴🐵🐶🐷🐸🐹🐺🐻🐼🐽🐾🐿👁👆👇👈👉👍👎👑👒👓👔👕👖👗👘👙👚👛👜👝👞👟👠👡👢👾💄💉💊💌💍💎💐💙💚💛💜💟💠💡💣💥💧💪💬💭💮💯💰💱💲💳💴💵💶💷💸💹💻💼💽💾💿📀📁📂📃📄📅📆📇📈📉📊📋📌📍📎📏📐📑📒📓📔📕📖📗📘📙📚📛📜📝📞📟📠📡📢📣📤📥📦📧📨📩📪📫📬📭📮📯📰📱📲📳📴📵📶📷📸📹📺📻📼📽📿🔀🔁🔂🔃🔄🔅🔆🔇🔈🔉🔊🔋🔌🔍🔎🔏🔐🔑🔒🔓🔔🔕🔖🔗🔘🔙🔚🔛🔜🔝🔞🔟🔠🔡🔢🔣🔤🔥🔦🔧🔨🔩🔫🔬🔭🔮🔯🔰🔱🔲🔳🔴🔵🔶🔷🔸🔹🔺🔻🔼🔽🕉🕊🕎🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛🕜🕝🕞🕟🕠🕡🕢🕣🕤🕥🕦🕧🕯🕰🕳🕶🕷🕸🕹🖇🖊🖋🖌🖍🖤🖥🖨🖱🖲🖼🗂🗃🗄🗑🗒🗓🗜🗝🗞🗡🗨🗯🗳😊😍🙈🙉🙊🙏🚀🚪🚫🚬🚭🚮🚯🚰🚱🚳🚷🚸🚹🚺🚻🚼🚽🚾🚿🛁🛂🛃🛄🛅🛋🛍🛎🛏🛐🛑🛒🛗🛜🛠🛡🛰🛷🛹🛼🟠🟡🟢🟣🟤🟥🟦🟧🟨🟩🟪🟫🟰🤍🤎🤝🤩🤿🥀🥁🥅🥇🥈🥉🥊🥋🥌🥍🥎🥏🥳🥻🥼🥽🥾🥿🦀🦁🦂🦃🦄🦅🦆🦇🦈🦉🦊🦋🦌🦍🦎🦏🦐🦑🦒🦓🦔🦕🦖🦗🦘🦙🦚🦛🦜🦝🦞🦟🦠🦡🦢🦣🦤🦥🦦🦧🦨🦩🦪🦫🦬🦭🦮🦯🦺🧑🧒🧡🧢🧣🧤🧥🧦🧧🧨🧩🧪🧫🧬🧮🧯🧰🧱🧲🧳🧴🧵🧶🧷🧸🧹🧺🧻🧼🧽🧾🧿🩰🩱🩲🩳🩴🩵🩶🩷🩹🩺🩻🪀🪁🪃🪄🪅🪆🪇🪈🪐🪑🪒🪓🪔🪕🪖🪗🪘🪙🪚🪛🪜🪝🪞🪟🪠🪡🪢🪣🪤🪥🪦🪧🪨🪩🪪🪫🪬🪭🪮🪯🪰🪱🪲🪳🪴🪵🪶🪷🪸🪹🪺🪻🪼🪽🪿🫎🫏🫧";
    const EMOJI_PUA_START = 0xe000;

    const EMOJI_FONT_CHARS = new Set([...Array.from(EMOJI_FONT_BMP_STR), ...Array.from(EMOJI_FONT_ASTRAL_STR)]);
    const EMOJI_PUA_MAP = new Map(Array.from(EMOJI_FONT_ASTRAL_STR).map((ch, i) => [ch, String.fromCharCode(EMOJI_PUA_START + i)]));

    // Returns the code point jsPDF should actually draw for an emoji character.
    function toEmojiFontChar(ch) {
      return EMOJI_PUA_MAP.get(ch) || ch;
    }

    // Splits a line of text into alternating normal/emoji segments so each can be
    // drawn with the right font.
    function splitTextForEmojiFont(text) {
      const segments = [];
      let current = "";
      let currentIsEmoji = false;
      const chars = Array.from(String(text)); // iterate by code point (handles surrogate pairs)
      for (const ch of chars) {
        const isEmoji = EMOJI_FONT_CHARS.has(ch);
        // Emoji get swapped for their PUA stand-in here, since that's the form jsPDF
        // can actually resolve to a glyph (see EMOJI_PUA_MAP above).
        const out = isEmoji ? toEmojiFontChar(ch) : ch;
        if (current === "") {
          current = out;
          currentIsEmoji = isEmoji;
        } else if (isEmoji === currentIsEmoji) {
          current += out;
        } else {
          segments.push({ text: current, emoji: currentIsEmoji });
          current = out;
          currentIsEmoji = isEmoji;
        }
      }
      if (current) segments.push({ text: current, emoji: currentIsEmoji });
      return segments;
    }

    // Draws a line of text at (x, y), automatically switching to the monochrome
    // emoji font for any covered emoji characters, then restores baseFont/style.
    // Returns the total horizontal width drawn (mm).
    function drawMixedText(text, x, y, baseFont, baseStyle, fontSize) {
      if (dryRun) return 0;
      const str = String(text);
      if (!/[\u{2000}-\u{1FAFF}]/u.test(str)) {
        // Fast path: no relevant emoji present, draw normally (avoids per-char overhead)
        pdf.setFont(baseFont, baseStyle);
        pdf.setFontSize(fontSize);
        pdf.text(str, x, y);
        return pdf.getTextWidth(str);
      }
      const segments = splitTextForEmojiFont(str);
      let curX = x;
      segments.forEach((seg) => {
        pdf.setFont(seg.emoji ? "NotoEmojiMono" : baseFont, seg.emoji ? "normal" : baseStyle);
        pdf.setFontSize(fontSize);
        pdf.text(seg.text, curX, y);
        curX += pdf.getTextWidth(seg.text);
      });
      pdf.setFont(baseFont, baseStyle); // restore for whatever draws next
      return curX - x;
    }

    function extractUrlSpans(text) {
      const str = String(text || "");
      const spans = [];
      const regex = /https?:\/\/[^\s<>"']+/gi;
      let m;
      while ((m = regex.exec(str)) !== null) {
        let url = m[0].replace(/[.,;:!?)\]]+$/, "");
        if (url.length > 8) {
          spans.push({ start: m.index, end: m.index + url.length, url });
        }
      }
      return spans;
    }

    function mapWrappedLinesToUrls(rawText, lines) {
      const str = String(rawText || "");
      const spans = extractUrlSpans(str);
      if (!spans.length) return lines.map(() => []);
      let cursor = 0;
      return lines.map((line) => {
        if (!line) return [];
        while (cursor < str.length && /\s/.test(str[cursor])) cursor++;
        let idx = str.indexOf(line, cursor);
        if (idx === -1) idx = str.indexOf(line.trim(), cursor);
        if (idx === -1) idx = cursor;
        const lineStart = idx;
        const lineEnd = idx + line.length;
        cursor = lineEnd;
        const mapped = [];
        spans.forEach((sp) => {
          const s = Math.max(sp.start, lineStart);
          const e = Math.min(sp.end, lineEnd);
          if (e > s) {
            mapped.push({ subStart: s - lineStart, subEnd: e - lineStart, url: sp.url });
          }
        });
        return mapped;
      });
    }

    function drawLineWithLinks(line, x, yBaseline, baseFont, baseStyle, fontSize, lineLinks) {
      if (dryRun) return;
      if (!lineLinks || !lineLinks.length) {
        pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
        drawMixedText(line, x, yBaseline, baseFont, baseStyle, fontSize);
        return;
      }
      let curX = x;
      let pos = 0;
      lineLinks.forEach((lk) => {
        if (lk.subStart > pos) {
          const plain = line.slice(pos, lk.subStart);
          pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
          curX += drawMixedText(plain, curX, yBaseline, baseFont, baseStyle, fontSize);
        }
        const linkText = line.slice(lk.subStart, lk.subEnd);
        pdf.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
        const linkW = drawMixedText(linkText, curX, yBaseline, baseFont, baseStyle, fontSize);
        if (linkW > 0) {
          try {
            pdf.link(curX, yBaseline - fontSize * 0.35, linkW, fontSize * 0.45, { url: lk.url });
          } catch (e) { /* ignore */ }
        }
        curX += linkW;
        pos = lk.subEnd;
      });
      if (pos < line.length) {
        pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
        drawMixedText(line.slice(pos), curX, yBaseline, baseFont, baseStyle, fontSize);
      }
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
    }

    let dryRun = false;
    let openBox = null;

    function drawHeader() {
      pdf.setFont(pdfFont, "bold");
      pdf.setFontSize(11.5);
      pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
      pdf.text("CAMPAIGN VISUAL", M, 13.8);
      try {
        const props = pdf.getImageProperties(assets.KUPONKU_LOGO);
        const ratio = props.height / props.width;
        let lw = 30,
          lh = lw * ratio;
        pdf.addImage(assets.KUPONKU_LOGO, "PNG", PW - M - lw, 12.2 - lh / 2, lw, lh);
      } catch (e) {
        /* ignore */
      }
      pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]);
      pdf.setLineWidth(0.35);
      pdf.line(M, 18.5, PW - M, 18.5);
    }

    function ensureSpace(h) {
      if (dryRun) return;
      if (y + h > PH - BOTTOM) {
        if (openBox) openBox.segments.push({ page: pageNum, top: openBox.top, bottom: PH - BOTTOM });
        pdf.addPage();
        pageNum++;
        drawHeader();
        y = TOP;
        if (openBox) openBox.top = TOP;
      }
    }

    function measureHeight(fn) {
      const savedY = y;
      dryRun = true;
      try {
        fn();
      } finally {
        dryRun = false;
      }
      const h = y - savedY;
      y = savedY;
      return h;
    }

    // Renders a full section inside a sharp-cornered text box aligned strictly to
    // [M, PW - M]. Measures the section first so the whole block stays together on
    // one page (Word "keep with next" / "keep together"), only splitting if a single
    // section exceeds one full page on its own.
    function renderSection(fn) {
      const contentH = measureHeight(fn);
      const totalH = BOX_PAD_TOP + contentH + BOX_PAD_BOTTOM;
      const maxPageH = PH - TOP - BOTTOM;
      if (y + totalH > PH - BOTTOM && y > TOP) {
        if (totalH <= maxPageH || PH - BOTTOM - y < 35) {
          pdf.addPage();
          pageNum++;
          drawHeader();
          y = TOP;
        }
      }
      openBox = { top: y, segments: [] };
      y += BOX_PAD_TOP;
      fn();
      y += BOX_PAD_BOTTOM;
      openBox.segments.push({ page: pageNum, top: openBox.top, bottom: y });
      const segments = openBox.segments;
      openBox = null;

      const currentPage = pageNum;
      pdf.setDrawColor(BOX_BORDER[0], BOX_BORDER[1], BOX_BORDER[2]);
      pdf.setLineWidth(0.35);
      segments.forEach((seg) => {
        const h = seg.bottom - seg.top;
        if (h < 6) return;
        pdf.setPage(seg.page);
        pdf.roundedRect(M, seg.top, CW, h, BOX_RADIUS, BOX_RADIUS, "S");
      });
      pdf.setPage(currentPage);
      y += SP.card;
    }

    // Keeps a sub-block (such as an individual Carrousel card inside a multi-card
    // Campaign Content section) from splitting awkwardly across a page break.
    function renderSubBlock(fn) {
      if (dryRun) {
        fn();
        return;
      }
      const subH = measureHeight(fn);
      const maxPageH = PH - TOP - BOTTOM;
      if (subH <= maxPageH && y + subH > PH - BOTTOM) {
        ensureSpace(subH + 2);
      }
      fn();
    }

    function sectionTitle(txt, accent) {
      ensureSpace(22);
      const col = accent || ACCENT;
      if (!dryRun) {
        pdf.setFont(pdfFont, "bold");
        pdf.setFontSize(9.5);
        pdf.setTextColor(col[0], col[1], col[2]);
        pdf.text(txt.toUpperCase(), INNER_X, y + 3.2);
        pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]);
        pdf.setLineWidth(0.25);
        pdf.line(INNER_X, y + 5.2, INNER_X + INNER_CW, y + 5.2);
      }
      y += 8;
    }

    function kvRow(label, value, fontSize, colWidth, boldLabel, valueWeight) {
      const fs = fontSize || 10;
      const cw = colWidth || 58;
      value = value === undefined || value === null || value === "" ? "-" : String(value);
      const labelStyle = boldLabel ? "bold" : "normal";
      const valueStyle = valueWeight === "bold" ? "bold" : "normal";
      const labelColor = boldLabel ? TEXT_DARK : TEXT_GRAY;
      pdf.setFont(pdfFont, labelStyle);
      pdf.setFontSize(fs);
      pdf.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
      const labelLines = pdf.splitTextToSize(label, cw - 4);
      pdf.setFont(pdfFont, valueStyle);
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      const valueLines = pdf.splitTextToSize(value, INNER_CW - cw);
      const lineLinksList = mapWrappedLinesToUrls(value, valueLines);
      const lineH = fs * 0.5;
      const rowH = Math.max(labelLines.length, valueLines.length) * lineH + 2;
      ensureSpace(rowH);
      if (!dryRun) {
        pdf.setFont(pdfFont, labelStyle);
        pdf.setFontSize(fs);
        pdf.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
        pdf.text(labelLines, INNER_X, y + 4);
        pdf.setFontSize(fs);
        valueLines.forEach((vl, i) => {
          drawLineWithLinks(vl, INNER_X + cw, y + 4 + i * lineH, pdfFont, valueStyle, fs, lineLinksList[i]);
        });
      }
      y += rowH;
    }

    function kvInfoRow(label, value) {
      kvRow(label, value, 10, 58, false, "bold");
    }

    function paragraph(label, text) {
      if (!text) return;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      const lines = pdf.splitTextToSize(text, INNER_CW);
      const lineLinksList = mapWrappedLinesToUrls(text, lines);
      ensureSpace(SP.xs + SP.label + 5);
      y += SP.xs;
      if (!dryRun) {
        pdf.setFont(pdfFont, "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
        pdf.text(label, INNER_X, y);
      }
      y += SP.label;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      for (let i = 0; i < lines.length; i++) {
        if (i > 0) ensureSpace(5);
        if (!dryRun) {
          drawLineWithLinks(lines[i], INNER_X, y + 4, pdfFont, "normal", 10, lineLinksList[i]);
        }
        y += 5;
      }
      y += SP.sm;
    }

    function paragraphNoSplit(label, text) {
      if (!text) return;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      const lines = pdf.splitTextToSize(text, INNER_CW);
      const lineLinksList = mapWrappedLinesToUrls(text, lines);
      ensureSpace(SP.xs + SP.label + lines.length * 5 + SP.sm);
      y += SP.xs;
      if (!dryRun) {
        pdf.setFont(pdfFont, "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
        pdf.text(label, INNER_X, y);
      }
      y += SP.label;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      for (let i = 0; i < lines.length; i++) {
        if (!dryRun) {
          drawLineWithLinks(lines[i], INNER_X, y + 4, pdfFont, "normal", 10, lineLinksList[i]);
        }
        y += 5;
      }
      y += SP.sm;
    }

    function paragraphRich(label, text) {
      if (!text) return;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      const rawLines = String(text).split("\n");
      ensureSpace(SP.xs + SP.label + 5);
      y += SP.xs;
      if (!dryRun) {
        pdf.setFont(pdfFont, "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
        pdf.text(label, INNER_X, y);
      }
      y += SP.label;
      pdf.setFont(pdfFont, "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
      let isFirstLine = true;
      rawLines.forEach((raw) => {
        const line = raw.replace(/\s+$/, "");
        if (line.trim() === "") {
          y += 2;
          return;
        }
        const numMatch = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        const bulMatch = line.match(/^\s*[-•*]\s+(.*)$/);
        let marker = "",
          body = line,
          indent = 0;
        if (numMatch) {
          marker = numMatch[1] + ".";
          body = numMatch[2];
          indent = 8;
        } else if (bulMatch) {
          marker = "•";
          body = bulMatch[1];
          indent = 6;
        }
        const wrapW = INNER_CW - indent;
        const bodyLines = pdf.splitTextToSize(body, wrapW);
        const bodyLinksList = mapWrappedLinesToUrls(body, bodyLines);
        bodyLines.forEach((bl, i) => {
          if (!isFirstLine) ensureSpace(5);
          isFirstLine = false;
          if (!dryRun) {
            pdf.setFontSize(10);
            pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
            if (i === 0 && marker) {
              pdf.setFont(pdfFont, "normal");
              pdf.text(marker, INNER_X, y + 4);
            }
            drawLineWithLinks(bl, INNER_X + indent, y + 4, pdfFont, "normal", 10, bodyLinksList[i]);
          }
          y += 5;
        });
      });
      y += SP.sm;
    }

    // Splits a wording string on WhatsApp-style *bold* markers into
    // { text, bold } segments. Markers don't cross line breaks.
    function parseBoldSegments(str, bold, italic) {
      bold = !!bold;
      italic = !!italic;
      const segments = [];
      // *bold* and _italic_ (underscore only at word boundaries so URLs / snake_case stay intact).
      const regex = /\*([^*\n]+)\*|(?<![A-Za-z0-9])_([^_\n]+)_(?![A-Za-z0-9])/g;
      let lastIndex = 0;
      let m;
      while ((m = regex.exec(str)) !== null) {
        if (m.index > lastIndex) segments.push({ text: str.slice(lastIndex, m.index), bold: bold, italic: italic });
        if (m[1] !== undefined) parseBoldSegments(m[1], true, italic).forEach((x) => segments.push(x));
        else parseBoldSegments(m[2], bold, true).forEach((x) => segments.push(x));
        lastIndex = regex.lastIndex;
      }
      if (lastIndex < str.length) segments.push({ text: str.slice(lastIndex), bold: bold, italic: italic });
      return segments;
    }

    function tokenFontStyle(tok) {
      if (tok.bold && tok.italic) return "bolditalic";
      if (tok.bold) return "bold";
      if (tok.italic) return "italic";
      return "normal";
    }

    // Measures a single word/space token in the correct weight/style (used for manual
    // word-wrapping that needs to know bold/italic vs normal widths before drawing).
    function measureToken(tok, fontSize) {
      pdf.setFont(pdfFont, tokenFontStyle(tok));
      pdf.setFontSize(fontSize);
      return pdf.getTextWidth(tok.text);
    }

    // Draws one token, switching to the monochrome emoji font for any covered
    // emoji within it (reuses the same NotoEmojiMono handling as drawMixedText),
    // and to Arial normal/bold/italic/bolditalic for the rest. Returns the width consumed.
    function drawTokenRun(tok, x, yPos, fontSize) {
      const baseStyle = tokenFontStyle(tok);
      const segments = splitTextForEmojiFont(tok.text);
      let curX = x;
      segments.forEach((seg) => {
        pdf.setFont(seg.emoji ? "NotoEmojiMono" : pdfFont, seg.emoji ? "normal" : baseStyle);
        pdf.setFontSize(fontSize);
        pdf.text(seg.text, curX, yPos);
        curX += pdf.getTextWidth(seg.text);
      });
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
      if (!dryRun) {
        pdf.setFont(pdfFont, "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
        pdf.text(label, INNER_X, y);
      }
      y += SP.label;
      pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);

      const hardLines = String(text).split(/\r?\n/);
      let isFirstLine = true;
      hardLines.forEach((hardLine) => {
        if (hardLine.trim() === "") {
          if (!isFirstLine) ensureSpace(5);
          y += 5;
          isFirstLine = false;
          return;
        }
        const segments = parseBoldSegments(hardLine);
        const tokens = [];
        segments.forEach((seg) => {
          (seg.text.split(/(\s+)/) || []).forEach((p) => {
            if (p.length > 0) {
              if (!/^\s+$/.test(p) && measureToken({ text: p, bold: seg.bold, italic: seg.italic }, fontSize) > INNER_CW) {
                pdf.setFont(pdfFont, tokenFontStyle({ bold: seg.bold, italic: seg.italic }));
                pdf.setFontSize(fontSize);
                pdf.splitTextToSize(p, INNER_CW).forEach((chunk) => {
                  if (chunk) tokens.push({ text: chunk, bold: seg.bold, italic: seg.italic });
                });
              } else {
                tokens.push({ text: p, bold: seg.bold, italic: seg.italic });
              }
            }
          });
        });

        const wrappedLines = [];
        let currentTokens = [];
        let currentWidth = 0;
        tokens.forEach((tok) => {
          const isSpace = /^\s+$/.test(tok.text);
          const w = measureToken(tok, fontSize);
          if (currentWidth + w > INNER_CW && currentTokens.length > 0 && !isSpace) {
            wrappedLines.push(currentTokens);
            currentTokens = [];
            currentWidth = 0;
          }
          if (currentTokens.length === 0 && isSpace) return; // don't start a line with a space
          currentTokens.push(tok);
          currentWidth += w;
        });
        if (currentTokens.length) wrappedLines.push(currentTokens);
        if (wrappedLines.length === 0) wrappedLines.push([]);

        const plainHardLine = wrappedLines.map((lt) => lt.map((t) => t.text).join(""));
        const rawPlain = tokens.map((t) => t.text).join("");
        const lineLinksList = mapWrappedLinesToUrls(rawPlain, plainHardLine);

        wrappedLines.forEach((lineTokens, lineIdx) => {
          if (!isFirstLine) ensureSpace(5);
          isFirstLine = false;
          if (!dryRun) {
            pdf.setFontSize(fontSize);
            pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
            let curX = INNER_X;
            lineTokens.forEach((tok) => {
              curX += drawTokenRun(tok, curX, y + 4, fontSize);
            });
            const links = lineLinksList[lineIdx] || [];
            if (links.length) {
              const lineStr = plainHardLine[lineIdx];
              links.forEach((lk) => {
                pdf.setFont(pdfFont, "normal");
                pdf.setFontSize(fontSize);
                const xOff = pdf.getTextWidth(lineStr.slice(0, lk.subStart));
                const linkW = pdf.getTextWidth(lineStr.slice(lk.subStart, lk.subEnd));
                if (linkW > 0) {
                  try {
                    pdf.link(INNER_X + xOff, y + 4 - fontSize * 0.35, linkW, fontSize * 0.45, { url: lk.url });
                  } catch (e) { /* ignore */ }
                }
              });
            }
          }
          y += 5;
        });
      });
      y += SP.sm;
    }

    function embedImage(url, maxWmm) {
      const data = actions.getCachedImage(imageMap, url);
      if (!data) return;
      try {
        const props = pdf.getImageProperties(data);
        const fmt = (props.fileType || "JPEG").toUpperCase();
        const ratio = props.height / props.width;
        let w = Math.min(maxWmm, INNER_CW);
        let h = w * ratio;
        const maxH = 80;
        if (h > maxH) {
          h = maxH;
          w = h / ratio;
        }
        ensureSpace(h + 4);
        if (!dryRun) {
          pdf.addImage(data, fmt, INNER_X, y, w, h, undefined, "FAST");
          pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]);
          pdf.setLineWidth(0.3);
          pdf.rect(INNER_X, y, w, h);
        }
        y += h + 4;
      } catch (e) {
        console.warn("embedImage failed", e);
      }
    }

    // Draws a small gray label (e.g. "Key Visual:") directly followed by its image,
    // reserving space for BOTH together up front. This prevents the label being
    // stranded at the bottom of one page while the image gets pushed to the next.
    function embedImageWithLabel(url, label, maxWmm) {
      const data = actions.getCachedImage(imageMap, url);
      if (!data) return;
      try {
        const props = pdf.getImageProperties(data);
        const fmt = (props.fileType || "JPEG").toUpperCase();
        const ratio = props.height / props.width;
        let w = Math.min(maxWmm, INNER_CW);
        let h = w * ratio;
        const maxH = 80;
        if (h > maxH) {
          h = maxH;
          w = h / ratio;
        }

        ensureSpace(SP.label + h + 4);
        if (!dryRun) {
          pdf.setFont(pdfFont, "bold");
          pdf.setFontSize(8.5);
          pdf.setTextColor(TEXT_GRAY[0], TEXT_GRAY[1], TEXT_GRAY[2]);
          pdf.text(label.toUpperCase(), INNER_X, y + 3);
        }
        y += SP.label + 2;

        if (!dryRun) {
          pdf.addImage(data, fmt, INNER_X, y, w, h, undefined, "FAST");
          pdf.setDrawColor(LINE_COLOR[0], LINE_COLOR[1], LINE_COLOR[2]);
          pdf.setLineWidth(0.3);
          pdf.rect(INNER_X, y, w, h);
        }
        y += h + 4;
      } catch (e) {
        console.warn("embedImageWithLabel failed", e);
      }
    }

    // ===== HEADER (page 1) =====
    drawHeader();
    y = TOP;

    // ===== Brand summary hero card: brand name & campaign meta (left) + brand logo (right) =====
    const brandBlockTop = y;
    const brandLogoData = actions.getCachedImage(imageMap, campaignData.brand_logo_url);
    let logoInfo = null;
    if (brandLogoData) {
      try {
        const props = pdf.getImageProperties(brandLogoData);
        const fmt = (props.fileType || "PNG").toUpperCase();
        const ratio = props.height / props.width;
        let lw = 34,
          lh = lw * ratio;
        const maxLH = 14;
        if (lh > maxLH) {
          lh = maxLH;
          lw = lh / ratio;
        }
        logoInfo = { data: brandLogoData, fmt, lw, lh };
      } catch (e) {
        /* ignore */
      }
    }

    const brandPadX = BOX_PAD_X + 1.5;
    const brandPadY = 4;
    const leftMaxW = logoInfo ? CW - brandPadX * 2 - logoInfo.lw - 6 : CW - brandPadX * 2;
    const displayCampaignType = campaignType === "Kuponku SMS" && campaignData.service_type ? `${campaignType} (${campaignData.service_type})` : campaignType;
    const tagLine = displayCampaignType + (campaignPeriod ? "   |   " + campaignPeriod : "");

    pdf.setFont(pdfFont, "bold");
    pdf.setFontSize(15);
    const brandLines = pdf.splitTextToSize(brandName, leftMaxW);
    pdf.setFont(pdfFont, "bold");
    pdf.setFontSize(9);
    const tagLines = pdf.splitTextToSize(tagLine, leftMaxW);

    const brandLineH = 6.2;
    const tagLineH = 4.2;
    const metaGap = 1.6;
    const leftBlockH = brandLines.length * brandLineH + metaGap + tagLines.length * tagLineH;
    const bandH = Math.max(leftBlockH, logoInfo ? logoInfo.lh : 0) + brandPadY * 2;

    // Clean summary card with subtle tint, rounded border, and inset Kuponku-blue accent pill
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(BOX_BORDER[0], BOX_BORDER[1], BOX_BORDER[2]);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(M, brandBlockTop, CW, bandH, BOX_RADIUS, BOX_RADIUS, "FD");
    pdf.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    pdf.roundedRect(M + 2.2, brandBlockTop + 3, 1.1, Math.max(2, bandH - 6), 0.55, 0.55, "F");

    // Left text block (vertically centered inside card)
    const textStartY = brandBlockTop + (bandH - leftBlockH) / 2;
    const textX = M + brandPadX + 1;
    pdf.setFont(pdfFont, "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(TEXT_DARK[0], TEXT_DARK[1], TEXT_DARK[2]);
    brandLines.forEach((line, idx) => {
      pdf.text(line, textX, textStartY + 4.8 + idx * brandLineH);
    });

    const tagStartY = textStartY + brandLines.length * brandLineH + metaGap + 3.1;
    pdf.setFont(pdfFont, "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    tagLines.forEach((line, idx) => {
      pdf.text(line, textX, tagStartY + idx * tagLineH);
    });

    // Right brand logo (vertically centered inside card)
    if (logoInfo) {
      try {
        const logoX = PW - M - BOX_PAD_X - logoInfo.lw;
        const logoY = brandBlockTop + (bandH - logoInfo.lh) / 2;
        pdf.addImage(logoInfo.data, logoInfo.fmt, logoX, logoY, logoInfo.lw, logoInfo.lh, undefined, "FAST");
      } catch (e) {
        /* ignore */
      }
    }

    y = brandBlockTop + bandH + SP.card;

    // ===== Brand Information ===== (skipped for SMS LBA/Targeted, Medsos, and WhatsApp LBA/TGT, which have their own dedicated sections below)
    const isLbaType = campaignData.campaign_type === "SMS LBA/TGT" || campaignData.campaign_type === "SMS LBA" || campaignData.campaign_type === "SMS Targeted";
    const isMedsosType = campaignData.campaign_type === "Medsos";
    const isWlType = campaignData.campaign_type === "WhatsApp LBA" || campaignData.campaign_type === "WhatsApp Targeted";
    const skipGenericSections = isLbaType || isMedsosType || isWlType;
    if (!skipGenericSections) {
      renderSection(() => {
        sectionTitle("Brand Information");
        if (campaignData.pt_name) kvInfoRow("Company Name", campaignData.pt_name);
        kvInfoRow("Brand Name", campaignData.brand_name);
        kvInfoRow("MID", campaignData.mid);
        kvInfoRow("Brand Masking", campaignData.brand_masking);
      });

      // ===== Campaign Details =====
      renderSection(() => {
        sectionTitle("Campaign Details");
        if (campaignData.service_type) kvRow("Service Type", campaignData.service_type);
        if (campaignData.invoice_number !== undefined) kvRow("Invoice Number", campaignData.invoice_number);
        kvRow("Payment Method", campaignData.payment_method);
        if (campaignType === "Kuponku Performax") kvRow("Scheme", campaignData.scheme || "Redeem");
        if (campaignData.price !== undefined) kvRow("Price", campaignData.price);
        kvRow("Campaign Period", campaignPeriod);
        if (campaignData.broadcast_time) kvRow("Broadcast Time", campaignData.broadcast_time);
        if (campaignData.location) kvRow("Location", campaignData.location);
        if (campaignData.max_redeem) kvRow("Max Redeem", campaignData.max_redeem);
        if (campaignData.whitelist) kvRow("Whitelist", campaignData.whitelist);
      });
    }

    // ===== Campaign Content (SMS type) =====
    if (!skipGenericSections && Array.isArray(campaignData.campaign_contents)) {
      campaignData.campaign_contents.forEach((c, idx) => {
        renderSection(() => {
          sectionTitle("CO " + (idx + 1), SECTION_ACCENT);
          if (c.url_key_visual) {
            embedImageWithLabel(c.url_key_visual, "Key Visual:", 75);
          }
          paragraphNoSplit("Wording SMS (" + (c.wording_sms ? c.wording_sms.length : 0) + " char):", c.wording_sms);
          if (c.highlight_text) kvRow("Highlight Text", c.highlight_text);
          paragraphRich("Syarat & Ketentuan:", c.syarat_ketentuan);
          kvRow("Outlet", c.outlet);
          if (c.floating_whatsapp && c.floating_whatsapp.enabled) {
            kvRow("Floating WhatsApp", c.floating_whatsapp.number);
            if (c.floating_whatsapp.pretext) kvRow("Pretext", c.floating_whatsapp.pretext);
          }
        });
      });
    }

    // Performax can contain several checked campaign types in one campaign.
    // Render every selected type and its content explicitly in the PDF.
    if (campaignType === "Kuponku Performax" && Array.isArray(campaignData.selected_channels)) {
      const labels = { sms: "SMS", "meta-ads": "Meta Ads", "tiktok-ads": "TikTok Ads", "google-ads": "Google Ads", "openai-ads": "OpenAI Ads" };
      renderSection(() => {
        sectionTitle("Campaign Type");
        kvRow("Selected Channels", campaignData.selected_channels.map((key) => labels[key] || key).join(", "));
        // Key Visual bersama Meta Ads / Google Ads ditampilkan di sini (sama seperti di web app).
        kvRow("Key Visual URL", campaignData.key_visual);
      });
      campaignData.selected_channels.forEach((key) => {
        const data = key === "sms" ? campaignData.sms : key === "meta-ads" ? campaignData.meta_ads : key === "tiktok-ads" ? campaignData.tiktok_ads : key === "google-ads" ? campaignData.google_ads : campaignData.openai_ads;
        if (!data) return;
        renderSection(() => {
          sectionTitle(labels[key] || key);
          if (key === "sms") {
            if (data.broadcast_time) kvRow("Broadcast Time", data.broadcast_time);
            if (data.whitelist_numbers) kvRow("Whitelist Numbers", data.whitelist_numbers);
            paragraph("Wording SMS (" + (data.wording ? data.wording.length : 0) + " char):", data.wording);
            kvRow("Outlet", data.outlet);
          } else if (key === "meta-ads") {
            kvRow("Caption", data.caption);
          } else if (key === "tiktok-ads") {
            kvRow("Caption", data.caption);
          } else if (key === "google-ads") {
            const numbered = (values) =>
              (values || [])
                .map((value) => String(value || "").trim())
                .filter(Boolean)
                .map((value, index) => `${index + 1}. ${value}`)
                .join("\n");
            kvRow("Headline", numbered(data.headlines));
            kvRow("Long Headline", numbered(data.long_headlines));
            kvRow("Description", numbered(data.descriptions));
          } else if (key === "openai-ads") {
            kvRow("Title / Headline", data.title);
            kvRow("Description", data.description);
          }
        });
      });
      if (campaignData.customer_journey) {
        renderSection(() => {
          sectionTitle("Landing Page", SECTION_ACCENT);
          kvRow("Key Visual URL", campaignData.customer_journey.key_visual);
          paragraphRich("Syarat & Ketentuan:", campaignData.customer_journey.terms);
          kvRow("Highlight Text", campaignData.customer_journey.highlight_text);
          if (campaignData.scheme === "Click") kvRow("CTA URL", campaignData.customer_journey.cta_url);
        });
      }
    }
    // ===== SMS LBA / Targeted type =====
    if (isLbaType) {
      renderSection(() => {
        sectionTitle("Brand Information");
        if (campaignData.pt_name) kvInfoRow("Company Name", campaignData.pt_name);
        kvInfoRow("Brand Name", campaignData.brand_name);
        kvInfoRow("MID", campaignData.mid);
      });

      renderSection(() => {
        sectionTitle("Campaign Details");
        kvRow("Invoice Number", campaignData.invoice_number);
        kvRow("Price per Impression", campaignData.price_impression);
      });

      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach((c, idx) => {
          renderSection(() => {
            sectionTitle("Campaign Content " + (idx + 1) + " (" + c.campaign_type + ")", SECTION_ACCENT);
            kvRow("Sender", c.sender);
            paragraphNoSplit("Wording (" + (c.wording_length || 0) + " char):", c.wording);
            kvRow("ARPU", c.arpu);
            kvRow("Impressions", c.impression);
            kvRow("Delivery Date", c.delivery_date);
            kvRow("Delivery Time", c.delivery_time);
            kvRow("Gender", c.gender);
            kvRow("Age", c.age);
            kvRow("Location", c.location);
            if (c.sub_type === "LBA") kvRow("Long-Lat", c.long_lat);
            kvRow("UAT Number", c.uat_number);
            kvRow("Whitelist Number", c.whitelist_number);
          });
        });
      }
    }

    // ===== Medsos type =====
    if (isMedsosType) {
      renderSection(() => {
        sectionTitle("Brand Information");
        if (campaignData.pt_name) kvInfoRow("Company Name", campaignData.pt_name);
        kvInfoRow("Brand Name", campaignData.brand_name);
        kvInfoRow("MID", campaignData.mid);
      });

      renderSection(() => {
        sectionTitle("Campaign Details");
        kvRow("Invoice Number", campaignData.invoice_number);
        kvRow("Campaign Goal", campaignData.goal_campaign);
        kvRow("Campaign Period", campaignPeriod);
        kvRow("Placement", campaignData.placement);
        if (campaignData.link_fanpage) kvRow("Fanpage Link", campaignData.link_fanpage);
      });
      // Note: each Campaign Content section's Customer Journey (Key Visual/Caption) is
      // intentionally NOT shown as text here — it's mockup-only data; the "Campaign
      // Mockup — Customer Journey" phones further down (one per section) represent it
      // visually instead.

      if (Array.isArray(campaignData.campaign_contents)) {
        campaignData.campaign_contents.forEach((c, idx) => {
          renderSection(() => {
            sectionTitle("Campaign Content " + (idx + 1), SECTION_ACCENT);
            if (c.link_content) kvRow("Content Link", c.link_content);
            kvRow("Location", c.location);
            kvRow("Budget", c.budget);
            if (c.budget_description) kvRow("Budget Notes", c.budget_description);
            kvRow("Gender", c.gender);
            kvRow("Age", c.age);
            kvRow("CTA Type", c.cta_type);
            if (c.cta_type === "Profil Instagram") kvRow("Instagram Profile Link", c.instagram_profile_link);
            else kvRow("CTA Value", c.cta_value);
            if (c.cta_type === "WhatsApp" && c.pretext) kvRow("Pretext", c.pretext);
            (c.extra_ctas || []).forEach((x, i) => {
              kvRow("CTA " + (i + 2) + " Type", x.cta_type);
              kvRow("CTA " + (i + 2) + " Value", x.cta_value);
              if (x.cta_type === "WhatsApp" && x.pretext) kvRow("CTA " + (i + 2) + " Pretext", x.pretext);
            });
            kvRow("Keyword", c.keyword);
          });
        });
      }
    }

    // ===== WhatsApp LBA/TGT type =====
    if (isWlType) {
      renderSection(() => {
        sectionTitle("Brand Information");
        if (campaignData.pt_name) kvInfoRow("Company Name", campaignData.pt_name);
        kvInfoRow("Brand Name", campaignData.brand_name);
        kvInfoRow("MID", campaignData.mid);
      });

      renderSection(() => {
        sectionTitle("Campaign Details");
        kvRow("Masking", campaignData.masking);
        kvRow("Invoice Number", campaignData.invoice_number);
        kvRow("Price per Impression", campaignData.price_impression);
        kvRow("Budget", campaignData.budget);
        kvRow("Impressions", campaignData.impression);
        kvRow("UAT Number", campaignData.uat_number);
        kvRow("Whitelist Number", campaignData.whitelist_number);
      });

      // Profiling — only shown if present, and only individual fields that are non-empty
      if (campaignData.profiling) {
        const p = campaignData.profiling;
        const hasAny = p.gender || p.age || p.arpu || p.operating_system || p.card_brand || p.religion;
        if (hasAny) {
          renderSection(() => {
            sectionTitle("Profiling");
            if (p.gender) kvRow("Gender", p.gender);
            if (p.age) kvRow("Age", p.age);
            if (p.arpu) kvRow("ARPU", p.arpu);
            if (p.operating_system) kvRow("Operating System", p.operating_system);
            if (p.card_brand) kvRow("Card Brand", p.card_brand);
            if (p.religion) kvRow("Religion", p.religion);
          });
        }
      }

      // Legacy campaigns (saved before multi-section support) stored a single content
      // block flat on the campaign object — render those as a one-item list, minus the
      // campaign-level `impression` so it isn't repeated as a per-section figure.
      const wlContents = Array.isArray(campaignData.campaign_contents) && campaignData.campaign_contents.length ? campaignData.campaign_contents : [Object.assign({}, campaignData, { impression: "" })];

      wlContents.forEach((ct, idx) => {
        renderSection(() => {
          sectionTitle("Campaign Content " + (idx + 1) + " — " + (campaignData.format || "Reguler"), SECTION_ACCENT);

          if (campaignData.format === "Carrousel") {
            paragraphWording("Campaign Wording (" + (ct.wording_length || 0) + " char):", ct.wording);
            kvRow("Campaign Period", Array.isArray(ct.campaign_dates) ? ct.campaign_dates.join(", ") : "");
            kvRow("Location", ct.location);
            if (campaignData.wl_type === "LBA" && ct.long_lat) kvRow("Long-Lat", ct.long_lat);
            kvRow("Blast Time", ct.blast_time);
            kvRow("Impressions", ct.impression);
            y += 4;

            (ct.cards || []).forEach((c, cIdx) => {
              renderSubBlock(() => {
                sectionTitle("Card " + (cIdx + 1));
                if (c.image) {
                  embedImageWithLabel(c.image, "Campaign Image:", 75);
                }
                paragraphWording("Promo Wording:", c.promo_wording);
                (c.buttons || []).forEach((b, i) => {
                  kvRow("Button " + (i + 1) + " Text", b.text);
                  if (b.cta) kvRow("Button " + (i + 1) + " CTA", b.cta);
                });
                y += 4;
              });
            });
          } else {
            if (ct.key_visual) {
              embedImageWithLabel(ct.key_visual, "Key Visual:", 75);
            }
            paragraphWording("Campaign Wording (" + (ct.wording_length || 0) + " char):", ct.wording);
            kvRow("Campaign Period", Array.isArray(ct.campaign_dates) ? ct.campaign_dates.join(", ") : "");
            kvRow("Location", ct.location);
            if (campaignData.wl_type === "LBA" && ct.long_lat) kvRow("Long-Lat", ct.long_lat);
            kvRow("Blast Time", ct.blast_time);
            kvRow("Impressions", ct.impression);
            (ct.buttons || []).forEach((b, i) => {
              kvRow("Button " + (i + 1) + " Text", b.text);
              if (b.cta) kvRow("Button " + (i + 1) + " CTA", b.cta);
            });
            y += 4;
          }
        });
      });
    }

    function finishSaveTextOnly() {
      if (mode === "email") {
        // Email mode: skip local download, upload to Drive, then open Outlook compose
        try {
          const pdfBase64 = pdf.output("datauristring").split(",")[1];
          actions.saveCampaignToHistory(campaignData, pdfBase64, pdfFilename).then((res) => {
            if (overlay && overlay.parentNode) document.body.removeChild(overlay);
            if (res && res.success && res.pdfLink) {
              actions.openOutlookComposeForCampaign(campaignData, res.pdfLink);
              resolve({ driveLink: res.pdfLink });
            } else {
              alert("Failed to upload PDF to Drive. Please check your Campaign History connection and try again.");
              reject(new Error("Upload failed"));
            }
          });
        } catch (e) {
          console.warn("Could not prepare campaign for email:", e);
          if (overlay && overlay.parentNode) document.body.removeChild(overlay);
          alert("Failed to prepare the PDF for email.");
          reject(e);
        }
        return;
      }

      if (mode === "auto") {
        // Silent mode: no local download. Cache a blob URL for instant "Preview PDF",
        // and (if Campaign History is connected) upload to Drive + append to History in the background.
        let blobUrl = null;
        try {
          blobUrl = pdf.output("bloburl");
        } catch (e) {
          console.warn("Could not create blob URL", e);
        }

        let driveLinkPromise = Promise.resolve(null);
        if (state.historyBackendUrl) {
          try {
            const pdfBase64 = pdf.output("datauristring").split(",")[1];
            driveLinkPromise = actions
              .saveCampaignToHistory(campaignData, pdfBase64, pdfFilename)
              .then((res) => {
                if (res && res.success && res.pdfLink) {
                  actions.showToast("Tersimpan ke Drive & Riwayat");
                  return res.pdfLink;
                }
                actions.showToast("Gagal menyimpan ke Riwayat Campaign", true);
                return null;
              })
              .catch(() => {
                actions.showToast("Gagal menyimpan ke Riwayat Campaign", true);
                return null;
              });
          } catch (e) {
            console.warn("Could not prepare campaign for auto-save:", e);
          }
        }

        // Resolve right away so "Preview PDF" is instant; the Drive upload keeps running in the
        // background and is exposed as uploadPromise (autoGenerateAndSavePDF waits on it for Send Email).
        resolve({ blobUrl, uploadPromise: driveLinkPromise });
        return;
      }

      // Legacy 'download' mode: save file locally + auto-save to history in the background
      pdf.save(pdfFilename);
      try {
        const pdfBase64 = pdf.output("datauristring").split(",")[1];
        actions.saveCampaignToHistory(campaignData, pdfBase64, pdfFilename);
      } catch (e) {
        console.warn("Could not prepare campaign for history save:", e);
      }
      if (overlay && overlay.parentNode) document.body.removeChild(overlay);
      resolve({});
    }

    // ===== Customer Journey mockup as an image on a new page =====
    const sourceEl = document.getElementById(previewElementId);
    const mockupEl = sourceEl ? sourceEl.querySelector(".mockup-section") : null;

    if (!mockupEl) {
      finishSaveTextOnly();
      return;
    }

    // Record each phone frame's natural on-screen height (as the user sees it in the
    // live Customer Journey preview) BEFORE we override heights in the clone below.
    // We restore these as a floor later, so the flattened PDF snapshot keeps the same
    // proportions as the preview instead of collapsing to just the text height.
    const originalFrameHeights = Array.from(mockupEl.querySelectorAll(".phone-frame")).map((el) => el.offsetHeight);

    const mockupHost = document.createElement("div");
    mockupHost.style.cssText = "position:absolute; top:0; left:0; width:794px; z-index:99998; background:#ffffff; padding:4px 0; font-family:Arial,Helvetica,sans-serif;";
    const clone = mockupEl.cloneNode(true);
    const isPerformaxSnapshot = !!clone.querySelector(".performax-mockup-stage");
    // Tighten spacing inside the cloned mockup section
    clone.style.margin = "0";
    clone.style.padding = "0";
    clone.style.border = "none";
    const ms = clone.querySelector(".mockup-scroll");
    if (ms) {
      ms.style.overflowX = "visible";
      ms.style.flexWrap = "wrap";
      ms.style.justifyContent = "flex-start";
      ms.style.alignItems = "flex-start";
      ms.style.paddingTop = "0";
    }
    const hint = clone.querySelector(".mockup-hint");
    if (hint) hint.style.marginBottom = "4px";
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
      clone.querySelectorAll(".performax-mockup-stage .phone").forEach((el) => {
        el.style.zoom = "1";
      });
      clone.querySelectorAll(".performax-mockup-row").forEach((el) => {
        el.style.gap = "6px";
      });
      const journeyRow = clone.querySelector(".performax-journey-row");
      if (journeyRow) journeyRow.style.overflow = "visible";
    } else {
      clone.querySelectorAll(".phone-frame").forEach((el) => {
        el.style.height = "auto";
      });
      clone.querySelectorAll(".phone-screen").forEach((el) => {
        el.style.height = "auto";
      });
      clone.querySelectorAll(".wa-chat-bg, .sms-bubble-area, .lp-scroll").forEach((el) => {
        el.style.overflow = "visible";
        el.style.maxHeight = "none";
        el.style.flex = "none";
      });
    }
    mockupHost.appendChild(clone);
    document.body.appendChild(mockupHost);
    window.scrollTo(0, 0);

    actions
      .inlineImagesAsDataURLs(mockupHost, imageMap)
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
              base: "https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/",
              folder: "svg",
              ext: ".svg",
            });
            clone.querySelectorAll("img.emoji").forEach((img) => {
              img.style.width = "1em";
              img.style.height = "1em";
              img.style.display = "inline";
              img.style.verticalAlign = "-.1em";
            });
          } catch (e) {
            console.warn("Twemoji parse failed:", e);
          }
        }
      })
      .then(() => actions.waitForImages(mockupHost))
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
        const frames = Array.from(clone.querySelectorAll(".phone-frame"));
        if (frames.length) {
          const targetH = Math.max(...frames.map((el, i) => Math.max(el.offsetHeight, originalFrameHeights[i] || 0)));
          frames.forEach((el, i) => {
            // Keep Performax's five journey phones at their original 150:310 ratio.
            // Long landing-page content must scroll/clip inside the screen, not
            // stretch every phone vertically in the exported PDF.
            // Semua hp Performax (baris channel + baris journey) dipaksa sama: 310px.
            const isPerformaxPhone = !!el.closest(".performax-mockup-stage");
            el.style.height = (isPerformaxPhone ? 310 : targetH) + "px";
            const screen = el.querySelector(".phone-screen");
            if (screen) screen.style.height = "100%";
          });
        }
      })
      .then(() => {
        // Measure every clickable link's position now, while the mockup is still
        // attached to the DOM and its layout has settled (images loaded, etc.).
        // We'll use these to overlay real clickable regions on top of the flattened
        // screenshot below, since html2canvas produces a static (non-clickable) image.
        const hostRect = mockupHost.getBoundingClientRect();
        const linkRects = Array.from(mockupHost.querySelectorAll("a[href]")).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            href: el.getAttribute("href"),
            x: r.left - hostRect.left,
            y: r.top - hostRect.top,
            w: r.width,
            h: r.height,
          };
        });
        return html2canvas(mockupHost, { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false }).then((canvas) => ({ canvas, hostRect, linkRects }));
      })
      .then(({ canvas, hostRect, linkRects }) => {
        const imgData = canvas.toDataURL("image/jpeg", 0.92);
        pdf.addPage();
        drawHeader();
        let yy = TOP - 2; // sit cleanly below the header divider line
        const availH = PH - BOTTOM - yy;
        const imgW = PW - M * 2;
        let drawW = imgW;
        let drawH = (canvas.height * drawW) / canvas.width;
        if (drawH > availH) {
          drawH = availH;
          drawW = (canvas.width * drawH) / canvas.height;
        }
        pdf.addImage(imgData, "JPEG", M, yy, drawW, drawH);

        // Overlay real clickable regions (e.g. "Chat On WhatsApp", WhatsApp CTA
        // buttons, auto-linked URLs in SMS wording) on top of the screenshot, mapped
        // proportionally from their measured DOM position into PDF mm coordinates.
        linkRects.forEach((lr) => {
          if (!lr.href || lr.href === "#" || !hostRect.width || !hostRect.height) return;
          const px = M + (lr.x / hostRect.width) * drawW;
          const py = yy + (lr.y / hostRect.height) * drawH;
          const pw = (lr.w / hostRect.width) * drawW;
          const ph = (lr.h / hostRect.height) * drawH;
          try {
            pdf.link(px, py, pw, ph, { url: lr.href });
          } catch (e) {
            console.warn("Could not add PDF link overlay:", e);
          }
        });

        if (mockupHost.parentNode) document.body.removeChild(mockupHost);
        finishSaveTextOnly();
      })
      .catch((err) => {
        console.error(err);
        if (mockupHost.parentNode) document.body.removeChild(mockupHost);
        finishSaveTextOnly();
      });
  }

  downloadPDF() {
    if (!window.campaignData) {
      alert("Generate campaign first");
      return;
    }
    actions.exportPreviewToPDF("preview", window.campaignData);
  }
}
