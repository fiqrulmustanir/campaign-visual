import { assets } from './runtime.js';

/** Loads bundled fonts and branding once for the browser PDF renderer. */
export class PdfAssets {
  async load() {
    const manifest = {
  "PDF_BG_COVER": {
    "path": "../pdf/pdf_bg_cover.jpg",
    "mime": "image/jpeg"
  },
  "PDF_BG_CONTENT": {
    "path": "../pdf/pdf_bg_content.jpg",
    "mime": "image/jpeg"
  },
  "KUPONKU_LOGO": {
    "path": "../pdf/kuponku_logo.png",
    "mime": "image/png"
  },
  "OUTFIT_REGULAR": {
    "path": "../pdf/outfit_regular.ttf",
    "mime": null
  },
  "OUTFIT_BOLD": {
    "path": "../pdf/outfit_bold.ttf",
    "mime": null
  },
  "NOTO_EMOJI_MONO": {
    "path": "../pdf/noto_emoji_mono.ttf",
    "mime": null
  }
};
    await Promise.all(Object.entries(manifest).map(async ([key, entry]) => {
      const response = await fetch(new URL(entry.path, import.meta.url));
      if (!response.ok) throw new Error('Tidak dapat memuat aset PDF: ' + key);
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      }
      const base64 = btoa(binary);
      assets[key] = entry.mime ? 'data:' + entry.mime + ';base64,' + base64 : base64;
    }));
  }
}
