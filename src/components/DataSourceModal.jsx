import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileSpreadsheet,
  Cloud,
  HardDrive,
  Link as LinkIcon,
  Clipboard,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Info,
  HelpCircle,
  ArrowRight,
  Download,
} from 'lucide-react';
import { parseDriveLink, fetchFileFromDrive } from '../services/driveService';
import { downloadExcelTemplate } from '../services/excelService';

export default function DataSourceModal({
  isOpen,
  onClose,
  onLoadFile,
  onLoadDrive,
  title = 'Pilih Sumber Data Presensi',
}) {
  const [activeTab, setActiveTab] = useState('local'); // 'local' | 'drive'
  const [driveUrl, setDriveUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  // Real-time link detection
  const detectedLink = driveUrl.trim() ? parseDriveLink(driveUrl) : null;

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDriveUrl(text.trim());
        setErrorMessage('');
      }
    } catch (e) {
      // Clipboard API might be restricted in some browsers
    }
  };

  const handleLocalFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      onLoadFile(file);
      onClose();
    }
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        onLoadFile(file);
        onClose();
      } else {
        setErrorMessage('File harus berformat Excel (.xlsx atau .xls).');
      }
    }
  };

  const handleFetchDrive = async (e) => {
    e?.preventDefault();
    if (!driveUrl.trim()) {
      setErrorMessage('Masukkan tautan Google Drive atau Google Sheets.');
      return;
    }

    setErrorMessage('');
    setIsLoading(true);
    setLoadingMessage('Mempersiapkan pengunduhan...');

    try {
      const result = await fetchFileFromDrive(driveUrl.trim(), (msg) => {
        setLoadingMessage(msg);
      });

      onLoadDrive(result.buffer, result.fileName);
      onClose();
    } catch (err) {
      setErrorMessage(err.message || 'Gagal mengunduh file dari Google Drive.');
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  };

  return (
    <div className="modal-overlay" onClick={!isLoading ? onClose : undefined}>
      <motion.div
        className="modal-card glass-card data-source-modal-card"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        style={{ maxWidth: 560, width: '100%', padding: 0, overflow: 'hidden' }}
      >
        {/* Header Modal */}
        <div className="data-source-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="data-source-header-icon">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 className="data-source-title">{title}</h3>
              <p className="data-source-subtitle">
                Pilih sumber berkas dokumen santri & presensi
              </p>
            </div>
          </div>
          <button
            type="button"
            className="data-source-close-btn"
            onClick={onClose}
            disabled={isLoading}
            title="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigasi Sumber */}
        <div className="data-source-tabs">
          <button
            type="button"
            className={`data-source-tab ${activeTab === 'local' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('local');
              setErrorMessage('');
            }}
            disabled={isLoading}
          >
            <HardDrive size={16} />
            <span>Dari Komputer / HP</span>
          </button>

          <button
            type="button"
            className={`data-source-tab ${activeTab === 'drive' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('drive');
              setErrorMessage('');
            }}
            disabled={isLoading}
          >
            <Cloud size={16} />
            <span>Google Drive / Sheets</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="data-source-modal-body" style={{ padding: '18px 20px 22px', overflowY: 'auto', flex: 1 }}>
          {errorMessage && (
            <motion.div
              className="data-source-error-box"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <AlertCircle size={16} className="shrink-0" />
              <span>{errorMessage}</span>
            </motion.div>
          )}

          {activeTab === 'local' && (
            <div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleLocalFileChange}
                accept=".xlsx, .xls"
                style={{ display: 'none' }}
              />

              <div
                className={`data-source-dropzone ${dragOver ? 'dragover' : ''}`}
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <div className="dropzone-icon-circle">
                  <HardDrive size={28} />
                </div>
                <div className="dropzone-title">
                  Klik untuk Memilih File Excel
                </div>
                <div className="dropzone-desc">
                  atau seret dan lepas (drag & drop) file .xlsx / .xls ke area ini
                </div>
                <div className="dropzone-badge">
                  Format Didukung: Microsoft Excel (.xlsx, .xls)
                </div>
              </div>

              <div className="data-source-note-box" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <Info size={14} className="shrink-0" style={{ marginTop: 2 }} />
                  <span>
                    Acuan kolom Excel: <strong>Foto, Nama Santri, Kelas, TTL, Nama Ibu, Nama Bapak, No. Telp, Tahun Masuk, Alamat</strong>. Kolom kosong otomatis tampil <strong>-</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadExcelTemplate()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--primary-forest)',
                    background: 'rgba(27, 67, 50, 0.08)',
                    padding: '5px 10px',
                    borderRadius: 8,
                    border: '1px solid rgba(27, 67, 50, 0.16)',
                    cursor: 'pointer',
                  }}
                >
                  <Download size={13} />
                  <span>Unduh Template Acuan (.xlsx)</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'drive' && (
            <div>
              <form onSubmit={handleFetchDrive}>
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      Tautan Google Drive atau Google Sheets:
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGuide(!showGuide)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary-forest)',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: 0,
                      }}
                    >
                      <HelpCircle size={13} />
                      <span>{showGuide ? 'Sembunyikan Panduan' : 'Lihat Cara Berbagi'}</span>
                    </button>
                  </label>

                  <div className="data-source-input-wrapper">
                    <LinkIcon size={16} className="data-source-input-icon" />
                    <input
                      type="text"
                      className="data-source-input"
                      placeholder="Contoh: https://docs.google.com/spreadsheets/d/... atau https://drive.google.com/..."
                      value={driveUrl}
                      onChange={(e) => {
                        setDriveUrl(e.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      disabled={isLoading}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="data-source-paste-btn"
                      onClick={handlePasteClipboard}
                      title="Tempel dari Clipboard"
                      disabled={isLoading}
                    >
                      <Clipboard size={14} />
                      <span>Tempel</span>
                    </button>
                  </div>
                </div>

                {/* Status deteksi URL */}
                {detectedLink && (
                  <div className={`data-source-detection-badge ${detectedLink.valid ? 'valid' : 'invalid'}`}>
                    {detectedLink.valid ? (
                      <>
                        <CheckCircle2 size={13} />
                        <span>Tautan Terdeteksi: <strong>{detectedLink.label}</strong></span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={13} />
                        <span>{detectedLink.error}</span>
                      </>
                    )}
                  </div>
                )}

                {/* Petunjuk Penggunaan Link Drive */}
                <AnimatePresence>
                  {showGuide && (
                    <motion.div
                      className="data-source-guide-box"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      <div className="guide-title">
                        <Info size={14} />
                        <span>Cara Mengambil Link Google Drive / Google Sheets:</span>
                      </div>
                      <ol className="guide-steps">
                        <li>Buka file Excel di <strong>Google Drive</strong> atau <strong>Google Sheets</strong> Anda.</li>
                        <li>Klik tombol <strong>Bagikan (Share)</strong> di sudut kanan atas halaman.</li>
                        <li>Pada bagian <em>Akses umum (General access)</em>, ubah dari Dibatasi menjadi: <strong>"Siapa saja yang memiliki link"</strong> (<em>Anyone with the link</em>).</li>
                        <li>Klik <strong>Salin link (Copy link)</strong> dan tempelkan pada kotak input di atas.</li>
                      </ol>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Loading state bar */}
                {isLoading && (
                  <div className="data-source-loading-box">
                    <Loader2 size={18} className="spin-animation" />
                    <span>{loadingMessage || 'Mengunduh data dari Google Drive...'}</span>
                  </div>
                )}

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                  <button
                    type="button"
                    className="btn-sm btn-outline"
                    onClick={onClose}
                    disabled={isLoading}
                    style={{ flex: 1, justifyContent: 'center', padding: '10px 14px' }}
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    className="btn-sm btn-forest"
                    disabled={isLoading || !driveUrl.trim() || (detectedLink && !detectedLink.valid)}
                    style={{
                      flex: 2,
                      justifyContent: 'center',
                      padding: '10px 18px',
                      opacity: isLoading || !driveUrl.trim() ? 0.7 : 1,
                      cursor: isLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 size={16} className="spin-animation" />
                        <span>Mengunduh...</span>
                      </>
                    ) : (
                      <>
                        <Cloud size={16} />
                        <span>Tarik Data dari Drive</span>
                        <ArrowRight size={14} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
