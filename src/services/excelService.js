import * as XLSX from 'xlsx';
import { generateId, formatDate } from '../utils/helpers.js';
import { convertToWebp, normalizeExcelImage } from '../utils/imageCompressor.js';

function decodeZipText(fileEntry) {
  if (!fileEntry || !fileEntry.content) return '';
  if (typeof fileEntry.content === 'string') return fileEntry.content;
  try {
    return new TextDecoder().decode(fileEntry.content);
  } catch {
    return '';
  }
}

function resolveZipPath(baseDir, target) {
  const cleanTarget = String(target || '').replace(/\\/g, '/');
  if (cleanTarget.startsWith('/')) return cleanTarget.replace(/^\/+/, '');
  const parts = (baseDir ? baseDir.split('/') : []).concat(cleanTarget.split('/'));
  const resolved = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') resolved.pop();
    else resolved.push(p);
  }
  return resolved.join('/');
}

function parseRelsMap(xmlText) {
  const map = {};
  const relRegex = /<Relationship\b[^>]*>/gi;
  let match;
  while ((match = relRegex.exec(xmlText)) !== null) {
    const tag = match[0];
    const idMatch = tag.match(/\bId=["']([^"']+)["']/i);
    const targetMatch = tag.match(/\bTarget=["']([^"']+)["']/i);
    if (idMatch && targetMatch) {
      map[idMatch[1]] = targetMatch[1];
    }
  }
  return map;
}

/**
 * Extracts embedded worksheet images (xl/media/* anchored via xl/drawings/*)
 * from a SheetJS workbook parsed with { bookFiles: true }.
 * Returns Map<sheetName, Map<"row_col", Uint8Array|Buffer>>
 */
function extractEmbeddedImagesBySheet(workbook) {
  const sheetImageMap = new Map();
  const files = workbook && workbook.files;
  if (!files) return sheetImageMap;

  const hasMedia = Object.keys(files).some((k) => k.startsWith('xl/media/'));
  if (!hasMedia) return sheetImageMap;

  const wbXml = decodeZipText(files['xl/workbook.xml']);
  const wbRelsXml = decodeZipText(files['xl/_rels/workbook.xml.rels']);
  if (!wbXml || !wbRelsXml) return sheetImageMap;

  const wbRels = parseRelsMap(wbRelsXml);
  const sheetTagRegex = /<sheet\b[^>]*>/gi;
  let sheetMatch;

  while ((sheetMatch = sheetTagRegex.exec(wbXml)) !== null) {
    const tag = sheetMatch[0];
    const nameMatch = tag.match(/\bname=["']([^"']+)["']/i);
    const rIdMatch = tag.match(/\br:id=["']([^"']+)["']/i);
    if (!nameMatch || !rIdMatch) continue;

    const sheetName = nameMatch[1]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    const sheetTarget = wbRels[rIdMatch[1]];
    if (!sheetTarget) continue;

    const sheetPath = resolveZipPath('xl', sheetTarget);
    const sheetFileName = sheetPath.split('/').pop();
    const sheetDir = sheetPath.includes('/') ? sheetPath.slice(0, sheetPath.lastIndexOf('/')) : '';
    const sheetRelsPath = `${sheetDir}/_rels/${sheetFileName}.rels`;
    const sheetRelsXml = decodeZipText(files[sheetRelsPath]);
    if (!sheetRelsXml) continue;

    const sheetRels = parseRelsMap(sheetRelsXml);
    const cellImages = new Map();

    for (const relTarget of Object.values(sheetRels)) {
      if (!relTarget.toLowerCase().includes('drawing')) continue;
      const drawingPath = resolveZipPath(sheetDir, relTarget);
      const drawingXml = decodeZipText(files[drawingPath]);
      if (!drawingXml) continue;

      const drawingFileName = drawingPath.split('/').pop();
      const drawingDir = drawingPath.includes('/') ? drawingPath.slice(0, drawingPath.lastIndexOf('/')) : '';
      const drawingRelsXml = decodeZipText(files[`${drawingDir}/_rels/${drawingFileName}.rels`]);
      const drawingRels = parseRelsMap(drawingRelsXml);

      const anchorRegex = /<xdr:(?:twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:(?:twoCellAnchor|oneCellAnchor)>/gi;
      let anchorMatch;
      while ((anchorMatch = anchorRegex.exec(drawingXml)) !== null) {
        const block = anchorMatch[0];
        const fromMatch = block.match(/<xdr:from>[\s\S]*?<\/xdr:from>/i);
        const blipMatch = block.match(/\br:embed=["']([^"']+)["']/i);
        if (!fromMatch || !blipMatch) continue;

        const colMatch = fromMatch[0].match(/<xdr:col>(\d+)<\/xdr:col>/i);
        const rowMatch = fromMatch[0].match(/<xdr:row>(\d+)<\/xdr:row>/i);
        if (!colMatch || !rowMatch) continue;

        const mediaTarget = drawingRels[blipMatch[1]];
        if (!mediaTarget) continue;

        const mediaPath = resolveZipPath(drawingDir, mediaTarget);
        const mediaEntry = files[mediaPath];
        if (mediaEntry && mediaEntry.content) {
          cellImages.set(`${rowMatch[1]}_${colMatch[1]}`, mediaEntry.content);
        }
      }
    }

    if (cellImages.size > 0) {
      sheetImageMap.set(sheetName, cellImages);
    }
  }

  return sheetImageMap;
}

/**
 * Excel Schema & Structure:
 * Each directory gets its own sheet with an official institutional KOP:
 * - Row 1: YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR
 * - Row 2: Luar Batang Jakarta — Dokumen Laporan Presensi Resmi
 * - Row 3: DAFTAR HADIR PESERTA: [Nama Direktori]
 * - Row 4: Total Peserta | Total Sesi | Tanggal Cetak
 * - Row 5: (Blank separator)
 * - Row 6: Table Header: No, ID/NISN, Nama Lengkap, Kelas, [Sesi 1, Sesi 2, ...], Total Hadir, Total Menunggu, Total Tidak Hadir, % Hadir
 * - Row 7: Judul Kegiatan: ['', '', 'Judul Kegiatan', '', [Judul 1, Judul 2, ...]]
 * - Row 8: Guru / Pengampu: ['', '', 'Guru / Pengampu', '', [Pengampu 1, Pengampu 2, ...]]
 * - Row 9+: Data Peserta: [No, nisn, name, kelas, "Hadir" | "Menunggu" | "Tidak Hadir", ..., totHadir, totMenunggu, totTidak, pct]
 * - Summary rows: Ringkasan Sesi (Total Hadir, Menunggu, Tidak Hadir, % Kehadiran per sesi)
 * - Signature block: Mengetahui Pimpinan Majlis & Guru Pengampu
 *
 * In addition, a "Rekapitulasi Kehadiran" sheet provides a global summary.
 * ID/NISN is strictly preserved as text/string to prevent leading zeros from disappearing.
 */

function sanitizeSheetName(name, existingNames = []) {
  let clean = name.replace(/[\\/?*\[\]:]/g, ' ').trim().substring(0, 31);
  if (!clean) clean = 'Direktori';
  let finalName = clean;
  let counter = 1;
  while (existingNames.includes(finalName.toLowerCase())) {
    const suffix = ` (${counter})`;
    finalName = clean.substring(0, 31 - suffix.length) + suffix;
    counter++;
  }
  return finalName;
}

export function parseExcelFile(fileOrBuffer, options = {}) {
  const { parseSessions = false } = options;
  return new Promise((resolve, reject) => {
    if (!fileOrBuffer) {
      reject(new Error('Pilih file Excel (.xlsx) atau masukkan tautan terlebih dahulu.'));
      return;
    }

    const processData = async (data) => {
      try {
        const workbook = XLSX.read(data, {
          type: 'array',
          raw: false, // interprets numbers/strings with formatting
          cellText: true,
          cellFormula: true,
          sheetStubs: true,
          bookFiles: true,
        });

        const embeddedImagesBySheet = extractEmbeddedImagesBySheet(workbook);

        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          reject(new Error('File Excel tidak memiliki lembar kerja (sheet).'));
          return;
        }

        // Filter out summary/rekap and helper/reference sheets
        const isHelperOrSummarySheet = (name) => {
          const lower = name.trim().toLowerCase();
          return (
            lower.startsWith('_') ||
            lower.includes('rekap') ||
            lower === 'keterangan' ||
            lower.startsWith('referensi') ||
            lower === 'catatan' ||
            lower === 'petunjuk'
          );
        };

        let dirSheetNames = workbook.SheetNames.filter((name) => !isHelperOrSummarySheet(name));
        if (dirSheetNames.length === 0) {
          dirSheetNames = workbook.SheetNames.filter(
            (name) => !name.startsWith('_') && !name.toLowerCase().includes('rekap')
          );
        }

        if (dirSheetNames.length === 0) {
          reject(
            new Error(
              'Tidak ditemukan sheet direktori yang valid. Pastikan file memiliki minimal satu sheet data peserta.'
            )
          );
          return;
        }

        const directories = [];

        for (const sheetName of dirSheetNames) {
          const sheet = workbook.Sheets[sheetName];
          // Read as array of arrays starting at row 0 so row index matches sheet cell coordinates
          const rows = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            raw: false,
            defval: '',
            range: 0,
          });

          if (!rows || rows.length === 0) {
            directories.push({
              id: 'dir_' + generateId(),
              name: sheetName,
              members: [],
              sessions: [],
            });
            continue;
          }

          // Search up to row 25 for header row matching Data_Dummy_Santri_Format_Final.xlsx or legacy exports
          let headerRowIndex = -1;
          for (let r = 0; r < Math.min(rows.length, 25); r++) {
            const row = rows[r] || [];
            const joined = row.slice(0, 9).map(c => String(c || '').trim().toUpperCase()).join(' ');
            if (
              joined.includes('NAMA SANTRI') ||
              joined.includes('NAMA ALUMNI') ||
              joined.includes('NAMA LENGKAP') ||
              joined.includes('NAMA PESERTA')
            ) {
              headerRowIndex = r;
              break;
            }
            if (
              (joined.includes('NISN') || joined.includes('ID') || joined.includes('NAMA')) &&
              (joined.includes('KELAS') || joined.includes('TTL') || joined.includes('ALAMAT') || joined.includes('FOTO') || joined.includes('NO'))
            ) {
              headerRowIndex = r;
              break;
            }
          }

          if (headerRowIndex === -1) {
            // Fallback: look for row with 'NO', 'ID', 'NISN', or 'FOTO' in column 0 or 1
            for (let r = 0; r < Math.min(rows.length, 10); r++) {
              const c0 = String(rows[r][0] || '').trim().toUpperCase();
              const c1 = String(rows[r][1] || '').trim().toUpperCase();
              if (c0.includes('ID') || c0.includes('NISN') || c0 === 'NO' || c0 === 'FOTO' || c1.includes('ID') || c1.includes('NISN') || c1.includes('NAMA')) {
                headerRowIndex = r;
                break;
              }
            }
          }

          if (headerRowIndex === -1) {
            headerRowIndex = 0;
          }

          const headerRow = rows[headerRowIndex] || [];

          // Detect column positions (supporting Data_Dummy_Santri_Format_Final.xlsx & legacy exports)
          let noCol = -1;
          let nisnCol = -1;
          let nameCol = -1;
          let kelompokCol = -1;
          let kelasCol = -1;
          let photoCol = -1;

          for (let c = 0; c < headerRow.length; c++) {
            const val = String(headerRow[c] || '').trim().toUpperCase();
            if ((val === 'NO' || val === 'NO.' || val === 'NOMOR') && noCol === -1) {
              noCol = c;
            } else if ((val.includes('NISN') || val === 'ID' || val.includes('ID ') || val.includes(' ID') || val.includes('NOMOR INDUK') || val.includes('NO INDUK') || val === 'NIS') && nisnCol === -1) {
              nisnCol = c;
            } else if (
              (val.includes('NAMA SANTRI') ||
                val.includes('NAMA LENGKAP') ||
                val.includes('NAMA ALUMNI') ||
                val.includes('NAMA PESERTA') ||
                val === 'NAMA' ||
                val === 'PESERTA' ||
                val === 'MEMBER') &&
              nameCol === -1
            ) {
              nameCol = c;
            } else if ((val.includes('KELOMPOK') || val.includes('GENDER') || val === 'JK' || val === 'BANIN/BANAT') && kelompokCol === -1) {
              kelompokCol = c;
            } else if ((val.includes('KELAS') || val.includes('TINGKAT') || val.includes('JENJANG')) && kelasCol === -1) {
              kelasCol = c;
            } else if ((val.includes('FOTO') || val.includes('PHOTO') || val.includes('GAMBAR') || val.includes('IMAGE')) && photoCol === -1) {
              photoCol = c;
            }
          }

          // Fallbacks only if neither NISN nor Name was explicitly found
          if (nisnCol === -1 && nameCol === -1) {
            if (noCol === 0) {
              nisnCol = 1;
              nameCol = 2;
              kelasCol = 3;
            } else if (photoCol === 0) {
              nameCol = 1;
              kelasCol = 2;
            } else {
              nisnCol = 0;
              nameCol = 1;
              kelasCol = 2;
            }
          } else if (nameCol === -1 && nisnCol !== -1) {
            nameCol = nisnCol + 1;
          }

          // Identify metadata rows (Judul Kegiatan & Guru/Pengampu)
          let titleRowIndex = -1;
          let teacherRowIndex = -1;

          for (let r = headerRowIndex + 1; r < Math.min(rows.length, headerRowIndex + 4); r++) {
            const rCells = (rows[r] || []).slice(0, 4).map(c => String(c || '').trim().toUpperCase()).join(' ');
            if (rCells.includes('JUDUL') || rCells.includes('MATERI') || rCells.includes('TEMA') || rCells.includes('#TITLE')) {
              if (titleRowIndex === -1) titleRowIndex = r;
            } else if (
              rCells.includes('PENGAMPU') ||
              rCells.includes('GURU') ||
              rCells.includes('USTADZ') ||
              rCells.includes('PENGAJAR') ||
              rCells.includes('#TEACHER')
            ) {
              if (teacherRowIndex === -1) teacherRowIndex = r;
            }
          }

          const maxMetaRow = Math.max(headerRowIndex, titleRowIndex, teacherRowIndex);
          const dataStartRow = maxMetaRow + 1;

          // Starting column for sessions
          const baseCols = [noCol, nisnCol, nameCol, kelasCol].filter(idx => idx >= 0);
          const firstSessionCol = baseCols.length > 0 ? Math.max(...baseCols) + 1 : 3;

          // Helper to check if a column is a summary/statistics column
          const isSummaryColumn = (title) => {
            const upper = String(title || '').trim().toUpperCase();
            if (!upper) return false;
            return (
              upper.includes('TOTAL') ||
              upper.includes('REKAP') ||
              upper.includes('PERSEN') ||
              upper.includes('%') ||
              upper.includes('KETERANGAN') ||
              upper.includes('KET.') ||
              upper === 'HADIR' ||
              upper === 'MENUNGGU' ||
              upper === 'TIDAK HADIR' ||
              upper === 'ALPA' ||
              upper === 'ALPHA'
            );
          };

          // Helper to check if a column is a profile/metadata column (not a session date column)
          const isProfileColumn = (title) => {
            const upper = String(title || '').trim().toUpperCase();
            if (!upper) return false;
            return (
              upper === 'NO' ||
              upper === 'NO.' ||
              upper === 'NOMOR' ||
              upper.includes('FOTO') ||
              upper.includes('PHOTO') ||
              upper.includes('GAMBAR') ||
              upper.includes('NAMA') ||
              upper.includes('KELAS') ||
              upper.includes('KELOMPOK') ||
              upper.includes('TTL') ||
              upper.includes('LAHIR') ||
              upper.includes('IBU') ||
              upper.includes('BAPAK') ||
              upper.includes('AYAH') ||
              upper.includes('WALI') ||
              upper.includes('TELP') ||
              upper.includes('HP') ||
              upper.includes('WA') ||
              upper.includes('KONTAK') ||
              upper.includes('TAHUN') ||
              upper.includes('ANGKATAN') ||
              upper.includes('ALAMAT') ||
              upper.includes('DOMISILI') ||
              upper.includes('STATUS') ||
              upper.includes('KEAKTIFAN') ||
              upper.includes('BACAAN') ||
              upper.includes('CAPAIAN')
            );
          };

          const excelColumns = [];
          for (let c = 0; c < headerRow.length; c++) {
            const colTitle = String(headerRow[c] || '').trim();
            if (!colTitle) continue;
            if (isSummaryColumn(colTitle)) continue;
            if (!excelColumns.includes(colTitle)) {
              excelColumns.push(colTitle);
            }
          }

          // Parse sessions from columns >= firstSessionCol only if explicitly enabled
          const sessionMeta = [];
          if (parseSessions) {
            for (let col = firstSessionCol; col < headerRow.length; col++) {
              const rawColHeader = String(headerRow[col] || '').trim();
              if (!rawColHeader) continue;

              // Skip summary/rekap and profile columns
              if (isSummaryColumn(rawColHeader) || isProfileColumn(rawColHeader)) continue;

              const dateStr = rawColHeader;
              const title = titleRowIndex !== -1 ? String(rows[titleRowIndex][col] || '').trim() : '';
              const teacher = teacherRowIndex !== -1 ? String(rows[teacherRowIndex][col] || '').trim() : '';

              sessionMeta.push({
                colIndex: col,
                date: dateStr,
                title: title === '-' ? '' : title,
                teacher: teacher === '-' ? '' : teacher,
                id: 'ses_' + generateId(),
                attendance: {},
              });
            }
          }

          // Parse members
          const members = [];
          for (let r = dataStartRow; r < rows.length; r++) {
            const row = rows[r];
            if (!row || row.length === 0) continue;

            // Check if row is a summary row or signature block (do NOT skip valid Jakarta TTL/Alamat data!)
            const isFooterOrSummaryText = (text) => {
              const upper = String(text || '').trim().toUpperCase();
              return (
                upper.includes('TOTAL HADIR') ||
                upper.includes('TOTAL TIDAK HADIR') ||
                upper.includes('TOTAL KESELURUHAN') ||
                upper.includes('RINGKASAN') ||
                upper.includes('PERSENTASE KEHADIRAN') ||
                upper.includes('MENGETAHUI') ||
                upper.includes('PIMPINAN MAJLIS') ||
                upper.includes('PENGASUH MAJLIS') ||
                upper.includes('GURU PENGAMPU') ||
                upper.includes('TANDA TANGAN') ||
                upper === 'TOTAL'
              );
            };

            const joinedCheck = row.slice(0, 6).map(c => String(c || '').trim().toUpperCase()).filter(Boolean).join(' ');
            if (isFooterOrSummaryText(joinedCheck)) {
              continue; // Skip footer / signature / totals rows
            }

            const nisnRaw = nisnCol >= 0 ? String(row[nisnCol] || '').trim() : '';
            const nameRaw = nameCol >= 0 ? String(row[nameCol] || '').trim() : '';
            const kelompokRaw = kelompokCol >= 0 ? String(row[kelompokCol] || '').trim() : '';
            const kelasRaw = kelasCol >= 0 ? String(row[kelasCol] || '').trim() : '';

            // Skip row if completely blank or clearly metadata / signature date line
            if (!nisnRaw && !nameRaw && !kelasRaw && !kelompokRaw) continue;
            if (isFooterOrSummaryText(nameRaw) || isFooterOrSummaryText(nisnRaw)) continue;
            if (/^JAKARTA,/i.test(nameRaw) && !kelasRaw) continue;

            // Capture ALL non-summary columns from the Excel row for this member (keeping '' for empty cells)
            const dataExcel = {};
            for (let c = 0; c < headerRow.length; c++) {
              const colTitle = String(headerRow[c] || '').trim();
              if (!colTitle) continue;
              if (isSummaryColumn(colTitle)) continue;
              const cellVal = row[c] !== undefined && row[c] !== null ? String(row[c]).trim() : '';
              dataExcel[colTitle] = cellVal;
            }

            let photoRaw = photoCol >= 0 ? String(row[photoCol] || '').trim() : '';
            if (photoCol >= 0 && (!photoRaw || (!photoRaw.startsWith('http') && !photoRaw.startsWith('data:image/')))) {
              const cellRef = XLSX.utils.encode_cell({ r, c: photoCol });
              const cellObj = sheet[cellRef];
              let extractedFromCell = '';
              if (cellObj && cellObj.l && cellObj.l.Target) {
                extractedFromCell = String(cellObj.l.Target).trim();
              } else if (cellObj && cellObj.f) {
                const formulaUrlMatch = String(cellObj.f).match(/(?:HYPERLINK|IMAGE)\s*\(\s*["']([^"']+)["']/i);
                if (formulaUrlMatch) {
                  extractedFromCell = formulaUrlMatch[1].trim();
                }
              }
              if (extractedFromCell) {
                photoRaw = extractedFromCell;
                const photoHeader = String(headerRow[photoCol] || '').trim();
                if (photoHeader) {
                  dataExcel[photoHeader] = photoRaw;
                }
              }
            }

            // Check embedded images (xl/media/* anchored to this row)
            const sheetEmbedded = embeddedImagesBySheet.get(sheetName);
            if ((!photoRaw || photoRaw === '-') && sheetEmbedded) {
              let embeddedBuf = photoCol >= 0 ? sheetEmbedded.get(`${r}_${photoCol}`) : null;
              if (!embeddedBuf) {
                for (const [coord, buf] of sheetEmbedded.entries()) {
                  if (coord.startsWith(`${r}_`)) {
                    embeddedBuf = buf;
                    break;
                  }
                }
              }
              if (embeddedBuf) {
                const webpDataUrl = await convertToWebp(embeddedBuf);
                if (webpDataUrl) {
                  photoRaw = webpDataUrl;
                }
              }
            }

            if (!photoRaw) {
              for (let c = 0; c < row.length; c++) {
                const cellStr = String(row[c] || '').trim();
                if (
                  cellStr.startsWith('http://') ||
                  cellStr.startsWith('https://') ||
                  cellStr.startsWith('data:image/') ||
                  /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(cellStr)
                ) {
                  photoRaw = cellStr;
                  break;
                }
              }
            }

            let cleanPhoto = null;
            if (photoRaw && photoRaw !== '-') {
              cleanPhoto = await normalizeExcelImage(photoRaw);
              const photoHeader = photoCol >= 0 ? String(headerRow[photoCol] || '').trim() : '';
              if (cleanPhoto && photoHeader) {
                dataExcel[photoHeader] = cleanPhoto;
              }
            }
            const memberId = 'mem_' + generateId();
            const member = {
              id: memberId,
              nisn: nisnRaw,
              name: nameRaw || `Peserta ${members.length + 1}`,
              kelompok: kelompokRaw,
              kelas: kelasRaw,
              photo: cleanPhoto,
              dataExcel: Object.keys(dataExcel).length > 0 ? dataExcel : null,
            };
            members.push(member);

            // Populate attendance for each session
            sessionMeta.forEach((ses) => {
              const cellVal = String(row[ses.colIndex] || '').trim().toLowerCase();
              if (
                cellVal === 'hadir' ||
                cellVal === 'h' ||
                cellVal === '1' ||
                cellVal === 'v' ||
                cellVal === 'yes' ||
                cellVal === 'ya'
              ) {
                ses.attendance[memberId] = 'hadir';
              } else if (
                cellVal === 'tidak hadir' ||
                cellVal === 'tidak_hadir' ||
                cellVal === 'alpha' ||
                cellVal === 'alpa' ||
                cellVal === '0' ||
                cellVal === 'x' ||
                cellVal === 'th'
              ) {
                ses.attendance[memberId] = 'tidak_hadir';
              } else {
                ses.attendance[memberId] = 'menunggu';
              }
            });
          }

          directories.push({
            id: 'dir_' + generateId(),
            name: sheetName,
            excelColumns,
            members,
            sessions: sessionMeta.map(({ colIndex, ...rest }) => rest),
          });
        }

        resolve(directories);
      } catch (err) {
        reject(new Error('Gagal memproses file Excel: ' + (err.message || 'Format tidak valid')));
      }
    };

    if (fileOrBuffer instanceof ArrayBuffer) {
      processData(new Uint8Array(fileOrBuffer));
      return;
    }
    if (fileOrBuffer instanceof Uint8Array) {
      processData(fileOrBuffer);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      processData(new Uint8Array(e.target.result));
    };
    reader.onerror = () => {
      reject(new Error('Terjadi kesalahan saat membaca file dari perangkat.'));
    };
    reader.readAsArrayBuffer(fileOrBuffer);
  });
}

export function exportSessionExcel({ sessionDate, directories }) {
  if (!directories || directories.length === 0) {
    throw new Error('Tidak ada data direktori untuk diekspor.');
  }
  if (!sessionDate) {
    throw new Error('Pilih tanggal sesi terlebih dahulu.');
  }

  // Find canonical metadata for this sessionDate across directories
  let canonicalTitle = '';
  let canonicalTeacher = '';

  directories.forEach((dir) => {
    const s = (dir.sessions || []).find((ses) => (ses.date || '').trim() === sessionDate.trim());
    if (s) {
      if (!canonicalTitle && s.title) canonicalTitle = s.title.trim();
      if (!canonicalTeacher && s.teacher) canonicalTeacher = s.teacher.trim();
    }
  });

  const wb = XLSX.utils.book_new();
  const todayFormatted = formatDate(new Date().toISOString().split('T')[0]);
  const existingSheetNames = [];

  // ==========================================
  // SHEET 1: REKAPITULASI SESI (SELURUH DIREKTORI)
  // ==========================================
  const rekapData = [
    ["YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR"],
    ["Luar Batang Jakarta — Dokumen Laporan Presensi Resmi"],
    [`LAPORAN REKAPITULASI PRESENSI SESI: ${sessionDate}`],
    [
      `Acara: ${canonicalTitle || 'Kegiatan Rutin'}  |  Guru / Pengampu: ${canonicalTeacher || '-'}  |  Tanggal Cetak: ${todayFormatted}`
    ],
    [],
    ['No', 'Nama Direktori', 'Jumlah Peserta', 'Hadir', 'Tidak Hadir', '% Kehadiran'],
  ];

  let grandTotalPeserta = 0;
  let grandTotalHadir = 0;
  let grandTotalTidakHadir = 0;

  directories.forEach((dir, idx) => {
    const members = dir.members || [];
    const totalMembers = members.length;
    const session = (dir.sessions || []).find((ses) => (ses.date || '').trim() === sessionDate.trim());

    let hadir = 0;
    if (session && session.attendance) {
      members.forEach((m) => {
        if (session.attendance[m.id] === 'hadir') hadir++;
      });
    }

    const tidakHadir = totalMembers - hadir;
    const pct = totalMembers > 0 ? Math.round((hadir / totalMembers) * 100) : 0;

    grandTotalPeserta += totalMembers;
    grandTotalHadir += hadir;
    grandTotalTidakHadir += tidakHadir;

    rekapData.push([
      idx + 1,
      dir.name,
      totalMembers,
      hadir,
      tidakHadir,
      `${pct}%`,
    ]);
  });

  // Grand Total row
  const grandPct = grandTotalPeserta > 0 ? Math.round((grandTotalHadir / grandTotalPeserta) * 100) : 0;
  rekapData.push([]);
  rekapData.push([
    '',
    'TOTAL KESELURUHAN DIREKTORI',
    grandTotalPeserta,
    grandTotalHadir,
    grandTotalTidakHadir,
    `${grandPct}%`,
  ]);

  // Signatures on Rekap Sesi
  rekapData.push([]);
  rekapData.push([]);
  rekapData.push(['', 'Mengetahui,', '', '', '', `Jakarta, ${todayFormatted}`]);
  rekapData.push(["", "Pimpinan / Pengasuh Majlis,", '', '', '', 'Guru / Pengampu Kegiatan']);
  rekapData.push([]);
  rekapData.push([]);
  rekapData.push(['', '( Habib / Pengasuh Majlis )', '', '', '', `( ${canonicalTeacher || 'Guru Pengampu'} )`]);

  const wsRekap = XLSX.utils.aoa_to_sheet(rekapData);
  wsRekap['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 5 } },
  ];
  wsRekap['!cols'] = [
    { wch: 6 },  // No
    { wch: 28 }, // Direktori
    { wch: 16 }, // Jumlah Peserta
    { wch: 14 }, // Hadir
    { wch: 14 }, // Tidak Hadir
    { wch: 16 }, // % Kehadiran
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekapitulasi Sesi');
  existingSheetNames.push('rekapitulasi sesi');

  // ==========================================
  // SHEET 2+: DETAIL PESERTA PER DIREKTORI KHUSUS SESI INI
  // ==========================================
  directories.forEach((dir) => {
    const sheetData = [];
    const members = dir.members || [];
    const session = (dir.sessions || []).find((ses) => (ses.date || '').trim() === sessionDate.trim());

    // Kop
    sheetData.push(["YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR"]);
    sheetData.push(["Luar Batang Jakarta — Dokumen Laporan Presensi Resmi"]);
    sheetData.push([`DAFTAR HADIR SESI: ${dir.name.toUpperCase()}`]);
    sheetData.push([
      `Sesi: ${sessionDate} — ${canonicalTitle || 'Kegiatan Rutin'}  |  Pengampu: ${canonicalTeacher || '-'}  |  Peserta: ${members.length} Orang`
    ]);
    sheetData.push([]);

    // Table Header
    sheetData.push(['No', 'ID / NISN', 'Nama Lengkap', 'Kelas', sessionDate]);
    sheetData.push(['', '', 'Judul Kegiatan', '', canonicalTitle || '-']);
    sheetData.push(['', '', 'Guru / Pengampu', '', canonicalTeacher || '-']);

    let dirHadir = 0;
    members.forEach((m, idx) => {
      const st = session && session.attendance ? session.attendance[m.id] : 'tidak_hadir';
      const statusText = st === 'hadir' ? 'Hadir' : 'Tidak Hadir';
      if (st === 'hadir') dirHadir++;

      sheetData.push([
        idx + 1,
        String(m.nisn || ''),
        String(m.name || ''),
        String(m.kelas || ''),
        statusText,
      ]);
    });

    const dirTidakHadir = members.length - dirHadir;
    const dirPct = members.length > 0 ? Math.round((dirHadir / members.length) * 100) : 0;

    // Totals
    sheetData.push([]);
    sheetData.push(['', '', 'TOTAL HADIR SESI', '', dirHadir]);
    sheetData.push(['', '', 'TOTAL TIDAK HADIR SESI', '', dirTidakHadir]);
    sheetData.push(['', '', 'PERSENTASE KEHADIRAN SESI', '', `${dirPct}%`]);

    // Signatures
    sheetData.push([]);
    sheetData.push([]);
    sheetData.push(['', '', 'Mengetahui,', '', `Jakarta, ${todayFormatted}`]);
    sheetData.push(['', '', "Pimpinan Majlis Ta'lim Miftahul Khoir", '', 'Guru / Pengampu Kegiatan']);
    sheetData.push([]);
    sheetData.push([]);
    sheetData.push(['', '', '( Habib / Pimpinan Majlis )', '', `( ${canonicalTeacher || 'Guru Pengampu'} )`]);

    const wsDir = XLSX.utils.aoa_to_sheet(sheetData);
    wsDir['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 4 } },
    ];
    wsDir['!cols'] = [
      { wch: 6 },  // No
      { wch: 18 }, // NISN
      { wch: 32 }, // Nama
      { wch: 16 }, // Kelas
      { wch: 20 }, // Status Kehadiran
    ];

    const sheetName = sanitizeSheetName(dir.name, existingSheetNames);
    existingSheetNames.push(sheetName.toLowerCase());
    XLSX.utils.book_append_sheet(wb, wsDir, sheetName);
  });

  const cleanDate = sessionDate.replace(/[^0-9a-zA-Z]/g, '-');
  const filename = `Rekap_Presensi_Sesi_${cleanDate}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function exportToExcel(directories, options = {}) {
  // If sessionDate is provided in options, export per-session rekap
  const sessionDate = typeof options === 'string' ? options : (options && options.sessionDate);
  if (sessionDate) {
    return exportSessionExcel({ sessionDate, directories });
  }

  if (!directories || directories.length === 0) {
    throw new Error('Tidak ada data direktori untuk diekspor.');
  }

  const wb = XLSX.utils.book_new();
  const existingSheetNames = [];
  const todayFormatted = formatDate(new Date().toISOString().split('T')[0]);

  // Export each Directory as a formal attendance sheet
  directories.forEach((dir) => {
    const sheetData = [];
    const sessions = dir.sessions || [];
    const members = dir.members || [];
    const numSessions = sessions.length;

    // Determine total columns
    // Columns: No, ID/NISN, Nama Lengkap, Kelas, [Sesi 1..N], Total Hadir, Total Tidak Hadir, % Kehadiran
    const totalCols = Math.max(7 + numSessions, 7);
    const maxColIdx = totalCols - 1;

    // ==========================================
    // KOP RESMI YAYASAN
    // ==========================================
    sheetData.push(["YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR"]);
    sheetData.push(["Luar Batang Jakarta — Dokumen Laporan Presensi Resmi"]);
    sheetData.push([`DAFTAR HADIR PRESENSI: ${dir.name.toUpperCase()}`]);
    sheetData.push([
      `Jumlah Peserta: ${members.length} Orang  |  Jumlah Sesi: ${numSessions} Pertemuan  |  Tanggal Cetak: ${todayFormatted}`
    ]);
    sheetData.push([]); // Spacing row

    // ==========================================
    // TABEL HEADER UTAMA (Baris 5)
    // ==========================================
    const headerRow = ['No', 'ID / NISN', 'Nama Lengkap', 'Kelas'];
    sessions.forEach((s) => headerRow.push(s.date || '-'));
    headerRow.push('Total Hadir', 'Total Tidak Hadir', '% Kehadiran');
    sheetData.push(headerRow);

    // ==========================================
    // SUB-HEADER: JUDUL KEGIATAN (Baris 6)
    // ==========================================
    const titleRow = ['', '', 'Judul Kegiatan', ''];
    sessions.forEach((s) => titleRow.push(s.title || '-'));
    titleRow.push('', '', '');
    sheetData.push(titleRow);

    // ==========================================
    // SUB-HEADER: GURU / PENGAMPU (Baris 7)
    // ==========================================
    const teacherRow = ['', '', 'Guru / Pengampu', ''];
    sessions.forEach((s) => teacherRow.push(s.teacher || '-'));
    teacherRow.push('', '', '');
    sheetData.push(teacherRow);

    // ==========================================
    // DATA PESERTA & STATUS KEHADIRAN (Baris 8+)
    // ==========================================
    const sessionHadirTotals = new Array(numSessions).fill(0);
    const sessionTidakHadirTotals = new Array(numSessions).fill(0);

    members.forEach((m, idx) => {
      let mHadir = 0;
      let mTidakHadir = 0;

      const row = [
        idx + 1,
        String(m.nisn || ''),
        String(m.name || ''),
        String(m.kelas || ''),
      ];

      sessions.forEach((s, sIdx) => {
        const attStatus = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
        if (attStatus === 'hadir') {
          row.push('Hadir');
          mHadir++;
          sessionHadirTotals[sIdx]++;
        } else {
          row.push('Tidak Hadir');
          mTidakHadir++;
          sessionTidakHadirTotals[sIdx]++;
        }
      });

      const mPct = numSessions > 0 ? Math.round((mHadir / numSessions) * 100) : 0;
      row.push(mHadir, mTidakHadir, `${mPct}%`);
      sheetData.push(row);
    });

    // ==========================================
    // RINGKASAN TOTAL PER SESI
    // ==========================================
    if (sessions.length > 0 && members.length > 0) {
      sheetData.push([]); // Spacer before totals

      const rowTotHadir = ['', '', 'TOTAL HADIR PER SESI', ''];
      sessionHadirTotals.forEach(cnt => rowTotHadir.push(cnt));
      rowTotHadir.push('', '', '');
      sheetData.push(rowTotHadir);

      const rowTotTidak = ['', '', 'TOTAL TIDAK HADIR PER SESI', ''];
      sessionTidakHadirTotals.forEach(cnt => rowTotTidak.push(cnt));
      rowTotTidak.push('', '', '');
      sheetData.push(rowTotTidak);

      const rowPct = ['', '', 'PERSENTASE KEHADIRAN SESI', ''];
      sessionHadirTotals.forEach(cnt => {
        const p = members.length > 0 ? Math.round((cnt / members.length) * 100) : 0;
        rowPct.push(`${p}%`);
      });
      rowPct.push('', '', '');
      sheetData.push(rowPct);
    }

    // ==========================================
    // TANDA TANGAN RESMI
    // ==========================================
    sheetData.push([]);
    sheetData.push([]);

    const lastTeacher = sessions.length > 0 && sessions[sessions.length - 1].teacher
      ? sessions[sessions.length - 1].teacher
      : 'Guru / Pengampu';

    const sigColLeft = 2; // Col 'Nama Lengkap'
    const sigColRight = Math.min(maxColIdx, 5 + numSessions);

    const padRow = (col1, text1, col2, text2) => {
      const arr = new Array(totalCols).fill('');
      if (col1 < totalCols) arr[col1] = text1;
      if (col2 < totalCols) arr[col2] = text2;
      return arr;
    };

    sheetData.push(padRow(sigColLeft, 'Mengetahui,', sigColRight, `Jakarta, ${todayFormatted}`));
    sheetData.push(padRow(sigColLeft, "Pimpinan Majlis Ta'lim Miftahul Khoir", sigColRight, 'Guru / Pengampu Kegiatan'));
    sheetData.push([]);
    sheetData.push([]);
    sheetData.push([]);
    sheetData.push(padRow(sigColLeft, '( Habib / Pimpinan Majlis )', sigColRight, `( ${lastTeacher} )`));

    // Convert to Worksheet
    const ws = XLSX.utils.aoa_to_sheet(sheetData);

    // Merges for KOP header lines
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: maxColIdx } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: maxColIdx } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: maxColIdx } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: maxColIdx } },
    ];

    // Column widths
    const colWidths = [
      { wch: 6 },  // No
      { wch: 18 }, // ID/NISN
      { wch: 32 }, // Nama Lengkap
      { wch: 16 }, // Kelas
    ];
    sessions.forEach(() => {
      colWidths.push({ wch: 18 }); // Sesi
    });
    colWidths.push(
      { wch: 14 }, // Total Hadir
      { wch: 16 }, // Total Tidak Hadir
      { wch: 14 }  // % Kehadiran
    );
    ws['!cols'] = colWidths;

    const sheetName = sanitizeSheetName(dir.name, existingSheetNames);
    existingSheetNames.push(sheetName.toLowerCase());
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });

  // ==========================================
  // SHEET: REKAPITULASI KEHADIRAN KESELURUHAN
  // ==========================================
  const rekapData = [
    ["YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR"],
    ["Luar Batang Jakarta — Dokumen Laporan Presensi Resmi"],
    ["LAPORAN REKAPITULASI PRESENSI KEHADIRAN KESELURUHAN DIREKTORI"],
    [`Total Direktori: ${directories.length}  |  Tanggal Cetak: ${todayFormatted}`],
    [],
    [
      'No',
      'Nama Direktori',
      'Tanggal Sesi',
      'Judul Kegiatan',
      'Guru / Pengampu',
      'Total Peserta',
      'Hadir',
      'Tidak Hadir',
      '% Kehadiran',
    ],
  ];

  let rekapCounter = 1;
  let grandTotalPeserta = 0;
  let grandTotalHadir = 0;
  let grandTotalTidakHadir = 0;

  directories.forEach((dir) => {
    const sessions = dir.sessions || [];
    const members = dir.members || [];
    const totalMembers = members.length;

    if (sessions.length === 0) {
      rekapData.push([
        rekapCounter++,
        dir.name,
        '-',
        '(Belum ada sesi pertemuan)',
        '-',
        totalMembers,
        0,
        0,
        '0%',
      ]);
      grandTotalPeserta += totalMembers;
    } else {
      sessions.forEach((s) => {
        let hadir = 0;

        members.forEach((m) => {
          const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
          if (st === 'hadir') {
            hadir++;
          }
        });

        const tidakHadir = totalMembers - hadir;
        const pct = totalMembers > 0 ? Math.round((hadir / totalMembers) * 100) : 0;

        grandTotalPeserta += totalMembers;
        grandTotalHadir += hadir;
        grandTotalTidakHadir += tidakHadir;

        rekapData.push([
          rekapCounter++,
          dir.name,
          s.date || '-',
          s.title || '-',
          s.teacher || '-',
          totalMembers,
          hadir,
          tidakHadir,
          `${pct}%`,
        ]);
      });
    }
  });

  // Grand total row
  const grandPct = grandTotalPeserta > 0 ? Math.round((grandTotalHadir / grandTotalPeserta) * 100) : 0;
  rekapData.push([]);
  rekapData.push([
    '',
    'TOTAL REKAPITULASI KESELURUHAN',
    '',
    '',
    '',
    grandTotalPeserta,
    grandTotalHadir,
    grandTotalTidakHadir,
    `${grandPct}%`,
  ]);

  // Signatures on Rekap sheet
  rekapData.push([]);
  rekapData.push([]);
  rekapData.push(['', 'Mengetahui,', '', '', '', '', '', '', `Jakarta, ${todayFormatted}`]);
  rekapData.push(["", "Pimpinan / Pengasuh Majlis,", '', '', '', '', '', '', 'Petugas Administrasi Presensi']);
  rekapData.push([]);
  rekapData.push([]);
  rekapData.push([]);
  rekapData.push(['', '( Habib / Pengasuh Majlis )', '', '', '', '', '', '', '( Petugas Administrasi )']);

  const wsRekap = XLSX.utils.aoa_to_sheet(rekapData);

  wsRekap['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 8 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 8 } },
  ];

  wsRekap['!cols'] = [
    { wch: 6 },  // No
    { wch: 24 }, // Direktori
    { wch: 16 }, // Tanggal
    { wch: 32 }, // Judul
    { wch: 24 }, // Pengampu
    { wch: 14 }, // Total Peserta
    { wch: 12 }, // Hadir
    { wch: 14 }, // Tidak Hadir
    { wch: 16 }, // % Kehadiran
  ];

  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekapitulasi Kehadiran');

  // Generate filename
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const filename = `Laporan_Presensi_MiftahulKhoir_${yyyy}-${mm}-${dd}.xlsx`;

  // Trigger browser download
  XLSX.writeFile(wb, filename);

  return filename;
}

export function downloadExcelTemplate() {
  const wb = XLSX.utils.book_new();
  const headers = [
    'Foto',
    'Nama Santri',
    'Kelas',
    'TTL',
    'Nama Ibu',
    'Nama Bapak',
    'No. Telp',
    'Tahun Masuk',
    'Alamat',
  ];

  const sheets = [
    {
      name: 'Santri Sore',
      rows: [
        headers,
        ['', 'Contoh Santri Sore', 'Kelas Iqro', 'Jakarta, 19 Mei 2016', 'Ibu Wiwik', '', '0812-0001-0101', '2024', 'Jl. Luar Batang I No. 08, Penjaringan'],
      ],
    },
    {
      name: 'Santri Malam',
      rows: [
        headers,
        ['', 'Contoh Santri Malam', 'Kelas Alquran', 'Jakarta, 18 September 2013', '', 'Bpk. Budi Santoso', '0813-0002-0201', '2023', 'Jl. Luar Batang VI No. 23, Penjaringan'],
      ],
    },
    {
      name: 'Alumni',
      rows: [
        headers,
        ['', 'Contoh Alumni', 'Alumni (2022)', '', '', '', '0857-0003-0301', '', 'Luar Batang, Penjaringan, Jakarta Utara'],
      ],
    },
  ];

  sheets.forEach((s) => {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = [
      { wch: 18 }, // Foto
      { wch: 22 }, // Nama Santri
      { wch: 20 }, // Kelas
      { wch: 24 }, // TTL
      { wch: 20 }, // Nama Ibu
      { wch: 22 }, // Nama Bapak
      { wch: 16 }, // No. Telp
      { wch: 14 }, // Tahun Masuk
      { wch: 40 }, // Alamat
    ];
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  });

  const filename = 'Template_Database_Santri_Format_Final.xlsx';
  XLSX.writeFile(wb, filename);
  return filename;
}
