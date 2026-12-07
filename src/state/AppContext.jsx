import React, { createContext, useContext, useReducer, useCallback, useEffect } from 'react';
import { generateId, getTodayISO, normalizeDateStr, synchronizeAllSessions } from '../utils/helpers';

const AppContext = createContext(null);
const STORAGE_KEY = 'miftahul_khoir_active_db';
const SESSIONS_CLEARED_KEY = 'miftahul_khoir_sessions_cleared_v2';

const initialState = {
  isLoaded: false,
  fileName: null,
  directories: [],       // [{ id, name, members: [{id, nisn, name, kelas}], sessions: [{id, date, title, teacher, attendance: {[memberId]: 'hadir'|'tidak_hadir'}}] }]
  activeDirectoryId: null,
  activeSessionId: null,
  hasChanges: false,
  originalSnapshot: null, // to revert when discarding changes
  activePage: 'absensi',  // 'absensi' | 'direktori' | 'laporan'
  toasts: [],
};

function getInitialState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.directories && parsed.directories.length > 0) {
        const alreadyCleared = localStorage.getItem(SESSIONS_CLEARED_KEY);
        let updatedDirs = parsed.directories;
        let activeSessionId = parsed.activeSessionId;

        // Permintaan user: Kosongkan semua sesi pertama kali request dijalankan
        if (!alreadyCleared) {
          updatedDirs = parsed.directories.map((dir) => ({
            ...dir,
            sessions: [],
          }));
          activeSessionId = null;
          parsed.directories = updatedDirs;
          parsed.activeSessionId = null;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            localStorage.setItem(SESSIONS_CLEARED_KEY, 'true');
          } catch (e) {
            console.warn('Gagal menyimpan status kosong sesi ke localStorage:', e);
          }
        } else {
          // Pastikan posisi absensi default adalah 'menunggu', bukan 'hadir'
          updatedDirs = parsed.directories.map((dir) => ({
            ...dir,
            sessions: (dir.sessions || []).map((ses) => {
              const nextAtt = { ...(ses.attendance || {}) };
              (dir.members || []).forEach((m) => {
                if (!nextAtt[m.id] || (!ses._customized && nextAtt[m.id] === 'hadir')) {
                  nextAtt[m.id] = 'menunggu';
                }
              });
              return { ...ses, attendance: nextAtt };
            }),
          }));
        }

        return {
          ...initialState,
          ...parsed,
          directories: updatedDirs,
          activeSessionId,
          isLoaded: true,
          toasts: [],
        };
      }
    }
  } catch (err) {
    console.error('Gagal membaca cache lokal database:', err);
  }
  return initialState;
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_PAGE':
      return { ...state, activePage: action.payload };

    case 'LOAD_DATABASE': {
      const { directories, fileName, keepSessions = false } = action.payload;
      // Default: polosan (belum ada sesi), user isi mandiri
      const cleanDirectories = directories.map((d) => ({
        ...d,
        sessions: keepSessions ? (d.sessions || []) : [],
      }));
      const firstDir = cleanDirectories.length > 0 ? cleanDirectories[0] : null;
      const snapshot = deepClone(cleanDirectories);

      return {
        ...state,
        isLoaded: true,
        fileName: fileName || 'Database Excel',
        directories: cleanDirectories,
        activeDirectoryId: firstDir ? firstDir.id : null,
        activeSessionId: null,
        hasChanges: false,
        originalSnapshot: snapshot,
        activePage: 'absensi',
      };
    }

    case 'CREATE_NEW_DATABASE': {
      const refCols = ['Foto', 'Nama Santri', 'Kelas', 'TTL', 'Nama Ibu', 'Nama Bapak', 'No. Telp', 'Tahun Masuk', 'Alamat'];
      const defaultDirs = [
        {
          id: 'dir_sore_' + generateId(),
          name: 'Santri Sore',
          excelColumns: refCols,
          members: [],
          sessions: [],
        },
        {
          id: 'dir_malam_' + generateId(),
          name: 'Santri Malam',
          excelColumns: refCols,
          members: [],
          sessions: [],
        },
        {
          id: 'dir_alumni_' + generateId(),
          name: 'Alumni',
          excelColumns: refCols,
          members: [],
          sessions: [],
        },
      ];

      return {
        ...state,
        isLoaded: true,
        fileName: 'Database Baru (Belum Disimpan)',
        directories: defaultDirs,
        activeDirectoryId: defaultDirs[0].id,
        activeSessionId: null,
        hasChanges: true,
        originalSnapshot: null,
        activePage: 'direktori',
      };
    }

    case 'DISCARD_CHANGES': {
      if (!state.originalSnapshot) {
        // If it was a new unsaved database, reset entirely to welcome screen
        return { ...initialState };
      }
      const restored = deepClone(state.originalSnapshot);
      const activeDir = restored.find(d => d.id === state.activeDirectoryId) || restored[0] || null;
      const activeSession = activeDir && activeDir.sessions && activeDir.sessions.length > 0
        ? activeDir.sessions[activeDir.sessions.length - 1].id
        : null;

      return {
        ...state,
        directories: restored,
        activeDirectoryId: activeDir ? activeDir.id : null,
        activeSessionId: activeSession,
        hasChanges: false,
      };
    }

    case 'CLOSE_DATABASE':
    case 'RESET_DATABASE': {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
      return { ...initialState };
    }

    case 'MARK_EXPORTED':
    case 'SAVE_DATABASE':
      return {
        ...state,
        hasChanges: false,
        originalSnapshot: deepClone(state.directories),
      };

    case 'SET_ACTIVE_DIRECTORY': {
      const dir = state.directories.find(d => d.id === action.payload);
      const currentActiveSession = state.directories
        .find(d => d.id === state.activeDirectoryId)
        ?.sessions.find(s => s.id === state.activeSessionId);

      let matchedSessionId = null;
      if (currentActiveSession && dir && dir.sessions) {
        const curDate = normalizeDateStr(currentActiveSession.date);
        const found = dir.sessions.find(s => normalizeDateStr(s.date) === curDate);
        if (found) matchedSessionId = found.id;
      }
      if (!matchedSessionId && dir && dir.sessions && dir.sessions.length > 0) {
        matchedSessionId = dir.sessions[dir.sessions.length - 1].id;
      }
      return {
        ...state,
        activeDirectoryId: action.payload,
        activeSessionId: matchedSessionId,
      };
    }

    case 'ADD_DIRECTORY': {
      // Inherit existing sessions so that all directories have agreed sessions
      const existingSessions = (state.directories.find(d => d.sessions && d.sessions.length > 0)?.sessions || []).map(s => ({
        id: 'ses_' + generateId(),
        date: s.date,
        title: s.title,
        teacher: s.teacher,
        isLocked: !!s.isLocked,
        finalizedAt: s.finalizedAt || null,
        attendance: {},
      }));

      const newDir = {
        id: 'dir_' + generateId(),
        name: action.payload.name.trim(),
        excelColumns: ['Foto', 'Nama Santri', 'Kelas', 'TTL', 'Nama Ibu', 'Nama Bapak', 'No. Telp', 'Tahun Masuk', 'Alamat'],
        members: [],
        sessions: existingSessions,
      };
      return {
        ...state,
        directories: [...state.directories, newDir],
        activeDirectoryId: newDir.id,
        activeSessionId: existingSessions.length > 0 ? existingSessions[existingSessions.length - 1].id : null,
        hasChanges: true,
      };
    }

    case 'EDIT_DIRECTORY': {
      return {
        ...state,
        directories: state.directories.map(d =>
          d.id === action.payload.id ? { ...d, name: action.payload.name.trim() } : d
        ),
        hasChanges: true,
      };
    }

    case 'DELETE_DIRECTORY': {
      const remaining = state.directories.filter(d => d.id !== action.payload);
      const nextActive = remaining.length > 0 ? remaining[0] : null;
      const nextSession = nextActive && nextActive.sessions && nextActive.sessions.length > 0
        ? nextActive.sessions[nextActive.sessions.length - 1].id
        : null;

      return {
        ...state,
        directories: remaining,
        activeDirectoryId: nextActive ? nextActive.id : null,
        activeSessionId: nextSession,
        hasChanges: true,
      };
    }

    case 'ADD_MEMBER': {
      const { directoryId, member } = action.payload;
      const newMember = {
        id: 'mem_' + generateId(),
        nisn: String(member.nisn || '').trim(),
        name: String(member.name || '').trim(),
        kelompok: String(member.kelompok || '').trim(),
        kelas: String(member.kelas || '').trim(),
        photo: member.photo ? String(member.photo).trim() : null,
        dataExcel: member.dataExcel || null,
      };

      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          // Default status for new member in existing sessions is 'menunggu'
          const updatedSessions = (d.sessions || []).map(s => ({
            ...s,
            attendance: {
              ...s.attendance,
              [newMember.id]: s.attendance && s.attendance[newMember.id] ? s.attendance[newMember.id] : 'menunggu',
            },
          }));

          return {
            ...d,
            members: [...d.members, newMember],
            sessions: updatedSessions,
          };
        }),
        hasChanges: true,
      };
    }

    case 'EDIT_MEMBER': {
      const { directoryId, memberId, updates } = action.payload;
      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            members: d.members.map(m =>
              m.id === memberId
                ? {
                    ...m,
                    nisn: updates.nisn !== undefined ? String(updates.nisn).trim() : m.nisn,
                    name: updates.name !== undefined ? String(updates.name).trim() : m.name,
                    kelompok: updates.kelompok !== undefined ? String(updates.kelompok).trim() : m.kelompok,
                    kelas: updates.kelas !== undefined ? String(updates.kelas).trim() : m.kelas,
                    photo: updates.photo !== undefined ? (updates.photo ? String(updates.photo).trim() : null) : m.photo,
                    dataExcel: updates.dataExcel !== undefined ? updates.dataExcel : m.dataExcel,
                  }
                : m
            ),
          };
        }),
        hasChanges: true,
      };
    }

    case 'DELETE_MEMBER': {
      const { directoryId, memberId } = action.payload;
      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          const updatedMembers = d.members.filter(m => m.id !== memberId);
          // clean up attendance from sessions
          const updatedSessions = (d.sessions || []).map(s => {
            const nextAtt = { ...s.attendance };
            delete nextAtt[memberId];
            return { ...s, attendance: nextAtt };
          });
          return {
            ...d,
            members: updatedMembers,
            sessions: updatedSessions,
          };
        }),
        hasChanges: true,
      };
    }

    case 'ADD_SESSION': {
      const { directoryId, session, syncAll = true } = action.payload;
      const targetDate = normalizeDateStr(session.date || getTodayISO());
      const targetTitle = (session.title || '').trim();
      const targetTeacher = (session.teacher || '').trim();

      if (syncAll) {
        let createdSessionId = null;

        const updatedDirs = state.directories.map((d) => {
          const sessions = d.sessions || [];
          const existingIdx = sessions.findIndex((s) => normalizeDateStr(s.date) === targetDate);

          if (existingIdx !== -1) {
            const updated = sessions.map((s, idx) => {
              if (idx === existingIdx) {
                if (d.id === (directoryId || state.activeDirectoryId)) {
                  createdSessionId = s.id;
                }
                return {
                  ...s,
                  date: targetDate,
                  title: targetTitle || s.title,
                  teacher: targetTeacher || s.teacher,
                };
              }
              return s;
            });
            return { ...d, sessions: updated };
          } else {
            const sid = 'ses_' + generateId();
            if (d.id === (directoryId || state.activeDirectoryId)) {
              createdSessionId = sid;
            }
            const initialAtt = {};
            (d.members || []).forEach((m) => {
              initialAtt[m.id] = 'menunggu';
            });

            const newSes = {
              id: sid,
              date: targetDate,
              title: targetTitle,
              teacher: targetTeacher,
              attendance: initialAtt,
            };
            return { ...d, sessions: [...sessions, newSes] };
          }
        });

        const finalDirs = updatedDirs.map((d) => ({
          ...d,
          sessions: [...(d.sessions || [])].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
        }));

        const activeDir = finalDirs.find((d) => d.id === (directoryId || state.activeDirectoryId)) || finalDirs[0];
        const activeSes = activeDir?.sessions.find((s) => normalizeDateStr(s.date) === targetDate);

        return {
          ...state,
          directories: finalDirs,
          activeSessionId: activeSes ? activeSes.id : (createdSessionId || state.activeSessionId),
          hasChanges: true,
        };
      } else {
        const targetDir = state.directories.find((d) => d.id === directoryId);
        if (!targetDir) return state;

        const newSessionId = 'ses_' + generateId();
        const initialAttendance = {};
        targetDir.members.forEach((m) => {
          initialAttendance[m.id] = 'menunggu';
        });

        const newSession = {
          id: newSessionId,
          date: targetDate,
          title: targetTitle,
          teacher: targetTeacher,
          attendance: initialAttendance,
        };

        return {
          ...state,
          directories: state.directories.map((d) =>
            d.id === directoryId
              ? { ...d, sessions: [...d.sessions, newSession] }
              : d
          ),
          activeSessionId: newSessionId,
          hasChanges: true,
        };
      }
    }

    case 'EDIT_SESSION': {
      const { directoryId, sessionId, updates, syncAll = true } = action.payload;
      const targetDir = state.directories.find((d) => d.id === directoryId);
      const targetSession = targetDir?.sessions.find((s) => s.id === sessionId);
      const oldDate = targetSession ? normalizeDateStr(targetSession.date) : null;

      const newDate = updates.date !== undefined ? normalizeDateStr(updates.date) : oldDate;
      const newTitle = updates.title !== undefined ? updates.title.trim() : targetSession?.title;
      const newTeacher = updates.teacher !== undefined ? updates.teacher.trim() : targetSession?.teacher;

      if (syncAll && oldDate) {
        const updatedDirs = state.directories.map((d) => {
          const sessions = (d.sessions || []).map((s) => {
            const sDate = normalizeDateStr(s.date);
            if (s.id === sessionId || sDate === oldDate) {
              return {
                ...s,
                date: newDate,
                title: newTitle,
                teacher: newTeacher,
              };
            }
            return s;
          });
          return {
            ...d,
            sessions: sessions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
          };
        });

        return {
          ...state,
          directories: updatedDirs,
          hasChanges: true,
        };
      } else {
        return {
          ...state,
          directories: state.directories.map((d) => {
            if (d.id !== directoryId) return d;
            return {
              ...d,
              sessions: d.sessions.map((s) =>
                s.id === sessionId
                  ? {
                      ...s,
                      date: newDate,
                      title: newTitle,
                      teacher: newTeacher,
                    }
                  : s
              ),
            };
          }),
          hasChanges: true,
        };
      }
    }

    case 'DELETE_SESSION': {
      const { directoryId, sessionId, syncAll = true } = action.payload;
      const targetDir = state.directories.find((d) => d.id === directoryId);
      const targetSession = targetDir?.sessions.find((s) => s.id === sessionId);
      const targetDate = targetSession ? normalizeDateStr(targetSession.date) : null;

      if (syncAll && targetDate) {
        const updatedDirs = state.directories.map((d) => ({
          ...d,
          sessions: (d.sessions || []).filter((s) => s.id !== sessionId && normalizeDateStr(s.date) !== targetDate),
        }));
        return {
          ...state,
          directories: updatedDirs,
          activeSessionId: null,
          hasChanges: true,
        };
      } else {
        return {
          ...state,
          directories: state.directories.map((d) => {
            if (d.id !== directoryId) return d;
            const remainingSessions = d.sessions.filter((s) => s.id !== sessionId);
            return { ...d, sessions: remainingSessions };
          }),
          activeSessionId:
            state.activeSessionId === sessionId
              ? null
              : state.activeSessionId,
          hasChanges: true,
        };
      }
    }

    case 'CLEAR_ALL_SESSIONS': {
      const clearedDirs = state.directories.map((d) => ({
        ...d,
        sessions: [],
      }));
      return {
        ...state,
        directories: clearedDirs,
        activeSessionId: null,
        hasChanges: true,
      };
    }

    case 'SYNC_CURRENT_SESSION': {
      const { directoryId, sessionId } = action.payload;
      const sourceDir = state.directories.find((d) => d.id === directoryId) || state.directories[0];
      const sourceSession = sourceDir?.sessions.find((s) => s.id === sessionId);
      if (!sourceSession) return state;

      const sDate = normalizeDateStr(sourceSession.date);
      const sTitle = (sourceSession.title || '').trim();
      const sTeacher = (sourceSession.teacher || '').trim();
      const sLocked = !!sourceSession.isLocked;
      const sFinalized = sourceSession.finalizedAt || null;

      // Synchronize ONLY this session across all directories!
      const updatedDirs = state.directories.map((d) => {
        const sessions = d.sessions || [];
        const existingIdx = sessions.findIndex((s) => normalizeDateStr(s.date) === sDate);

        if (existingIdx !== -1) {
          // Update title and teacher for this session to match source
          const updated = sessions.map((s, idx) => {
            if (idx === existingIdx) {
              return {
                ...s,
                date: sDate,
                title: sTitle || s.title,
                teacher: sTeacher || s.teacher,
                isLocked: sLocked || s.isLocked,
                finalizedAt: sFinalized || s.finalizedAt,
              };
            }
            return s;
          });
          return { ...d, sessions: updated };
        } else {
          // Add this specific session to directory with initial 'menunggu'
          const initialAtt = {};
          (d.members || []).forEach((m) => {
            initialAtt[m.id] = 'menunggu';
          });
          const newSes = {
            id: 'ses_' + generateId(),
            date: sDate,
            title: sTitle,
            teacher: sTeacher,
            isLocked: sLocked,
            finalizedAt: sFinalized,
            attendance: initialAtt,
          };
          const sorted = [...sessions, newSes].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
          return { ...d, sessions: sorted };
        }
      });

      return {
        ...state,
        directories: updatedDirs,
        hasChanges: true,
      };
    }

    case 'SYNC_ALL_SESSIONS': {
      const syncedDirs = synchronizeAllSessions(state.directories);
      const activeDir = syncedDirs.find((d) => d.id === state.activeDirectoryId) || syncedDirs[0];
      const activeSes = activeDir && activeDir.sessions.length > 0
        ? activeDir.sessions[activeDir.sessions.length - 1].id
        : null;

      return {
        ...state,
        directories: syncedDirs,
        activeSessionId: activeSes,
        hasChanges: true,
      };
    }

    case 'SET_ACTIVE_SESSION':
      return { ...state, activeSessionId: action.payload };

    case 'SET_ATTENDANCE': {
      const { directoryId, sessionId, memberId, status } = action.payload;
      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            sessions: d.sessions.map(s => {
              if (s.id !== sessionId) return s;
              return {
                ...s,
                attendance: {
                  ...s.attendance,
                  [memberId]: status, // 'hadir' | 'menunggu' | 'tidak_hadir'
                },
                _customized: true,
              };
            }),
          };
        }),
        hasChanges: true,
      };
    }

    case 'MARK_ALL_HADIR': {
      const { directoryId, sessionId } = action.payload;
      const targetDir = state.directories.find(d => d.id === directoryId);
      if (!targetDir) return state;

      const allHadir = {};
      targetDir.members.forEach(m => {
        allHadir[m.id] = 'hadir';
      });

      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            sessions: d.sessions.map(s => {
              if (s.id !== sessionId) return s;
              return {
                ...s,
                attendance: allHadir,
                _customized: true,
              };
            }),
          };
        }),
        hasChanges: true,
      };
    }

    case 'MARK_ALL_MENUNGGU': {
      const { directoryId, sessionId } = action.payload;
      const targetDir = state.directories.find(d => d.id === directoryId);
      if (!targetDir) return state;

      const allMenunggu = {};
      targetDir.members.forEach(m => {
        allMenunggu[m.id] = 'menunggu';
      });

      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            sessions: d.sessions.map(s => {
              if (s.id !== sessionId) return s;
              return {
                ...s,
                attendance: allMenunggu,
                _customized: true,
              };
            }),
          };
        }),
        hasChanges: true,
      };
    }

    case 'MARK_PENDING_AS_ABSENT': {
      const { directoryId, sessionId } = action.payload;
      const targetDir = state.directories.find(d => d.id === directoryId);
      if (!targetDir) return state;

      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            sessions: d.sessions.map(s => {
              if (s.id !== sessionId) return s;
              const nextAttendance = { ...s.attendance };
              targetDir.members.forEach(m => {
                // Jika belum Hadir (masih menunggu atau belum di-input), otomatiskan ke 'tidak_hadir'
                if (nextAttendance[m.id] !== 'hadir') {
                  nextAttendance[m.id] = 'tidak_hadir';
                }
              });
              return {
                ...s,
                attendance: nextAttendance,
                _customized: true,
              };
            }),
          };
        }),
        hasChanges: true,
      };
    }

    case 'LOCK_SESSION': {
      const { directoryId, sessionId, autoAbsentPending } = action.payload;
      const targetDir = state.directories.find(d => d.id === directoryId);
      if (!targetDir) return state;

      const updatedDirs = state.directories.map(d => {
        if (d.id !== directoryId) return d;
        return {
          ...d,
          sessions: d.sessions.map(s => {
            if (s.id !== sessionId) return s;
            const nextAttendance = { ...(s.attendance || {}) };
            if (autoAbsentPending) {
              targetDir.members.forEach(m => {
                if (nextAttendance[m.id] === 'menunggu' || !nextAttendance[m.id]) {
                  nextAttendance[m.id] = 'tidak_hadir';
                }
              });
            }
            return {
              ...s,
              attendance: nextAttendance,
              isLocked: true,
              finalizedAt: new Date().toISOString(),
              _customized: true,
            };
          }),
        };
      });

      return {
        ...state,
        directories: updatedDirs,
        originalSnapshot: deepClone(updatedDirs),
        hasChanges: false,
      };
    }

    case 'UNLOCK_SESSION': {
      const { directoryId, sessionId } = action.payload;
      return {
        ...state,
        directories: state.directories.map(d => {
          if (d.id !== directoryId) return d;
          return {
            ...d,
            sessions: d.sessions.map(s => {
              if (s.id !== sessionId) return s;
              return {
                ...s,
                isLocked: false,
                unlockedAt: new Date().toISOString(),
                _customized: true,
              };
            }),
          };
        }),
        hasChanges: true,
      };
    }

    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, action.payload] };

    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) };

    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, null, getInitialState);

  // Auto-save active database to localStorage whenever state changes
  useEffect(() => {
    if (state.isLoaded) {
      try {
        const toSave = {
          isLoaded: state.isLoaded,
          fileName: state.fileName,
          directories: state.directories,
          activeDirectoryId: state.activeDirectoryId,
          activeSessionId: state.activeSessionId,
          hasChanges: state.hasChanges,
          originalSnapshot: state.originalSnapshot,
          activePage: state.activePage,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
      } catch (err) {
        console.error('Gagal menyimpan cache database:', err);
      }
    } else {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {}
    }
  }, [state]);

  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return;
    }
    const id = generateId();
    dispatch({ type: 'ADD_TOAST', payload: { id, message, type } });
    setTimeout(() => {
      dispatch({ type: 'REMOVE_TOAST', payload: id });
    }, duration);
  }, []);

  return (
    <AppContext.Provider value={{ state, dispatch, showToast }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
