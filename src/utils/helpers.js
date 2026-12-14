export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeSessionStats(session, members = []) {
  const total = members.length;
  let hadir = 0;
  let menunggu = 0;
  let tidakHadir = 0;

  members.forEach(m => {
    const status = session && session.attendance ? session.attendance[m.id] : 'menunggu';
    if (status === 'hadir') {
      hadir++;
    } else if (status === 'tidak_hadir') {
      tidakHadir++;
    } else {
      menunggu++;
    }
  });

  const percentage = total > 0 ? Math.round((hadir / total) * 100) : 0;
  return { total, hadir, menunggu, tidakHadir, percentage };
}

export function normalizeDateStr(dateStr) {
  if (!dateStr) return '';
  const clean = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return clean;
}

export function pickBetterString(strA, strB) {
  const a = String(strA || '').trim();
  const b = String(strB || '').trim();
  if (!a) return b;
  if (!b) return a;
  return a.length >= b.length ? a : b;
}

/**
 * Extract Google Drive file ID from common Drive sharing / view / uc / lh3 URLs.
 */
export function extractGoogleDriveFileId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let url = rawUrl.trim();

  // Handle wrapped Excel formulas if passed directly: =HYPERLINK("url",...) or =IMAGE("url")
  const formulaMatch = url.match(/^=\s*(?:HYPERLINK|IMAGE)\s*\(\s*["']([^"']+)["']/i);
  if (formulaMatch) {
    url = formulaMatch[1].trim();
  }

  // Unwrap wsrv.nl proxy URL if it wraps a Google Drive / lh3 URL
  if (url.includes('wsrv.nl')) {
    const proxiedMatch = url.match(/[?&]url=([^&]+)/);
    if (proxiedMatch) {
      try {
        url = decodeURIComponent(proxiedMatch[1]);
      } catch {
        // Keep original
      }
    }
  }

  if (
    !url.includes('drive.google.com') &&
    !url.includes('docs.google.com') &&
    !url.includes('drive.usercontent.google.com') &&
    !url.includes('lh3.googleusercontent.com')
  ) {
    return null;
  }

  // Matches /file/d/ID, /file/u/0/d/ID, /d/ID
  const dMatch = url.match(/\/d\/([a-zA-Z0-9_-]{12,})/);
  if (dMatch) return dMatch[1];

  const idParamMatch = url.match(/[?&]id=([a-zA-Z0-9_-]{12,})/);
  if (idParamMatch) return idParamMatch[1];

  return null;
}

/**
 * Convert a raw photo URL (including wsrv.nl & Google Drive links) into an ordered
 * list of direct-renderable image URLs with fallback endpoints.
 */
export function getPhotoUrlCandidates(rawUrl, size = 600) {
  if (!rawUrl || typeof rawUrl !== 'string') return [];
  let trimmed = rawUrl.trim();
  if (!trimmed || trimmed === '-') return [];

  const formulaMatch = trimmed.match(/^=\s*(?:HYPERLINK|IMAGE)\s*\(\s*["']([^"']+)["']/i);
  if (formulaMatch) {
    trimmed = formulaMatch[1].trim();
  }

  if (trimmed.startsWith('data:image/')) {
    return [trimmed];
  }

  const driveFileId = extractGoogleDriveFileId(trimmed);
  if (driveFileId) {
    const lh3Url = `https://lh3.googleusercontent.com/d/${driveFileId}`;
    const wsrvWebpUrl = `https://wsrv.nl/?url=${encodeURIComponent(lh3Url)}&w=${size}&output=webp&q=80`;
    const ucDownloadUrl = `https://drive.google.com/uc?export=download&id=${driveFileId}`;
    return [
      wsrvWebpUrl,
      `/api/proxy-image?id=${encodeURIComponent(driveFileId)}&sz=${size}`,
      `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w${size}`,
      `https://lh3.googleusercontent.com/d/${driveFileId}=w${size}`,
      `https://drive.google.com/uc?export=view&id=${driveFileId}`,
      `/api/fetch-drive?url=${encodeURIComponent(ucDownloadUrl)}`,
    ];
  }

  // Handle Dropbox share link if used
  if (trimmed.includes('dropbox.com')) {
    return [trimmed.replace('dl=0', 'dl=1')];
  }

  return [trimmed];
}

export function getMemberPhotoUrl(member) {
  if (!member) return null;
  if (member.photo && String(member.photo).trim() && String(member.photo).trim() !== '-') {
    return String(member.photo).trim();
  }
  if (member.dataExcel) {
    for (const [key, val] of Object.entries(member.dataExcel)) {
      if (/(foto|photo|gambar|image)/i.test(key.trim()) && val && String(val).trim() !== '-') {
        return String(val).trim();
      }
    }
    for (const val of Object.values(member.dataExcel)) {
      if (
        typeof val === 'string' &&
        (val.startsWith('http://') ||
          val.startsWith('https://') ||
          val.startsWith('data:image/') ||
          /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(val))
      ) {
        return val.trim();
      }
    }
  }
  return null;
}

export function getMemberKelompok(member, dirName = '') {
  if (!member) return null;
  if (member.kelompok && member.kelompok.trim()) {
    const k = member.kelompok.trim().toLowerCase();
    if (k.includes('banin') || k === 'l' || k.includes('laki')) return 'Banin';
    if (k.includes('banat') || k === 'p' || k.includes('perempuan')) return 'Banat';
    return member.kelompok.trim();
  }
  if (member.dataExcel) {
    for (const [key, val] of Object.entries(member.dataExcel)) {
      if (/^(kelompok|gender|jk|jenis[\s_-]?kelamin|kategori|grup|banin\/banat)$/i.test(key.trim()) && val) {
        const v = String(val).trim().toLowerCase();
        if (v.includes('banin') || v === 'l' || v.includes('laki')) return 'Banin';
        if (v.includes('banat') || v === 'p' || v.includes('perempuan')) return 'Banat';
        return String(val).trim();
      }
    }
    for (const val of Object.values(member.dataExcel)) {
      const v = String(val || '').trim().toLowerCase();
      if (v === 'banin') return 'Banin';
      if (v === 'banat') return 'Banat';
    }
  }
  if (member.kelas) {
    const k = member.kelas.trim().toLowerCase();
    if (k === 'banin') return 'Banin';
    if (k === 'banat') return 'Banat';
  }
  if (dirName) {
    const dn = dirName.toLowerCase();
    if (dn.includes('banin')) return 'Banin';
    if (dn.includes('banat')) return 'Banat';
  }
  return null;
}

export function getMemberMotherName(member) {
  if (!member || !member.dataExcel) return '';
  for (const [key, val] of Object.entries(member.dataExcel)) {
    if (/^(nama[\s._-]?ibu|ibu|ibu[\s._-]?kandung)$/i.test(key.trim()) && val !== undefined && val !== null) {
      const v = String(val).trim();
      if (v && v !== '-') return v;
    }
  }
  return '';
}

export function getMemberGenderLabel(member, dirName = '') {
  const raw = getMemberKelompok(member, dirName);
  if (!raw) return '-';
  const lower = raw.trim().toLowerCase();
  if (lower === 'banin' || lower === 'l' || lower.includes('laki')) return 'Laki-laki';
  if (lower === 'banat' || lower === 'p' || lower.includes('perempuan')) return 'Perempuan';
  return raw.trim() || '-';
}

/**
 * Synchronizes sessions across all directories so that:
 * 1. For every date, the event title (acara) and teacher (pengampu) are agreed and identical.
 * 2. Every directory has all sessions, sorted chronologically.
 */
export function synchronizeAllSessions(directories) {
  if (!directories || directories.length === 0) return directories;

  // 1. Gather all unique sessions across all directories by normalized date
  const sessionRegistry = new Map();

  directories.forEach((dir) => {
    (dir.sessions || []).forEach((s) => {
      const dateKey = normalizeDateStr(s.date);
      if (!dateKey) return;

      const existing = sessionRegistry.get(dateKey);
      if (!existing) {
        sessionRegistry.set(dateKey, {
          date: dateKey,
          title: (s.title || '').trim(),
          teacher: (s.teacher || '').trim(),
          isLocked: !!s.isLocked,
          finalizedAt: s.finalizedAt || null,
        });
      } else {
        const title = pickBetterString(existing.title, s.title);
        const teacher = pickBetterString(existing.teacher, s.teacher);
        const isLocked = existing.isLocked || !!s.isLocked;
        const finalizedAt = existing.finalizedAt || s.finalizedAt || null;
        sessionRegistry.set(dateKey, {
          date: dateKey,
          title,
          teacher,
          isLocked,
          finalizedAt,
        });
      }
    });
  });

  if (sessionRegistry.size === 0) return directories;

  // Sort dates chronologically
  const sortedDates = Array.from(sessionRegistry.keys()).sort((a, b) => {
    return new Date(a).getTime() - new Date(b).getTime();
  });

  // 2. Synchronize every directory to contain all registered sessions
  return directories.map((dir) => {
    const existingSessionsByDate = new Map();
    (dir.sessions || []).forEach((s) => {
      const dKey = normalizeDateStr(s.date);
      if (dKey) existingSessionsByDate.set(dKey, s);
    });

    const synchronizedSessions = sortedDates.map((dateKey) => {
      const canonical = sessionRegistry.get(dateKey);
      const existing = existingSessionsByDate.get(dateKey);

      if (existing) {
        return {
          ...existing,
          date: canonical.date,
          title: canonical.title,
          teacher: canonical.teacher,
          isLocked: canonical.isLocked || existing.isLocked,
          finalizedAt: canonical.finalizedAt || existing.finalizedAt,
        };
      } else {
        const newAtt = {};
        (dir.members || []).forEach((m) => {
          newAtt[m.id] = 'menunggu';
        });

        return {
          id: 'ses_' + generateId(),
          date: canonical.date,
          title: canonical.title,
          teacher: canonical.teacher,
          isLocked: canonical.isLocked,
          finalizedAt: canonical.finalizedAt,
          attendance: newAtt,
        };
      }
    });

    return {
      ...dir,
      sessions: synchronizedSessions,
    };
  });
}
