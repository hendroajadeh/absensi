import React from 'react';
import { useApp } from '../state/AppContext';
import { Folder } from 'lucide-react';
import { motion } from 'framer-motion';

export default function DirectorySwitcher({ extraAction = null }) {
  const { state, dispatch } = useApp();
  const { directories, activeDirectoryId } = state;

  if (!directories || directories.length === 0) return null;

  return (
    <div className="dir-switcher-wrapper w-full max-w-full min-w-0" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
      <div className="dir-switcher flex flex-nowrap overflow-x-auto max-w-full no-scrollbar" role="tablist" aria-label="Pilih Direktori">
        {directories.map((dir) => {
          const isActive = dir.id === activeDirectoryId;
          const memberCount = (dir.members || []).length;
          return (
            <motion.button
              key={dir.id}
              role="tab"
              aria-selected={isActive}
              className={`dir-tab shrink-0 ${isActive ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_ACTIVE_DIRECTORY', payload: dir.id })}
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.15 }}
            >
              <Folder size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
              <span>{dir.name}</span>
              <span
                style={{
                  marginLeft: 6,
                  fontSize: '0.72rem',
                  opacity: 0.8,
                  padding: '1px 6px',
                  borderRadius: 10,
                  background: isActive ? 'rgba(27, 67, 50, 0.15)' : 'rgba(0,0,0,0.06)',
                }}
              >
                {memberCount}
              </span>
            </motion.button>
          );
        })}
      </div>
      {extraAction && <div className="shrink-0">{extraAction}</div>}
    </div>
  );
}
