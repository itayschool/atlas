import React, { useMemo, useState } from 'react';
import { Check, MessageSquare, Pencil, Search, Trash2, X } from 'lucide-react';
import type { AnnotationRecord } from '../../types/library';

interface CommentsPanelProps {
  annotations: AnnotationRecord[];
  isHe: boolean;
  onJumpToPage: (page: number) => void;
  onUpdateComment: (id: number, nextText: string) => Promise<void>;
  onDeleteComment: (id: number) => Promise<void>;
  onClose?: () => void;
}

export const CommentsPanel: React.FC<CommentsPanelProps> = ({
  annotations,
  isHe,
  onJumpToPage,
  onUpdateComment,
  onDeleteComment,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  const comments = useMemo(() => {
    const onlyComments = annotations
      .filter((a) => a.type === 'comment' || (a.note && a.note.trim().length > 0))
      .sort((a, b) => a.page - b.page || (a.createdAt || 0) - (b.createdAt || 0));

    const q = query.trim().toLowerCase();
    if (!q) return onlyComments;
    return onlyComments.filter(
      (c) =>
        (c.note ?? '').toLowerCase().includes(q) ||
        (c.text ?? '').toLowerCase().includes(q) ||
        String(c.page).includes(q)
    );
  }, [annotations, query]);

  const startEdit = (item: AnnotationRecord) => {
    if (typeof item.id !== 'number') return;
    setEditingId(item.id);
    setDraft(item.note ?? '');
  };

  const commitEdit = async (id: number) => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    await onUpdateComment(id, trimmed);
    setEditingId(null);
    setDraft('');
  };

  return (
    <div
      data-testid="reader-comments-panel"
      className="flex-1 flex flex-col min-h-0 overflow-hidden"
      style={{ color: 'var(--text-primary)' }}
    >
      {/* Header */}
      <div
        className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <h3 className="text-xs sm:text-sm font-bold truncate">
            {isHe ? 'תגובות בספר' : 'Book Comments'}
          </h3>
          <span
            className="text-[11px] font-mono-num px-1.5 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            {comments.length}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={isHe ? 'סגירה' : 'Close'}
            className="glass-tile w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="p-2.5 border-b shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isHe ? 'חיפוש בתגובות...' : 'Search comments...'}
            className="glass-input w-full ps-8 pe-3 py-1.5 text-xs h-8.5"
          />
        </div>
      </div>

      {/* Comments List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {comments.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <MessageSquare className="w-6 h-6 mx-auto opacity-40" />
            <p className="text-xs font-semibold">
              {query.trim()
                ? isHe
                  ? 'לא נמצאו תגובות מתאימות'
                  : 'No matching comments'
                : isHe
                  ? 'עדיין אין תגובות בספר זה'
                  : 'No comments in this book yet'}
            </p>
            {!query.trim() && (
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isHe
                  ? 'בחרו בכלי התגובה ולחצו על כל מקום בעמוד כדי להוסיף תגובה'
                  : 'Choose the Comment tool and tap anywhere on a page to pin a comment'}
              </p>
            )}
          </div>
        ) : (
          comments.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <article
                key={item.id ?? `${item.page}-${item.createdAt}`}
                className="rounded-xl border p-2.5 space-y-2 transition-colors"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--fill-quaternary)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToPage(item.page)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-mono-num font-semibold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {isHe ? `עמ׳ ${item.page}` : `p. ${item.page}`}
                  </button>

                  {typeof item.id === 'number' && !isEditing && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={isHe ? 'עריכת תגובה' : 'Edit comment'}
                        title={isHe ? 'עריכה' : 'Edit'}
                        className="w-6.5 h-6.5 rounded-md flex items-center justify-center hover:bg-[var(--fill-hover)] cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(item.id!)}
                        aria-label={isHe ? 'מחיקת תגובה' : 'Delete comment'}
                        title={isHe ? 'מחיקה' : 'Delete'}
                        className="w-6.5 h-6.5 rounded-md flex items-center justify-center hover:bg-red-500/15 text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {item.text && (
                  <blockquote
                    className="text-[11px] border-s-2 ps-2 italic line-clamp-2 opacity-80"
                    style={{ borderColor: 'var(--accent-primary)' }}
                  >
                    {item.text}
                  </blockquote>
                )}

                {isEditing && typeof item.id === 'number' ? (
                  <div className="space-y-1.5">
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={3}
                      autoFocus
                      className="glass-input w-full px-2.5 py-1.5 text-xs resize-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md px-2 py-1 text-[11px] border cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {isHe ? 'ביטול' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void commitEdit(item.id!)}
                        className="rounded-md px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        <Check className="w-3 h-3" />
                        <span>{isHe ? 'שמירה' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                    {item.note || (isHe ? '(ללא טקסט)' : '(empty comment)')}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
