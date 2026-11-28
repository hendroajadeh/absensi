/**
 * Service to handle importing databases from Google Drive, Google Sheets,
 * and Cloud URLs.
 */

export function parseDriveLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Tautan (URL) tidak boleh kosong.' };
  }

  const url = rawUrl.trim();

  // 1. Google Sheets
  const sheetsMatch = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (sheetsMatch) {
    return {
      valid: true,
      type: 'sheets',
      label: 'Google Sheets',
      id: sheetsMatch[1],
      suggestedName: `GoogleSheets_${sheetsMatch[1].substring(0, 8)}.xlsx`,
      downloadUrl: `https://docs.google.com/spreadsheets/d/${sheetsMatch[1]}/export?format=xlsx`,
    };
  }

  // 2. Google Drive File
  const driveFileMatch = url.match(/\/file\/d\/([a-zA-Z0-9-_]+)/) || url.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (driveFileMatch && (url.includes('drive.google.com') || url.includes('docs.google.com'))) {
    return {
      valid: true,
      type: 'drive',
      label: 'Google Drive (.xlsx)',
      id: driveFileMatch[1],
      suggestedName: `GoogleDrive_${driveFileMatch[1].substring(0, 8)}.xlsx`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`,
    };
  }

  // 3. Dropbox
  if (url.includes('dropbox.com')) {
    return {
      valid: true,
      type: 'dropbox',
      label: 'Dropbox',
      suggestedName: 'Dropbox_Database.xlsx',
      downloadUrl: url.replace('dl=0', 'dl=1'),
    };
  }

  // 4. Direct Excel Link (.xlsx / .xls)
  if (url.startsWith('http://') || url.startsWith('https://')) {
    const isExcelExt = /\.(xlsx|xls)($|\?)/i.test(url);
    return {
      valid: true,
      type: isExcelExt ? 'excel_direct' : 'direct',
      label: isExcelExt ? 'Tautan Langsung Excel' : 'Tautan Web',
      suggestedName: 'Cloud_Database.xlsx',
      downloadUrl: url,
    };
  }

  return {
    valid: false,
    error: 'Format tautan tidak dikenali. Masukkan tautan Google Sheets atau Google Drive yang valid.',
  };
}

/**
 * Download file from Google Drive / Sheets and return ArrayBuffer + fileName
 */
export async function fetchFileFromDrive(rawUrl, onProgress = () => {}) {
  const parsed = parseDriveLink(rawUrl);
  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  onProgress('Menghubungkan ke server...');

  let response;
  let finalFileName = parsed.suggestedName;

  // 1. First attempt: via local Vite proxy /api/fetch-drive
  try {
    const proxyUrl = `/api/fetch-drive?url=${encodeURIComponent(rawUrl)}`;
    onProgress(`Mengunduh dari ${parsed.label}...`);
    response = await fetch(proxyUrl);
  } catch (netErr) {
    // If local proxy failed (e.g. running static build), try fallback
    console.warn('Local proxy /api/fetch-drive unavailable, attempting direct fetch...', netErr);
  }

  // 2. If proxy was unavailable or 404, try direct/CORS proxy
  if (!response || response.status === 404) {
    try {
      onProgress(`Mencoba pengunduhan langsung dari ${parsed.label}...`);
      response = await fetch(parsed.downloadUrl);
    } catch (corsErr) {
      // Try public fallback proxy if blocked by CORS
      try {
        onProgress('Menghubungkan via gateway CORS...');
        const corsProxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(parsed.downloadUrl)}`;
        response = await fetch(corsProxyUrl);
      } catch (finalErr) {
        throw new Error(
          'Gagal mengunduh file dari Google Drive. Pastikan izin tautan disetel ke "Siapa saja yang memiliki link" dan periksa koneksi internet.'
        );
      }
    }
  }

  if (!response.ok) {
    let errMsg = `Gagal mengunduh file (HTTP ${response.status}).`;
    try {
      const errJson = await response.json();
      if (errJson && errJson.error) {
        errMsg = errJson.error;
      }
    } catch (e) {
      // not JSON
    }
    throw new Error(errMsg);
  }

  // Extract filename if provided in header
  const xFilename = response.headers.get('X-Filename');
  if (xFilename) {
    try {
      finalFileName = decodeURIComponent(xFilename);
    } catch (e) {}
  } else {
    const cd = response.headers.get('Content-Disposition');
    if (cd) {
      const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      if (match) {
        try {
          finalFileName = decodeURIComponent(match[1]);
        } catch (e) {
          finalFileName = match[1];
        }
      }
    }
  }

  onProgress('Membaca data lembar kerja Excel...');
  const arrayBuffer = await response.arrayBuffer();

  if (!arrayBuffer || arrayBuffer.byteLength < 10) {
    throw new Error('File yang diunduh kosong atau tidak valid.');
  }

  // Verify first bytes are not HTML error page
  const headBytes = new Uint8Array(arrayBuffer.slice(0, 10));
  const isZip = headBytes[0] === 0x50 && headBytes[1] === 0x4B; // PK (xlsx)
  const isOledb = headBytes[0] === 0xD0 && headBytes[1] === 0xCF; // xls

  if (!isZip && !isOledb) {
    const textPreview = new TextDecoder().decode(headBytes);
    if (textPreview.toLowerCase().includes('<') || textPreview.toLowerCase().includes('!doc')) {
      throw new Error(
        'Tautan tidak dapat diakses secara publik. Pastikan opsi Bagikan (Share) di Google Drive / Sheets telah diubah menjadi "Siapa saja yang memiliki link" (Anyone with the link).'
      );
    }
  }

  onProgress('Selesai!');
  return {
    buffer: arrayBuffer,
    fileName: finalFileName,
    label: parsed.label,
  };
}
