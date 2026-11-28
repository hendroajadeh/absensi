import React from 'react';
import { useApp } from '../state/AppContext';
import { CalendarCheck, Users, FileSpreadsheet } from 'lucide-react';
import { motion } from 'framer-motion';

export default function MobileNav() {
  const { state, dispatch } = useApp();

  const navItems = [
    { id: 'absensi', label: 'Absensi', icon: CalendarCheck },
    { id: 'direktori', label: 'Direktori', icon: Users },
    { id: 'laporan', label: 'Laporan & Excel', icon: FileSpreadsheet },
  ];

  return (
    <motion.nav
      className="mobile-nav"
      aria-label="Navigasi Seluler"
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = state.activePage === item.id;
        return (
          <motion.button
            key={item.id}
            className={`mobile-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => dispatch({ type: 'SET_PAGE', payload: item.id })}
            aria-current={isActive ? 'page' : undefined}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
          >
            <Icon size={20} />
            <span className="mobile-nav-label">{item.label}</span>
          </motion.button>
        );
      })}
    </motion.nav>
  );
}
