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
