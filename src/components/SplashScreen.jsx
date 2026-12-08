import { useState, useEffect } from 'react';

/**
 * Fullscreen entrance splash screen displayed once per session on initial load
 * (ideal for mobile WebView & PWA standalone launch).
 */
export default function SplashScreen() {
  const [shouldRender, setShouldRender] = useState(() => {
    try {
      return sessionStorage.getItem('splashShown') !== 'true';
    } catch {
      return true;
    }
  });
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    if (!shouldRender) return;

    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, 2000);

    const unmountTimer = setTimeout(() => {
      try {
        sessionStorage.setItem('splashShown', 'true');
      } catch {
        // Ignore storage errors in restricted WebViews
      }
      setShouldRender(false);
    }, 2500);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(unmountTimer);
    };
  }, [shouldRender]);

  if (!shouldRender) return null;

  return (
    <div
      className={`splash-screen-overlay ${isFadingOut ? 'splash-fade-out' : ''}`}
      role="status"
      aria-label="Memuat Sistem Presensi Mandiri"
    >
      <div className="splash-logo-stage">
        <div className="splash-golden-glow" aria-hidden="true" />
        <img
          src="/logoaja.png"
          alt="Logo Yayasan Majlis Ta'lim Miftahul Khoir"
          className="splash-logo-img"
        />
      </div>

      <div className="splash-text-block">
        <h1 className="splash-title">Yayasan Majlis Ta&apos;lim Miftahul Khoir</h1>
        <p className="splash-subtitle">Sistem Presensi Mandiri</p>
      </div>
    </div>
  );
}
