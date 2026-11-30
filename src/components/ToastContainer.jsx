import React, { useState, useEffect } from 'react';
import { useApp } from '../state/AppContext';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export default function ToastContainer() {
  const { state, dispatch } = useApp();
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (isMobile || !state.toasts || state.toasts.length === 0) return null;

  return (
    <div className="toast-container" role="region" aria-label="Notifikasi">
      {state.toasts.map((toast) => {
        let icon = <Info size={18} />;
        let toastClass = 'toast-info';

        if (toast.type === 'success') {
          icon = <CheckCircle2 size={18} />;
          toastClass = 'toast-success';
        } else if (toast.type === 'error') {
          icon = <AlertCircle size={18} />;
          toastClass = 'toast-error';
        } else if (toast.type === 'warning') {
          icon = <AlertTriangle size={18} />;
          toastClass = 'toast-warning';
        }

        return (
          <div key={toast.id} className={`toast ${toastClass}`}>
            {icon}
            <span style={{ flex: 1 }}>{toast.message}</span>
            <button
              onClick={() => dispatch({ type: 'REMOVE_TOAST', payload: toast.id })}
              style={{
                color: 'inherit',
                opacity: 0.6,
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Tutup"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
