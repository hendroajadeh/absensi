import React, { useState } from 'react';
import { useApp } from '../state/AppContext';
import DirectorySwitcher from '../components/DirectorySwitcher';
import ConfirmModal from '../components/ConfirmModal';
import MemberAvatar from '../components/MemberAvatar';
import { exportToExcel } from '../services/excelService';
import { generatePDFReport } from '../services/pdfService';
import {
  Calendar,
  CalendarDays,
  CalendarPlus,
  UserCheck,
  UserX,
  Clock,
  Check,
  X,
  Plus,
  Search,
  Users,
  UserPlus,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Printer,
  Download,
  User,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  formatDateShort,
  getTodayISO,
  computeSessionStats,
  getPhotoUrlCandidates,
  getMemberPhotoUrl,
  getMemberKelompok,
  getMemberMotherName,
} from '../utils/helpers';

export default function AbsensiPage() {
  const { state, dispatch, showToast } = useApp();
  const { directories, activeDirectoryId, activeSessionId } = state;

  const [searchTerm, setSearchTerm] = useState('');
  const [modalNewSessionOpen, setModalNewSessionOpen] = useState(false);
  const [modalEditSessionOpen, setModalEditSessionOpen] = useState(false);
  const [modalDeleteSessionOpen, setModalDeleteSessionOpen] = useState(false);
  const [modalClearAllSessionsOpen, setModalClearAllSessionsOpen] = useState(false);
  const [modalFinalizeOpen, setModalFinalizeOpen] = useState(false);
  const [modalUnlockOpen, setModalUnlockOpen] = useState(false);
  const [modalSantriOpen, setModalSantriOpen] = useState(false);
  const [selectedSantri, setSelectedSantri] = useState(null);
  const [selectedSantriStatus, setSelectedSantriStatus] = useState('hadir');
  const [photoCandidateIndex, setPhotoCandidateIndex] = useState(0);

  // Form states for new session
  const [sessionDate, setSessionDate] = useState(getTodayISO());
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionTeachers, setSessionTeachers] = useState([]);
  const [currentTeacherInput, setCurrentTeacherInput] = useState('');
  const [teacherError, setTeacherError] = useState('');
  const [syncAcrossDirs, setSyncAcrossDirs] = useState(true);
  const [syncEditAcrossDirs, setSyncEditAcrossDirs] = useState(true);
  const [isPrintingSessionPdf, setIsPrintingSessionPdf] = useState(false);

  // Active directory
  const currentDir = directories.find((d) => d.id === activeDirectoryId) || directories[0];
  const members = currentDir ? currentDir.members || [] : [];
  const sessions = currentDir ? currentDir.sessions || [] : [];

  // Active session
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[sessions.length - 1] || null;
  const isSessionLocked = Boolean(activeSession && activeSession.isLocked);

  // Filter members by search
  const filteredMembers = members.filter((m) => {
    const term = searchTerm.toLowerCase();
    const nameMatch = (m.name || '').toLowerCase().includes(term);
    const idMatch = (m.nisn || '').toLowerCase().includes(term);
    const kelasMatch = (m.kelas || '').toLowerCase().includes(term);
    const motherMatch = getMemberMotherName(m).toLowerCase().includes(term);
    return nameMatch || idMatch || kelasMatch || motherMatch;
  });

  // Calculate live stats
  const stats = activeSession
    ? computeSessionStats(activeSession, members)
    : { total: members.length, hadir: 0, menunggu: 0, tidakHadir: 0, percentage: 0 };

  // Handlers
  const handleSyncCurrentSession = () => {
    if (!currentDir || !activeSession) return;
    dispatch({
      type: 'SYNC_CURRENT_SESSION',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
      },
    });
    showToast(
      `Sesi "${activeSession.date}" berhasil disinkronkan ke seluruh direktori (sepakat tanggal, acara, & pengampu).`,
      'success'
    );
  };

  const handleExportCurrentSessionExcel = () => {
    if (!activeSession) return;
    try {
      const fname = exportToExcel(directories, activeSession.date);
      showToast(`Rekap Excel sesi "${activeSession.date}" berhasil diunduh (${fname}).`, 'success');
    } catch (err) {
      showToast('Gagal ekspor Excel rekap sesi: ' + err.message, 'error');
    }
  };

  const handlePrintCurrentSessionPdf = async () => {
    if (!activeSession) return;
    setIsPrintingSessionPdf(true);
    try {
      const fname = await generatePDFReport({
        type: 'session_all_directories',
        sessionDate: activeSession.date,
        directories,
      });
      showToast(`Laporan PDF rekap sesi "${activeSession.date}" berhasil diunduh (${fname}).`, 'success');
    } catch (err) {
      showToast('Gagal membuat PDF rekap sesi: ' + err.message, 'error');
    } finally {
      setIsPrintingSessionPdf(false);
    }
  };

  const handleSyncAllSessions = () => {
    dispatch({ type: 'SYNC_ALL_SESSIONS' });
    showToast('Seluruh sesi telah disinkronkan sepakat (Tanggal, Acara, & Pengampu) di semua direktori.', 'success');
  };

  const handleAddTeacher = () => {
    if (!currentTeacherInput.trim()) return;
    const newNames = currentTeacherInput
      .split(/,\s*|\s*&\s*|\s+dan\s+/)
      .map((n) => n.trim())
      .filter((n) => n.length > 0 && !sessionTeachers.includes(n));
    if (newNames.length > 0) {
      setSessionTeachers((prev) => [...prev, ...newNames]);
      setCurrentTeacherInput('');
      setTeacherError('');
    }
  };

  const handleRemoveTeacher = (indexToRemove) => {
    setSessionTeachers((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleCreateSession = (e) => {
    e.preventDefault();
    if (!currentDir) return;

    let finalTeachers = [...sessionTeachers];
    if (currentTeacherInput.trim()) {
      const extra = currentTeacherInput
        .split(/,\s*|\s*&\s*|\s+dan\s+/)
        .map((n) => n.trim())
        .filter((n) => n.length > 0 && !finalTeachers.includes(n));
      finalTeachers = [...finalTeachers, ...extra];
    }

    // VALIDASI: Isi sesi tidak boleh kosong!
    if (!sessionDate || !sessionDate.trim()) {
      showToast('Tanggal sesi wajib diisi!', 'error');
      return;
    }
    if (!sessionTitle || !sessionTitle.trim()) {
      showToast('Judul kegiatan / acara sesi wajib diisi dan tidak boleh kosong!', 'error');
      return;
    }
    if (finalTeachers.length === 0) {
      setTeacherError('Nama guru / pengampu kegiatan wajib diisi minimal 1 orang.');
      showToast('Nama guru / pengampu kegiatan wajib diisi minimal 1 orang!', 'error');
      return;
    }
    setTeacherError('');

    const teacherString = finalTeachers.join(', ');

    dispatch({
      type: 'ADD_SESSION',
      payload: {
        directoryId: currentDir.id,
        session: {
          date: sessionDate.trim(),
          title: sessionTitle.trim(),
          teacher: teacherString,
        },
        syncAll: syncAcrossDirs,
      },
    });

    setModalNewSessionOpen(false);
    setSessionTitle('');
    setSessionTeachers([]);
    setCurrentTeacherInput('');
    showToast(
      syncAcrossDirs
        ? `Sesi tanggal ${sessionDate} berhasil dibuat (Pengampu: ${teacherString}) & disinkronkan ke seluruh direktori.`
        : `Sesi tanggal ${sessionDate} berhasil dibuat.`,
      'success'
    );
  };

  const handleEditSession = (e) => {
    e.preventDefault();
    if (!currentDir || !activeSession) return;

    let finalTeachers = [...sessionTeachers];
    if (currentTeacherInput.trim()) {
      const extra = currentTeacherInput
        .split(/,\s*|\s*&\s*|\s+dan\s+/)
        .map((n) => n.trim())
        .filter((n) => n.length > 0 && !finalTeachers.includes(n));
      finalTeachers = [...finalTeachers, ...extra];
    }

    // VALIDASI: Isi sesi tidak boleh kosong!
    if (!sessionDate || !sessionDate.trim()) {
      showToast('Tanggal sesi wajib diisi!', 'error');
      return;
    }
    if (!sessionTitle || !sessionTitle.trim()) {
      showToast('Judul kegiatan / acara sesi wajib diisi dan tidak boleh kosong!', 'error');
      return;
    }
    if (finalTeachers.length === 0) {
      setTeacherError('Nama guru / pengampu kegiatan wajib diisi minimal 1 orang.');
      showToast('Nama guru / pengampu kegiatan wajib diisi minimal 1 orang!', 'error');
      return;
    }
    setTeacherError('');

    const teacherString = finalTeachers.join(', ');

    dispatch({
      type: 'EDIT_SESSION',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
        updates: {
          date: sessionDate.trim(),
          title: sessionTitle.trim(),
          teacher: teacherString,
        },
        syncAll: syncEditAcrossDirs,
      },
    });

    setModalEditSessionOpen(false);
    showToast(
      syncEditAcrossDirs
        ? `Detail sesi berhasil diperbarui (Pengampu: ${teacherString}) & disinkronkan ke seluruh direktori.`
        : 'Detail sesi berhasil diperbarui.',
      'success'
    );
  };

  const handleClearAllSessions = () => {
    dispatch({ type: 'CLEAR_ALL_SESSIONS' });
    setModalClearAllSessionsOpen(false);
    showToast('Seluruh sesi presensi berhasil dikosongkan.', 'success');
  };

  const handleDeleteSession = () => {
    if (!currentDir || !activeSession) return;
    dispatch({
      type: 'DELETE_SESSION',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
        syncAll: true,
      },
    });
    setModalDeleteSessionOpen(false);
    showToast('Sesi absensi telah dihapus dan disinkronkan.', 'info');
  };

  // Pastikan posisi absensi otomatis menjadi Menunggu (bukan Hadir) jika sesi belum diubah secara manual
  React.useEffect(() => {
    if (activeSession && currentDir && members.length > 0) {
      const att = activeSession.attendance || {};
      const allAreHadir = members.every((m) => att[m.id] === 'hadir');
      if (allAreHadir && !activeSession._customized) {
        dispatch({
          type: 'MARK_ALL_MENUNGGU',
          payload: {
            directoryId: currentDir.id,
            sessionId: activeSession.id,
          },
        });
      }
    }
  }, [activeSession?.id, currentDir?.id, members.length]);

  const handleMarkAllHadir = () => {
    if (!currentDir || !activeSession) return;
    if (isSessionLocked) {
      showToast('Sesi ini telah dipatenkan & terkunci. Klik "Buka Kunci" jika ingin mengubah.', 'warning');
      return;
    }
    dispatch({
      type: 'MARK_ALL_HADIR',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
      },
    });
    showToast('Semua peserta pada sesi ini ditandai Hadir.', 'success');
  };

  const handleMarkAllMenunggu = () => {
    if (!currentDir || !activeSession) return;
    if (isSessionLocked) {
      showToast('Sesi ini telah dipatenkan & terkunci. Klik "Buka Kunci" jika ingin mengubah.', 'warning');
      return;
    }
    dispatch({
      type: 'MARK_ALL_MENUNGGU',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
      },
    });
    showToast('Posisi absensi semua peserta berhasil diubah ke Menunggu.', 'info');
  };

  const handleMarkPendingAsAbsent = () => {
    if (!currentDir || !activeSession) return;
    if (isSessionLocked) {
      showToast('Sesi ini telah dipatenkan & terkunci. Klik "Buka Kunci" jika ingin mengubah.', 'warning');
      return;
    }
    dispatch({
      type: 'MARK_PENDING_AS_ABSENT',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
      },
    });
    showToast(`${stats.menunggu} peserta yang menunggu otomatis ditandai Tidak Hadir.`, 'info');
  };

  const setMemberStatus = (memberId, status) => {
    if (!currentDir || !activeSession) return;
    if (isSessionLocked) {
      showToast('Sesi ini telah dipatenkan & terkunci. Klik "Buka Kunci" jika ingin mengubah.', 'warning');
      return;
    }
    dispatch({
      type: 'SET_ATTENDANCE',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
        memberId,
        status,
      },
    });
  };

  const handleOpenSantriDetail = (member) => {
    const currentStatus =
      activeSession?.attendance && activeSession.attendance[member.id]
        ? activeSession.attendance[member.id]
        : 'menunggu';
    setSelectedSantri(member);
    setSelectedSantriStatus(currentStatus === 'menunggu' ? 'hadir' : currentStatus);
    setPhotoCandidateIndex(0);
    setModalSantriOpen(true);
  };

  const getSantriPhotoUrl = (member) => getMemberPhotoUrl(member);

  const getSantriKelompok = (member) => getMemberKelompok(member, currentDir?.name || '');

  const getSantriKelas = (member) => {
    if (!member) return null;
    // 1. From dataExcel if explicit class column exists
    if (member.dataExcel) {
      for (const [key, val] of Object.entries(member.dataExcel)) {
        if (/^(kelas|tingkat[\s_-]?bacaan|capaian|jenjang|tingkat)$/i.test(key.trim()) && val) {
          const v = String(val).trim();
          if (v.toLowerCase() !== 'banin' && v.toLowerCase() !== 'banat') {
            return v;
          }
        }
      }
    }
    // 2. From member.kelas if not Banin/Banat
    if (member.kelas && member.kelas.trim()) {
      const k = member.kelas.trim();
      if (k.toLowerCase() !== 'banin' && k.toLowerCase() !== 'banat') {
        return k;
      }
    }
    // 3. Fallback search in dataExcel for any key containing 'kelas' (excluding 'kelompok')
    if (member.dataExcel) {
      for (const [key, val] of Object.entries(member.dataExcel)) {
        if (/kelas/i.test(key) && !/kelompok/i.test(key) && val) {
          const v = String(val).trim();
          if (v.toLowerCase() !== 'banin' && v.toLowerCase() !== 'banat') {
            return v;
          }
        }
      }
    }
    return null;
  };

  const getSantriId = (member) => {
    if (!member) return null;
    if (member.nisn && member.nisn.trim()) return member.nisn.trim();
    if (member.dataExcel) {
      for (const [key, val] of Object.entries(member.dataExcel)) {
        if (/^(id|nisn|nis|no[\s_-]?induk|nomor[\s_-]?induk)$/i.test(key.trim()) && val) {
          return String(val).trim();
        }
      }
    }
    return null;
  };

  const getStructuredSantriDetails = (member) => {
    if (!member) return [];

    // Build effective data map from member.dataExcel, or directory's excelColumns, or reference format
    const rawData = member.dataExcel && Object.keys(member.dataExcel).length > 0
      ? member.dataExcel
      : null;

    const defaultColumns = currentDir?.excelColumns && currentDir.excelColumns.length > 0
      ? currentDir.excelColumns
      : ['Foto', 'Nama Santri', 'Kelas', 'TTL', 'Nama Ibu', 'Nama Bapak', 'No. Telp', 'Tahun Masuk', 'Alamat'];

    const data = rawData
      ? { ...rawData }
      : defaultColumns.reduce((acc, col) => {
          acc[col] = '';
          return acc;
        }, {});

    const isTrashOrDuplicate = (key, val) => {
      const k = key.trim().toUpperCase();
      if (
        /^(NO|NO\.|NOMOR|NO[\s_-]?URUT|URUT)$/i.test(k) ||
        /^(NAMA|NAMA[\s_-]?LENGKAP|NAMA[\s_-]?SANTRI|NAMA[\s_-]?ALUMNI|NAMA[\s_-]?PESERTA)$/i.test(k) ||
        /^(ID|NISN|NIS|NO[\s_-]?INDUK|NOMOR[\s_-]?INDUK)$/i.test(k) ||
        /^(KELOMPOK|GENDER|JK|JENIS[\s_-]?KELAMIN|BANIN\/BANAT)$/i.test(k) ||
        /^(KELAS)$/i.test(k) ||
        /^(FOTO|PHOTO|GAMBAR|IMAGE|PAS[\s_-]?FOTO|URL[\s_-]?FOTO|LINK[\s_-]?FOTO)$/i.test(k)
      ) {
        return true;
      }
      if (
        typeof val === 'string' &&
        (val.startsWith('data:image/') || (val.startsWith('http') && /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(val)))
      ) {
        return true;
      }
      return false;
    };

    const usedKeys = new Set();
    // Matches a column even when its cell value is empty, so empty columns still appear with '-'
    const findColumn = (patterns) => {
      for (const pat of patterns) {
        for (const [k, v] of Object.entries(data)) {
          if (pat.test(k.trim())) {
            const valStr = v !== undefined && v !== null ? String(v).trim() : '';
            return { key: k, value: valStr };
          }
        }
      }
      return null;
    };

    // 1. TTL / Tempat, Tgl Lahir
    const ttlFound = findColumn([/^(ttl|tempat[\s,._-]?tgl[\s._-]?lahir|tempat[\s,._-]?tanggal[\s._-]?lahir)$/i, /^(tempat[\s._-]?lahir)$/i]);
    let ttlLabel = 'TTL';
    let ttlVal = null;
    if (ttlFound) {
      usedKeys.add(ttlFound.key);
      ttlLabel = ttlFound.key;
      ttlVal = ttlFound.value;
      const tglFound = findColumn([/^(tanggal[\s._-]?lahir|tgl[\s._-]?lahir)$/i]);
      if (tglFound) {
        usedKeys.add(tglFound.key);
        if (tglFound.value && !ttlVal.includes(tglFound.value)) {
          ttlVal = ttlVal ? `${ttlVal}, ${tglFound.value}` : tglFound.value;
        }
      }
    } else {
      const tglFound = findColumn([/^(tanggal[\s._-]?lahir|tgl[\s._-]?lahir)$/i]);
      if (tglFound) {
        usedKeys.add(tglFound.key);
        ttlLabel = 'TTL';
        ttlVal = tglFound.value;
      }
    }

    // 2. Tahun Masuk / Tahun Lulus
    const tahunFound = findColumn([/^(tahun[\s._-]?masuk|tahun[\s._-]?lulus|thn[\s._-]?masuk|thn[\s._-]?lulus|angkatan)$/i]);
    let tahunLabel = 'Tahun Masuk';
    let tahunVal = null;
    if (tahunFound) {
      usedKeys.add(tahunFound.key);
      tahunLabel = tahunFound.key;
      tahunVal = tahunFound.value;
    }

    // 3. Nama Ibu & Nama Bapak (acuan format final), serta Nama Wali Murid (kompatibilitas lama)
    const ibuFound = findColumn([/^(nama[\s._-]?ibu|ibu)$/i]);
    const bapakFound = findColumn([/^(nama[\s._-]?bapak|nama[\s._-]?ayah|bapak|ayah)$/i]);
    const waliFound = findColumn([/^(nama[\s._-]?wali[\s._-]?murid|nama[\s._-]?wali|wali|orang[\s._-]?tua)$/i]);
    if (ibuFound) usedKeys.add(ibuFound.key);
    if (bapakFound) usedKeys.add(bapakFound.key);
    if (waliFound) usedKeys.add(waliFound.key);

    // 4. Tingkat Bacaan / Capaian (jika kolom ada)
    const bacaanFound = findColumn([/^(tingkat[\s._-]?bacaan|capaian|tingkat|jilid|juz|bacaan)$/i]);
    if (bacaanFound) usedKeys.add(bacaanFound.key);

    // 5. Status / Keaktifan (jika kolom ada)
    const statusFound = findColumn([/^(status|keaktifan|status[\s._-]?santri|status[\s._-]?alumni)$/i]);
    if (statusFound) usedKeys.add(statusFound.key);

    // 6. No. Telp / No. WA
    const waFound = findColumn([/^(no[\s._-]?telp|no[\s._-]?wa|whatsapp|no[\s._-]?hp|telepon|kontak)$/i]);
    if (waFound) usedKeys.add(waFound.key);

    // 7. Alamat / Domisili
    const alamatFound = findColumn([/^(alamat|domisili|alamat[\s._-]?rumah|asal[\s._-]?daerah|kota)$/i]);
    if (alamatFound) usedKeys.add(alamatFound.key);

    const items = [];
    if (ttlFound || ttlVal !== null) {
      items.push({ label: ttlLabel, value: ttlVal || '-', type: 'text' });
    }
    if (tahunFound) {
      items.push({ label: tahunLabel, value: tahunVal || '-', type: 'text' });
    }
    if (ibuFound) {
      items.push({ label: ibuFound.key, value: ibuFound.value || '-', type: 'text' });
    }
    if (bapakFound) {
      items.push({ label: bapakFound.key, value: bapakFound.value || '-', type: 'text' });
    }
    if (waliFound) {
      items.push({ label: waliFound.key, value: waliFound.value || '-', type: 'text' });
    }
    if (bacaanFound) {
      items.push({ label: bacaanFound.key, value: bacaanFound.value || '-', type: 'text' });
    }
    if (statusFound) {
      items.push({ label: statusFound.key, value: statusFound.value || '-', type: 'status' });
    }
    if (waFound) {
      items.push({ label: waFound.key, value: waFound.value || '-', type: 'wa' });
    }

    // Additional custom Excel columns (preserve '-' if empty!)
    for (const [key, val] of Object.entries(data)) {
      if (!usedKeys.has(key) && !isTrashOrDuplicate(key, val)) {
        const valStr = val !== undefined && val !== null ? String(val).trim() : '';
        items.push({ label: key, value: valStr || '-', type: 'text' });
      }
    }

    if (alamatFound) {
      items.push({ label: alamatFound.key, value: alamatFound.value || '-', type: 'alamat', isFullSpan: true });
    }

    if (items.length === 0) {
      items.push({ label: 'Direktori', value: currentDir ? currentDir.name : '-', type: 'text' });
    }

    return items;
  };

  const handleConfirmAbsenFromPopup = () => {
    if (!selectedSantri) return;
    if (isSessionLocked) {
      showToast('Sesi ini telah dipatenkan & terkunci. Klik "Buka Kunci" jika ingin mengubah.', 'warning');
      return;
    }
    setMemberStatus(selectedSantri.id, selectedSantriStatus);
    const statusLabel =
      selectedSantriStatus === 'hadir'
        ? 'Hadir'
        : selectedSantriStatus === 'menunggu'
        ? 'Menunggu'
        : 'Tidak Hadir';
    showToast(`Absensi "${selectedSantri.name}" berhasil dikonfirmasi: ${statusLabel}.`, 'success');
    setModalSantriOpen(false);
  };

  const handleConfirmFinalize = (autoAbsentPending = false) => {
    if (!currentDir || !activeSession) return;
    dispatch({
      type: 'LOCK_SESSION',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
        autoAbsentPending,
      },
    });
    setModalFinalizeOpen(false);
    showToast(
      autoAbsentPending
        ? `Presensi dipatenkan! ${stats.menunggu} peserta yang menunggu otomatis ditandai Tidak Hadir.`
        : 'Presensi berhasil disimpan dan dipatenkan. Data kehadiran telah terkunci aman.',
      'success'
    );
  };

  const handleConfirmUnlock = () => {
    if (!currentDir || !activeSession) return;
    dispatch({
      type: 'UNLOCK_SESSION',
      payload: {
        directoryId: currentDir.id,
        sessionId: activeSession.id,
      },
    });
    setModalUnlockOpen(false);
    showToast('Kunci presensi telah dibuka. Anda dapat mengedit kehadiran kembali.', 'info');
  };

  const openEditModal = () => {
    if (!activeSession) return;
    setSessionDate(activeSession.date || getTodayISO());
    setSessionTitle(activeSession.title || '');
    const existingList = (activeSession.teacher || '')
      .split(/,\s*/)
      .map((t) => t.trim())
      .filter(Boolean);
    setSessionTeachers(existingList);
    setCurrentTeacherInput('');
    setTeacherError('');
    setSyncEditAcrossDirs(true);
    setModalEditSessionOpen(true);
  };

  const openNewModal = () => {
    setSessionDate(getTodayISO());
    setSessionTitle('');
    setSessionTeachers([]);
    setCurrentTeacherInput('');
    setTeacherError('');
    setSyncAcrossDirs(true);
    setModalNewSessionOpen(true);
  };

  return (
    <div className="absensi-container">
      {/* 1. Directory Switcher */}
      <DirectorySwitcher />

      {/* 2. Isolated Session Header Card */}
      <motion.div
        className="section-card session-card scroll-reveal"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="session-header-row">
          <div className="session-header-title-wrap">
            <CalendarDays size={20} color="var(--primary-forest)" className="shrink-0" />
            <h3 className="session-header-title">
              Sesi Presensi: {currentDir ? currentDir.name : ''}
            </h3>
          </div>

          <div className="session-header-actions">
            {sessions.length > 0 && (
              <motion.button
                className="btn-sm btn-outline"
                onClick={() => setModalClearAllSessionsOpen(true)}
                title="Kosongkan seluruh sesi presensi dari semua direktori"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                style={{ borderColor: '#FECACA', color: '#DC2626' }}
              >
                <Trash2 size={14} color="#DC2626" />
                <span>Kosongkan Semua Sesi</span>
              </motion.button>
            )}

            {activeSession && (
              <motion.button
                className="btn-sm btn-outline"
                onClick={handleSyncCurrentSession}
                title="Sinkronkan sesi aktif ini agar tanggal, acara, dan pengampu sepakat di semua direktori"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                style={{ borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
              >
                <RefreshCw size={14} />
                <span>Sinkronkan Sesi Ini</span>
              </motion.button>
            )}

            <motion.button
              className="btn-sm btn-forest"
              onClick={openNewModal}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <Plus size={16} />
              <span>Sesi Baru</span>
            </motion.button>
          </div>
        </div>

        {/* Session Chips */}
        {sessions.length > 0 ? (
          <div>
            <div className="session-list">
              {sessions.map((s) => {
                const isActive = activeSession && activeSession.id === s.id;
                return (
                  <motion.button
                    key={s.id}
                    className={`session-chip ${isActive ? 'active' : ''}`}
                    onClick={() => dispatch({ type: 'SET_ACTIVE_SESSION', payload: s.id })}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Calendar size={12} style={{ display: 'inline', marginRight: 5, verticalAlign: '-1px' }} />
                    {formatDateShort(s.date)}
                    {s.title ? ` • ${s.title}` : ''}
                    {s.isLocked && (
                      <Lock size={11} style={{ display: 'inline', marginLeft: 6, verticalAlign: '-1px', color: '#059669' }} />
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Active Session Details Bar */}
            {activeSession && (
              <motion.div
                className="active-session-bar"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
              >
                <div className="active-session-info">
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary-forest)' }}>
                    {activeSession.title || 'Kegiatan Rutin'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    <span>Tanggal: <strong className="mono">{activeSession.date}</strong></span>
                    <span>•</span>
                    <span>Pengampu:</span>
                    <div style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                      {activeSession.teacher
                        ? activeSession.teacher.split(',').map((t, idx) => (
                            <span
                              key={idx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'var(--sage)',
                                color: 'var(--primary-forest)',
                                padding: '2px 8px',
                                borderRadius: 12,
                                fontSize: '0.73rem',
                                fontWeight: 600,
                              }}
                            >
                              👤 {t.trim()}
                            </span>
                          ))
                        : <strong>-</strong>}
                    </div>
                  </div>
                </div>

                <div className="active-session-actions">
                  {isSessionLocked ? (
                    <>
                      <div
                        className="session-primary-action"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 5,
                          padding: '6px 12px',
                          borderRadius: 'var(--radius-pill)',
                          background: '#D1FAE5',
                          border: '1.5px solid #A7F3D0',
                          color: '#065F46',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                        }}
                        title={`Sesi presensi ini telah dipatenkan pada ${activeSession.finalizedAt ? new Date(activeSession.finalizedAt).toLocaleString('id-ID') : '-'}`}
                      >
                        <Lock size={12} />
                        <span>Terkunci / Dipatenkan</span>
                      </div>
                      <motion.button
                        className="btn-sm btn-outline"
                        onClick={() => setModalUnlockOpen(true)}
                        title="Buka kunci sesi ini jika ingin mengubah data presensi"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        style={{ borderColor: '#F59E0B', color: '#B45309' }}
                      >
                        <Unlock size={13} />
                        <span>Buka Kunci</span>
                      </motion.button>
                    </>
                  ) : (
                    <motion.button
                      className="btn-sm btn-forest session-primary-action"
                      onClick={() => setModalFinalizeOpen(true)}
                      title="Simpan dan patenkan hasil presensi sesi ini agar data terkunci permanen"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.96 }}
                    >
                      <CheckCircle2 size={14} />
                      <span>Simpan & Patenkan Absen</span>
                    </motion.button>
                  )}

                  <motion.button
                    className="btn-sm btn-outline"
                    onClick={handleExportCurrentSessionExcel}
                    title="Unduh laporan Excel rekap sesi ini untuk seluruh direktori"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <FileSpreadsheet size={13} />
                    <span>Rekap Excel</span>
                  </motion.button>

                  <motion.button
                    className="btn-sm btn-outline"
                    onClick={handlePrintCurrentSessionPdf}
                    disabled={isPrintingSessionPdf}
                    title="Cetak dokumen PDF resmi rekap sesi ini untuk seluruh direktori"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Printer size={13} />
                    <span>{isPrintingSessionPdf ? 'PDF...' : 'Rekap PDF'}</span>
                  </motion.button>

                  <motion.button
                    className="btn-sm btn-outline"
                    onClick={openEditModal}
                    title="Edit Sesi"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                  >
                    <Edit2 size={13} />
                    <span>Edit Info</span>
                  </motion.button>
                  <motion.button
                    className="btn-sm btn-danger"
                    onClick={() => setModalDeleteSessionOpen(true)}
                    title="Hapus Sesi"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                  >
                    <Trash2 size={13} />
                  </motion.button>
                </div>
              </motion.div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '6px 0' }}>
            Belum ada sesi presensi untuk direktori ini. Klik tombol <strong>Sesi Baru</strong> untuk memulai pencatatan kehadiran.
          </div>
        )}
      </motion.div>

      {/* 3. Empty States when NO session is active */}
      {!activeSession && (
        members.length === 0 ? (
          <motion.div
            className="section-card empty-state scroll-reveal"
            style={{ padding: '36px 20px', textAlign: 'center' }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
          >
            <div className="empty-icon-box">
              <Users size={32} color="var(--primary-forest)" />
            </div>
            <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-forest)', marginTop: 14, marginBottom: 6 }}>
              Belum Ada Data Peserta & Sesi
            </h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: 440, margin: '0 auto 18px', lineHeight: 1.5 }}>
              Direktori <strong>"{currentDir ? currentDir.name : ''}"</strong> saat ini belum memiliki data anggota maupun sesi presensi.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <motion.button
                className="btn-sm btn-forest"
                onClick={() => dispatch({ type: 'SET_PAGE', payload: 'direktori' })}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <UserPlus size={16} />
                <span>Tambah Anggota di Direktori</span>
              </motion.button>
              <motion.button
                className="btn-sm btn-outline"
                onClick={openNewModal}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <Plus size={16} />
                <span>Buat Sesi Pertama</span>
              </motion.button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            className="section-card empty-state scroll-reveal"
            style={{ padding: '32px 20px', textAlign: 'center' }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
          >
            <div className="empty-icon-box">
              <CalendarPlus size={32} color="var(--primary-forest)" />
            </div>
            <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-forest)', marginTop: 14, marginBottom: 6 }}>
              Belum Ada Sesi Presensi Aktif
            </h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: 460, margin: '0 auto 16px', lineHeight: 1.5 }}>
              Terdapat <strong>{members.length} peserta</strong> terdaftar di direktori ini. Buat sesi kegiatan baru untuk mulai mencatat presensi Hadir / Tidak Hadir.
            </p>
            <motion.button
              className="btn-sm btn-forest"
              onClick={openNewModal}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <Plus size={16} />
              <span>Buat Sesi Presensi Baru</span>
            </motion.button>

            {/* Member Preview List */}
            <div style={{ marginTop: 24, textAlign: 'left' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Daftar Peserta Terdaftar ({members.length}):
              </div>
              {members.slice(0, 10).map((m) => {
                const motherName = getMemberMotherName(m);
                return (
                  <motion.div
                    key={m.id}
                    className="participant-card glass-card"
                    style={{ opacity: 0.9 }}
                    whileHover={{ y: -2, opacity: 1 }}
                  >
                    <div
                      className="participant-info"
                      onClick={() => handleOpenSantriDetail(m)}
                      title="Klik untuk melihat detail santri"
                    >
                      <MemberAvatar member={m} directoryName={currentDir?.name || ''} size="md" />
                      <div className="participant-text-col">
                        <div className="participant-name">
                          <span className="participant-name-text">{m.name}</span>
                          <span className="badge-detail">Detail ↗</span>
                        </div>
                        <div className="participant-meta">
                          Nama Ibu: {motherName || '-'}
                          {m.kelas ? ` • ${m.kelas}` : ''}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', padding: '4px 10px', background: '#F3F4F6', borderRadius: 20, flexShrink: 0 }}>
                      Perlu Sesi Baru
                    </span>
                  </motion.div>
                );
              })}
              {members.length > 10 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', textAlign: 'center', marginTop: 8 }}>
                  dan {members.length - 10} peserta lainnya...
                </div>
              )}
            </div>
          </motion.div>
        )
      )}

      {/* 4. Live Stats Counter (When activeSession exists) */}
      {activeSession && (
        <motion.div
          className="stats-bar scroll-reveal"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
        >
          <motion.div className="stat-item" whileHover={{ y: -3, scale: 1.02 }} transition={{ duration: 0.15 }}>
            <div>
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Total Peserta</div>
            </div>
          </motion.div>
          <motion.div className="stat-item stat-hadir" whileHover={{ y: -3, scale: 1.02 }} transition={{ duration: 0.15 }}>
            <div>
              <div className="stat-value">{stats.hadir}</div>
              <div className="stat-label">Hadir</div>
            </div>
          </motion.div>
          <motion.div className="stat-item stat-menunggu" whileHover={{ y: -3, scale: 1.02 }} transition={{ duration: 0.15 }}>
            <div>
              <div className="stat-value">{stats.menunggu}</div>
              <div className="stat-label">Menunggu</div>
            </div>
          </motion.div>
          <motion.div className="stat-item stat-tidak" whileHover={{ y: -3, scale: 1.02 }} transition={{ duration: 0.15 }}>
            <div>
              <div className="stat-value">{stats.tidakHadir}</div>
              <div className="stat-label">Tidak Hadir</div>
            </div>
          </motion.div>
          <motion.div className="stat-item stat-persen" whileHover={{ y: -3, scale: 1.02 }} transition={{ duration: 0.15 }}>
            <div>
              <div className="stat-value">{stats.percentage}%</div>
              <div className="stat-label">% Kehadiran</div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* 5. Search and Bulk Action (When activeSession exists & members > 0) */}
      {activeSession && members.length > 0 && (
        <>
          {isSessionLocked && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'rgba(209, 250, 229, 0.75)',
                border: '1.5px solid #A7F3D0',
                borderRadius: 'var(--radius-md)',
                marginBottom: 10,
                fontSize: '0.8rem',
                color: '#065F46',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lock size={15} color="#059669" />
                <span>
                  Sesi ini telah <strong>disimpan & dipatenkan</strong>. Seluruh tindakan kehadiran telah dikunci permanen.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalUnlockOpen(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#047857',
                  fontWeight: 700,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '0.8rem',
                }}
              >
                Buka Kunci untuk Edit
              </button>
            </motion.div>
          )}

          <motion.div
            className="bulk-row scroll-reveal"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
          >
            <div className="search-bar" style={{ flex: 1, minWidth: 0, margin: 0 }}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                placeholder="Cari nama santri, nama ibu, atau kelas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="bulk-actions-group">
              <motion.button
                className="btn-sm btn-outline"
                onClick={handleMarkAllMenunggu}
                disabled={isSessionLocked}
                whileHover={!isSessionLocked ? { scale: 1.04, y: -1 } : {}}
                whileTap={!isSessionLocked ? { scale: 0.96 } : {}}
                title={isSessionLocked ? 'Sesi telah dipatenkan & dikunci' : 'Kembalikan posisi absensi semua peserta ke Menunggu'}
                style={{ opacity: isSessionLocked ? 0.6 : 1, cursor: isSessionLocked ? 'not-allowed' : 'pointer' }}
              >
                <Clock size={16} color="#D97706" />
                <span>Set Semua Menunggu</span>
              </motion.button>

              <motion.button
                className="btn-sm btn-leaf"
                onClick={handleMarkAllHadir}
                disabled={isSessionLocked}
                whileHover={!isSessionLocked ? { scale: 1.04, y: -1 } : {}}
                whileTap={!isSessionLocked ? { scale: 0.96 } : {}}
                title={isSessionLocked ? 'Sesi telah dipatenkan & dikunci' : 'Tandai semua peserta berstatus Hadir'}
                style={{ opacity: isSessionLocked ? 0.6 : 1, cursor: isSessionLocked ? 'not-allowed' : 'pointer' }}
              >
                <UserCheck size={16} />
                <span>Tandai Semua Hadir</span>
              </motion.button>

              <motion.button
                className="btn-sm btn-warning-soft"
                onClick={handleMarkPendingAsAbsent}
                disabled={isSessionLocked || stats.menunggu === 0}
                whileHover={!isSessionLocked && stats.menunggu > 0 ? { scale: 1.04, y: -1 } : {}}
                whileTap={!isSessionLocked && stats.menunggu > 0 ? { scale: 0.96 } : {}}
                title={
                  isSessionLocked
                    ? 'Sesi telah dipatenkan & dikunci'
                    : 'Otomatiskan semua peserta yang belum ditandai Hadir (masih Menunggu) menjadi Tidak Hadir'
                }
                style={{
                  opacity: isSessionLocked || stats.menunggu === 0 ? 0.6 : 1,
                  cursor: isSessionLocked || stats.menunggu === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                <UserX size={16} />
                <span>Otomatiskan Sisa Tidak Hadir {stats.menunggu > 0 ? `(${stats.menunggu})` : ''}</span>
              </motion.button>
            </div>
          </motion.div>
        </>
      )}

      {/* 6. Participant Cards List (When activeSession exists) */}
      {activeSession && (
        members.length === 0 ? (
          <motion.div
            className="section-card empty-state scroll-reveal"
            style={{ padding: '36px 20px', textAlign: 'center' }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <div className="empty-icon-box">
              <Users size={32} color="var(--primary-forest)" />
            </div>
            <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-forest)', marginTop: 14, marginBottom: 6 }}>
              Belum Ada Anggota Terdaftar
            </h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: 440, margin: '0 auto 16px', lineHeight: 1.5 }}>
              Sesi presensi sudah aktif, tetapi direktori <strong>"{currentDir ? currentDir.name : ''}"</strong> belum memiliki anggota untuk diabsen.
            </p>
            <motion.button
              className="btn-sm btn-forest"
              onClick={() => dispatch({ type: 'SET_PAGE', payload: 'direktori' })}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <UserPlus size={16} />
              <span>Buka Menu Direktori & Tambah Anggota</span>
            </motion.button>
          </motion.div>
        ) : filteredMembers.length === 0 ? (
          <div className="section-card empty-state scroll-reveal">
            <Search size={36} />
            <p>Tidak ada peserta yang cocok dengan pencarian "{searchTerm}".</p>
          </div>
        ) : (
          <motion.div
            style={{ marginTop: 12 }}
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { staggerChildren: 0.03 } },
            }}
          >
            {filteredMembers.map((member) => {
              const currentStatus =
                activeSession.attendance && activeSession.attendance[member.id]
                  ? activeSession.attendance[member.id]
                  : 'menunggu';

              const isHadir = currentStatus === 'hadir';
              const isMenunggu = currentStatus === 'menunggu';
              const isTidak = currentStatus === 'tidak_hadir';

              return (
                <motion.div
                  key={member.id}
                  className="participant-card glass-card scroll-reveal"
                  variants={{
                    hidden: { opacity: 0, y: 12 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
                  }}
                  whileHover={{ y: -2, boxShadow: '0 6px 20px rgba(27,67,50,0.08)' }}
                  transition={{ duration: 0.15 }}
                >
                  <div
                    className="participant-info"
                    onClick={() => handleOpenSantriDetail(member)}
                    title="Klik nama santri untuk melihat data lengkap & konfirmasi absen"
                  >
                    <MemberAvatar member={member} directoryName={currentDir?.name || ''} size="md" />
                    <div className="participant-text-col">
                      <div className="participant-name">
                        <span className="participant-name-text">{member.name}</span>
                        <span className="badge-detail">Detail ↗</span>
                      </div>
                      <div className="participant-meta">
                        Nama Ibu: {getMemberMotherName(member) || '-'}
                        {member.kelas ? ` • ${member.kelas}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* 3-way attendance toggle buttons: Hadir | Menunggu | Tidak Hadir */}
                  <div className="attendance-toggle">
                    <motion.button
                      className={`att-btn att-btn-hadir ${isHadir ? 'active' : ''}`}
                      onClick={() => setMemberStatus(member.id, 'hadir')}
                      title="Tandai Hadir"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Check size={14} />
                      <span>Hadir</span>
                    </motion.button>

                    <motion.button
                      className={`att-btn att-btn-menunggu ${isMenunggu ? 'active' : ''}`}
                      onClick={() => setMemberStatus(member.id, 'menunggu')}
                      title="Tandai Menunggu"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Clock size={14} />
                      <span>Menunggu</span>
                    </motion.button>

                    <motion.button
                      className={`att-btn att-btn-tidak ${isTidak ? 'active' : ''}`}
                      onClick={() => setMemberStatus(member.id, 'tidak_hadir')}
                      title="Tandai Tidak Hadir"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.12 }}
                    >
                      <X size={14} />
                      <span>Tidak Hadir</span>
                    </motion.button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )
      )}

      {/* Modal Buat Sesi Baru */}
      {modalNewSessionOpen && (
        <div className="modal-overlay" onClick={() => setModalNewSessionOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="modal-title">Buat Sesi Presensi Baru</h3>
            <form onSubmit={handleCreateSession}>
              <div className="form-group">
                <label>Tanggal Sesi <span style={{ color: '#E11D48' }}>*</span></label>
                <input
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Judul Kegiatan / Acara <span style={{ color: '#E11D48' }}>*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Pembacaan Maulid Diba'i / Penutupan Majlis"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>
                  Nama Guru / Pengampu <span style={{ color: '#E11D48' }}>*</span>
                  <span style={{ fontSize: '0.74rem', fontWeight: 400, color: 'var(--text-secondary)', marginLeft: 6 }}>
                    (Bisa lebih dari 1 pengampu)
                  </span>
                </label>

                {sessionTeachers.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {sessionTeachers.map((t, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: 'var(--sage)',
                          color: 'var(--primary-forest)',
                          padding: '3px 10px',
                          borderRadius: 20,
                          fontSize: '0.8rem',
                          fontWeight: 600,
                        }}
                      >
                        👤 {t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTeacher(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#DC2626',
                            fontWeight: 'bold',
                            fontSize: '0.95rem',
                            lineHeight: 1,
                            padding: '0 2px',
                          }}
                          title="Hapus pengampu ini"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    placeholder="Ketik nama pengampu (pisahkan koma jika > 1)..."
                    value={currentTeacherInput}
                    onChange={(e) => {
                      setCurrentTeacherInput(e.target.value);
                      if (teacherError) setTeacherError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTeacher();
                      }
                    }}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <motion.button
                    type="button"
                    className="btn-sm btn-outline shrink-0"
                    onClick={handleAddTeacher}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    style={{ whiteSpace: 'nowrap', borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
                  >
                    <Plus size={14} />
                    <span>Tambah</span>
                  </motion.button>
                </div>
                {teacherError && <div className="form-error-inline">{teacherError}</div>}
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                background: 'rgba(45, 106, 79, 0.08)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--divider)',
                marginBottom: 12,
              }}>
                <input
                  type="checkbox"
                  id="syncAcrossDirs"
                  checked={syncAcrossDirs}
                  onChange={(e) => setSyncAcrossDirs(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: 'var(--leaf-green)', cursor: 'pointer' }}
                />
                <label htmlFor="syncAcrossDirs" style={{ fontSize: '0.82rem', color: 'var(--primary-forest)', fontWeight: 600, cursor: 'pointer', margin: 0 }}>
                  Sinkronkan sesi ini ke seluruh direktori (Murid, Wali Murid, dll.)
                </label>
              </div>

              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
                * Catatan: Semua peserta yang terdaftar di direktori ini akan otomatis berstatus awal{' '}
                <strong>Menunggu</strong>.
              </p>

              <div className="modal-actions">
                <motion.button
                  type="button"
                  className="btn-sm btn-outline"
                  onClick={() => setModalNewSessionOpen(false)}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  Batal
                </motion.button>
                <motion.button
                  type="submit"
                  className="btn-sm btn-forest"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  Buat Sesi
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Edit Sesi */}
      {modalEditSessionOpen && (
        <div className="modal-overlay" onClick={() => setModalEditSessionOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="modal-title">Edit Informasi Sesi</h3>
            <form onSubmit={handleEditSession}>
              <div className="form-group">
                <label>Tanggal Sesi <span style={{ color: '#E11D48' }}>*</span></label>
                <input
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Judul Kegiatan / Acara <span style={{ color: '#E11D48' }}>*</span></label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Pembacaan Maulid Diba'i / Penutupan Majlis"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>
                  Nama Guru / Pengampu <span style={{ color: '#E11D48' }}>*</span>
                  <span style={{ fontSize: '0.74rem', fontWeight: 400, color: 'var(--text-secondary)', marginLeft: 6 }}>
                    (Bisa lebih dari 1 pengampu)
                  </span>
                </label>

                {sessionTeachers.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {sessionTeachers.map((t, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: 'var(--sage)',
                          color: 'var(--primary-forest)',
                          padding: '3px 10px',
                          borderRadius: 20,
                          fontSize: '0.8rem',
                          fontWeight: 600,
                        }}
                      >
                        👤 {t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTeacher(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#DC2626',
                            fontWeight: 'bold',
                            fontSize: '0.95rem',
                            lineHeight: 1,
                            padding: '0 2px',
                          }}
                          title="Hapus pengampu ini"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    placeholder="Ketik nama pengampu (pisahkan koma jika > 1)..."
                    value={currentTeacherInput}
                    onChange={(e) => {
                      setCurrentTeacherInput(e.target.value);
                      if (teacherError) setTeacherError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTeacher();
                      }
                    }}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <motion.button
                    type="button"
                    className="btn-sm btn-outline shrink-0"
                    onClick={handleAddTeacher}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    style={{ whiteSpace: 'nowrap', borderColor: 'var(--leaf-green)', color: 'var(--primary-forest)' }}
                  >
                    <Plus size={14} />
                    <span>Tambah</span>
                  </motion.button>
                </div>
                {teacherError && <div className="form-error-inline">{teacherError}</div>}
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                background: 'rgba(45, 106, 79, 0.08)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--divider)',
                marginBottom: 14,
              }}>
                <input
                  type="checkbox"
                  id="syncEditAcrossDirs"
                  checked={syncEditAcrossDirs}
                  onChange={(e) => setSyncEditAcrossDirs(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: 'var(--leaf-green)', cursor: 'pointer' }}
                />
                <label htmlFor="syncEditAcrossDirs" style={{ fontSize: '0.82rem', color: 'var(--primary-forest)', fontWeight: 600, cursor: 'pointer', margin: 0 }}>
                  Terapkan perubahan (acara, pengampu, tanggal) ke seluruh direktori
                </label>
              </div>

              <div className="modal-actions">
                <motion.button
                  type="button"
                  className="btn-sm btn-outline"
                  onClick={() => setModalEditSessionOpen(false)}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  Batal
                </motion.button>
                <motion.button
                  type="submit"
                  className="btn-sm btn-forest"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  Simpan Perubahan
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Hapus Sesi */}
      <ConfirmModal
        isOpen={modalDeleteSessionOpen}
        title="Hapus Sesi Presensi?"
        message={`Sesi tanggal ${activeSession ? activeSession.date : ''} (${activeSession?.title || 'Kegiatan'}) akan dihapus dari seluruh direktori agar struktur presensi tetap sepakat dan tersinkron.`}
        confirmText="Ya, Hapus Sesi"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleDeleteSession}
        onCancel={() => setModalDeleteSessionOpen(false)}
      />

      {/* Modal Konfirmasi Kosongkan Semua Sesi */}
      <ConfirmModal
        isOpen={modalClearAllSessionsOpen}
        title="Kosongkan Seluruh Sesi Presensi?"
        message="Seluruh riwayat sesi presensi di semua direktori akan dihapus. Data seluruh peserta/anggota tetap aman. Anda dapat membuat sesi baru dengan lebih dari satu pengampu setelah ini."
        confirmText="Ya, Kosongkan Semua Sesi"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleClearAllSessions}
        onCancel={() => setModalClearAllSessionsOpen(false)}
      />

      {/* Modal Simpan & Patenkan Presensi */}
      {modalFinalizeOpen && (
        <div className="modal-overlay" onClick={() => setModalFinalizeOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: 'var(--sage)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--primary-forest)',
                }}
              >
                <CheckCircle2 size={22} />
              </div>
              <h3 className="modal-title" style={{ margin: 0 }}>Simpan & Patenkan Presensi</h3>
            </div>

            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
              Mematenkan presensi akan mengunci sesi <strong>"{activeSession ? activeSession.title || 'Kegiatan Rutin' : ''}"</strong> ({activeSession ? activeSession.date : ''}) secara permanen agar data tindakan tidak terubah tanpa sengaja.
            </p>

            {stats.menunggu > 0 ? (
              <div
                style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  background: '#FEF3C7',
                  border: '1.5px solid #FCD34D',
                  marginBottom: 18,
                  fontSize: '0.82rem',
                  color: '#92400E',
                }}
              >
                <strong>Perhatian:</strong> Masih terdapat <strong>{stats.menunggu} peserta</strong> yang berstatus <em>Menunggu</em> (belum ditandai Hadir).
              </div>
            ) : (
              <div
                style={{
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  background: '#D1FAE5',
                  border: '1.5px solid #A7F3D0',
                  marginBottom: 18,
                  fontSize: '0.82rem',
                  color: '#065F46',
                }}
              >
                Seluruh peserta telah tercatat: <strong>{stats.hadir} Hadir</strong>, <strong>{stats.tidakHadir} Tidak Hadir</strong>. Siap untuk dipatenkan.
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {stats.menunggu > 0 && (
                <motion.button
                  className="btn-forest"
                  style={{ width: '100%', justifyContent: 'center', padding: '10px' }}
                  onClick={() => handleConfirmFinalize(true)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <UserX size={16} />
                  <span>Otomatiskan Sisa ({stats.menunggu}) Tidak Hadir & Patenkan</span>
                </motion.button>
              )}

              <motion.button
                className={stats.menunggu > 0 ? 'btn-outline' : 'btn-forest'}
                style={{ width: '100%', justifyContent: 'center', padding: '10px' }}
                onClick={() => handleConfirmFinalize(false)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <Lock size={15} />
                <span>{stats.menunggu > 0 ? 'Patenkan Apa Adanya (Tetap Menunggu)' : 'Ya, Simpan & Patenkan Sekarang'}</span>
              </motion.button>

              <motion.button
                type="button"
                className="btn-outline"
                style={{ width: '100%', justifyContent: 'center', padding: '8px', marginTop: 4 }}
                onClick={() => setModalFinalizeOpen(false)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Batal
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal Buka Kunci Sesi */}
      <ConfirmModal
        isOpen={modalUnlockOpen}
        title="Buka Kunci Presensi?"
        message={`Sesi tanggal ${activeSession ? activeSession.date : ''} saat ini berstatus dipatenkan/terkunci. Membuka kunci akan memungkinkan Anda untuk mengubah kembali status kehadiran peserta.`}
        confirmText="Ya, Buka Kunci"
        cancelText="Batal"
        isDanger={false}
        onConfirm={handleConfirmUnlock}
        onCancel={() => setModalUnlockOpen(false)}
      />

      {/* Modal Detail Data Santri & Konfirmasi Absen */}
      {modalSantriOpen && selectedSantri && (() => {
        const rawPhotoUrl = getSantriPhotoUrl(selectedSantri);
        const photoCandidates = getPhotoUrlCandidates(rawPhotoUrl);
        const photoUrl = photoCandidates[photoCandidateIndex] || null;
        const kelompok = getSantriKelompok(selectedSantri);
        const realKelas = getSantriKelas(selectedSantri);
        const santriId = getSantriId(selectedSantri);
        const detailItems = getStructuredSantriDetails(selectedSantri);

        return (
          <div className="modal-overlay" onClick={() => setModalSantriOpen(false)}>
            <motion.div
              className="santri-modal-redesign"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.93, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              {/* 1. Header Banner Atas + Foto + Profil (Fixed Top, Tidak Terpotong) */}
              <div className="santri-modal-top-section">
                {/* Banner Atas Gradien Emerald (h-24) */}
                <div className="santri-modal-banner">
                  {/* Pill label direktori di kiri atas */}
                  <span className="santri-modal-dir-pill">
                    {currentDir ? currentDir.name : 'Santri'}
                  </span>

                  {/* Tombol tutup bulat transparan di kanan atas */}
                  <button
                    type="button"
                    className="santri-modal-close-btn"
                    onClick={() => setModalSantriOpen(false)}
                    title="Tutup"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Foto Profil Bulat di Tengah (-mt-12) - Overflow Bebas, Utuh Bulat */}
                <div className="santri-modal-photo-wrapper">
                  <div className="santri-modal-photo-circle">
                    {photoUrl ? (
                      <img
                        key={photoUrl}
                        src={photoUrl}
                        alt={selectedSantri.name}
                        className="santri-modal-img"
                        referrerPolicy="no-referrer"
                        onError={() => setPhotoCandidateIndex((idx) => idx + 1)}
                      />
                    ) : (
                      <div
                        className={`santri-modal-avatar-fallback ${
                          kelompok === 'Banin' ? 'banin' : kelompok === 'Banat' ? 'banat' : 'neutral'
                        }`}
                      >
                        <span>
                          {selectedSantri.name ? selectedSantri.name.charAt(0).toUpperCase() : 'S'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Profil Santri: Nama & Pill Badges di Tengah */}
                <div className="santri-modal-profile-header">
                  <h2 className="santri-modal-name">
                    {selectedSantri.name}
                  </h2>

                  {/* Baris Pill Badges Rapi di Tengah */}
                  <div className="santri-modal-badge-row">
                    {santriId && (
                      <span className="santri-badge-pill santri-badge-id">
                        ID: {santriId}
                      </span>
                    )}
                    {kelompok && (
                      <span className={`santri-badge-pill ${kelompok === 'Banat' ? 'santri-badge-banat' : 'santri-badge-banin'}`}>
                        {kelompok}
                      </span>
                    )}
                    {realKelas && (
                      <span className="santri-badge-pill santri-badge-kelas">
                        {realKelas}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Area Data Detail Saja Yang Scrollable */}
              <div className="santri-modal-scrollable-body">
                {/* Strip Status Sesi Absensi */}
                {activeSession && (
                  <div className="santri-modal-session-strip">
                    <div className="session-strip-left">
                      <span className="session-strip-date">{activeSession.date}</span>
                      {activeSession.title && (
                        <span className="session-strip-title">• {activeSession.title}</span>
                      )}
                    </div>
                    <div className="session-strip-right">
                      {(() => {
                        const currentStatus = activeSession?.attendance?.[selectedSantri.id] || 'menunggu';
                        if (currentStatus === 'hadir') {
                          return (
                            <span className="session-status-pill status-hadir">
                              <Check size={11} /> Hadir
                            </span>
                          );
                        } else if (currentStatus === 'tidak_hadir') {
                          return (
                            <span className="session-status-pill status-tidak">
                              <X size={11} /> Tidak Hadir
                            </span>
                          );
                        } else {
                          return (
                            <span className="session-status-pill status-menunggu">
                              <Clock size={11} /> Menunggu
                            </span>
                          );
                        }
                      })()}
                    </div>
                  </div>
                )}

                {/* Card Detail Data Ringkas (1 Card Ringan) */}
                <div className="santri-detail-card">
                  <div className="santri-detail-grid">
                    {detailItems.map((item, idx) => (
                      <div
                        key={idx}
                        className={`santri-detail-cell ${item.isFullSpan ? 'col-span-2' : ''}`}
                      >
                        <div className="detail-cell-label">{item.label}</div>
                        <div className="detail-cell-value">
                          {item.type === 'status' && item.value && item.value !== '-' ? (
                            <span
                              className={`detail-status-pill ${
                                item.value.toLowerCase().includes('aktif')
                                  ? 'aktif'
                                  : item.value.toLowerCase().includes('alumni') || item.value.toLowerCase().includes('lulus')
                                  ? 'alumni'
                                  : 'neutral'
                              }`}
                            >
                              {item.value}
                            </span>
                          ) : item.type === 'wa' ? (
                            <span className="detail-wa-text">
                              {item.value || '-'}
                            </span>
                          ) : (
                            <span>{item.value || '-'}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Footer Aksi Kehadiran Sticky di Bawah */}
              {activeSession ? (
                <div className="santri-modal-footer">
                  <div className="footer-label">Pilih Status Kehadiran Sesi:</div>

                  {/* 3 Pilihan Status Kehadiran */}
                  <div className="attendance-status-selector">
                    <button
                      type="button"
                      onClick={() => setSelectedSantriStatus('hadir')}
                      disabled={isSessionLocked}
                      className={`status-select-btn btn-status-hadir ${selectedSantriStatus === 'hadir' ? 'active' : ''}`}
                    >
                      <Check size={15} />
                      <span>Hadir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedSantriStatus('menunggu')}
                      disabled={isSessionLocked}
                      className={`status-select-btn btn-status-menunggu ${selectedSantriStatus === 'menunggu' ? 'active' : ''}`}
                    >
                      <Clock size={15} />
                      <span>Menunggu</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedSantriStatus('tidak_hadir')}
                      disabled={isSessionLocked}
                      className={`status-select-btn btn-status-tidak ${selectedSantriStatus === 'tidak_hadir' ? 'active' : ''}`}
                    >
                      <X size={15} />
                      <span>Tidak Hadir</span>
                    </button>
                  </div>

                  {/* Tombol Konfirmasi Absen & Batal */}
                  <div className="attendance-action-buttons">
                    <button
                      type="button"
                      className="btn-modal-cancel"
                      onClick={() => setModalSantriOpen(false)}
                    >
                      Batal
                    </button>

                    <button
                      type="button"
                      className="btn-modal-confirm"
                      onClick={handleConfirmAbsenFromPopup}
                      disabled={isSessionLocked}
                    >
                      <CheckCircle2 size={16} />
                      <span>
                        Konfirmasi Absen:{' '}
                        {selectedSantriStatus === 'hadir'
                          ? 'Hadir'
                          : selectedSantriStatus === 'menunggu'
                          ? 'Menunggu'
                          : 'Tidak Hadir'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="santri-modal-footer" style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    style={{ width: '100%' }}
                    onClick={() => setModalSantriOpen(false)}
                  >
                    Tutup
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        );
      })()}
    </div>
  );
}
