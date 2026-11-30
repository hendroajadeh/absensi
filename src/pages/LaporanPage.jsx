import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../state/AppContext';
import { exportToExcel, parseExcelFile } from '../services/excelService';
import { generatePDFReport } from '../services/pdfService';
import DirectorySwitcher from '../components/DirectorySwitcher';
import ConfirmModal from '../components/ConfirmModal';
import DataSourceModal from '../components/DataSourceModal';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Upload,
  Calendar,
  CalendarDays,
  Layers,
  Database,
  Printer,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Lock,
  Clock,
  Sparkles,
  Save,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { formatDateShort } from '../utils/helpers';

export default function LaporanPage() {
  const { state, dispatch, showToast } = useApp();
  const { directories, activeDirectoryId, fileName, hasChanges } = state;

  const [modalSourceOpen, setModalSourceOpen] = useState(false);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [modalCloseDbOpen, setModalCloseDbOpen] = useState(false);
  const [pendingSourceData, setPendingSourceData] = useState(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // PDF options
  const [reportType, setReportType] = useState('session_all'); // 'session_all' | 'rekap' | 'session' | 'all_directories'
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedSessionDate, setSelectedSessionDate] = useState('');

  const currentDir = directories.find((d) => d.id === activeDirectoryId) || directories[0];
  const members = currentDir ? currentDir.members || [] : [];
  const sessions = currentDir ? currentDir.sessions || [] : [];

  // All unique sessions across all directories
  const uniqueSessions = useMemo(() => {
    const map = new Map();
    directories.forEach((dir) => {
      (dir.sessions || []).forEach((ses) => {
        const d = (ses.date || '').trim();
        if (d && !map.has(d)) {
          map.set(d, {
            date: d,
            title: ses.title || 'Kegiatan Rutin',
            teacher: ses.teacher || '-',
            isLocked: ses.isLocked,
          });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [directories]);

  // Set default selected session date
  useEffect(() => {
    if (uniqueSessions.length > 0 && (!selectedSessionDate || !uniqueSessions.find(s => s.date === selectedSessionDate))) {
      setSelectedSessionDate(uniqueSessions[uniqueSessions.length - 1].date);
    }
  }, [uniqueSessions, selectedSessionDate]);

  // Update selectedSessionId when dir changes
  useEffect(() => {
    if (sessions.length > 0 && (!selectedSessionId || !sessions.find((s) => s.id === selectedSessionId))) {
      setSelectedSessionId(sessions[sessions.length - 1].id);
    }
  }, [currentDir, sessions, selectedSessionId]);

  // Compute live aggregate stats for selected session date
  const selectedSessionStats = useMemo(() => {
    if (!selectedSessionDate) {
      return { totalPeserta: 0, totalHadir: 0, totalTidakHadir: 0, pct: 0, title: '', teacher: '', isLocked: false };
    }
    let totalPeserta = 0;
    let totalHadir = 0;
    let canonicalTitle = '';
    let canonicalTeacher = '';
    let isLocked = false;

    directories.forEach((dir) => {
      const mems = dir.members || [];
      totalPeserta += mems.length;
      const ses = (dir.sessions || []).find((s) => (s.date || '').trim() === selectedSessionDate.trim());
      if (ses) {
        if (!canonicalTitle && ses.title) canonicalTitle = ses.title;
        if (!canonicalTeacher && ses.teacher) canonicalTeacher = ses.teacher;
        if (ses.isLocked) isLocked = true;
        if (ses.attendance) {
          mems.forEach((m) => {
            if (ses.attendance[m.id] === 'hadir') totalHadir++;
          });
        }
      }
    });

    const totalTidakHadir = totalPeserta - totalHadir;
    const pct = totalPeserta > 0 ? Math.round((totalHadir / totalPeserta) * 100) : 0;
    return {
      totalPeserta,
      totalHadir,
      totalTidakHadir,
      pct,
      title: canonicalTitle || 'Kegiatan Rutin',
      teacher: canonicalTeacher || '-',
      isLocked,
    };
  }, [directories, selectedSessionDate]);

  const handleExportSessionExcel = (targetDate = selectedSessionDate) => {
    if (!targetDate) {
      showToast('Pilih sesi terlebih dahulu.', 'warning');
      return;
    }
    try {
      const fname = exportToExcel(directories, targetDate);
      showToast(`Rekap Sesi "${targetDate}" berhasil diunduh dalam file Excel (${fname}).`, 'success');
    } catch (err) {
      showToast('Gagal ekspor Excel rekap sesi: ' + err.message, 'error');
    }
  };

  const handlePrintSessionPdf = async (targetDate = selectedSessionDate) => {
    if (!targetDate) {
      showToast('Pilih sesi terlebih dahulu.', 'warning');
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const fname = await generatePDFReport({
        type: 'session_all_directories',
        sessionDate: targetDate,
        directories,
      });
      showToast(`Laporan PDF Rekap Sesi "${targetDate}" berhasil diunduh (${fname}).`, 'success');
    } catch (err) {
      showToast('Gagal membuat PDF rekap sesi: ' + err.message, 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSyncSessionDate = (targetDate = selectedSessionDate) => {
    if (!targetDate) return;
    let targetDir = null;
    let targetSession = null;
    for (const dir of directories) {
      const s = (dir.sessions || []).find(ses => (ses.date || '').trim() === targetDate.trim());
      if (s) {
        targetDir = dir;
        targetSession = s;
        break;
      }
    }
    if (targetDir && targetSession) {
      dispatch({
        type: 'SYNC_CURRENT_SESSION',
        payload: {
          directoryId: targetDir.id,
          sessionId: targetSession.id,
        },
      });
      showToast(`Sesi "${targetDate}" berhasil disinkronkan ke seluruh direktori!`, 'success');
    }
  };

  const handleExportExcel = () => {
    try {
      const exportedName = exportToExcel(directories);
      dispatch({ type: 'MARK_EXPORTED' });
      showToast(`Workbook Excel "${exportedName}" berhasil diunduh.`, 'success');
    } catch (err) {
      showToast('Gagal ekspor Excel: ' + err.message, 'error');
    }
  };

  const processImportData = async ({ data, fileName }) => {
    try {
      const importedDirs = await parseExcelFile(data);
      dispatch({
        type: 'LOAD_DATABASE',
        payload: {
          directories: importedDirs,
          fileName: fileName || 'Database.xlsx',
        },
      });
      showToast(`Database "${fileName}" berhasil dimuat.`, 'success');
    } catch (err) {
      showToast('Gagal memproses file Excel: ' + err.message, 'error');
    }
  };

  const handleLoadFile = (file) => {
    if (hasChanges) {
      setPendingSourceData({ data: file, fileName: file.name });
      setConfirmImportOpen(true);
    } else {
      processImportData({ data: file, fileName: file.name });
    }
  };

  const handleLoadDrive = (buffer, fileName) => {
    if (hasChanges) {
      setPendingSourceData({ data: buffer, fileName: fileName || 'GoogleDrive_Database.xlsx' });
      setConfirmImportOpen(true);
    } else {
      processImportData({ data: buffer, fileName: fileName || 'GoogleDrive_Database.xlsx' });
    }
  };

  const handleGeneratePDF = async () => {
    if (reportType === 'session_all') {
      if (!selectedSessionDate) {
        showToast('Pilih sesi yang ingin dicetak terlebih dahulu.', 'warning');
        return;
      }
      setIsGeneratingPdf(true);
      try {
        const pdfName = await generatePDFReport({
          type: 'session_all_directories',
          sessionDate: selectedSessionDate,
          directories,
        });
        showToast(`Laporan PDF Rekap Sesi "${selectedSessionDate}" berhasil diunduh.`, 'success');
      } catch (err) {
        showToast('Gagal membuat PDF: ' + err.message, 'error');
      } finally {
        setIsGeneratingPdf(false);
      }
      return;
    }

    if (reportType === 'all_directories') {
      setIsGeneratingPdf(true);
      try {
        const pdfName = await generatePDFReport({
          type: 'all_directories',
          directories,
        });
        showToast(`Laporan PDF Seluruh Direktori "${pdfName}" berhasil diunduh.`, 'success');
      } catch (err) {
        showToast('Gagal membuat PDF: ' + err.message, 'error');
      } finally {
        setIsGeneratingPdf(false);
      }
      return;
    }

    if (!currentDir) {
      showToast('Pilih direktori terlebih dahulu.', 'warning');
      return;
    }

    if (reportType === 'session') {
      const session = sessions.find((s) => s.id === selectedSessionId);
      if (!session) {
        showToast('Pilih sesi yang ingin dicetak terlebih dahulu.', 'warning');
        return;
      }

      setIsGeneratingPdf(true);
      try {
        const pdfName = await generatePDFReport({
          directory: currentDir,
          session,
          type: 'session',
        });
        showToast(`Laporan PDF "${pdfName}" berhasil diunduh.`, 'success');
      } catch (err) {
        showToast('Gagal membuat PDF: ' + err.message, 'error');
      } finally {
        setIsGeneratingPdf(false);
      }
    } else {
      // Rekap Keseluruhan Direktori Aktif
      setIsGeneratingPdf(true);
      try {
        const pdfName = await generatePDFReport({
          directory: currentDir,
          type: 'rekap',
        });
        showToast(`Rekap PDF "${pdfName}" berhasil diunduh.`, 'success');
      } catch (err) {
        showToast('Gagal membuat PDF: ' + err.message, 'error');
      } finally {
        setIsGeneratingPdf(false);
      }
    }
  };

  return (
    <div className="laporan-page-container">
      {/* 1. Database Info Bar */}
      <motion.div
        className="section-card scroll-reveal"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="laporan-db-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <motion.div
              className="shrink-0"
              style={{
                width: 44,
                height: 44,
                borderRadius: '12px',
                background: 'var(--sage)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--primary-forest)',
              }}
              whileHover={{ rotate: 10, scale: 1.08 }}
              transition={{ type: 'spring', stiffness: 300 }}
            >
              <Database size={24} />
            </motion.div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--primary-forest)', overflowWrap: 'anywhere' }}>
                {fileName || 'Database Baru'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Status: {hasChanges ? (
                  <span style={{ color: '#D97706', fontWeight: 600 }}>Ada Perubahan Belum Disimpan</span>
                ) : (
                  <span style={{ color: '#059669', fontWeight: 600 }}>Data Tersimpan Aman di Aplikasi</span>
                )}
              </div>
            </div>
          </div>

          <div className="laporan-db-actions">
            {hasChanges && (
              <motion.button
                className="btn-sm btn-leaf"
                onClick={() => {
                  dispatch({ type: 'SAVE_DATABASE' });
                  showToast('Data berhasil disimpan ke sistem! Tidak perlu impor file baru.', 'success');
                }}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <Save size={15} />
                <span>Simpan Data</span>
              </motion.button>
            )}
            <motion.button
              className="btn-sm btn-outline"
              onClick={() => setModalSourceOpen(true)}
              title="Pilih sumber data dari Komputer atau Google Drive"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <Upload size={15} className="shrink-0" />
              <span><span className="hide-mobile">Ganti / </span>Impor Data</span>
            </motion.button>
            <motion.button
              className="btn-sm btn-forest"
              onClick={handleExportExcel}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <Download size={15} className="shrink-0" />
              <span>Cadangkan Excel</span>
            </motion.button>
            <motion.button
              className="btn-sm btn-outline"
              onClick={() => setModalCloseDbOpen(true)}
              title="Tutup database saat ini dan kembali ke menu awal"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <LogOut size={15} />
              <span>Tutup Database</span>
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* 2. REKAPITULASI PRESENSI PER SESI (SELURUH DIREKTORI) */}
      <motion.div
        className="section-card scroll-reveal"
        style={{
          border: '1.5px solid var(--leaf-green)',
          background: 'linear-gradient(135deg, rgba(216,243,220,0.35) 0%, rgba(255,255,255,0.95) 100%)',
          marginBottom: 16,
        }}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="laporan-session-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="shrink-0"
              style={{
                width: 40,
                height: 40,
                borderRadius: '10px',
                background: 'var(--primary-forest)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}
            >
              <CalendarDays size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--primary-forest)', margin: 0 }}>
                Rekapitulasi Presensi Per Sesi (Seluruh Direktori)
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Laporan resmi khusus per sesi kegiatan yang merangkum seluruh direktori peserta (Murid, Wali Murid, dll.)
              </div>
            </div>
          </div>

          {uniqueSessions.length > 0 && (
            <div className="laporan-session-picker">
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary-forest)', margin: 0, flexShrink: 0 }}>
                Pilih Sesi:
              </label>
              <select
                value={selectedSessionDate}
                onChange={(e) => setSelectedSessionDate(e.target.value)}
                style={{ padding: '8px 12px', fontSize: '0.84rem', flex: 1, minWidth: 0, maxWidth: '100%', borderColor: 'var(--leaf-green)' }}
              >
                {uniqueSessions.map((s) => (
                  <option key={s.date} value={s.date}>
                    {s.date} — {s.title || 'Kegiatan'} ({s.teacher || 'Pengampu'}) {s.isLocked ? '🔒 [Dipatenkan]' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {uniqueSessions.length === 0 ? (
          <div style={{ padding: '16px', background: '#fff', borderRadius: 'var(--radius-md)', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Belum ada data sesi presensi. Buat sesi terlebih dahulu di menu <strong>Absensi</strong>.
          </div>
        ) : (
          <div>
            {/* Live Stats for this session */}
            <div className="stat-cards" style={{ marginBottom: 14 }}>
              <div className="stat-card">
                <div className="stat-label">Total Direktori</div>
                <div className="stat-value">{directories.length} Direktori</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Total Peserta</div>
                <div className="stat-value">{selectedSessionStats.totalPeserta} Orang</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Hadir Sesi Ini</div>
                <div className="stat-value" style={{ color: 'var(--leaf-green)' }}>
                  {selectedSessionStats.totalHadir} Orang
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tidak Hadir Sesi Ini</div>
                <div className="stat-value" style={{ color: '#E11D48' }}>
                  {selectedSessionStats.totalTidakHadir} Orang
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">% Kehadiran Sesi</div>
                <div className="stat-value" style={{ color: 'var(--primary-forest)' }}>
                  {selectedSessionStats.pct}%
                </div>
              </div>
            </div>

            {/* Action Buttons for this session */}
            <div className="laporan-session-actions">
              <motion.button
                className="btn-sm btn-outline"
                onClick={() => handleSyncSessionDate(selectedSessionDate)}
                title="Sinkronkan sesi ini agar tanggal, judul acara, dan guru pengampu sepakat di seluruh direktori"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                style={{ borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
              >
                <RefreshCw size={14} />
                <span>Sinkronkan Sesi Ini Ke Semua Direktori</span>
              </motion.button>

              <motion.button
                className="btn-sm btn-forest"
                onClick={() => handleExportSessionExcel(selectedSessionDate)}
                title="Unduh laporan Excel resmi rekap sesi ini dengan KOP dan rincian per direktori"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <FileSpreadsheet size={15} />
                <span>Unduh Rekap Sesi (Excel)</span>
              </motion.button>

              <motion.button
                className="btn-sm btn-secondary"
                onClick={() => handlePrintSessionPdf(selectedSessionDate)}
                disabled={isGeneratingPdf}
                title="Cetak atau unduh dokumen PDF resmi rekap sesi ini lengkap dengan tanda tangan"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <Printer size={15} />
                <span>{isGeneratingPdf ? 'Membuat PDF...' : 'Cetak Rekap Sesi (PDF)'}</span>
              </motion.button>
            </div>
          </div>
        )}
      </motion.div>

      {/* Grid: Excel Operations & PDF Generator */}
      <div className="laporan-grid">
        {/* Card: Export & Backup Excel */}
        <motion.div
          className="section-card scroll-reveal"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          whileHover={{ y: -2 }}
        >
          <h3 className="section-title">
            <FileSpreadsheet size={18} />
            <span>Ekspor Workbook Excel</span>
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
            Menghasilkan file Excel (.xlsx) baru yang memuat seluruh direktori, riwayat kehadiran, dan sheet ringkasan rekapitulasi. File ini dapat dibuka di Excel dan diimpor kembali.
          </p>

          <div
            style={{
              padding: '12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255,255,255,0.6)',
              border: '1px solid var(--divider)',
              marginBottom: 14,
              fontSize: '0.78rem',
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--primary-forest)', marginBottom: 4 }}>
              Cakupan Lembar Kerja:
            </div>
            <ul style={{ paddingLeft: 18, color: 'var(--text-secondary)' }}>
              {directories.map((d) => (
                <li key={d.id}>
                  Sheet <strong>"{d.name}"</strong>: {d.members.length} anggota, {(d.sessions || []).length} sesi
                </li>
              ))}
              <li>Sheet <strong>"_Rekap"</strong>: Ringkasan statistik persentase kehadiran</li>
            </ul>
          </div>

          <motion.button
            className="btn-primary"
            onClick={handleExportExcel}
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.97 }}
          >
            <Download size={18} />
            <span>Unduh File Excel Baru</span>
          </motion.button>
        </motion.div>

        {/* Card: PDF Report Generator */}
        <motion.div
          className="section-card scroll-reveal"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          whileHover={{ y: -2 }}
        >
          <h3 className="section-title">
            <FileText size={18} />
            <span>Cetak Laporan PDF Resmi</span>
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
            Dilengkapi kop resmi Yayasan Majlis Ta'lim Miftahul Khoir, statistik kehadiran, dan area tanda tangan pengampu.
          </p>

          <div className="form-group">
            <label>Cakupan Laporan PDF</label>
            <div className="pdf-scope-grid">
              <motion.button
                type="button"
                className={`btn-sm ${reportType === 'session_all' ? 'btn-forest' : 'btn-outline'}`}
                style={{ fontSize: '0.74rem', padding: '8px 4px', justifyContent: 'center' }}
                onClick={() => setReportType('session_all')}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                <Sparkles size={13} />
                <span>Rekap Sesi</span>
              </motion.button>
              <motion.button
                type="button"
                className={`btn-sm ${reportType === 'rekap' ? 'btn-forest' : 'btn-outline'}`}
                style={{ fontSize: '0.74rem', padding: '8px 4px', justifyContent: 'center' }}
                onClick={() => setReportType('rekap')}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                <span>Rekap Direktori Ini</span>
              </motion.button>
              <motion.button
                type="button"
                className={`btn-sm ${reportType === 'all_directories' ? 'btn-forest' : 'btn-outline'}`}
                style={{ fontSize: '0.74rem', padding: '8px 4px', justifyContent: 'center' }}
                onClick={() => setReportType('all_directories')}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                <span>Semua Direktori</span>
              </motion.button>
            </div>
          </div>

          {reportType === 'session_all' ? (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(216,243,220,0.4)',
                border: '1px solid var(--divider)',
                marginBottom: 14,
                fontSize: '0.8rem',
                color: 'var(--primary-forest)',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="var(--primary-forest)" />
                <span>Dokumen PDF Rekapitulasi Sesi (Seluruh Direktori)</span>
              </div>
              <div>
                Sesi Terpilih: <strong>{selectedSessionDate || '-'}</strong> ({selectedSessionStats.title})
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                Mencetak kop resmi Yayasan Miftahul Khoir, rekapitulasi kehadiran seluruh direktori pada sesi ini, daftar peserta per direktori, dan tanda tangan pengampu.
              </div>
            </div>
          ) : reportType === 'all_directories' ? (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(216,243,220,0.4)',
                border: '1px solid var(--divider)',
                marginBottom: 14,
                fontSize: '0.8rem',
                color: 'var(--primary-forest)',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="var(--primary-forest)" />
                <span>Laporan Komprehensif Seluruh Direktori Tanpa Terkecuali</span>
              </div>
              Mengompilasi ringkasan rekapitulasi dan seluruh data peserta dari {directories.length} direktori ({directories.map((d) => d.name).join(', ')}) ke dalam satu dokumen PDF resmi siap cetak.
            </div>
          ) : (
            <div className="form-group">
              <label>Pilih Direktori Yang Dicetak</label>
              <select
                value={activeDirectoryId || ''}
                onChange={(e) => dispatch({ type: 'SET_ACTIVE_DIRECTORY', payload: e.target.value })}
              >
                {directories.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.members.length} Anggota, {(d.sessions || []).length} Sesi)
                  </option>
                ))}
              </select>
            </div>
          )}

          <motion.button
            className="btn-secondary"
            onClick={handleGeneratePDF}
            disabled={isGeneratingPdf || (reportType === 'session' && sessions.length === 0)}
            style={{ marginTop: 8 }}
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.97 }}
          >
            <Printer size={18} />
            <span>{isGeneratingPdf ? 'Membuat Dokumen...' : 'Unduh Laporan PDF'}</span>
          </motion.button>
        </motion.div>
      </div>

      {/* Directory Attendance History Preview */}
      <motion.div
        className="section-card scroll-reveal"
        style={{ marginTop: 16 }}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.15 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 className="section-title" style={{ margin: 0 }}>
            <Calendar size={18} />
            <span>Riwayat Sesi: {currentDir ? currentDir.name : ''}</span>
          </h3>
        </div>

        {sessions.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px' }}>
            <Calendar size={32} />
            <p>Belum ada catatan sesi untuk direktori ini.</p>
          </div>
        ) : (
          <>
            <div className="laporan-table-desktop" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--sage)', color: 'var(--primary-forest)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 12px', borderRadius: '8px 0 0 8px' }}>Tanggal</th>
                    <th style={{ padding: '8px 12px' }}>Judul Kegiatan</th>
                    <th style={{ padding: '8px 12px' }}>Guru / Pengampu</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Total</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Hadir</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Tidak Hadir</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>% Hadir</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status Sesi</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center', borderRadius: '0 8px 8px 0' }}>Aksi Rekap Sesi</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => {
                    let hadirCount = 0;
                    members.forEach((m) => {
                      const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
                      if (st === 'hadir') hadirCount++;
                    });
                    const totalPeserta = members.length;
                    const tidakHadirCount = totalPeserta - hadirCount;
                    const pct = totalPeserta > 0 ? Math.round((hadirCount / totalPeserta) * 100) : 0;

                    return (
                      <motion.tr
                        key={s.id}
                        style={{
                          borderBottom: '1px solid var(--divider)',
                        }}
                        whileHover={{ backgroundColor: 'rgba(216, 243, 220, 0.25)' }}
                        transition={{ duration: 0.15 }}
                      >
                        <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono)' }}>{s.date}</td>
                        <td style={{ padding: '10px 12px', fontWeight: 500 }}>{s.title || '-'}</td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{s.teacher || '-'}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                          {totalPeserta}
                        </td>
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'center',
                            color: 'var(--primary-forest)',
                            fontWeight: 700,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {hadirCount}
                        </td>
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'center',
                            color: '#E11D48',
                            fontWeight: 700,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {tidakHadirCount}
                        </td>
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'center',
                            fontWeight: 700,
                            color: 'var(--leaf-green)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {pct}%
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          {s.isLocked ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: '20px',
                                background: '#D1FAE5',
                                color: '#065F46',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                              }}
                            >
                              <Lock size={11} />
                              <span>Dipatenkan</span>
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: '20px',
                                background: '#FEF3C7',
                                color: '#92400E',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                              }}
                            >
                              <Clock size={11} />
                              <span>Terbuka/Draf</span>
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                            <motion.button
                              className="btn-sm btn-outline"
                              style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                              onClick={() => handleExportSessionExcel(s.date)}
                              title={`Unduh Excel Rekap Sesi ${s.date} (Seluruh Direktori)`}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                            >
                              <FileSpreadsheet size={12} />
                              <span>Excel</span>
                            </motion.button>
                            <motion.button
                              className="btn-sm btn-outline"
                              style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                              onClick={() => handlePrintSessionPdf(s.date)}
                              disabled={isGeneratingPdf}
                              title={`Cetak PDF Rekap Sesi ${s.date} (Seluruh Direktori)`}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                            >
                              <Printer size={12} />
                              <span>PDF</span>
                            </motion.button>
                            <motion.button
                              className="btn-sm btn-outline"
                              style={{ padding: '4px 8px', fontSize: '0.72rem', borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
                              onClick={() => handleSyncSessionDate(s.date)}
                              title={`Sinkronkan Sesi ${s.date} ke semua direktori`}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                            >
                              <RefreshCw size={12} />
                              <span>Sinkron</span>
                            </motion.button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List View for Session History */}
            <div className="laporan-history-mobile">
              {sessions.map((s) => {
                let hadirCount = 0;
                members.forEach((m) => {
                  const st = s.attendance ? s.attendance[m.id] : 'tidak_hadir';
                  if (st === 'hadir') hadirCount++;
                });
                const totalPeserta = members.length;
                const tidakHadirCount = totalPeserta - hadirCount;
                const pct = totalPeserta > 0 ? Math.round((hadirCount / totalPeserta) * 100) : 0;

                return (
                  <div key={s.id} className="mobile-session-history-card">
                    <div className="msh-top">
                      <span className="msh-date">{s.date}</span>
                      {s.isLocked ? (
                        <span className="badge-status-locked">
                          <Lock size={11} /> Dipatenkan
                        </span>
                      ) : (
                        <span className="badge-status-draft">
                          <Clock size={11} /> Draf
                        </span>
                      )}
                    </div>
                    <div className="msh-title">{s.title || 'Kegiatan Rutin'}</div>
                    <div className="msh-teacher">Pengampu: {s.teacher || '-'}</div>
                    <div className="msh-stats-row">
                      <div className="msh-stat">
                        <span>Total</span>
                        <strong>{totalPeserta}</strong>
                      </div>
                      <div className="msh-stat hadir">
                        <span>Hadir</span>
                        <strong>{hadirCount}</strong>
                      </div>
                      <div className="msh-stat tidak">
                        <span>Tidak</span>
                        <strong>{tidakHadirCount}</strong>
                      </div>
                      <div className="msh-stat persen">
                        <span>%</span>
                        <strong>{pct}%</strong>
                      </div>
                    </div>
                    <div className="msh-actions">
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        onClick={() => handleExportSessionExcel(s.date)}
                      >
                        <FileSpreadsheet size={13} />
                        <span>Excel</span>
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        onClick={() => handlePrintSessionPdf(s.date)}
                        disabled={isGeneratingPdf}
                      >
                        <Printer size={13} />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-outline"
                        style={{ borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
                        onClick={() => handleSyncSessionDate(s.date)}
                      >
                        <RefreshCw size={13} />
                        <span>Sinkron</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </motion.div>

      {/* Confirmation Modal for Import when changes exist */}
      <ConfirmModal
        isOpen={confirmImportOpen}
        title="Impor Database Baru?"
        message="Anda memiliki perubahan yang belum diekspor ke Excel. Mengimpor data baru akan membuang semua perubahan yang belum disimpan. Lanjutkan impor?"
        confirmText="Ya, Lanjutkan Impor"
        cancelText="Batal"
        isDanger={true}
        onConfirm={() => {
          setConfirmImportOpen(false);
          if (pendingSourceData) {
            processImportData(pendingSourceData);
            setPendingSourceData(null);
          }
        }}
        onCancel={() => {
          setConfirmImportOpen(false);
          setPendingSourceData(null);
        }}
      />

      {/* Modal Pemilihan Sumber Data */}
      <DataSourceModal
        isOpen={modalSourceOpen}
        onClose={() => setModalSourceOpen(false)}
        onLoadFile={handleLoadFile}
        onLoadDrive={handleLoadDrive}
        title="Pilih Sumber Data Presensi"
      />

      {/* Modal Konfirmasi Tutup Database */}
      <ConfirmModal
        isOpen={modalCloseDbOpen}
        title="Tutup Database Ini?"
        message="Anda akan kembali ke layar awal/onboarding. Data sesi dan anggota tetap aman di memori atau file Excel yang telah diekspor."
        confirmText="Ya, Tutup Database"
        cancelText="Batal"
        isDanger={hasChanges}
        onConfirm={() => {
          setModalCloseDbOpen(false);
          dispatch({ type: 'CLOSE_DATABASE' });
          showToast('Database telah ditutup.', 'info');
        }}
        onCancel={() => setModalCloseDbOpen(false)}
      />
    </div>
  );
}
