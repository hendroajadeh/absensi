import React, { useState } from 'react';
import { useApp } from '../state/AppContext';
import DirectorySwitcher from '../components/DirectorySwitcher';
import ConfirmModal from '../components/ConfirmModal';
import MemberAvatar from '../components/MemberAvatar';
import { getMemberMotherName } from '../utils/helpers';
import {
  FolderPlus,
  UserPlus,
  Search,
  Users,
  Edit2,
  Trash2,
  FolderEdit,
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function DirektoriPage() {
  const { state, dispatch, showToast } = useApp();
  const { directories, activeDirectoryId } = state;

  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [modalNewDirOpen, setModalNewDirOpen] = useState(false);
  const [modalEditDirOpen, setModalEditDirOpen] = useState(false);
  const [modalDeleteDirOpen, setModalDeleteDirOpen] = useState(false);

  const [modalMemberOpen, setModalMemberOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null); // null for new, object for edit
  const [deletingMember, setDeletingMember] = useState(null);

  // Forms
  const [dirNameInput, setDirNameInput] = useState('');
  const [memberNisn, setMemberNisn] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberKelas, setMemberKelas] = useState('');
  const [memberTtl, setMemberTtl] = useState('');
  const [memberIbu, setMemberIbu] = useState('');
  const [memberBapak, setMemberBapak] = useState('');
  const [memberTelp, setMemberTelp] = useState('');
  const [memberTahunMasuk, setMemberTahunMasuk] = useState('');
  const [memberAlamat, setMemberAlamat] = useState('');
  const [memberPhoto, setMemberPhoto] = useState('');

  const currentDir = directories.find((d) => d.id === activeDirectoryId) || directories[0];
  const members = currentDir ? currentDir.members || [] : [];

  const filteredMembers = members.filter((m) => {
    const term = searchTerm.toLowerCase();
    const nameMatch = (m.name || '').toLowerCase().includes(term);
    const idMatch = (m.nisn || '').toLowerCase().includes(term);
    const kelasMatch = (m.kelas || '').toLowerCase().includes(term);
    const motherMatch = getMemberMotherName(m).toLowerCase().includes(term);
    return nameMatch || idMatch || kelasMatch || motherMatch;
  });

  // Directory handlers
  const handleCreateDirectory = (e) => {
    e.preventDefault();
    if (!dirNameInput.trim()) return;

    dispatch({
      type: 'ADD_DIRECTORY',
      payload: { name: dirNameInput.trim() },
    });
    setModalNewDirOpen(false);
    setDirNameInput('');
    showToast(`Direktori "${dirNameInput.trim()}" berhasil ditambahkan.`, 'success');
  };

  const handleEditDirectory = (e) => {
    e.preventDefault();
    if (!currentDir || !dirNameInput.trim()) return;

    dispatch({
      type: 'EDIT_DIRECTORY',
      payload: { id: currentDir.id, name: dirNameInput.trim() },
    });
    setModalEditDirOpen(false);
    showToast('Nama direktori berhasil diperbarui.', 'success');
  };

  const handleDeleteDirectory = () => {
    if (!currentDir) return;
    if (directories.length <= 1) {
      showToast('Tidak dapat menghapus direktori terakhir.', 'warning');
      setModalDeleteDirOpen(false);
      return;
    }

    const name = currentDir.name;
    dispatch({ type: 'DELETE_DIRECTORY', payload: currentDir.id });
    setModalDeleteDirOpen(false);
    showToast(`Direktori "${name}" telah dihapus.`, 'info');
  };

  const getExcelField = (member, patterns) => {
    if (!member || !member.dataExcel) return '';
    for (const pat of patterns) {
      for (const [k, v] of Object.entries(member.dataExcel)) {
        if (pat.test(k.trim()) && v !== undefined && v !== null) {
          return String(v).trim();
        }
      }
    }
    return '';
  };

  // Member handlers
  const openAddMemberModal = () => {
    setEditingMember(null);
    setMemberNisn('');
    setMemberName('');
    setMemberKelas('');
    setMemberTtl('');
    setMemberIbu('');
    setMemberBapak('');
    setMemberTelp('');
    setMemberTahunMasuk('');
    setMemberAlamat('');
    setMemberPhoto('');
    setModalMemberOpen(true);
  };

  const openEditMemberModal = (member) => {
    setEditingMember(member);
    setMemberNisn(member.nisn || '');
    setMemberName(member.name || '');
    setMemberKelas(member.kelas || '');
    setMemberTtl(getExcelField(member, [/^(ttl|tempat[\s,._-]?tgl[\s._-]?lahir|tempat[\s,._-]?tanggal[\s._-]?lahir)$/i]));
    setMemberIbu(getExcelField(member, [/^(nama[\s._-]?ibu|ibu)$/i]));
    setMemberBapak(getExcelField(member, [/^(nama[\s._-]?bapak|nama[\s._-]?ayah|bapak|ayah)$/i]));
    setMemberTelp(getExcelField(member, [/^(no[\s._-]?telp|no[\s._-]?wa|whatsapp|no[\s._-]?hp|telepon)$/i]));
    setMemberTahunMasuk(getExcelField(member, [/^(tahun[\s._-]?masuk|tahun[\s._-]?lulus|angkatan)$/i]));
    setMemberAlamat(getExcelField(member, [/^(alamat|domisili)$/i]));
    setMemberPhoto(member.photo || getExcelField(member, [/^(foto|url[\s._-]?foto|link[\s._-]?foto|photo)$/i]));
    setModalMemberOpen(true);
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!currentDir) return;
    if (!memberName.trim()) {
      showToast('Nama santri wajib diisi.', 'warning');
      return;
    }

    const baseDataExcel = editingMember && editingMember.dataExcel ? { ...editingMember.dataExcel } : {};
    const updatedDataExcel = {
      ...baseDataExcel,
      Foto: memberPhoto.trim(),
      'Nama Santri': memberName.trim(),
      Kelas: memberKelas.trim(),
      TTL: memberTtl.trim(),
      'Nama Ibu': memberIbu.trim(),
      'Nama Bapak': memberBapak.trim(),
      'No. Telp': memberTelp.trim(),
      'Tahun Masuk': memberTahunMasuk.trim(),
      Alamat: memberAlamat.trim(),
    };

    if (editingMember) {
      dispatch({
        type: 'EDIT_MEMBER',
        payload: {
          directoryId: currentDir.id,
          memberId: editingMember.id,
          updates: {
            nisn: memberNisn.trim(),
            name: memberName.trim(),
            kelas: memberKelas.trim(),
            photo: memberPhoto.trim() || null,
            dataExcel: updatedDataExcel,
          },
        },
      });
      showToast('Data anggota berhasil diperbarui.', 'success');
    } else {
      dispatch({
        type: 'ADD_MEMBER',
        payload: {
          directoryId: currentDir.id,
          member: {
            nisn: memberNisn.trim(),
            name: memberName.trim(),
            kelas: memberKelas.trim(),
            photo: memberPhoto.trim() || null,
            dataExcel: updatedDataExcel,
          },
        },
      });
      showToast(`Anggota "${memberName.trim()}" berhasil ditambahkan.`, 'success');
    }

    setModalMemberOpen(false);
  };

  const confirmDeleteMember = () => {
    if (!currentDir || !deletingMember) return;
    dispatch({
      type: 'DELETE_MEMBER',
      payload: {
        directoryId: currentDir.id,
        memberId: deletingMember.id,
      },
    });
    showToast(`Anggota "${deletingMember.name}" telah dihapus.`, 'info');
    setDeletingMember(null);
  };

  return (
    <div className="direktori-page-container">
      {/* Directory Switcher & Directory Management Actions */}
      <DirectorySwitcher
        extraAction={
          <div style={{ display: 'flex', gap: 6 }}>
            <motion.button
              className="btn-sm btn-outline"
              onClick={() => {
                setDirNameInput('');
                setModalNewDirOpen(true);
              }}
              title="Tambah Direktori Baru"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <FolderPlus size={15} />
              <span className="hide-mobile">Direktori Baru</span>
            </motion.button>
          </div>
        }
      />

      {/* Directory Detail Bar */}
      {currentDir && (
        <motion.div
          className="section-card scroll-reveal"
          style={{ padding: '14px 18px', marginBottom: 14 }}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="direktori-detail-header">
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-forest)', margin: 0, wordBreak: 'break-word' }}>
                {currentDir.name}
              </h2>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Total <strong>{members.length}</strong> anggota terdaftar • <strong>{(currentDir.sessions || []).length}</strong> riwayat sesi
              </span>
            </div>

            <div className="direktori-detail-actions">
              <motion.button
                className="btn-sm btn-outline"
                onClick={() => {
                  setDirNameInput(currentDir.name);
                  setModalEditDirOpen(true);
                }}
                title="Ubah Nama Direktori"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <FolderEdit size={14} />
                <span>Ubah Nama</span>
              </motion.button>

              {directories.length > 1 && (
                <motion.button
                  className="btn-sm btn-danger"
                  onClick={() => setModalDeleteDirOpen(true)}
                  title="Hapus Direktori Ini"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                >
                  <Trash2 size={14} />
                  <span>Hapus</span>
                </motion.button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Search and Add Member Button */}
      <motion.div
        className="bulk-row scroll-reveal"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
      >
        <div className="search-bar" style={{ flex: 1, minWidth: 0, margin: 0 }}>
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Cari anggota berdasarkan nama, nama ibu, atau kelas..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <motion.button
          className="btn-sm btn-forest direktori-add-btn"
          onClick={openAddMemberModal}
          whileHover={{ scale: 1.04, y: -1 }}
          whileTap={{ scale: 0.96 }}
        >
          <UserPlus size={16} />
          <span>Tambah Anggota</span>
        </motion.button>
      </motion.div>

      {/* Members List */}
      {members.length === 0 ? (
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
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: 440, margin: '0 auto 18px', lineHeight: 1.5 }}>
            Direktori <strong>"{currentDir ? currentDir.name : ''}"</strong> saat ini belum memiliki anggota peserta. Silakan tambahkan anggota baru untuk memulai pencatatan.
          </p>
          <motion.button
            className="btn-sm btn-forest"
            onClick={openAddMemberModal}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
          >
            <UserPlus size={16} />
            <span>Tambah Anggota Pertama</span>
          </motion.button>
        </motion.div>
      ) : filteredMembers.length === 0 ? (
        <div className="section-card empty-state scroll-reveal">
          <Search size={36} />
          <p>Tidak ada anggota yang sesuai dengan "{searchTerm}".</p>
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
          {filteredMembers.map((member) => (
            <motion.div
              key={member.id}
              className="participant-card glass-card member-card-compact scroll-reveal"
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: { opacity: 1, y: 0, transition: { duration: 0.25 } },
              }}
              whileHover={{ y: -2, boxShadow: '0 6px 20px rgba(27,67,50,0.08)' }}
              transition={{ duration: 0.15 }}
            >
              <div className="participant-info" style={{ cursor: 'default' }}>
                <MemberAvatar member={member} directoryName={currentDir?.name || ''} size="md" />
                <div className="participant-text-col">
                  <div className="participant-name">
                    <span className="participant-name-text">{member.name}</span>
                  </div>
                  <div className="participant-meta">
                    Nama Ibu: {getMemberMotherName(member) || '-'}
                    {member.kelas ? ` • ${member.kelas}` : ''}
                  </div>
                </div>
              </div>

              <div className="member-actions">
                <motion.button
                  className="member-action-btn"
                  onClick={() => openEditMemberModal(member)}
                  title="Edit Anggota"
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <Edit2 size={16} />
                </motion.button>

                <motion.button
                  className="member-action-btn delete"
                  onClick={() => setDeletingMember(member)}
                  title="Hapus Anggota"
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <Trash2 size={16} />
                </motion.button>
              </div>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Modal Tambah Direktori */}
      {modalNewDirOpen && (
        <div className="modal-overlay" onClick={() => setModalNewDirOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="modal-title">Tambah Direktori Baru</h3>
            <form onSubmit={handleCreateDirectory}>
              <div className="form-group">
                <label>Nama Direktori *</label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Direktori Guru / Pengurus"
                  value={dirNameInput}
                  onChange={(e) => setDirNameInput(e.target.value)}
                  autoFocus
                />
              </div>

              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
                * Setiap direktori terisolasi penuh dengan anggota, sesi, riwayat, dan lembar Excel sendiri.
              </p>

              <div className="modal-actions">
                <motion.button
                  type="button"
                  className="btn-sm btn-outline"
                  onClick={() => setModalNewDirOpen(false)}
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
                  Tambah Direktori
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Edit Direktori */}
      {modalEditDirOpen && (
        <div className="modal-overlay" onClick={() => setModalEditDirOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="modal-title">Ubah Nama Direktori</h3>
            <form onSubmit={handleEditDirectory}>
              <div className="form-group">
                <label>Nama Direktori *</label>
                <input
                  type="text"
                  required
                  value={dirNameInput}
                  onChange={(e) => setDirNameInput(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="modal-actions">
                <motion.button
                  type="button"
                  className="btn-sm btn-outline"
                  onClick={() => setModalEditDirOpen(false)}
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
                  Simpan
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Tambah / Edit Anggota */}
      {modalMemberOpen && (
        <div className="modal-overlay" onClick={() => setModalMemberOpen(false)}>
          <motion.div
            className="modal-card glass-card"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="modal-title">
              {editingMember ? 'Edit Data Anggota' : `Tambah Anggota ke ${currentDir ? currentDir.name : ''}`}
            </h3>
            <form onSubmit={handleSaveMember}>
              <div className="form-group">
                <label>Nama Santri *</label>
                <input
                  type="text"
                  required
                  placeholder="Nama lengkap santri / alumni"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label>Kelas</label>
                  <input
                    type="text"
                    placeholder="Contoh: Kelas Iqro / Alumni (2022)"
                    value={memberKelas}
                    onChange={(e) => setMemberKelas(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Tahun Masuk</label>
                  <input
                    type="text"
                    placeholder="Contoh: 2024"
                    value={memberTahunMasuk}
                    onChange={(e) => setMemberTahunMasuk(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label>TTL</label>
                  <input
                    type="text"
                    placeholder="Contoh: Jakarta, 19 Mei 2016"
                    value={memberTtl}
                    onChange={(e) => setMemberTtl(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>No. Telp</label>
                  <input
                    type="text"
                    placeholder="Contoh: 0812-0001-0101"
                    value={memberTelp}
                    onChange={(e) => setMemberTelp(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label>Nama Ibu</label>
                  <input
                    type="text"
                    placeholder="Kosongkan jika tidak ada"
                    value={memberIbu}
                    onChange={(e) => setMemberIbu(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Nama Bapak</label>
                  <input
                    type="text"
                    placeholder="Kosongkan jika tidak ada"
                    value={memberBapak}
                    onChange={(e) => setMemberBapak(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Alamat</label>
                <input
                  type="text"
                  placeholder="Contoh: Jl. Luar Batang I No. 08, Penjaringan"
                  value={memberAlamat}
                  onChange={(e) => setMemberAlamat(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>URL Foto / Link Google Drive (Opsional)</label>
                <input
                  type="text"
                  placeholder="https://drive.google.com/file/d/... (kosongkan jika tidak ada)"
                  value={memberPhoto}
                  onChange={(e) => setMemberPhoto(e.target.value)}
                />
              </div>

              {memberNisn && (
                <div className="form-group">
                  <label>ID / NISN</label>
                  <input
                    type="text"
                    value={memberNisn}
                    onChange={(e) => setMemberNisn(e.target.value)}
                  />
                </div>
              )}

              <div className="modal-actions">
                <motion.button
                  type="button"
                  className="btn-sm btn-outline"
                  onClick={() => setModalMemberOpen(false)}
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
                  {editingMember ? 'Simpan Perubahan' : 'Tambah Anggota'}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Hapus Direktori */}
      <ConfirmModal
        isOpen={modalDeleteDirOpen}
        title="Hapus Direktori?"
        message={`Direktori "${currentDir ? currentDir.name : ''}" beserta seluruh ${members.length} anggota dan riwayat sesinya akan dihapus dari memori. Tindakan ini tidak dapat dibatalkan setelah diekspor.`}
        confirmText="Ya, Hapus Direktori"
        cancelText="Batal"
        isDanger={true}
        onConfirm={handleDeleteDirectory}
        onCancel={() => setModalDeleteDirOpen(false)}
      />

      {/* Modal Hapus Anggota */}
      <ConfirmModal
        isOpen={!!deletingMember}
        title="Hapus Anggota?"
        message={`Apakah Anda yakin ingin menghapus "${deletingMember ? deletingMember.name : ''}" dari ${currentDir ? currentDir.name : ''}?`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        isDanger={true}
        onConfirm={confirmDeleteMember}
        onCancel={() => setDeletingMember(null)}
      />
    </div>
  );
}
