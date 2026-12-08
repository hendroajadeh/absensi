import { useState, useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, AnimatePresence } from 'framer-motion';

import { AppProvider, useApp } from './state/AppContext';
import Navbar from './components/Navbar';
import MobileNav from './components/MobileNav';
import Welcome from './pages/Welcome';
import AbsensiPage from './pages/AbsensiPage';
import DirektoriPage from './pages/DirektoriPage';
import LaporanPage from './pages/LaporanPage';
import ToastContainer from './components/ToastContainer';
import ChangeControlBar from './components/ChangeControlBar';
import SplashScreen from './components/SplashScreen';
import { pageTransitionVariants, initScrollReveals } from './utils/motion';
import './App.css';

gsap.registerPlugin(ScrollTrigger);

function AppContent() {
  const { state } = useApp();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // Initialize Lenis Smooth Scroll & connect with GSAP ScrollTrigger
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const updateTicker = (time) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    return () => {
      lenis.destroy();
      gsap.ticker.remove(updateTicker);
    };
  }, []);

  // Window resize handler
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Run ScrollTrigger reveal animations on page or data changes
  useEffect(() => {
    const timer = setTimeout(() => {
      initScrollReveals();
    }, 120);
    return () => clearTimeout(timer);
  }, [state.activePage, state.activeDirectoryId, state.activeSessionId, state.directories]);

  // Warn before leaving if there are unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (state.hasChanges) {
        e.preventDefault();
        e.returnValue = 'Ada perubahan yang belum diekspor. Yakin ingin meninggalkan halaman?';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [state.hasChanges]);

  if (!state.isLoaded) {
    return (
      <>
        <Welcome />
        {!isMobile && <ToastContainer />}
      </>
    );
  }

  const renderPage = () => {
    switch (state.activePage) {
      case 'absensi':
        return <AbsensiPage />;
      case 'direktori':
        return <DirektoriPage />;
      case 'laporan':
        return <LaporanPage />;
      default:
        return <AbsensiPage />;
    }
  };

  return (
    <div className="app-layout w-full max-w-full overflow-x-hidden">
      {!isMobile && <Navbar />}
      <main className="app-main w-full max-w-full overflow-x-hidden">
        {isMobile && (
          <motion.div
            className="mobile-header"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="mobile-header-left">
              <img src="/logoaja.png" alt="Logo" className="mobile-logo" />
              <div className="mobile-header-text">
                <span className="mobile-header-title">Miftahul Khoir</span>
                <span className="mobile-header-subtitle">Sistem Presensi</span>
              </div>
            </div>
          </motion.div>
        )}

        <ChangeControlBar />

        <AnimatePresence mode="wait">
          <motion.div
            key={state.activePage}
            variants={pageTransitionVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </main>

      {isMobile && <MobileNav />}
      {!isMobile && <ToastContainer />}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <SplashScreen />
      <AppContent />
    </AppProvider>
  );
}
