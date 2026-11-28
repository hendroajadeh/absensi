import React, { useState, useEffect } from 'react';
import { useApp } from '../state/AppContext';
import { CalendarCheck, Users, FileSpreadsheet } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Navbar() {
  const { state, dispatch } = useApp();
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 55) {
        setIsCompact(true);
      } else {
        setIsCompact(false);
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { id: 'absensi', label: 'Absensi', icon: CalendarCheck },
    { id: 'direktori', label: 'Direktori', icon: Users },
    { id: 'laporan', label: 'Laporan & Excel', icon: FileSpreadsheet },
  ];

  return (
    <motion.nav
      className={`navbar ${isCompact ? 'compact' : ''}`}
      aria-label="Navigasi Utama"
      initial={{ y: -30, opacity: 0, x: '-50%' }}
      animate={{ y: 0, opacity: 1, x: '-50%' }}
      transition={{ duration: 0.4, ease: [0.25, 1, 0.5, 1] }}
    >
      <motion.img
        src="/logoaja.png"
        alt="Logo Yayasan"
        className="navbar-logo"
        whileHover={{ rotate: 5, scale: 1.08 }}
        transition={{ type: 'spring', stiffness: 300, damping: 15 }}
        onError={(e) => {
          e.target.style.display = 'none';
        }}
      />
      <div className="navbar-brand">
        <span className="navbar-brand-name">Miftahul Khoir</span>
        <span className="navbar-brand-sub">Luar Batang Jakarta</span>
      </div>

      <div className="navbar-divider" />

      <div className="navbar-links">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = state.activePage === item.id;
          return (
            <motion.button
              key={item.id}
              className={`nav-link ${isActive ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_PAGE', payload: item.id })}
              aria-current={isActive ? 'page' : undefined}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.15 }}
            >
              <Icon size={18} />
              <span className="nav-link-text">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </motion.nav>
  );
}
