import React, { useState } from 'react';
import { useApp } from '../state/AppContext';
import { parseExcelFile } from '../services/excelService';
import DataSourceModal from '../components/DataSourceModal';
import AppInstallModal from '../components/AppInstallModal';
import { FileSpreadsheet, PlusCircle, ShieldAlert, Smartphone, Download } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Welcome() {
  const { dispatch, showToast } = useApp();
  const [modalSourceOpen, setModalSourceOpen] = useState(false);
  const [modalInstallOpen, setModalInstallOpen] = useState(false);

  const handleLoadFile = async (file) => {
    try {
      const directories = await parseExcelFile(file);
      dispatch({
        type: 'LOAD_DATABASE',
        payload: {
          directories,
          fileName: file.name,
        },
      });
      showToast(`Database "${file.name}" berhasil dimuat dari perangkat (siap diisi sesi baru).`, 'success');
    } catch (err) {
      showToast('Gagal memuat file Excel: ' + err.message, 'error');
    }
  };

  const handleLoadDrive = async (buffer, fileName) => {
    try {
      const directories = await parseExcelFile(buffer);
      dispatch({
        type: 'LOAD_DATABASE',
        payload: {
          directories,
          fileName: fileName || 'GoogleDrive_Database.xlsx',
        },
      });
      showToast(`Database "${fileName}" berhasil dimuat dari Google Drive (siap diisi sesi baru).`, 'success');
    } catch (err) {
      showToast('Gagal memproses data dari Drive: ' + err.message, 'error');
    }
  };

  const handleCreateNew = () => {
    dispatch({ type: 'CREATE_NEW_DATABASE' });
    showToast('Database baru berhasil dibuat dengan direktori Santri Sore, Santri Malam, & Alumni.', 'success');
  };

  return (
    <div className="welcome-container">
      <motion.div
        className="welcome-card glass-card scroll-reveal"
        initial={{ opacity: 0, scale: 0.94, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1] }}
      >
        <motion.div
          className="welcome-logo-wrapper"
          whileHover={{ scale: 1.08, rotate: [0, -3, 3, 0] }}
          transition={{ duration: 0.35 }}
        >
          <img
            src="/logoaja.png"
            alt="Logo Miftahul Khoir"
            className="welcome-logo"
            onError={(e) => {
              e.target.style.display = 'none';
            }}
          />
        </motion.div>

        <h1 className="welcome-title">Sistem Presensi</h1>
        <h2 className="welcome-subtitle">Yayasan Majlis Ta'lim Miftahul Khoir</h2>
        <p className="welcome-desc">
          Luar Batang Jakarta — Sistem presensi mandiri berbasis dokumen Microsoft Excel tanpa database server.
        </p>

        <div className="welcome-actions">
          <motion.button
            className="btn-primary"
            onClick={() => setModalSourceOpen(true)}
            whileHover={{ scale: 1.025, y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15 }}
          >
            <FileSpreadsheet size={20} />
            <span>Pilih Sumber Data (Excel / Drive)</span>
          </motion.button>

          <motion.button
            className="btn-secondary"
            onClick={handleCreateNew}
            whileHover={{ scale: 1.025, y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15 }}
          >
            <PlusCircle size={20} />
            <span>Buat Database Baru</span>
          </motion.button>
        </div>

        {/* Link Download / Pasang Aplikasi (Android APK & iOS) */}
        <motion.button
          type="button"
          className="welcome-download-link-card"
          onClick={() => setModalInstallOpen(true)}
          whileHover={{ scale: 1.02, y: -1 }}
          whileTap={{ scale: 0.98 }}
          transition={{ duration: 0.15 }}
          aria-label="Download Aplikasi Android dan iOS"
        >
          <div className="download-card-left">
            <div className="download-card-icon">
              <Smartphone size={22} />
            </div>
            <div className="download-card-text">
              <div className="download-card-title">
                <span>Download / Pasang Aplikasi</span>
                <span className="download-badge-tag">Android & iOS</span>
              </div>
              <div className="download-card-desc">
                Jalankan mandiri di HP tanpa address bar browser • Praktis & Cepat
              </div>
            </div>
          </div>
          <div className="download-card-action">
            <Download size={16} />
            <span>Pasang</span>
          </div>
        </motion.button>

        <div className="welcome-note">
          <ShieldAlert size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
          Anda dapat memilih sumber data dari <strong>File Excel Komputer/HP</strong> maupun langsung dari <strong>Google Drive / Sheets</strong>.
        </div>
      </motion.div>

      {/* Modal Pemilihan Sumber Data */}
      <DataSourceModal
        isOpen={modalSourceOpen}
        onClose={() => setModalSourceOpen(false)}
        onLoadFile={handleLoadFile}
        onLoadDrive={handleLoadDrive}
        title="Pilih Sumber Database Presensi"
      />

      {/* Modal Download & Pasang Aplikasi Android/iOS */}
      <AppInstallModal
        isOpen={modalInstallOpen}
        onClose={() => setModalInstallOpen(false)}
      />
    </div>
  );
}
