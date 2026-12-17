/**
 * Google Apps Script backend untuk Campaign Generator (Kuponku).
 * Pasang di spreadsheet: Extensions -> Apps Script -> tempel ke Code.gs.
 *
 * Spreadsheet target:
 * https://docs.google.com/spreadsheets/d/1zDE6dlQmKZrlPoc2bUTDmDyssULYCoB_d9eHr4uigYI/edit
 */

const CONFIG = {
  SPREADSHEET_ID: '1zDE6dlQmKZrlPoc2bUTDmDyssULYCoB_d9eHr4uigYI',
  SHEET_NAME: 'History',
  BRANDLIST_SHEET_NAME: 'Brandlist',
  DRIVE_FOLDER_NAME: 'Campaign Generator PDFs',
  // Opsional: isi ID folder Drive tertentu jika tidak ingin auto-create di root Drive.
  DRIVE_FOLDER_ID: '',
};

const HEADERS = [
  'id',
  'timestamp',
  'brand_name',
  'campaign_type',
  'campaign_period',
  'pdf_link',
  'pdf_file_id',
  'campaign_json',
  'created_by',
];

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'list';

    if (action === 'list') {
      return jsonResponse({ success: true, list: listCampaigns_() });
    }

    if (action === 'get') {
      const id = params.id || '';
      if (!id) return jsonResponse({ success: false, error: 'Parameter id wajib diisi.' });
      const campaign = getCampaignById_(id);
      if (!campaign) return jsonResponse({ success: false, error: 'Campaign tidak ditemukan.' });
      return jsonResponse({ success: true, campaign: campaign });
    }

    return jsonResponse({ success: false, error: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    if (payload.action === 'addBrand') {
      return jsonResponse(addBrand_(payload.brand));
    }

    if (payload.deleteId) {
      return jsonResponse(deleteCampaign_(payload.deleteId));
    }

    if (payload.campaignData) {
      return jsonResponse(saveCampaign_(payload));
    }

    return jsonResponse({ success: false, error: 'Payload tidak valid.' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message || String(err) });
  }
}

function addBrand_(brand) {
  if (!brand || !brand.name || !brand.mid) {
    return { success: false, error: 'Nama Brand dan MID wajib diisi.' };
  }
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheetByName(CONFIG.BRANDLIST_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.BRANDLIST_SHEET_NAME);
    sheet.appendRow(['No', 'Nama PT', 'Nama Brand', 'MID', 'Brand_Display', 'Brand_logo_url', 'Brand_masking']);
    sheet.setFrozenRows(1);
  }
  const lastRow = Math.max(sheet.getLastRow(), 1);
  const rows = sheet.getRange(1, 1, lastRow, 4).getValues();
  let lastFilledRow = 1; // baris 1 adalah header
  for (let i = 1; i < rows.length; i++) {
    const brandVal = String(rows[i][2] || '').trim();
    const midVal = String(rows[i][3] || '').trim();
    if (brandVal || midVal) {
      lastFilledRow = i + 1;
    }
  }
  const targetRow = lastFilledRow + 1;
  const no = targetRow - 1;
  sheet.getRange(targetRow, 1, 1, 7).setValues([[
    no,
    brand.pt || '',
    brand.name || '',
    brand.mid || '',
    brand.display || brand.name || '',
    brand.logoUrl || '',
    brand.masking || brand.display || brand.name || '',
  ]]);
  return { success: true, no: no, row: targetRow };
}

function getHistorySheet_() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < HEADERS.length) {
    sheet.getRange(1, 9).setValue('created_by');
  }
  return sheet;
}

function getDriveFolder_() {
  if (CONFIG.DRIVE_FOLDER_ID) {
    return DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  }
  const folders = DriveApp.getFoldersByName(CONFIG.DRIVE_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CONFIG.DRIVE_FOLDER_NAME);
}

function savePdfToDrive_(pdfBase64, pdfFilename, campaignData) {
  if (!pdfBase64) return { pdfLink: '', fileId: '' };

  const cleanBase64 = String(pdfBase64).replace(/^data:application\/pdf;base64,/, '');
  const bytes = Utilities.base64Decode(cleanBase64);
  const fallbackName =
    ((campaignData && campaignData.brand_name) || 'campaign') +
    ' - ' +
    ((campaignData && campaignData.campaign_type) || 'brief') +
    '.pdf';
  const filename = pdfFilename || fallbackName;

  const folder = getDriveFolder_();
  const blob = Utilities.newBlob(bytes, 'application/pdf', filename);
  const file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (err) {
    // Abaikan jika kebijakan domain membatasi sharing publik.
  }

  return {
    pdfLink: file.getUrl(),
    fileId: file.getId(),
  };
}

function listCampaigns_() {
  const sheet = getHistorySheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const colCount = Math.min(Math.max(sheet.getLastColumn(), 8), HEADERS.length);
  const values = sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  const list = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    let createdBy = String(row[8] || '');
    let createdByName = '';
    if ((!createdBy || !createdByName) && row[7]) {
      try {
        const parsed = JSON.parse(String(row[7]));
        if (!createdBy && parsed.created_by) createdBy = String(parsed.created_by);
        if (parsed.created_by_name) createdByName = String(parsed.created_by_name);
      } catch (e) { /* abaikan */ }
    }
    list.push({
      id: String(row[0]),
      timestamp: row[1] instanceof Date ? row[1].toISOString() : String(row[1] || ''),
      brand_name: String(row[2] || ''),
      campaign_type: String(row[3] || ''),
      campaign_period: String(row[4] || ''),
      pdf_link: String(row[5] || ''),
      created_by: createdBy,
      created_by_name: createdByName,
    });
  }

  list.reverse();
  return list;
}

function getCampaignById_(id) {
  const sheet = getHistorySheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      const rawJson = values[i][7];
      return rawJson ? JSON.parse(String(rawJson)) : null;
    }
  }
  return null;
}

function saveCampaign_(payload) {
  const sheet = getHistorySheet_();
  const campaignData = payload.campaignData || {};
  const updateId = payload.updateId || null;
  const nowIso = new Date().toISOString();

  const uploaded = savePdfToDrive_(payload.pdfBase64, payload.pdfFilename, campaignData);
  const campaignJson = JSON.stringify(campaignData);

  if (updateId) {
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
      for (let i = 0; i < values.length; i++) {
        if (String(values[i][0]) === String(updateId)) {
          const existingPdfLink = String(values[i][5] || '');
          const existingFileId = String(values[i][6] || '');
          const existingCreatedBy = String(values[i][8] || '');

          if (uploaded.fileId && existingFileId) {
            try {
              DriveApp.getFileById(existingFileId).setTrashed(true);
            } catch (err) { /* abaikan jika file sudah dihapus */ }
          }

          const finalPdfLink = uploaded.pdfLink || existingPdfLink;
          const finalFileId = uploaded.fileId || existingFileId;
          const finalCreatedBy = campaignData.created_by || existingCreatedBy || '';

          sheet.getRange(i + 2, 1, 1, HEADERS.length).setValues([[
            String(updateId),
            nowIso,
            campaignData.brand_name || '',
            campaignData.campaign_type || '',
            campaignData.campaign_period || '',
            finalPdfLink,
            finalFileId,
            campaignJson,
            finalCreatedBy,
          ]]);

          return {
            success: true,
            id: String(updateId),
            pdfLink: finalPdfLink,
          };
        }
      }
    }
  }

  const newId = Utilities.getUuid();
  sheet.appendRow([
    newId,
    nowIso,
    campaignData.brand_name || '',
    campaignData.campaign_type || '',
    campaignData.campaign_period || '',
    uploaded.pdfLink,
    uploaded.fileId,
    campaignJson,
    campaignData.created_by || '',
  ]);

  return {
    success: true,
    id: newId,
    pdfLink: uploaded.pdfLink,
  };
}

function deleteCampaign_(deleteId) {
  const sheet = getHistorySheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { success: false, error: 'Data riwayat kosong.' };

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]) === String(deleteId)) {
      const fileId = String(values[i][6] || '');
      if (fileId) {
        try {
          DriveApp.getFileById(fileId).setTrashed(true);
        } catch (err) { /* abaikan jika file sudah tidak ada */ }
      }
      sheet.deleteRow(i + 2);
      return { success: true };
    }
  }

  return { success: false, error: 'Campaign tidak ditemukan.' };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
