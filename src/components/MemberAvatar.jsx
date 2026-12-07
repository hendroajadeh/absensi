import React, { useState, useEffect } from 'react';
import {
  getMemberPhotoUrl,
  getPhotoUrlCandidates,
  getMemberKelompok,
} from '../utils/helpers';

/**
 * Reusable circular avatar for participant list cards, supporting Google Drive
 * photo fallback endpoints and initial-letter fallback.
 */
export default function MemberAvatar({ member, directoryName = '', size = 'md' }) {
  const rawPhotoUrl = getMemberPhotoUrl(member);
  const candidates = getPhotoUrlCandidates(rawPhotoUrl, size === 'sm' ? 200 : 240);
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [rawPhotoUrl]);

  const activePhotoUrl = candidates[candidateIndex] || null;
  const kelompok = getMemberKelompok(member, directoryName);
  const initial = member?.name ? member.name.charAt(0).toUpperCase() : 'S';

  return (
    <div className={`member-avatar-circle member-avatar-${size}`}>
      {activePhotoUrl ? (
        <img
          key={activePhotoUrl}
          src={activePhotoUrl}
          alt={member?.name || 'Foto Santri'}
          className="member-avatar-img"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setCandidateIndex((idx) => idx + 1)}
        />
      ) : (
        <div
          className={`member-avatar-fallback ${
            kelompok === 'Banin' ? 'banin' : kelompok === 'Banat' ? 'banat' : 'neutral'
          }`}
        >
          <span>{initial}</span>
        </div>
      )}
    </div>
  );
}
