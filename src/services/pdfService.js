import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate, getMemberMotherName, getMemberGenderLabel } from '../utils/helpers.js';

/**
 * Loads an image url into an HTMLImageElement or Canvas to get Base64
 */
function loadImageBase64(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function generatePDFReport({ directory, session, type = 'session_all_directories', directories = [], sessionDate = '' }) {
  if (type === 'session_all_directories' || (type === 'session' && (!directory || directories.length > 0) && sessionDate)) {
    const sDate = sessionDate || (session ? session.date : '');
    return generateSessionAllDirectoriesPDF({ sessionDate: sDate, directories });
  }

  if (type === 'all_directories') {
    return generateAllDirectoriesPDF(directories);
  }

  if (!directory) {
    throw new Error('Pilih direktori terlebih dahulu.');
  }

  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Try loading logo
  const logoData = await loadImageBase64('/logoaja.png');

  // ==========================================
  // KOP SURAT RESMI
  // ==========================================
  // Header background bar (Forest Green)
  doc.setFillColor(27, 67, 50); // #1B4332
  doc.roundedRect(margin, 10, contentWidth, 30, 2, 2, 'F');

  // Accent leaf green bottom stripe
  doc.setFillColor(56, 161, 26); // #38A11A
  doc.rect(margin, 38, contentWidth, 2, 'F');

  // Logo box (white square 21mm x 21mm)
  const logoBoxX = margin + 4;
  const logoBoxY = 14;
  const logoBoxSize = 22;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2, 2, 'F');

  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', logoBoxX + 1.5, logoBoxY + 1.5, logoBoxSize - 3, logoBoxSize - 3);
    } catch (e) {
      drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
    }
  } else {
    drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
  }

  // Kop Text
  const textLeft = logoBoxX + logoBoxSize + 6;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text("YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR", textLeft, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Luar Batang Jakarta', textLeft, 26);

  doc.setFontSize(8.5);
  doc.setTextColor(216, 243, 220); // Sage #D8F3DC
  doc.text('Sistem Presensi Satu Arah — Dokumen Laporan Resmi', textLeft, 32);

  let currentY = 46;

  // ==========================================
  // JUDUL LAPORAN & METADATA
  // ==========================================
  doc.setTextColor(27, 67, 50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);

  const reportTitle =
    type === 'session'
      ? 'LAPORAN PRESENSI KEHADIRAN SESI'
      : 'REKAPITULASI PRESENSI KEHADIRAN KESELURUHAN';

  doc.text(reportTitle, pageWidth / 2, currentY, { align: 'center' });
  currentY += 8;

  // Meta card
  doc.setFillColor(242, 246, 244); // #F2F6F4
  doc.setDrawColor(216, 243, 220);
  doc.roundedRect(margin, currentY, contentWidth, type === 'session' ? 24 : 18, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);

  const metaCol1 = margin + 5;
  const metaCol2 = margin + (contentWidth / 2) + 5;
  let metaY = currentY + 6;

  // Left col
  doc.setFont('helvetica', 'bold');
  doc.text('Direktori:', metaCol1, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(directory.name, metaCol1 + 25, metaY);

  if (type === 'session' && session) {
    metaY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Judul Kegiatan:', metaCol1, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(session.title || '-', metaCol1 + 25, metaY);

    metaY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Pengampu:', metaCol1, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(session.teacher || '-', metaCol1 + 25, metaY, { maxWidth: metaCol2 - metaCol1 - 28 });

    // Right col
    let rightY = currentY + 6;
    doc.setFont('helvetica', 'bold');
    doc.text('Tanggal Sesi:', metaCol2, rightY);
    doc.setFont('helvetica', 'normal');
    doc.text(session.date ? formatDate(session.date) : '-', metaCol2 + 25, rightY);

    rightY += 5;
    const now = new Date();
    doc.setFont('helvetica', 'bold');
    doc.text('Tanggal Cetak:', metaCol2, rightY);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDate(now.toISOString().split('T')[0]), metaCol2 + 25, rightY);

    if (session.isLocked) {
      rightY += 5;
      doc.setFont('helvetica', 'bold');
      doc.text('Status Sesi:', metaCol2, rightY);
      doc.setTextColor(5, 150, 105); // green
      doc.text('Resmi / Dipatenkan (Final)', metaCol2 + 25, rightY);
      doc.setTextColor(55, 65, 81);
    }

    currentY += session.isLocked ? 34 : 30;
  } else {
    metaY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Total Sesi:', metaCol1, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(String((directory.sessions || []).length), metaCol1 + 25, metaY);

    // Right col
    let rightY = currentY + 6;
    const now = new Date();
    doc.setFont('helvetica', 'bold');
    doc.text('Tanggal Cetak:', metaCol2, rightY);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDate(now.toISOString().split('T')[0]), metaCol2 + 25, rightY);

    currentY += 24;
  }

  // ==========================================
  // RINGKASAN STATISTIK
  // ==========================================
  const members = directory.members || [];
  const totalPeserta = members.length;

  if (type === 'session' && session) {
    let hadirCount = 0;
    members.forEach((m) => {
      const st = session.attendance ? session.attendance[m.id] : 'tidak_hadir';
      if (st === 'hadir') hadirCount++;
    });
    const tidakHadirCount = totalPeserta - hadirCount;
    const pct = totalPeserta > 0 ? Math.round((hadirCount / totalPeserta) * 100) : 0;

    // Stat boxes (4 boxes)
    const boxGap = 3;
    const boxWidth = (contentWidth - (boxGap * 3)) / 4;
    const boxHeight = 12;

    drawStatBox(doc, margin, currentY, boxWidth, boxHeight, 'Total Peserta', String(totalPeserta), [27, 67, 50]);
    drawStatBox(doc, margin + (boxWidth + boxGap) * 1, currentY, boxWidth, boxHeight, 'Hadir', String(hadirCount), [56, 161, 26]);
    drawStatBox(doc, margin + (boxWidth + boxGap) * 2, currentY, boxWidth, boxHeight, 'Tidak Hadir', String(tidakHadirCount), [225, 29, 72]);
    drawStatBox(doc, margin + (boxWidth + boxGap) * 3, currentY, boxWidth, boxHeight, '% Kehadiran', `${pct}%`, [27, 67, 50]);

    currentY += boxHeight + 8;
  }

  // ==========================================
  // TABEL PESERTA
  // ==========================================
  if (type === 'session' && session) {
    const tableRows = members.map((m, idx) => {
      const st = session.attendance ? session.attendance[m.id] : 'tidak_hadir';
      const statusText = st === 'hadir' ? 'Hadir' : 'Tidak Hadir';
      return [
        idx + 1,
        m.nisn || '-',
        m.name || '-',
        m.kelas || '-',
        statusText,
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['No', 'ID / NISN', 'Nama Lengkap', 'Kelas / Keterangan', 'Status']],
      body: tableRows,
      margin: { left: margin, right: margin, bottom: 35 },
      theme: 'grid',
      headStyles: {
        fillColor: [27, 67, 50],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 9,
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { cellWidth: 32 },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 35 },
        4: { cellWidth: 28, halign: 'center' },
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        overflow: 'linebreak',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 249],
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 4) {
          if (data.cell.raw === 'Hadir') {
            data.cell.styles.textColor = [27, 67, 50];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
  } else {
    // REKAP KESELURUHAN
    const sessions = directory.sessions || [];
    const tableRows = members.map((m, idx) => {
      let hadirCount = 0;
      sessions.forEach((s) => {
        const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
        if (st === 'hadir') {
          hadirCount++;
        }
      });
      const totalSesi = sessions.length;
      const tidakHadirCount = totalSesi - hadirCount;
      const pct = totalSesi > 0 ? Math.round((hadirCount / totalSesi) * 100) : 0;

      return [
        idx + 1,
        m.nisn || '-',
        m.name || '-',
        m.kelas || '-',
        hadirCount,
        tidakHadirCount,
        `${pct}%`,
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['No', 'ID / NISN', 'Nama Lengkap', 'Kelas', 'Hadir', 'Tidak Hadir', '% Hadir']],
      body: tableRows,
      margin: { left: margin, right: margin, bottom: 35 },
      theme: 'grid',
      headStyles: {
        fillColor: [27, 67, 50],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 9,
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { cellWidth: 32 },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 30 },
        4: { cellWidth: 20, halign: 'center' },
        5: { cellWidth: 24, halign: 'center' },
        6: { cellWidth: 20, halign: 'center' },
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        overflow: 'linebreak',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 249],
      },
    });
  }

  // ==========================================
  // AREA TANDA TANGAN (SIGNATURE)
  // ==========================================
  let finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : currentY + 40;

  // If signature exceeds page, add page
  if (finalY + 35 > pageHeight) {
    doc.addPage();
    finalY = 25;
  }

  const sigBoxWidth = 60;
  const sigX = pageWidth - margin - sigBoxWidth;

  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');

  doc.text('Jakarta, ' + formatDate(new Date().toISOString().split('T')[0]), sigX, finalY);
  doc.text('Guru / Pengampu Kegiatan,', sigX, finalY + 5);

  // Line for signature
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.3);
  doc.line(sigX, finalY + 26, sigX + sigBoxWidth, finalY + 26);

  const teacherName = (session && session.teacher) ? `(${session.teacher})` : '( ........................................ )';
  doc.setFont('helvetica', 'bold');
  const teacherSigLines = doc.splitTextToSize(teacherName, sigBoxWidth + 15);
  doc.text(teacherSigLines, sigX, finalY + 31);

  // Footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(156, 163, 175);
    doc.text(
      `Yayasan Majlis Ta'lim Miftahul Khoir — Halaman ${i} dari ${totalPages}`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Dicetak pada ${new Date().toLocaleString('id-ID')}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const dateSlug = new Date().toISOString().split('T')[0];
  const dirSlug = directory.name.replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `Laporan_${type === 'session' ? 'Sesi' : 'Rekap'}_${dirSlug}_${dateSlug}.pdf`;

  doc.save(filename);
  return filename;
}

function drawStatBox(doc, x, y, w, h, label, value, textColor = [27, 67, 50]) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(x, y, w, h, 1.5, 1.5, 'FD');

  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(label, x + 3, y + 4.5);

  doc.setFontSize(10);
  doc.setTextColor(textColor[0], textColor[1], textColor[2]);
  doc.setFont('helvetica', 'bold');
  doc.text(value, x + 3, y + 9.5);
}

function drawFallbackLogo(doc, x, y, size) {
  doc.setFillColor(27, 67, 50);
  doc.roundedRect(x + 1, y + 1, size - 2, size - 2, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('MK', x + size / 2, y + size / 2 + 1.5, { align: 'center' });
}

export async function generateAllDirectoriesPDF(directories) {
  if (!directories || directories.length === 0) {
    throw new Error('Tidak ada data direktori untuk dicetak.');
  }

  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const logoData = await loadImageBase64('/logoaja.png');

  // Helper for drawing Kop on a page
  const drawKop = (y = 10) => {
    doc.setFillColor(27, 67, 50); // #1B4332
    doc.roundedRect(margin, y, contentWidth, 30, 2, 2, 'F');

    doc.setFillColor(56, 161, 26); // #38A11A
    doc.rect(margin, y + 28, contentWidth, 2, 'F');

    const logoBoxX = margin + 4;
    const logoBoxY = y + 4;
    const logoBoxSize = 22;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2, 2, 'F');

    if (logoData) {
      try {
        doc.addImage(logoData, 'PNG', logoBoxX + 1.5, logoBoxY + 1.5, logoBoxSize - 3, logoBoxSize - 3);
      } catch (e) {
        drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
      }
    } else {
      drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
    }

    const textLeft = logoBoxX + logoBoxSize + 6;
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text("YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR", textLeft, y + 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Luar Batang Jakarta', textLeft, y + 16);

    doc.setFontSize(8.5);
    doc.setTextColor(216, 243, 220); // Sage #D8F3DC
    doc.text('Sistem Presensi Satu Arah — Dokumen Laporan Resmi', textLeft, y + 22);
  };

  // Draw Kop on Page 1
  drawKop(10);
  let currentY = 46;

  // Title
  doc.setTextColor(27, 67, 50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN REKAPITULASI PRESENSI KESELURUHAN DIREKTORI', pageWidth / 2, currentY, { align: 'center' });
  currentY += 8;

  // Calculate Grand Totals across all directories
  let totalAllMembers = 0;
  let totalAllSessions = 0;
  let grandTotalSlots = 0;
  let grandHadir = 0;
  let grandTidakHadir = 0;

  directories.forEach((dir) => {
    const mems = dir.members || [];
    const sess = dir.sessions || [];
    totalAllMembers += mems.length;
    totalAllSessions += sess.length;

    sess.forEach((s) => {
      mems.forEach((m) => {
        grandTotalSlots++;
        const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
        if (st === 'hadir') grandHadir++;
        else grandTidakHadir++;
      });
    });
  });

  const grandPct = grandTotalSlots > 0 ? Math.round((grandHadir / grandTotalSlots) * 100) : 0;

  // Metadata Card
  doc.setFillColor(242, 246, 244); // #F2F6F4
  doc.setDrawColor(216, 243, 220);
  doc.roundedRect(margin, currentY, contentWidth, 22, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  const metaCol1 = margin + 5;
  const metaCol2 = margin + (contentWidth / 2) + 5;
  let metaY = currentY + 6;

  doc.setFont('helvetica', 'bold');
  doc.text('Cakupan Laporan:', metaCol1, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(`Seluruh Direktori Tanpa Terkecuali (${directories.length} Direktori)`, metaCol1 + 32, metaY);

  metaY += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Daftar Direktori:', metaCol1, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(directories.map((d) => d.name).join(', '), metaCol1 + 32, metaY);

  metaY += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Total Peserta:', metaCol1, metaY);
  doc.setFont('helvetica', 'normal');
  doc.text(`${totalAllMembers} Orang Terdaftar (${totalAllSessions} Total Sesi Dilaksanakan)`, metaCol1 + 32, metaY);

  let rightY = currentY + 6;
  const now = new Date();
  doc.setFont('helvetica', 'bold');
  doc.text('Tanggal Cetak:', metaCol2, rightY);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(now.toISOString().split('T')[0]), metaCol2 + 25, rightY);

  rightY += 5.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Status Data:', metaCol2, rightY);
  doc.setTextColor(5, 150, 105);
  doc.text('Resmi Yayasan Miftahul Khoir', metaCol2 + 25, rightY);
  doc.setTextColor(55, 65, 81);

  currentY += 28;

  // Stat boxes (4 boxes)
  const boxGap = 3;
  const boxWidth = (contentWidth - (boxGap * 3)) / 4;
  const boxHeight = 12;

  drawStatBox(doc, margin, currentY, boxWidth, boxHeight, 'Total Peserta', String(totalAllMembers), [27, 67, 50]);
  drawStatBox(doc, margin + (boxWidth + boxGap) * 1, currentY, boxWidth, boxHeight, 'Total Hadir', String(grandHadir), [56, 161, 26]);
  drawStatBox(doc, margin + (boxWidth + boxGap) * 2, currentY, boxWidth, boxHeight, 'Total Tidak Hadir', String(grandTidakHadir), [225, 29, 72]);
  drawStatBox(doc, margin + (boxWidth + boxGap) * 3, currentY, boxWidth, boxHeight, '% Kehadiran Rata²', `${grandPct}%`, [27, 67, 50]);

  currentY += boxHeight + 8;

  // Section 1: Summary Table per Directory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 67, 50);
  doc.text('I. RINGKASAN REKAPITULASI SETIAP DIREKTORI', margin, currentY);
  currentY += 4;

  const summaryRows = directories.map((dir, idx) => {
    const mems = dir.members || [];
    const sess = dir.sessions || [];
    let dirSlots = 0;
    let dirHadir = 0;

    sess.forEach((s) => {
      mems.forEach((m) => {
        dirSlots++;
        const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
        if (st === 'hadir') dirHadir++;
      });
    });

    const dirTidakHadir = dirSlots - dirHadir;
    const dirPct = dirSlots > 0 ? Math.round((dirHadir / dirSlots) * 100) : 0;
    return [
      idx + 1,
      dir.name,
      mems.length,
      sess.length,
      dirHadir,
      dirTidakHadir,
      `${dirPct}%`,
    ];
  });

  // Append Grand Total Row
  summaryRows.push([
    '',
    'TOTAL GABUNGAN KESELURUHAN',
    totalAllMembers,
    totalAllSessions,
    grandHadir,
    grandTidakHadir,
    `${grandPct}%`,
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['No', 'Nama Direktori', 'Anggota', 'Sesi', 'Hadir', 'Tidak Hadir', '% Hadir']],
    body: summaryRows,
    margin: { left: margin, right: margin, bottom: 25 },
    theme: 'grid',
    headStyles: {
      fillColor: [27, 67, 50],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 20, halign: 'center' },
      5: { cellWidth: 24, halign: 'center' },
      6: { cellWidth: 20, halign: 'center' },
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    didParseCell: (data) => {
      // Bold the last row (Grand Total)
      if (data.row.index === summaryRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [232, 245, 226]; // light sage
        data.cell.styles.textColor = [27, 67, 50];
      }
    },
  });

  currentY = doc.lastAutoTable.finalY + 10;

  // Section 2: Detailed Member Table per Directory
  directories.forEach((dir, dIdx) => {
    // If not enough vertical space, add page
    if (currentY + 35 > pageHeight) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 67, 50);
    doc.text(`II.${dIdx + 1} Rincian Kehadiran: ${dir.name} (${(dir.members || []).length} Peserta, ${(dir.sessions || []).length} Sesi)`, margin, currentY);
    currentY += 4;

    const mems = dir.members || [];
    const sess = dir.sessions || [];

    const detailRows = mems.map((m, mIdx) => {
      let mHadir = 0;

      sess.forEach((s) => {
        const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
        if (st === 'hadir') mHadir++;
      });

      const totalSesi = sess.length;
      const mTidakHadir = totalSesi - mHadir;
      const mPct = totalSesi > 0 ? Math.round((mHadir / totalSesi) * 100) : 0;

      return [
        mIdx + 1,
        m.nisn || '-',
        m.name || '-',
        m.kelas || '-',
        mHadir,
        mTidakHadir,
        `${mPct}%`,
      ];
    });

    if (detailRows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text('(Belum ada peserta terdaftar pada direktori ini)', margin + 4, currentY + 4);
      currentY += 12;
    } else {
      autoTable(doc, {
        startY: currentY,
        head: [['No', 'ID / NISN', 'Nama Lengkap', 'Kelas', 'Hadir', 'Tidak Hadir', '% Hadir']],
        body: detailRows,
        margin: { left: margin, right: margin, bottom: 25 },
        theme: 'grid',
        headStyles: {
          fillColor: [45, 106, 79],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 8.5,
          halign: 'center',
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 30 },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 30 },
          4: { cellWidth: 20, halign: 'center' },
          5: { cellWidth: 24, halign: 'center' },
          6: { cellWidth: 20, halign: 'center' },
        },
        styles: {
          fontSize: 8,
          cellPadding: 2.2,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 249],
        },
      });

      currentY = doc.lastAutoTable.finalY + 8;
    }
  });

  // Signature Block
  let finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : currentY + 12;
  if (finalY + 35 > pageHeight) {
    doc.addPage();
    finalY = 25;
  }

  const sigBoxWidth = 70;
  const sigX = pageWidth - margin - sigBoxWidth;

  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');

  doc.text('Jakarta, ' + formatDate(now.toISOString().split('T')[0]), sigX, finalY);
  doc.text('Pimpinan / Pengasuh Majlis Ta\'lim,', sigX, finalY + 5);

  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.3);
  doc.line(sigX, finalY + 26, sigX + sigBoxWidth, finalY + 26);

  doc.setFont('helvetica', 'bold');
  doc.text('( Pengasuh Majlis Miftahul Khoir )', sigX, finalY + 31);

  // Footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(156, 163, 175);
    doc.text(
      `Yayasan Majlis Ta'lim Miftahul Khoir — Halaman ${i} dari ${totalPages}`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Dicetak pada ${new Date().toLocaleString('id-ID')}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const dateSlug = now.toISOString().split('T')[0];
  const filename = `Laporan_Rekap_Seluruh_Direktori_${dateSlug}.pdf`;
  doc.save(filename);
  return filename;
}

export async function generateSessionAllDirectoriesPDF({ sessionDate, directories = [] }) {
  if (!directories || directories.length === 0) {
    throw new Error('Tidak ada data direktori untuk dicetak.');
  }

  // Canonical session date
  let targetDate = (sessionDate || '').trim();
  if (!targetDate) {
    for (const d of directories) {
      if (d.sessions && d.sessions.length > 0) {
        targetDate = d.sessions[d.sessions.length - 1].date;
        break;
      }
    }
  }

  if (!targetDate) {
    throw new Error('Tidak ada sesi presensi yang ditemukan untuk dicetak.');
  }

  // Canonical session metadata
  let canonicalTitle = '';
  let canonicalTeacher = '';
  directories.forEach((d) => {
    const s = (d.sessions || []).find((ses) => (ses.date || '').trim() === targetDate);
    if (s) {
      if (!canonicalTitle && s.title) canonicalTitle = s.title.trim();
      if (!canonicalTeacher && s.teacher) canonicalTeacher = s.teacher.trim();
    }
  });

  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const now = new Date();

  const logoData = await loadImageBase64('/logoaja.png');

  // Helper for drawing Kop on a page
  const drawKop = (y = 10) => {
    doc.setFillColor(27, 67, 50); // #1B4332
    doc.roundedRect(margin, y, contentWidth, 30, 2, 2, 'F');

    doc.setFillColor(56, 161, 26); // #38A11A
    doc.rect(margin, y + 28, contentWidth, 2, 'F');

    const logoBoxX = margin + 4;
    const logoBoxY = y + 4;
    const logoBoxSize = 22;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, 2, 2, 'F');

    if (logoData) {
      try {
        doc.addImage(logoData, 'PNG', logoBoxX + 1.5, logoBoxY + 1.5, logoBoxSize - 3, logoBoxSize - 3);
      } catch (e) {
        drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
      }
    } else {
      drawFallbackLogo(doc, logoBoxX, logoBoxY, logoBoxSize);
    }

    const textLeft = logoBoxX + logoBoxSize + 6;
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text("YAYASAN MAJLIS TA'LIM MIFTAHUL KHOIR", textLeft, y + 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Luar Batang Jakarta', textLeft, y + 16);

    doc.setFontSize(8.5);
    doc.setTextColor(216, 243, 220); // Sage #D8F3DC
    doc.text('Sistem Presensi Satu Arah — Dokumen Laporan Resmi Sesi', textLeft, y + 22);
  };

  // Draw Kop on Page 1
  drawKop(10);
  let currentY = 46;

  // Title
  doc.setTextColor(27, 67, 50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('LAPORAN REKAPITULASI PRESENSI SESI', pageWidth / 2, currentY, { align: 'center' });
  currentY += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(75, 85, 99);
  doc.text(
    `Sesi Tanggal: ${formatDate(targetDate)}  |  Acara: ${canonicalTitle || 'Kegiatan Rutin'}  |  Pengampu: ${canonicalTeacher || '-'}`,
    pageWidth / 2,
    currentY,
    { align: 'center', maxWidth: pageWidth - (margin * 2) }
  );
  currentY += 8;

  // Compute Grand Totals across directories for this session
  let grandTotalPeserta = 0;
  let grandTotalHadir = 0;
  let grandTotalTidakHadir = 0;

  const rekapRows = directories.map((dir, idx) => {
    const mems = dir.members || [];
    const totalMembers = mems.length;
    const session = (dir.sessions || []).find((s) => (s.date || '').trim() === targetDate);

    let dirHadir = 0;
    if (session && session.attendance) {
      mems.forEach((m) => {
        if (session.attendance[m.id] === 'hadir') dirHadir++;
      });
    }

    const dirTidakHadir = totalMembers - dirHadir;
    const dirPct = totalMembers > 0 ? Math.round((dirHadir / totalMembers) * 100) : 0;

    grandTotalPeserta += totalMembers;
    grandTotalHadir += dirHadir;
    grandTotalTidakHadir += dirTidakHadir;

    return [
      idx + 1,
      dir.name,
      totalMembers,
      dirHadir,
      dirTidakHadir,
      `${dirPct}%`,
    ];
  });

  const grandPct = grandTotalPeserta > 0 ? Math.round((grandTotalHadir / grandTotalPeserta) * 100) : 0;

  // Draw 4 stat boxes
  const boxW = (contentWidth - 9) / 4;
  const boxH = 15;
  drawStatBox(doc, margin, currentY, boxW, boxH, 'Total Direktori', `${directories.length} Direktori`, [27, 67, 50]);
  drawStatBox(doc, margin + boxW + 3, currentY, boxW, boxH, 'Total Peserta', `${grandTotalPeserta} Orang`, [27, 67, 50]);
  drawStatBox(doc, margin + (boxW + 3) * 2, currentY, boxW, boxH, 'Total Hadir Sesi', `${grandTotalHadir} Orang`, [56, 161, 26]);
  drawStatBox(doc, margin + (boxW + 3) * 3, currentY, boxW, boxH, '% Kehadiran Sesi', `${grandPct}%`, [27, 67, 50]);
  currentY += boxH + 8;

  // SECTION I: TABEL REKAPITULASI SESI (SELURUH DIREKTORI)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(27, 67, 50);
  doc.text('I. REKAPITULASI KEHADIRAN SESI PER DIREKTORI', margin, currentY);
  currentY += 4;

  autoTable(doc, {
    startY: currentY,
    head: [['No', 'Nama Direktori', 'Jumlah Peserta', 'Hadir', 'Tidak Hadir', '% Kehadiran']],
    body: [
      ...rekapRows,
      [
        { content: 'TOTAL KESELURUHAN DIREKTORI', colSpan: 2, styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 247, 242] } },
        { content: String(grandTotalPeserta), styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 247, 242] } },
        { content: String(grandTotalHadir), styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 247, 242] } },
        { content: String(grandTotalTidakHadir), styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 247, 242] } },
        { content: `${grandPct}%`, styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 247, 242] } },
      ],
    ],
    margin: { left: margin, right: margin, bottom: 25 },
    theme: 'grid',
    headStyles: {
      fillColor: [27, 67, 50],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 28, halign: 'center' },
      3: { cellWidth: 24, halign: 'center' },
      4: { cellWidth: 26, halign: 'center' },
      5: { cellWidth: 26, halign: 'center' },
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 249],
    },
  });

  currentY = doc.lastAutoTable.finalY + 10;

  // SECTION II: RINCIAN DAFTAR HADIR PESERTA PER DIREKTORI KHUSUS SESI INI
  if (currentY + 25 > pageHeight) {
    doc.addPage();
    drawKop(10);
    currentY = 46;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(27, 67, 50);
  doc.text('II. RINCIAN KEHADIRAN PESERTA PER DIREKTORI PADA SESI INI', margin, currentY);
  currentY += 4.5;

  directories.forEach((dir) => {
    const mems = dir.members || [];
    const session = (dir.sessions || []).find((s) => (s.date || '').trim() === targetDate);

    let dirHadir = 0;
    if (session && session.attendance) {
      mems.forEach((m) => {
        if (session.attendance[m.id] === 'hadir') dirHadir++;
      });
    }
    const dirTidakHadir = mems.length - dirHadir;
    const dirPct = mems.length > 0 ? Math.round((dirHadir / mems.length) * 100) : 0;

    if (currentY + 28 > pageHeight) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(45, 106, 79);
    doc.text(
      `Direktori: ${dir.name}  (Total: ${mems.length} Peserta | Hadir: ${dirHadir} | Tidak Hadir: ${dirTidakHadir} | ${dirPct}%)`,
      margin,
      currentY
    );
    currentY += 4;

    const detailRows = mems.map((m, mIdx) => {
      const st = session && session.attendance ? session.attendance[m.id] : 'tidak_hadir';
      const statusLabel = st === 'hadir' ? 'Hadir' : 'Tidak Hadir';
      const fullName =
        (m.dataExcel && (m.dataExcel['Nama Lengkap Santri'] || m.dataExcel['Nama Lengkap']))
          ? String(m.dataExcel['Nama Lengkap Santri'] || m.dataExcel['Nama Lengkap']).trim()
          : (m.name || '-');
      const genderLabel = getMemberGenderLabel(m, dir.name);
      const motherName = getMemberMotherName(m) || '-';
      return [
        mIdx + 1,
        fullName || '-',
        genderLabel,
        motherName,
        m.kelas || '-',
        statusLabel,
      ];
    });

    if (detailRows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text('(Belum ada peserta terdaftar pada direktori ini)', margin + 4, currentY + 4);
      currentY += 12;
    } else {
      autoTable(doc, {
        startY: currentY,
        head: [['No', 'Nama Lengkap', 'Jenis Kelamin', 'Nama Ibu', 'Kelas', 'Status Sesi']],
        body: detailRows,
        margin: { left: margin, right: margin, bottom: 25 },
        theme: 'grid',
        headStyles: {
          fillColor: [45, 106, 79],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 8.5,
          halign: 'center',
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 'auto' },
          2: { cellWidth: 24, halign: 'center' },
          3: { cellWidth: 42 },
          4: { cellWidth: 28 },
          5: { cellWidth: 26, halign: 'center' },
        },
        styles: {
          fontSize: 8,
          cellPadding: 2.2,
          overflow: 'linebreak',
        },
        alternateRowStyles: {
          fillColor: [248, 250, 249],
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 5) {
            if (data.cell.raw === 'Hadir') {
              data.cell.styles.textColor = [27, 67, 50];
              data.cell.styles.fontStyle = 'bold';
            } else {
              data.cell.styles.textColor = [225, 29, 72];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        },
      });

      currentY = doc.lastAutoTable.finalY + 8;
    }
  });

  // Signature Block
  let finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : currentY + 12;
  if (finalY + 35 > pageHeight) {
    doc.addPage();
    finalY = 25;
  }

  const sigBoxWidth = 70;
  const sigX = pageWidth - margin - sigBoxWidth;

  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');

  doc.text('Jakarta, ' + formatDate(now.toISOString().split('T')[0]), sigX, finalY);
  doc.text('Guru / Pengampu Kegiatan,', sigX, finalY + 5);

  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.3);
  doc.line(sigX, finalY + 26, sigX + sigBoxWidth, finalY + 26);

  doc.setFont('helvetica', 'bold');
  const teacherDisplay = canonicalTeacher ? `( ${canonicalTeacher} )` : '( Guru Pengampu )';
  const teacherSigLines = doc.splitTextToSize(teacherDisplay, sigBoxWidth + 15);
  doc.text(teacherSigLines, sigX, finalY + 31);

  // Left signature (Pimpinan Majlis)
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', margin, finalY);
  doc.text("Pimpinan Majlis Ta'lim,", margin, finalY + 5);
  doc.line(margin, finalY + 26, margin + sigBoxWidth, finalY + 26);
  doc.setFont('helvetica', 'bold');
  doc.text('( Habib / Pimpinan Majlis )', margin, finalY + 31);

  // Footer on all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(156, 163, 175);
    doc.text(
      `Yayasan Majlis Ta'lim Miftahul Khoir — Halaman ${i} dari ${totalPages}`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Dicetak pada ${new Date().toLocaleString('id-ID')}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const cleanDate = targetDate.replace(/[^0-9a-zA-Z]/g, '-');
  const filename = `Laporan_Rekap_Sesi_${cleanDate}.pdf`;
  doc.save(filename);
  return filename;
}
