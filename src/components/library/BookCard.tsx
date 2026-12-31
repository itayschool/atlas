import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ImagePlus, MoreHorizontal, RotateCcw, Trash2, X } from 'lucide-react';
import {
  BUILTIN_BUTTON_CATALOG,
  getCustomButtonsForZone,
  resolveBuiltinButton,
} from '../../data/buttonCatalog';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { BookMeta, ViewMode } from '../../types/library';
import { CINEMA_EASE } from '../glass/LiquidGlass';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { BookThumb } from './BookThumb';

interface BookCardProps {
  book: BookMeta;
  index?: number;
  viewMode: ViewMode;
  isTrashView: boolean;
  onOpen: (book: BookMeta) => void;
  onRequestRename: (book: BookMeta) => void;
  onRequestTags: (book: BookMeta) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  index = 0,
  viewMode,
  isTrashView,
  onOpen,
  onRequestRename,
  onRequestTags,
}) => {
  const {
    copy,
    preferences,
    trashBook,
    restoreBook,
    deleteBookForever,
    setBookCover,
    resetBookCover,
    executeSafeAction,
  } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenuUpward, setOpenMenuUpward] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const isHe = preferences.language === 'he';

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mx', `${(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1)}%`);
    cardRef.current.style.setProperty('--my', `${(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1)}%`);
  };

  const resolvedMenuButtons = useMemo(() => {
    return BUILTIN_BUTTON_CATALOG.filter(
      (b) => b.zone === 'book_card_menu' && b.id !== 'card_shelf'
    )
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const customMenuButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'book_card_menu'),
    [preferences.customButtons]
  );

  const title = book.displayName || book.title;
  const pct =
    book.pageCount > 0
      ? Math.min(100, Math.max(0, Math.round((book.progressPage / book.pageCount) * 100)))
      : 0;

  const metaParts: string[] = [
    book.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge,
    book.pageCount > 0
      ? copy.resumePage(book.progressPage, book.pageCount)
      : copy.pageShort(book.progressPage),
    formatBytes(book.byteSize),
  ];

  const actionMenu = (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!menuOpen && menuRef.current) {
            const rect = menuRef.current.getBoundingClientRect();
            setOpenMenuUpward(rect.bottom + 260 > window.innerHeight && rect.top > 240);
          }
          setMenuOpen((v) => !v);
        }}
        aria-label={copy.moreActions}
        aria-expanded={menuOpen}
        className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-white/20 text-[var(--text-secondary)]"
      >
        <MoreHorizontal className="w-[18px] h-[18px]" />
      </button>

      {menuOpen && (
        <div
          className={`absolute end-0 ${
            openMenuUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } z-50 w-52 lg-popover rounded-[22px] p-1.5 text-[13.5px] daf-anim-pop space-y-0.5`}
          style={{ color: 'var(--text-primary)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {!isTrashView ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  coverInputRef.current?.click();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer transition-colors"
                style={{ color: 'var(--text-primary)' }}
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {book.coverUpdatedAt
                    ? isHe
                      ? 'החלפת תמונת כריכה'
                      : 'Change Cover'
                    : isHe
                      ? 'הוספת תמונת כריכה'
                      : 'Set Cover Image'}
                </span>
              </button>
              {book.coverUpdatedAt && typeof book.id === 'number' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (typeof book.id === 'number') void resetBookCover(book.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isHe ? 'איפוס כריכה' : 'Reset Cover'}
                  </span>
                </button>
              )}
              <div className="my-1 border-t border-[var(--separator)]" />
              {resolvedMenuButtons.map((btn) => {
                if (btn.hidden) return null;
                const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
                const isTrashBtn = btn.id === 'card_trash';
                return (
                  <React.Fragment key={btn.id}>
                    {isTrashBtn && <div className="my-1 border-t border-[var(--separator)]" />}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (btn.id === 'card_rename') onRequestRename(book);
                        else if (btn.id === 'card_tags') onRequestTags(book);
                        else if (btn.id === 'card_trash' && typeof book.id === 'number') {
                          void trashBook(book.id);
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer transition-colors ${
                        isTrashBtn ? 'text-red-400' : ''
                      }`}
                      style={{
                        backgroundColor: btn.bgColor || undefined,
                        color: isTrashBtn ? undefined : btn.textColor || 'var(--text-primary)',
                      }}
                    >
                      <ButtonIconGlyph icon={btn.icon} />
                      <span className="truncate">{label}</span>
                    </button>
                  </React.Fragment>
                );
              })}

              {customMenuButtons.length > 0 && (
                <>
                  <div className="my-1 border-t border-[var(--separator)]" />
                  {customMenuButtons.map((btn) => (
                    <CustomButtonView
                      key={btn.id}
                      fullWidth
                      label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                      icon={btn.icon}
                      bgColor={btn.bgColor}
                      textColor={btn.textColor}
                      borderColor={btn.borderColor}
                      size={btn.size}
                      shape={btn.shape}
                      shortcut={btn.shortcut}
                      onClick={() => {
                        setMenuOpen(false);
                        executeSafeAction(btn.action, book);
                      }}
                    />
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (typeof book.id === 'number') void restoreBook(book.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="truncate">{copy.restore}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (typeof book.id === 'number') void deleteBookForever(book.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full text-red-400 hover:bg-red-500/15 min-h-[36px] cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{copy.deleteForever}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (viewMode === 'list') {
    return (
      <div
        className={`relative flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0 border-[var(--separator)] first:rounded-t-[24px] last:rounded-b-[24px] transition-colors hover:bg-white/10 ${
          menuOpen ? 'z-50' : 'z-0'
        }`}
      >
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && typeof book.id === 'number') {
              void setBookCover(book.id, f);
            }
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => !isTrashView && onOpen(book)}
          className="group flex items-center gap-3 flex-1 min-w-0 text-start cursor-pointer min-h-[48px]"
        >
          <div className="w-10 h-13 rounded-[10px] border border-white/25 overflow-hidden shrink-0">
            <BookThumb
              bookId={book.id}
              contentType={book.contentType}
              title={title}
              coverUpdatedAt={book.coverUpdatedAt}
              compact
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display text-[14.5px] font-bold truncate text-[var(--text-primary)]">
              {title}
            </div>
            {preferences.showBookMetaBadges && (
              <div className="text-xs truncate mt-0.5 tabular-nums text-[var(--text-muted)]">
                {metaParts.join(' · ')}
                {book.tags.length > 0 ? ` · ${book.tags.join(', ')}` : ''}
              </div>
            )}
          </div>
        </button>

        <div className="hidden sm:flex items-center gap-2.5 w-28 shrink-0">
          <div className="flex-1 lg-slider-track h-2">
            <div className="lg-slider-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[11px] font-mono-num w-8 text-end tabular-nums text-[var(--text-muted)]">
            {pct}%
          </span>
        </div>

        {actionMenu}
      </div>
    );
  }

  return (
    <motion.article
      ref={cardRef}
      layout={!preferences.reduceMotion && !preferences.simpleMode}
      onPointerMove={handlePointerMove}
      initial={preferences.reduceMotion || preferences.simpleMode ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={preferences.reduceMotion || preferences.simpleMode ? undefined : { y: -5, transition: { type: 'spring', stiffness: 360, damping: 26 } }}
      transition={{ duration: 0.34, delay: Math.min(index * 0.035, 0.28), ease: CINEMA_EASE }}
      className={`group relative flex flex-col glass-card glass-card-interactive lg-glare-host p-2.5 sm:p-3 gap-2.5 h-full ${menuOpen ? 'z-30' : 'z-0'}`}
    >
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && typeof book.id === 'number') {
            void setBookCover(book.id, f);
          }
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => !isTrashView && onOpen(book)}
        className="text-start cursor-pointer flex-1 flex flex-col focus-visible:outline-none gap-2.5"
      >
        <div className="relative w-full aspect-[3/4] overflow-hidden rounded-[18px] border border-white/25 shadow-sm">
          <div className="w-full h-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]">
            <BookThumb
              bookId={book.id}
              contentType={book.contentType}
              title={title}
              coverUpdatedAt={book.coverUpdatedAt}
            />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
          {preferences.showBookMetaBadges && (
            <span className="absolute bottom-2.5 start-2.5 rounded-full bg-white/92 px-2.5 py-0.5 font-mono-num text-[10.5px] font-bold text-[#0A1830] shadow-sm">
              {book.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge}
            </span>
          )}
        </div>

        <div className="px-1.5 flex-1 flex flex-col justify-between gap-2.5 w-full">
          <div>
            <h3 className="font-display text-[15.5px] sm:text-[16.5px] font-bold leading-snug line-clamp-2 text-[var(--text-primary)]">
              {title}
            </h3>
            {preferences.showBookMetaBadges && (
              <p className="text-xs mt-1 truncate tabular-nums text-[var(--text-muted)]">
                {metaParts.slice(1, 3).join(' · ')}
              </p>
            )}
            {book.tags.length > 0 && (
              <p className="text-xs mt-0.5 truncate text-[var(--text-secondary)]">
                {book.tags.join(' · ')}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-0.5">
            <div className="flex-1 lg-slider-track h-2">
              <div
                className="lg-slider-fill transition-[width] duration-500 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="text-[11.5px] font-mono-num font-semibold tabular-nums text-[var(--text-muted)]">
              {pct}%
            </span>
          </div>
        </div>
      </button>

      <div className="flex items-center justify-end gap-1 px-1">
        {isTrashView && (
          <button
            type="button"
            onClick={() => typeof book.id === 'number' && void restoreBook(book.id)}
            className="text-xs font-semibold px-3 h-8 rounded-full cursor-pointer hover:bg-white/20 text-[var(--accent-primary)] me-auto"
          >
            {copy.restore}
          </button>
        )}
        {actionMenu}
      </div>

      <span aria-hidden="true" className="lg-specular-glare" />
    </motion.article>
  );
};
