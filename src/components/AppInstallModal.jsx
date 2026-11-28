import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Smartphone,
  Apple,
  Download,
  Share,
  PlusSquare,
  CheckCircle2,
  ExternalLink,
  X,
  Sparkles,
  Info,
  ShieldCheck,
  Monitor,
} from 'lucide-react';

export default function AppInstallModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('android');
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);

  useEffect(() => {
    // Detect device to pre-select the appropriate tab
    const ua = navigator.userAgent || '';
    const isIOSDevice = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    const isAndroidDevice = /Android/.test(ua);

    if (isIOSDevice) {
      setActiveTab('ios');
    } else if (isAndroidDevice) {
      setActiveTab('android');
    } else {
      setActiveTab('android');
    }

    // Check if already in standalone mode
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) {
      setIsInstalled(true);
    }

    // Listen for Android beforeinstallprompt
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      window.deferredAppInstallPrompt = e;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // If global already captured it earlier
    if (window.deferredAppInstallPrompt) {
      setDeferredPrompt(window.deferredAppInstallPrompt);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  if (!isOpen) return null;

  const handleInstallAndroid = async () => {
    const promptEvent = deferredPrompt || window.deferredAppInstallPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const choiceResult = await promptEvent.userChoice;
      if (choiceResult.outcome === 'accepted') {
        setInstallSuccess(true);
        setDeferredPrompt(null);
        window.deferredAppInstallPrompt = null;
      }
    } else {
      // If prompt not available directly, show tip
      alert('Untuk memasang di Android: Ketuk menu titik tiga (⋮) di pojok kanan atas browser Chrome, lalu pilih "Pasang aplikasi" atau "Tambahkan ke Layar Utama".');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <motion.div
        className="modal-card glass-card app-install-modal-card"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        style={{ maxWidth: 480, width: '100%', padding: 0, overflow: 'hidden', borderRadius: 26 }}
      >
        {/* Header Modal */}
        <div className="install-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="install-modal-logo-wrapper">
              <img
                src="/logoaja.png"
                alt="Logo"
                style={{ width: 34, height: 34, objectFit: 'contain' }}
                onError={(e) => {
                  e.target.style.display = 'none';
                }}
              />
            </div>
            <div>
              <h3 className="install-modal-title">Pasang Aplikasi Presensi</h3>
              <p className="install-modal-subtitle">Tersedia untuk Android & iPhone (iOS)</p>
            </div>
          </div>
          <button
            type="button"
            className="install-modal-close-btn"
            onClick={onClose}
            title="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Selector: Android vs iOS */}
        <div className="install-modal-tabs">
          <button
            type="button"
            className={`install-modal-tab ${activeTab === 'android' ? 'active' : ''}`}
            onClick={() => setActiveTab('android')}
          >
            <Smartphone size={16} />
            <span>Android (APK)</span>
          </button>

          <button
            type="button"
            className={`install-modal-tab ${activeTab === 'ios' ? 'active' : ''}`}
            onClick={() => setActiveTab('ios')}
          >
            <Apple size={16} />
            <span>iPhone / iPad (iOS)</span>
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '20px 22px 24px', maxHeight: '72vh', overflowY: 'auto' }}>
          {isInstalled && (
            <div className="install-success-banner" style={{ marginBottom: 14 }}>
              <CheckCircle2 size={16} className="shrink-0" />
              <span>Aplikasi saat ini telah terpasang di perangkat Anda dan berjalan mandiri!</span>
            </div>
          )}

          {installSuccess && (
            <div className="install-success-banner" style={{ marginBottom: 14 }}>
              <CheckCircle2 size={16} className="shrink-0" />
              <span>Pemasangan berhasil! Ikon aplikasi telah ditambahkan ke Layar Utama HP Anda.</span>
            </div>
          )}

          {/* TAB 1: ANDROID */}
          {activeTab === 'android' && (
            <div>
              <div className="install-feature-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div className="install-feature-icon android">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0F172A' }}>
                      Aplikasi Native Android (WebAPK)
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: 2, lineHeight: 1.45 }}>
                      Beroperasi layar penuh mandiri tanpa address bar browser, dengan ikon resmi di menu HP & Layar Utama.
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 14 }}>
                  <motion.button
                    type="button"
                    className="btn-primary"
                    onClick={handleInstallAndroid}
                    style={{ width: '100%', justifyContent: 'center', padding: '12px 18px', gap: 8 }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Download size={18} />
                    <span>Pasang Langsung ke HP Android</span>
                  </motion.button>
                </div>
              </div>

              {/* Panduan Manual Android */}
              <div className="install-guide-box">
                <div className="install-guide-title">
                  <Info size={14} />
                  <span>Cara Pasang Manual di Google Chrome (Android):</span>
                </div>
                <ol className="install-step-list">
                  <li>Buka tautan ini di browser <strong>Google Chrome</strong> di HP Android Anda.</li>
                  <li>Ketuk tombol <strong>Menu Titik Tiga (⋮)</strong> di pojok kanan atas layar.</li>
                  <li>Pilih menu <strong>"Pasang aplikasi"</strong> atau <strong>"Tambahkan ke Layar Utama"</strong>.</li>
                  <li>Ketuk <strong>"Pasang"</strong> saat pop-up konfirmasi muncul. Selesai!</li>
                </ol>
              </div>

              {/* Security & APK Info */}
              <div className="install-note-box">
                <ShieldCheck size={16} className="shrink-0" color="#059669" />
                <div style={{ fontSize: '0.73rem', color: '#475569', lineHeight: 1.45 }}>
                  <strong>Keunggulan WebAPK:</strong> Terverifikasi aman langsung oleh Google Play Services tanpa perlu mengaktifkan izin berbahaya <em>"Install Unknown Apps"</em> seperti pada file .apk manual.
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: iOS / iPHONE */}
          {activeTab === 'ios' && (
            <div>
              <div className="install-feature-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div className="install-feature-icon ios">
                    <Apple size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0F172A' }}>
                      Pemasangan Resmi Apple iOS
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: 2, lineHeight: 1.45 }}>
                      Apple (iPhone/iPad) tidak menggunakan file .apk, melainkan sistem PWA resmi Apple yang langsung dipasang ke Home Screen.
                    </div>
                  </div>
                </div>
              </div>

              {/* Langkah-langkah Visual iPhone */}
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1E293B', marginBottom: 8 }}>
                  Langkah-Langkah Pasang di iPhone / iPad:
                </div>

                <div className="ios-steps-container">
                  <div className="ios-step-item">
                    <div className="ios-step-number">1</div>
                    <div className="ios-step-content">
                      <div className="ios-step-title">Buka di Browser Safari</div>
                      <div className="ios-step-desc">Pastikan halaman dibuka menggunakan aplikasi browser <strong>Safari</strong> bawaan Apple.</div>
                    </div>
                  </div>

                  <div className="ios-step-item">
                    <div className="ios-step-number">2</div>
                    <div className="ios-step-content">
                      <div className="ios-step-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>Ketuk Tombol Bagikan</span>
                        <Share size={15} color="#0284C7" />
                      </div>
                      <div className="ios-step-desc">Ketuk ikon kotak dengan panah ke atas di bagian bilah bawah Safari.</div>
                    </div>
                  </div>

                  <div className="ios-step-item">
                    <div className="ios-step-number">3</div>
                    <div className="ios-step-content">
                      <div className="ios-step-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>Pilih "Tambah ke Layar Utama"</span>
                        <PlusSquare size={15} color="#059669" />
                      </div>
                      <div className="ios-step-desc">Gulir ke bawah pada menu opsi lalu ketuk <em>"Add to Home Screen"</em>.</div>
                    </div>
                  </div>

                  <div className="ios-step-item">
                    <div className="ios-step-number">4</div>
                    <div className="ios-step-content">
                      <div className="ios-step-title">Ketuk "Tambah" (Add)</div>
                      <div className="ios-step-desc">Ketuk tombol <strong>Tambah</strong> di pojok kanan atas. Ikon aplikasi langsung muncul di Home Screen iPhone Anda!</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tombol Tutup */}
          <div style={{ marginTop: 20 }}>
            <button
              type="button"
              className="btn-sm btn-outline"
              onClick={onClose}
              style={{ width: '100%', justifyContent: 'center', padding: '10px' }}
            >
              Tutup
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
