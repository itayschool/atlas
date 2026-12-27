import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { libraryDb } from '../../db/libraryDb';

interface BookThumbProps {
  bookId?: number;
  contentType: 'pdf' | 'docx';
  title: string;
  compact?: boolean;
  coverUpdatedAt?: number;
}

export const BookThumb: React.FC<BookThumbProps> = ({
  bookId,
  contentType,
  title,
  compact = false,
  coverUpdatedAt,
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [eventTick, setEventTick] = useState(0);

  useEffect(() => {
    if (typeof bookId !== 'number') return;
    const onCoverUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ bookId?: number }>).detail;
      if (detail?.bookId === bookId) {
        setEventTick((v) => v + 1);
      }
    };
    window.addEventListener('atlas-cover-updated', onCoverUpdated);
    return () => window.removeEventListener('atlas-cover-updated', onCoverUpdated);
  }, [bookId]);

  useEffect(() => {
    if (typeof bookId !== 'number') {
      setUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    let active = true;

    (async () => {
      try {
        // Always prefer custom uploaded cover image first (for both PDF and DOCX)
        const customCover = await libraryDb.assets.get(`cover-${bookId}`);
        const asset = customCover?.blob
          ? customCover
          : contentType === 'pdf'
            ? await libraryDb.assets.get(`thumb-${bookId}`)
            : undefined;
        if (!active) return;
        if (asset?.blob) {
          objectUrl = URL.createObjectURL(asset.blob);
          setUrl(objectUrl);
        } else {
          setUrl(null);
        }
      } catch {
        if (active) setUrl(null);
      }
    })();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [bookId, contentType, coverUpdatedAt, eventTick]);

  if (url) {
    return (
      <img
        src={url}
        alt={title}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.05]"
      />
    );
  }

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center p-3 text-center select-none overflow-hidden transition-transform duration-500 ease-out group-hover:scale-[1.04]"
      style={{
        background:
          contentType === 'docx'
            ? 'linear-gradient(155deg, rgba(10,132,255,0.48), rgba(94,92,230,0.34) 55%, rgba(12,20,40,0.72))'
            : 'linear-gradient(155deg, rgba(56,189,248,0.40), rgba(10,132,255,0.34) 52%, rgba(8,14,28,0.76))',
        color: '#FFFFFF',
      }}
    >
      <div
        className="pointer-events-none absolute -top-10 -end-10 h-28 w-28 rounded-full opacity-50 blur-2xl"
        style={{ background: contentType === 'docx' ? '#8E88FF' : '#38BDF8' }}
      />
      <div
        className={
          compact
            ? 'relative z-10 w-6 h-6 rounded-full flex items-center justify-center bg-white/95 text-[#0A84FF] shadow-[0_4px_14px_rgba(0,0,0,0.25)]'
            : 'relative z-10 w-11 h-11 rounded-full flex items-center justify-center bg-white/95 text-[#0A84FF] shadow-[0_8px_24px_rgba(0,0,0,0.32)] mb-3'
        }
      >
        <FileText className={compact ? 'w-3 h-3' : 'w-5 h-5'} strokeWidth={2.1} />
      </div>
      {!compact && (
        <span className="relative z-10 font-display text-xs font-bold line-clamp-3 leading-snug max-w-[16ch] text-white">
          {title}
        </span>
      )}
    </div>
  );
};
