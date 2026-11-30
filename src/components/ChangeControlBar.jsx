import React, { useState } from 'react';
import { useApp } from '../state/AppContext';
import { exportToExcel, parseExcelFile } from '../services/excelService';
import ConfirmModal from './ConfirmModal';
import DataSourceModal from './DataSourceModal';
import { Download, Upload, AlertCircle, CheckCircle2, AlertTriangle, RotateCcw, Save } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ChangeControlBar() {
  const { state, dispatch, showToast } = useApp();

  const [modalSourceOpen, setModalSourceOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [pendingSourceData, setPendingSourceData] = useState(null);

  const handleSaveData = () => {
    dispatch({ type: 'SAVE_DATABASE' });
    showToast('Data berhasil disimpan ke sistem! Anda tidak perlu impor file Excel baru.', 'success');
  };

  const handleExport = () => {
    try {
      const filename = exportToExcel(state.directories);
      dispatch({ type: 'MARK_EXPORTED' });
      showToast(`Cadangan file "${filename}" berhasil diekspor.`, 'success');
    } catch (err) {
      showToast('Gagal mengekspor: ' + err.message, 'error');
    }
  };

  const processImportData = async ({ data, fileName }) => {
    try {
      const directories = await parseExcelFile(data);
      dispatch({
        type: 'LOAD_DATABASE',
        payload: {
          directories,
          fileName: fileName || 'Database.xlsx',
        },
      });
      showToast(`Berhasil memuat "${fileName}" (${directories.length} direktori, polosan siap diisi sesi baru).`, 'success');
    } catch (err) {
      showToast('Gagal memuat data Excel: ' + err.message, 'error');
    }
  };

  const handleLoadFile = (file) => {
    if (state.hasChanges) {
      setPendingSourceData({ data: file, fileName: file.name });
      setConfirmImportOpen(true);
    } else {
      processImportData({ data: file, fileName: file.name });
    }
  };

  const handleLoadDrive = (buffer, fileName) => {
    if (state.hasChanges) {
      setPendingSourceData({ data: buffer, fileName: fileName || 'GoogleDrive_Database.xlsx' });
      setConfirmImportOpen(true);
    } else {
      processImportData({ data: buffer, fileName: fileName || 'GoogleDrive_Database.xlsx' });
    }
  };

  const confirmImport = () => {
    setConfirmImportOpen(false);
    if (pendingSourceData) {
      processImportData(pendingSourceData);
      setPendingSourceData(null);
    }
  };

  const confirmDiscard = () => {
    setConfirmDiscardOpen(false);
    dispatch({ type: 'DISCARD_CHANGES' });
    showToast('Perubahan yang belum diekspor telah dibuang.', 'info');
  };

  // Determine indicator state
  let barClass = 'ccb-clean';
  let statusTitle = 'Data Tersimpan';
  let statusDesc = 'Semua perubahan presensi dan data tersimpan aman di aplikasi.';
  let StatusIcon = CheckCircle2;

  if (!state.isLoaded) {
    barClass = 'ccb-not-loaded';
    statusTitle = 'Database Belum Dimuat';
    statusDesc = 'Impor file Excel atau buat database baru untuk memulai.';
    StatusIcon = AlertCircle;
  } else if (state.hasChanges) {
    barClass = 'ccb-dirty';
    statusTitle = 'Perubahan Belum Disimpan';
    statusDesc = 'Klik tombol "Simpan Data" untuk menyimpan perubahan langsung di aplikasi.';
    StatusIcon = AlertTriangle;
  }

  return (
    <motion.div
      className="change-control-bar"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      <div className={`change-control-inner ${barClass} w-full max-w-full min-w-0`}>
        <div className="ccb-status min-w-0 max-w-full">
          <motion.div
            className="ccb-icon-container shrink-0"
            whileHover={{ scale: 1.15, rotate: 10 }}
            transition={{ type: 'spring', stiffness: 400 }}
          >
            <StatusIcon size={18} />
          </motion.div>
          <div className="ccb-text-container min-w-0 max-w-full">
            <div className="ccb-title-row min-w-0 max-w-full">
              <span className="ccb-title shrink-0">{statusTitle}</span>
              {state.fileName && (
                <span className="ccb-filename-badge truncate max-w-full" title={state.fileName}>
                  {state.fileName}
                </span>
              )}
            </div>
            <div className="ccb-description">{statusDesc}</div>
          </div>
        </div>

        <div className="ccb-actions">
          {state.hasChanges ? (
            <motion.button
              className="ccb-btn ccb-btn-save"
              onClick={handleSaveData}
              title="Simpan seluruh data ke aplikasi tanpa harus unduh Excel"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <Save size={14} />
              <span>Simpan Data</span>
            </motion.button>
          ) : (
            <div
              className="ccb-btn ccb-btn-saved"
              title="Semua data sudah tersimpan di aplikasi"
            >
              <CheckCircle2 size={14} />
              <span>Tersimpan</span>
            </div>
          )}

          {state.hasChanges && (
            <motion.button
              className="ccb-btn ccb-btn-discard"
              onClick={() => setConfirmDiscardOpen(true)}
              title="Batalkan perubahan yang belum disimpan"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <RotateCcw size={14} />
              <span>Batal</span>
            </motion.button>
          )}

          <motion.button
            className="ccb-btn ccb-btn-export"
            onClick={handleExport}
            title="Ekspor seluruh data ke file Excel (opsional sebagai cadangan)"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
          >
            <Download size={14} className="shrink-0" />
            <span>Cadangkan<span className="hide-mobile"> ke</span> Excel</span>
          </motion.button>

          <motion.button
            className="ccb-btn ccb-btn-import"
            onClick={() => setModalSourceOpen(true)}
            title="Pilih sumber data dari Komputer atau Google Drive"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
          >
            <Upload size={14} className="shrink-0" />
            <span>Impor<span className="hide-mobile"> Data</span> (Excel / Drive)</span>
          </motion.button>
        </div>
      </div>

      {/* Modal Pemilihan Sumber Data */}
      <DataSourceModal
        isOpen={modalSourceOpen}
        onClose={() => setModalSourceOpen(false)}
        onLoadFile={handleLoadFile}
        onLoadDrive={handleLoadDrive}
        title="Pilih Sumber Data Presensi"
      />

      {/* Modal Konfirmasi Buang Perubahan */}
      <ConfirmModal
        isOpen={confirmDiscardOpen}
        title="Buang Perubahan?"
        message="Seluruh perubahan kehadiran, anggota, atau direktori yang belum diekspor ke Excel akan hilang secara permanen dan dikembalikan ke kondisi terakhir."
        confirmText="Ya, Buang Perubahan"
        cancelText="Kembali"
        isDanger={true}
        onConfirm={confirmDiscard}
        onCancel={() => setConfirmDiscardOpen(false)}
      />

      {/* Modal Konfirmasi Timpa Import */}
      <ConfirmModal
        isOpen={confirmImportOpen}
        title="Impor Database Baru?"
        message="Anda memiliki perubahan yang belum disimpan. Mengimpor data baru akan menggantikan data yang belum disimpan. Lanjutkan impor?"
        confirmText="Ya, Lanjutkan Impor"
        cancelText="Batal"
        isDanger={true}
        onConfirm={confirmImport}
        onCancel={() => {
          setConfirmImportOpen(false);
          setPendingSourceData(null);
        }}
      />
    </motion.div>
  );
}
