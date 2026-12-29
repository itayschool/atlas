import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  Palette,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { BUNDLED_WALLPAPERS } from '../../data/themes';
import { libraryDb } from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  applyBackupRestore,
  exportLibraryZipBackup,
  parseAndValidateBackupZip,
  type ParsedBackupPreview,
} from '../../services/backupService';
import {
  CALCULATOR_COLOR_PRESETS,
  CURATED_ACCENTS,
  DEFAULT_CALCULATOR_COLOR,
  GLASS_BLUR_PX,
  UI_FONTS,
  getFontsForLanguage,
  matchesThemeCategory,
} from '../../services/glassTheme';
import { DEFAULT_SPLASH_STYLE, SPLASH_STYLES } from '../../services/splashStyles';
import {
  detectDeviceProfile,
  formatDeviceMemoryLabel,
  getRecommendedDefaults,
} from '../../services/deviceProfile';
import { READER_PAPER_THEMES, getPaperTheme } from '../../services/paperThemes';
import type {
  CornerStyle,
  FontScale,
  GlassIntensity,
  SettingsTab,
  ThemePreset,
  TileStyle,
  UiFontId,
  WallpaperResolution,
} from '../../types/library';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ModalDialog } from '../common/ModalDialog';
import { ColorPicker } from '../common/ColorPicker';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { PWAUpdateRow } from '../common/PWAUpdateRow';
import { ButtonEditorSection } from './ButtonEditorSection';
import { motion } from 'framer-motion';
import { performFactoryReset } from '../../services/factoryReset';
import {
  WALLPAPER_RESOLUTIONS,
  createDownscaledPreviewUrl,
  getWallpaperFullPath,
  getWallpaperThumbPath,
  purgeOtherWallpaperResolutions,
} from '../../services/wallpaperUtils';
import { LIQUID_SPRING, LiquidSlider } from '../glass/LiquidGlass';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const NativeSwitch: React.FC<{
  checked: boolean;
  onToggle: () => void;
  label: string;
}> = ({ checked, onToggle, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className="w-[46px] h-[28px] rounded-full p-[2px] transition-colors cursor-pointer shrink-0 flex items-center"
    style={{
      backgroundColor: checked ? '#34C759' : 'var(--fill-tertiary)',
    }}
  >
    <span
      className={`w-[24px] h-[24px] rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]' : 'translate-x-0'
      }`}
    />
  </button>
);

export const SettingsView: React.FC<{
  initialTab?: SettingsTab;
  onOpenShortcuts: () => void;
}> = ({ initialTab = 'appearance', onOpenShortcuts }) => {
  const {
    preferences,
    updatePreferences,
    allThemes,
    activeTheme,
    copy,
    books,
    refreshLibrary,
    deleteBookForever,
    emptyTrash,
    pushToast,
    triggerSplashPreview,
  } = useWorkspace();

  const isOnline = useOnlineStatus();
  const isHe = preferences.language === 'he';
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [themeCategory, setThemeCategory] = useState<'all' | 'glass' | 'light' | 'dark'>('all');

  // Custom theme studio state
  const [customName, setCustomName] = useState('');
  const [customBg, setCustomBg] = useState('#F2F2F7');
  const [customSurface, setCustomSurface] = useState('#FFFFFF');
  const [customText, setCustomText] = useState('#1C1C1E');
  const [customAccent, setCustomAccent] = useState('#007AFF');
  const [customIsDark, setCustomIsDark] = useState(false);
  const [customWallpaper, setCustomWallpaper] = useState('');
  const [customWallpaperAssetId, setCustomWallpaperAssetId] = useState<string | undefined>(
    undefined
  );
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | undefined>(undefined);
  const [userWallpapers, setUserWallpapers] = useState<
    Array<{ id: string; name: string; previewUrl: string }>
  >([]);

  // Storage estimate state
  const [storageEstimate, setStorageEstimate] = useState<{
    usage: number;
    quota: number;
  } | null>(null);
  const [confirmEmptyTrashOpen, setConfirmEmptyTrashOpen] = useState(false);

  // Backup state
  const [isExporting, setIsExporting] = useState(false);
  const [restorePreview, setRestorePreview] = useState<ParsedBackupPreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [confirmFactoryResetOpen, setConfirmFactoryResetOpen] = useState(false);
  const [isResettingApp, setIsResettingApp] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const customStudioRef = useRef<HTMLElement>(null);
  const customNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preferences.simpleMode && initialTab === 'buttons') {
      setTab('appearance');
    } else {
      setTab(initialTab);
    }
  }, [initialTab, preferences.simpleMode]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  const userWallpaperUrlsRef = useRef<string[]>([]);
  const loadUserWallpapers = React.useCallback(async () => {
    try {
      const assets = await libraryDb.assets.toArray();
      const wpAssets = assets
        .filter((a) => a.kind === 'wallpaper' && a.blob)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const next: Array<{ id: string; name: string; previewUrl: string }> = [];
      for (const a of wpAssets) {
        const previewUrl = await createDownscaledPreviewUrl(a.blob);
        next.push({ id: a.id, name: a.name || a.id, previewUrl });
      }
      // Revoke old blob URLs
      for (const old of userWallpaperUrlsRef.current) {
        if (old.startsWith('blob:')) URL.revokeObjectURL(old);
      }
      userWallpaperUrlsRef.current = next.map((w) => w.previewUrl);
      setUserWallpapers(next);
    } catch {
      // Ignore DB read issues
    }
  }, []);

  useEffect(() => {
    if (tab === 'appearance') {
      void loadUserWallpapers();
    }
  }, [tab, loadUserWallpapers]);

  useEffect(() => {
    return () => {
      for (const old of userWallpaperUrlsRef.current) {
        if (old.startsWith('blob:')) URL.revokeObjectURL(old);
      }
      userWallpaperUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (tab !== 'storage') return;
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      navigator.storage
        .estimate()
        .then((est) => {
          setStorageEstimate({
            usage: est.usage ?? 0,
            quota: est.quota ?? 0,
          });
        })
        .catch(() => undefined);
    }
  }, [tab, books]);

  const filteredThemes = useMemo(
    () => allThemes.filter((t) => matchesThemeCategory(t, themeCategory)),
    [allThemes, themeCategory]
  );

  const sortedBySize = useMemo(
    () => [...books].sort((a, b) => (b.byteSize || 0) - (a.byteSize || 0)),
    [books]
  );

  const totalBookBytes = useMemo(
    () => books.reduce((acc, b) => acc + (b.byteSize || 0), 0),
    [books]
  );

  const trashedCount = useMemo(
    () => books.filter((b) => b.deletedAt !== null).length,
    [books]
  );

  const usagePct =
    storageEstimate && storageEstimate.quota > 0
      ? Math.min(100, Math.round((storageEstimate.usage / storageEstimate.quota) * 100))
      : 0;

  const handleSaveCustomTheme = (e: React.FormEvent) => {
    e.preventDefault();
    const label = customName.trim() || 'Custom Theme';
    const id = `custom-${Date.now()}`;
    const newTheme: ThemePreset = {
      id,
      nameHe: label,
      nameEn: label,
      category: customIsDark ? 'dark' : 'light',
      isCustom: true,
      wallpaper: customWallpaperAssetId ? undefined : customWallpaper || undefined,
      wallpaperAssetId: customWallpaperAssetId,
      tokens: {
        bgCanvas: customBg,
        bgSurface: customSurface,
        bgSubtle: customIsDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        borderHairline: customIsDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)',
        textPrimary: customText,
        textSecondary: `color-mix(in srgb, ${customText} 74%, ${customBg})`,
        textMuted: customIsDark ? 'rgba(255,255,255,0.58)' : 'rgba(0,0,0,0.55)',
        accentPrimary: customAccent,
        accentText: customIsDark ? '#0B0F17' : '#FFFFFF',
        accentSoft: `${customAccent}1F`,
        isDark: customIsDark,
        meshA: 'transparent',
        meshB: 'transparent',
        meshC: 'transparent',
      },
    };
    updatePreferences({
      customThemes: [...preferences.customThemes, newTheme],
      themeId: id,
    });
    setCustomName('');
    pushToast(label, 'success');
  };

  const handleWallpaperUpload = async (file: File, applyGlobally = false) => {
    const id = `wallpaper-${Date.now()}`;
    await libraryDb.assets.put({
      id,
      kind: 'wallpaper',
      blob: file,
      name: file.name,
      createdAt: Date.now(),
    });
    const immediateUrl = URL.createObjectURL(file);
    userWallpaperUrlsRef.current = [immediateUrl, ...userWallpaperUrlsRef.current];
    setUserWallpapers((prev) => [
      { id, name: file.name, previewUrl: immediateUrl },
      ...prev.filter((w) => w.id !== id),
    ]);
    const studioPreview = URL.createObjectURL(file);
    setUploadedPreviewUrl((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);
      return studioPreview;
    });
    setCustomWallpaperAssetId(id);
    setCustomWallpaper('');
    if (applyGlobally) {
      updatePreferences({
        wallpaperAssetId: id,
        wallpaperId: '',
      });
    }
    pushToast(isHe ? 'הרקע נוסף לספריית הרקעים' : 'Wallpaper uploaded', 'success');
  };

  const handleDeleteUserWallpaper = async (assetId: string) => {
    await libraryDb.assets.delete(assetId).catch(() => undefined);
    setUserWallpapers((prev) => {
      const removed = prev.find((w) => w.id === assetId);
      if (removed?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(removed.previewUrl);
        userWallpaperUrlsRef.current = userWallpaperUrlsRef.current.filter(
          (u) => u !== removed.previewUrl
        );
      }
      return prev.filter((w) => w.id !== assetId);
    });
    const updatedCustomThemes = preferences.customThemes.map((ct) =>
      ct.wallpaperAssetId === assetId ? { ...ct, wallpaperAssetId: undefined } : ct
    );
    const patch: Partial<typeof preferences> = { customThemes: updatedCustomThemes };
    if (preferences.wallpaperAssetId === assetId) {
      patch.wallpaperAssetId = undefined;
      patch.wallpaperId = activeTheme.recommendedWallpaper || '';
    }
    if (customWallpaperAssetId === assetId) {
      setCustomWallpaperAssetId(undefined);
    }
    updatePreferences(patch);
    pushToast(isHe ? 'הרקע הוסר' : 'Wallpaper deleted', 'info');
  };

  const handleResetAppearance = () => {
    updatePreferences({
      themeId: 'obsidian-glass',
      glassIntensity: 'clear',
      surfaceOpacity: 60,
      cornerStyle: 'squircle',
      tileStyle: 'glass',
      accentOverride: '',
      wallpaperId: './wallpapers/Blue and Purple Dark.png',
      wallpaperAssetId: undefined,
      wallpaperResolution: '1080p',
      wallpaperBlur: 0,
      wallpaperDim: 0,
      buttonBlur: 18,
      buttonDim: 26,
      liquidGlassEnabled: true,
      tintGlassWithTheme: true,
      showWallpaperInReader: true,
      paperFilter: 'original',
      uiFont: 'default',
      calculatorColor: DEFAULT_CALCULATOR_COLOR,
      splashEnabled: true,
      splashDurationMs: 1000,
      splashStyle: DEFAULT_SPLASH_STYLE,
      fontScale: 'default',
      floatingChrome: true,
    });
    pushToast(copy.resetAppearance, 'info');
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      const { blob, filename, counts } = await exportLibraryZipBackup(preferences);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(`${filename} (${counts.books})`, 'success');
    } catch {
      pushToast(copy.importError, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectBackupZip = async (file: File) => {
    try {
      const preview = await parseAndValidateBackupZip(file);
      setRestorePreview(preview);
      setRestoreMode('merge');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : copy.importError, 'error');
    }
  };

  const executeRestore = async () => {
    if (!restorePreview) return;
    setIsRestoring(true);
    try {
      const res = await applyBackupRestore(restorePreview, restoreMode);
      if (restoreMode === 'replace' && restorePreview.metadata.preferences) {
        updatePreferences(restorePreview.metadata.preferences);
      }
      await refreshLibrary();
      setRestorePreview(null);
      setConfirmReplaceOpen(false);
      pushToast(`${res.importedBooks} / ${res.importedAnnotations}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : copy.importError, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Bold Rockstar Settings Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
          <div>
            <p className="rs-section-kicker text-[var(--text-muted)]">
              {preferences.language === 'he' ? 'מערכת · התאמה אישית' : 'SYSTEM · CUSTOMIZATION'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.02] mt-1">
              {copy.settings}
            </h1>
          </div>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="lg-optical-pill rounded-full inline-flex items-center gap-2 px-4 h-10 text-[13px] font-semibold cursor-pointer text-[var(--text-primary)] hover:bg-white/20"
          >
            <Keyboard className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>{copy.shortcutsTitle}</span>
          </button>
        </div>

        {/* Animated Liquid Glass Capsule Tab Bar */}
        <div className={`glass-segmented lg-bar-tint !rounded-[26px] sm:!rounded-full grid ${preferences.simpleMode ? 'grid-cols-2' : 'grid-cols-2 sm:inline-flex'} sm:inline-flex gap-1.5 sm:gap-0.5 w-full sm:w-auto max-w-full !p-2 sm:!p-1`}>
          {(
            [
              { id: 'appearance', label: copy.appearanceTab, Icon: Palette },
              ...(!preferences.simpleMode
                ? [{ id: 'buttons' as const, label: copy.buttonsTab, Icon: SlidersHorizontal }]
                : []),
              { id: 'storage', label: copy.storageTab, Icon: HardDrive },
              { id: 'backup', label: copy.backupTab, Icon: Archive },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-full px-3 sm:px-5 h-9.5 text-[12.5px] sm:text-[13px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'lg-active-pill-host text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settingsTabActivePill"
                    transition={LIQUID_SPRING}
                    className="lg-active-pill-bg absolute inset-0 rounded-full bg-white shadow-[0_4px_16px_rgba(0,0,0,0.2)]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* ── Appearance Tab (Authentic iOS 26 / One UI 9 Grouped Inset Lists) ── */}
        {tab === 'appearance' && (
          <div className="space-y-7">
            {/* Group 1: Display & Material */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.glassStudioTitle}
                </h2>
                <button
                  type="button"
                  onClick={handleResetAppearance}
                  className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold cursor-pointer hover:opacity-90"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{copy.resetAppearance}</span>
                </button>
              </div>

              <div className="lg-grouped-list">
                {/* Simple Mode Master Toggle */}
                <div className="lg-grouped-row">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-semibold block">
                      {isHe ? 'מצב פשוט (Simple Mode)' : 'Simple Mode'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'מכבה אפקטי זכוכית, רקעים כבדים ומסך פתיחה לחוויה נקייה ופשוטה'
                        : 'Turns off glass effects, heavy backdrops, splash screen, and extra clutter'}
                    </span>
                    {(() => {
                      const prof = detectDeviceProfile();
                      const rec = getRecommendedDefaults(prof);
                      if (prof.memoryGb === null && prof.cpuCores === null) return null;
                      const specText =
                        prof.memoryGb !== null
                          ? formatDeviceMemoryLabel(prof.memoryGb, isHe)
                          : `${prof.cpuCores} ${isHe ? 'ליבות' : 'cores'}`;
                      return (
                        <span
                          className="text-[11px] block mt-1 font-medium"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {isHe
                            ? `זיהוי מכשיר · ${specText} — מומלץ: ${rec.simpleMode ? 'מצב פשוט לחיסכון במשאבים' : 'מצב מלא עם זכוכית'}`
                            : `Device detected · ${specText} — recommended: ${rec.simpleMode ? 'Simple Mode for smoothness' : 'Full Liquid Glass mode'}`}
                        </span>
                      );
                    })()}
                  </div>
                  <NativeSwitch
                    checked={preferences.simpleMode}
                    label={isHe ? 'מצב פשוט' : 'Simple Mode'}
                    onToggle={() => updatePreferences({ simpleMode: !preferences.simpleMode })}
                  />
                </div>

                {/* PWA App Install Row (Prominent & always actionable) */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'התקנה כאפליקציה (Offline PWA)' : 'Install as App (Offline PWA)'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'התקן את Atlas למכשיר לעבודה מהירה גם ללא חיבור לאינטרנט'
                        : 'Install Atlas on your device for fast offline access'}
                    </span>
                  </div>
                  <PWAInstallButton primary />
                </div>

                {/* In-Place PWA / WebAPK Update Row */}
                <PWAUpdateRow />

                {/* Language */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.languageLabel}</span>
                  <select
                    value={preferences.language}
                    onChange={(e) =>
                      updatePreferences({ language: e.target.value as 'he' | 'en' })
                    }
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[34px] min-w-[152px] cursor-pointer"
                  >
                    <option value="he">{copy.hebrew}</option>
                    <option value="en">{copy.english}</option>
                  </select>
                </div>

                {/* Liquid Glass UI Master Toggle */}
                {!preferences.simpleMode && (
                  <div className="lg-grouped-row">
                    <div className="min-w-0">
                      <span className="text-[14.5px] font-medium block">
                        {isHe ? 'זכוכית נוזלית (Liquid Glass)' : 'Liquid Glass UI'}
                      </span>
                      <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                        {isHe
                          ? 'כיבוי מחליף את כל כפתורי הזכוכית בכפתורים מלאים בצבעי הערכה'
                          : 'Turn off to switch all glass controls to solid theme-colored surfaces'}
                      </span>
                    </div>
                    <NativeSwitch
                      checked={preferences.liquidGlassEnabled}
                      label={isHe ? 'זכוכית נוזלית' : 'Liquid Glass UI'}
                      onToggle={() =>
                        updatePreferences({ liquidGlassEnabled: !preferences.liquidGlassEnabled })
                      }
                    />
                  </div>
                )}

                {/* Tint Glass with Theme Color Toggle */}
                {!preferences.simpleMode && preferences.liquidGlassEnabled && (
                  <div className="lg-grouped-row">
                    <div className="min-w-0">
                      <span className="text-[14.5px] font-medium block">
                        {isHe ? 'גוון זכוכית לפי צבע הערכה' : 'Tint glass with theme color'}
                      </span>
                      <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                        {isHe
                          ? 'מוסיף נגיעת צבע עדינה לזכוכית בהתאם לערכת הנושא הפעילה'
                          : 'Subtly tints glass buttons and bars using your active theme accent'}
                      </span>
                    </div>
                    <NativeSwitch
                      checked={preferences.tintGlassWithTheme}
                      label={isHe ? 'גוון זכוכית לפי צבע הערכה' : 'Tint glass with theme color'}
                      onToggle={() =>
                        updatePreferences({ tintGlassWithTheme: !preferences.tintGlassWithTheme })
                      }
                    />
                  </div>
                )}

                {/* Show Wallpaper in PDF Reader Toggle */}
                <div className="lg-grouped-row">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'הצגת רקע בקורא PDF' : 'Show wallpaper in PDF reader'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'מציג את רקע האתר מאחורי דפי הספר בקורא'
                        : 'Display your website wallpaper behind pages inside the reader'}
                    </span>
                  </div>
                  <NativeSwitch
                    checked={preferences.showWallpaperInReader}
                    label={isHe ? 'הצגת רקע בקורא PDF' : 'Show wallpaper in PDF reader'}
                    onToggle={() =>
                      updatePreferences({
                        showWallpaperInReader: !preferences.showWallpaperInReader,
                      })
                    }
                  />
                </div>

                {/* Reader Paper Mode (8 Page Themes) */}
                <div className="p-3.5 sm:p-4 border-t border-[var(--separator)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-medium">{copy.paperFilter}</span>
                    <span className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      {isHe
                        ? getPaperTheme(preferences.paperFilter).labelHe
                        : getPaperTheme(preferences.paperFilter).labelEn}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {READER_PAPER_THEMES.map((mode) => {
                      const active = preferences.paperFilter === mode.id;
                      const label = isHe ? mode.labelHe : mode.labelEn;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => updatePreferences({ paperFilter: mode.id })}
                          aria-pressed={active}
                          className={`flex items-center gap-2.5 rounded-[14px] border px-3 py-2 text-start cursor-pointer transition-all min-h-[44px] ${
                            active
                              ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-[var(--accent-soft)]'
                              : 'border-[var(--separator)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-hover)]'
                          }`}
                        >
                          <span
                            className="w-7 h-5 rounded-md border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: mode.swatchHex,
                              borderColor: 'rgba(128,128,128,0.35)',
                            }}
                          >
                            <span
                              className="block w-3.5 h-[2px] rounded-full"
                              style={{ backgroundColor: mode.swatchFg }}
                            />
                          </span>
                          <span className="text-xs font-semibold truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Advanced Material Controls (hidden in Simple Mode) */}
                {!preferences.simpleMode && (
                  <>
                    {/* Interface Scale */}
                    <div className="lg-grouped-row flex-wrap">
                      <span className="text-[14.5px] font-medium">{copy.fontScaleLabel}</span>
                      <div className="glass-segmented rounded-full inline-flex flex-wrap gap-0.5 text-xs">
                        {(
                          [
                            { id: 'compact', label: copy.fontCompact },
                            { id: 'default', label: copy.fontDefault },
                            { id: 'comfortable', label: copy.fontComfortable },
                          ] as Array<{ id: FontScale; label: string }>
                        ).map((opt) => {
                          const active = preferences.fontScale === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updatePreferences({ fontScale: opt.id })}
                              aria-pressed={active}
                              className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                                active ? 'lg-seg-active font-semibold' : ''
                              }`}
                              style={!active ? { color: 'var(--text-secondary)' } : undefined}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Corner Geometry */}
                    <div className="lg-grouped-row flex-wrap">
                      <span className="text-[14.5px] font-medium">{copy.cornerStyleLabel}</span>
                      <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                        {(
                          [
                            { id: 'sharp', label: copy.cornerSharp },
                            { id: 'rounded', label: copy.cornerRounded },
                            { id: 'squircle', label: copy.cornerSquircle },
                          ] as Array<{ id: CornerStyle; label: string }>
                        ).map((opt) => {
                          const active = preferences.cornerStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updatePreferences({ cornerStyle: opt.id })}
                              aria-pressed={active}
                              className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                                active ? 'lg-seg-active font-semibold' : ''
                              }`}
                              style={!active ? { color: 'var(--text-secondary)' } : undefined}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Control Style */}
                    <div className="lg-grouped-row flex-wrap">
                      <span className="text-[14.5px] font-medium">{copy.tileStyleLabel}</span>
                      <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                        {(
                          [
                            { id: 'glass', label: preferences.language === 'he' ? 'מלא' : 'Fill' },
                            { id: 'soft', label: preferences.language === 'he' ? 'משטח' : 'Card' },
                            { id: 'outlined', label: preferences.language === 'he' ? 'קו' : 'Line' },
                          ] as Array<{ id: TileStyle; label: string }>
                        ).map((opt) => {
                          const active = preferences.tileStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updatePreferences({ tileStyle: opt.id })}
                              aria-pressed={active}
                              className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                                active ? 'lg-seg-active font-semibold' : ''
                              }`}
                              style={!active ? { color: 'var(--text-secondary)' } : undefined}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Glass Blur Intensity */}
                    <div className="lg-grouped-row flex-wrap">
                      <span className="text-[14.5px] font-medium">{copy.glassIntensityLabel}</span>
                      <div className="glass-segmented rounded-[18px] sm:rounded-full inline-flex flex-wrap gap-0.5 text-xs">
                        {(
                          [
                            { id: 'clear', label: copy.glassClear },
                            { id: 'subtle', label: copy.glassSubtle },
                            { id: 'balanced', label: copy.glassBalanced },
                            { id: 'frosted', label: copy.glassFrosted },
                          ] as Array<{ id: GlassIntensity; label: string }>
                        ).map((opt) => {
                          const active = preferences.glassIntensity === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updatePreferences({
                                  glassIntensity: opt.id,
                                  buttonBlur: GLASS_BLUR_PX[opt.id],
                                })
                              }
                              aria-pressed={active}
                              className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                                active ? 'lg-seg-active font-semibold' : ''
                              }`}
                              style={!active ? { color: 'var(--text-secondary)' } : undefined}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Surface Opacity — Signature Apple Liquid Glass Slider */}
                    <div className="p-3.5 sm:p-4 border-t border-[var(--separator)]">
                      <LiquidSlider
                        label={copy.surfaceOpacityLabel}
                        valueLabel={`${preferences.surfaceOpacity}%`}
                        value={preferences.surfaceOpacity}
                        min={45}
                        max={96}
                        onChange={(v) => updatePreferences({ surfaceOpacity: v })}
                      />
                    </div>

                    {/* Floating Chrome Switch */}
                    <div className="lg-grouped-row">
                      <span className="text-[14.5px] font-medium">{copy.floatingChromeLabel}</span>
                      <NativeSwitch
                        checked={preferences.floatingChrome}
                        label={copy.floatingChromeLabel}
                        onToggle={() =>
                          updatePreferences({ floatingChrome: !preferences.floatingChrome })
                        }
                      />
                    </div>
                  </>
                )}

                {/* Reduce Motion Switch */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.reduceMotion}</span>
                  <NativeSwitch
                    checked={preferences.reduceMotion}
                    label={copy.reduceMotion}
                    onToggle={() =>
                      updatePreferences({ reduceMotion: !preferences.reduceMotion })
                    }
                  />
                </div>

                {/* Accent Color Swatches */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14.5px] font-medium">{copy.accentOverrideLabel}</span>
                    {preferences.accentOverride && (
                      <button
                        type="button"
                        onClick={() => updatePreferences({ accentOverride: '' })}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {copy.accentResetDefault}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CURATED_ACCENTS.map((swatch) => {
                      const active = (preferences.accentOverride || '') === swatch.hex;
                      const bg = swatch.hex || activeTheme.tokens.accentPrimary;
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          onClick={() => updatePreferences({ accentOverride: swatch.hex })}
                          title={preferences.language === 'he' ? swatch.labelHe : swatch.labelEn}
                          aria-label={preferences.language === 'he' ? swatch.labelHe : swatch.labelEn}
                          aria-pressed={active}
                          className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
                          style={{
                            backgroundColor: bg,
                            boxShadow: active
                              ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--text-primary)'
                              : undefined,
                          }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                    <ColorPicker
                      value={preferences.accentOverride || activeTheme.tokens.accentPrimary}
                      onChange={(hex) => updatePreferences({ accentOverride: hex })}
                      variant="icon"
                      size="md"
                      label={copy.accentOverrideLabel}
                      title={copy.accentOverrideLabel}
                      presets={CURATED_ACCENTS.filter((s) => Boolean(s.hex)).map((s) => ({
                        hex: s.hex,
                        label: isHe ? s.labelHe : s.labelEn,
                      }))}
                      allowClear={Boolean(preferences.accentOverride)}
                      onClear={() => updatePreferences({ accentOverride: '' })}
                      clearLabel={isHe ? 'ברירת מחדל' : 'Default'}
                    />
                  </div>
                </div>

                {/* Language-Aware UI Font Picker (affects buttons & app text, not PDF content) */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="min-w-0 flex-1">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'גופן ממשק וכפתורים' : 'Interface & Button Font'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'מותאם לשפה הפעילה (אינו משנה את הטקסט בתוך קובצי PDF)'
                        : 'Matched to active language (does not alter text inside PDF files)'}
                    </span>
                    <span
                      className="text-xs mt-1 block truncate"
                      style={{
                        color: 'var(--text-secondary)',
                        fontFamily: UI_FONTS.find((f) => f.id === preferences.uiFont)?.sans,
                      }}
                    >
                      {isHe
                        ? 'דוגמה: אטלס — ספריית לימוד מהירה ונקייה · 12345'
                        : 'Preview: Atlas — calm, readable study library · 12345'}
                    </span>
                  </div>
                  <select
                    value={preferences.uiFont}
                    onChange={(e) => updatePreferences({ uiFont: e.target.value as UiFontId })}
                    aria-label={isHe ? 'גופן ממשק וכפתורים' : 'Interface & Button Font'}
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[38px] min-w-[205px] cursor-pointer"
                  >
                    {(() => {
                      const grouped = getFontsForLanguage(preferences.language);
                      return (
                        <>
                          <optgroup
                            label={isHe ? 'מומלצים לעברית ודו-לשוניים' : 'Recommended for English'}
                          >
                            {grouped.recommended.map((f) => (
                              <option key={f.id} value={f.id}>
                                {isHe ? f.labelHe : f.labelEn}
                              </option>
                            ))}
                          </optgroup>
                          {grouped.other.length > 0 && (
                            <optgroup label={isHe ? 'גופנים לועזיים נוספים' : 'Hebrew & Other Fonts'}>
                              {grouped.other.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {isHe ? f.labelHe : f.labelEn}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      );
                    })()}
                  </select>
                </div>

                {/* Calculator Casing Color */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14.5px] font-medium">
                      {isHe ? 'צבע מחשבון מדעי' : 'Calculator Color'}
                    </span>
                    {preferences.calculatorColor !== DEFAULT_CALCULATOR_COLOR && (
                      <button
                        type="button"
                        onClick={() => updatePreferences({ calculatorColor: DEFAULT_CALCULATOR_COLOR })}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {isHe ? 'איפוס' : 'Reset'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CALCULATOR_COLOR_PRESETS.map((preset) => {
                      const active =
                        preferences.calculatorColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updatePreferences({ calculatorColor: preset.hex })}
                          title={isHe ? preset.labelHe : preset.labelEn}
                          aria-label={isHe ? preset.labelHe : preset.labelEn}
                          aria-pressed={active}
                          className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105 border border-white/25"
                          style={{
                            backgroundColor: preset.hex,
                            boxShadow: active
                              ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--text-primary)'
                              : undefined,
                          }}
                        >
                          {active && (
                            <Check
                              className={`w-3.5 h-3.5 drop-shadow ${
                                preset.id === 'silver' || preset.id === 'cream'
                                  ? 'text-slate-900'
                                  : 'text-white'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                    <ColorPicker
                      value={preferences.calculatorColor}
                      onChange={(hex) => updatePreferences({ calculatorColor: hex })}
                      variant="icon"
                      size="md"
                      label={isHe ? 'צבע המחשבון המדעי' : 'Calculator casing color'}
                      title={isHe ? 'בחירת צבע חופשי' : 'Custom color wheel'}
                      presets={CALCULATOR_COLOR_PRESETS.map((preset) => ({
                        hex: preset.hex,
                        label: isHe ? preset.labelHe : preset.labelEn,
                      }))}
                    />
                  </div>
                </div>

                {/* Splash Screen & Advanced Material Controls (hidden in Simple Mode) */}
                {!preferences.simpleMode && (
                  <>
                    <div className="lg-grouped-row">
                      <div className="min-w-0">
                        <span className="text-[14.5px] font-medium block">
                          {isHe ? 'מסך פתיחה (Atlas Splash)' : 'Opening Splash Screen'}
                        </span>
                        <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                          {isHe
                            ? 'הצגת מסך הפתיחה בעליית האפליקציה'
                            : 'Show the Atlas opening screen before revealing the homepage'}
                        </span>
                      </div>
                      <NativeSwitch
                        checked={preferences.splashEnabled}
                        label={isHe ? 'מסך פתיחה' : 'Opening Splash Screen'}
                        onToggle={() =>
                          updatePreferences({ splashEnabled: !preferences.splashEnabled })
                        }
                      />
                    </div>

                    {preferences.splashEnabled && (
                      <div className="p-3.5 sm:p-4 border-t border-[var(--separator)] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-[13.5px] font-semibold block">
                              {isHe ? 'סגנון אנימציית פתיחה' : 'Splash Animation Style'}
                            </span>
                            <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                              {isHe
                                ? 'בחר אנימציית כניסה שונה בהשראת מסכי פתיחה מותאמים אישית'
                                : 'Choose an animated app intro inspired by customizable splash themes'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={triggerSplashPreview}
                            className="glass-tile-primary h-8.5 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>{isHe ? 'תצוגה מקדימה' : 'Preview'}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {SPLASH_STYLES.map((st) => {
                            const active = preferences.splashStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => updatePreferences({ splashStyle: st.id })}
                                aria-pressed={active}
                                className={`flex items-center gap-3 rounded-2xl p-2.5 border text-start cursor-pointer transition-all ${
                                  active
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                    : 'border-[var(--border-hairline)] hover:bg-[var(--fill-hover)]'
                                }`}
                              >
                                <div
                                  className="relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 overflow-hidden"
                                  style={{
                                    background: `linear-gradient(135deg, ${st.accentFrom}, ${st.accentTo})`,
                                  }}
                                >
                                  {st.previewBadge === 'rays' && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-0 opacity-75"
                                      style={{
                                        background:
                                          'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.6) 0deg 10deg, transparent 10deg 30deg)',
                                      }}
                                    />
                                  )}
                                  {st.previewBadge === 'spot' && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-0"
                                      style={{
                                        background:
                                          'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.72), transparent 72%)',
                                      }}
                                    />
                                  )}
                                  {st.previewBadge === 'flare' && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-white/90 shadow-[0_0_8px_#fff]"
                                    />
                                  )}
                                  <img
                                    src="./icons/app-icon.svg"
                                    alt=""
                                    draggable={false}
                                    className="relative z-10 w-6.5 h-6.5 rounded-[6px] shadow-sm"
                                  />
                                  {st.previewBadge === 'shine' && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-y-0 left-1/3 w-2.5 z-20 -skew-x-12 bg-white/55 blur-[1px]"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold truncate text-[var(--text-primary)]">
                                    {isHe ? st.labelHe : st.labelEn}
                                  </div>
                                  <div className="text-[11px] leading-snug line-clamp-2 text-[var(--text-muted)]">
                                    {isHe ? st.descHe : st.descEn}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <LiquidSlider
                          label={isHe ? 'משך מסך הפתיחה' : 'Splash Duration'}
                          valueLabel={`${(preferences.splashDurationMs / 1000).toFixed(1)}s`}
                          value={preferences.splashDurationMs}
                          min={500}
                          max={4000}
                          step={100}
                          onChange={(v) => updatePreferences({ splashDurationMs: v })}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* Group 2: Themes */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                <h2
                  className="text-[12.5px] font-semibold tracking-wide px-2.5 py-0.5 rounded-full glass-surface inline-flex items-center"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {copy.themesTitle}
                </h2>
                <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                  {(
                    [
                      { id: 'all', label: copy.themeFilterAll },
                      { id: 'glass', label: copy.themeFilterGlass },
                      { id: 'light', label: copy.themeFilterLight },
                      { id: 'dark', label: copy.themeFilterDark },
                    ] as const
                  ).map((cat) => {
                    const active = themeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setThemeCategory(cat.id)}
                        className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all ${
                          active ? 'lg-seg-active font-semibold' : ''
                        }`}
                        style={!active ? { color: 'var(--text-secondary)' } : undefined}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg-grouped-list p-3.5 sm:p-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {filteredThemes.map((t) => {
                    const selected = activeTheme.id === t.id;
                    return (
                      <div
                        key={t.id}
                        className="relative group rounded-[16px] border p-2.5 flex flex-col gap-2 transition-colors overflow-hidden"
                        style={{
                          backgroundColor: t.tokens.bgCanvas,
                          borderColor: selected
                            ? t.tokens.accentPrimary
                            : 'rgba(128,128,128,0.20)',
                          boxShadow: selected ? `0 0 0 1px ${t.tokens.accentPrimary}` : undefined,
                          color: t.tokens.textPrimary,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updatePreferences({
                              themeId: t.id,
                              wallpaperId: t.recommendedWallpaper ?? preferences.wallpaperId,
                              wallpaperAssetId: t.recommendedWallpaper ? undefined : preferences.wallpaperAssetId,
                            })
                          }
                          className="text-start cursor-pointer space-y-2"
                        >
                          <div
                            className="relative h-12 rounded-[10px] border p-2 flex items-center justify-between overflow-hidden"
                            style={{
                              backgroundColor: t.tokens.bgSurface,
                              borderColor: 'rgba(128,128,128,0.18)',
                            }}
                          >
                            {t.recommendedWallpaper && !preferences.simpleMode && (
                              <img
                                src={encodeURI(
                                  getWallpaperThumbPath(
                                    t.recommendedWallpaper.replace(/^\.\/wallpapers\//, '')
                                  )
                                )}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                              />
                            )}
                            <div className="relative z-10 space-y-1">
                              <span
                                className="block w-9 h-1.5 rounded-full shadow-sm"
                                style={{ backgroundColor: t.tokens.textPrimary, opacity: 0.9 }}
                              />
                              <span
                                className="block w-5 h-1 rounded-full shadow-sm"
                                style={{ backgroundColor: t.tokens.textSecondary, opacity: 0.7 }}
                              />
                            </div>
                            <span
                              className="relative z-10 w-4 h-4 rounded-full shrink-0 border border-white/60 shadow-sm"
                              style={{ backgroundColor: t.tokens.accentPrimary }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1.5 px-0.5">
                            <span className="text-xs font-medium truncate">
                              {preferences.language === 'he' ? t.nameHe : t.nameEn}
                            </span>
                            {selected && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: t.tokens.accentPrimary }}
                              />
                            )}
                          </div>
                        </button>

                        {t.isCustom && (
                          <button
                            type="button"
                            onClick={async () => {
                              const remaining = preferences.customThemes.filter(
                                (ct) => ct.id !== t.id
                              );
                              if (
                                t.wallpaperAssetId &&
                                !remaining.some((ct) => ct.wallpaperAssetId === t.wallpaperAssetId) &&
                                preferences.wallpaperAssetId !== t.wallpaperAssetId
                              ) {
                                await libraryDb.assets
                                  .delete(t.wallpaperAssetId)
                                  .catch(() => undefined);
                              }
                              updatePreferences({
                                customThemes: remaining,
                                themeId: activeTheme.id === t.id ? 'obsidian-glass' : activeTheme.id,
                              });
                              pushToast(
                                isHe ? 'ערכת הנושא נמחקה' : 'Custom theme deleted',
                                'info'
                              );
                            }}
                            aria-label={copy.deleteTheme}
                            title={copy.deleteTheme}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{copy.deleteTheme}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {themeCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        customStudioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        setTimeout(() => customNameInputRef.current?.focus(), 350);
                      }}
                      className="rounded-[16px] border border-dashed border-[var(--lg-rim)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer min-h-[96px]"
                    >
                      <span className="w-8 h-8 rounded-full bg-[var(--fill-tertiary)] flex items-center justify-center text-[var(--accent-primary)]">
                        <Plus className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {preferences.language === 'he' ? 'ערכת נושא חדשה' : 'Custom Theme'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Group 3: Wallpaper (Fast 640px Thumbnails) */}
            {!preferences.simpleMode && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.wallpaperGalleryTitle}
                </h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80" style={{ color: 'var(--accent-primary)' }}>
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.uploadWallpaper}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleWallpaperUpload(f, true);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="lg-grouped-list">
                <div className="p-3.5 sm:p-4">
                  <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updatePreferences({ wallpaperId: '', wallpaperAssetId: undefined });
                        setCustomWallpaper('');
                        setCustomWallpaperAssetId(undefined);
                      }}
                      className={`glass-tile aspect-[16/10] rounded-[12px] flex flex-col items-center justify-center text-[11px] font-medium p-1.5 cursor-pointer ${
                        !preferences.wallpaperId && !preferences.wallpaperAssetId
                          ? 'glass-tile-active'
                          : ''
                      }`}
                    >
                      <span>{copy.noWallpaper}</span>
                    </button>

                    {userWallpapers.map((uw) => {
                      const selected = preferences.wallpaperAssetId === uw.id;
                      return (
                        <div
                          key={uw.id}
                          className="group relative aspect-[16/10] rounded-[12px] overflow-hidden border"
                          style={{
                            borderColor: selected
                              ? 'var(--accent-primary)'
                              : 'rgba(128,128,128,0.22)',
                            boxShadow: selected ? '0 0 0 1.5px var(--accent-primary)' : undefined,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              updatePreferences({
                                wallpaperAssetId: uw.id,
                                wallpaperId: '',
                              });
                              setCustomWallpaperAssetId(uw.id);
                              setCustomWallpaper('');
                            }}
                            title={uw.name}
                            className="w-full h-full cursor-pointer block"
                          >
                            <img
                              src={uw.previewUrl}
                              alt={uw.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteUserWallpaper(uw.id);
                            }}
                            aria-label={isHe ? `מחק רקע ${uw.name}` : `Delete wallpaper ${uw.name}`}
                            title={isHe ? 'מחק רקע' : 'Delete wallpaper'}
                            className="absolute top-1 end-1 w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer shadow-md transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}

                    {BUNDLED_WALLPAPERS.map((wp) => {
                      const wpPath = getWallpaperFullPath(wp);
                      const thumbPath = getWallpaperThumbPath(wp);
                      const selected =
                        preferences.wallpaperId === wpPath && !preferences.wallpaperAssetId;
                      return (
                        <button
                          key={wp}
                          type="button"
                          onClick={() => {
                            updatePreferences({ wallpaperId: wpPath, wallpaperAssetId: undefined });
                            setCustomWallpaperAssetId(undefined);
                            setCustomWallpaper(wpPath);
                          }}
                          title={wp.replace(/\.(png|jpg|jpeg|webp)$/i, '')}
                          className="group relative aspect-[16/10] rounded-[12px] overflow-hidden cursor-pointer border"
                          style={{
                            borderColor: selected
                              ? 'var(--accent-primary)'
                              : 'rgba(128,128,128,0.18)',
                            boxShadow: selected ? '0 0 0 1.5px var(--accent-primary)' : undefined,
                          }}
                        >
                          <img
                            src={encodeURI(thumbPath)}
                            alt={wp.replace(/\.(png|jpg|jpeg|webp)$/i, '')}
                            width={640}
                            height={400}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Separate Button Blur & Button Dim Sliders */}
                <div className="p-3.5 sm:p-4 border-t border-[var(--separator)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LiquidSlider
                    label={isHe ? 'טשטוש כפתורים ולוחות' : 'Button & Panel Blur'}
                    valueLabel={`${preferences.buttonBlur}px`}
                    value={preferences.buttonBlur}
                    min={0}
                    max={40}
                    onChange={(v) => updatePreferences({ buttonBlur: v })}
                  />
                  <LiquidSlider
                    label={isHe ? 'החשכת כפתורים ולוחות' : 'Button & Panel Dim'}
                    valueLabel={`${preferences.buttonDim}%`}
                    value={preferences.buttonDim}
                    min={0}
                    max={85}
                    onChange={(v) => updatePreferences({ buttonDim: v })}
                  />
                </div>

                {/* Multi-Resolution Wallpaper Selector (disabled offline) */}
                <div
                  className={`lg-grouped-row flex-wrap transition-opacity ${
                    !isOnline ? 'opacity-55' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'רזולוציית טפט' : 'Wallpaper Resolution'}
                    </span>
                    <span
                      className="text-xs block"
                      style={{ color: isOnline ? 'var(--text-muted)' : '#f59e0b' }}
                    >
                      {isOnline
                        ? isHe
                          ? 'החלפת רזולוציה מוחקת אוטומטית גרסאות ישנות מהמטמון לחיסכון במקום ובזיכרון'
                          : 'Switching clears previously cached resolutions to keep memory and storage lean'
                        : isHe
                          ? 'יש להתחבר לאינטרנט תחילה כדי לשנות רזולוציית רקע'
                          : 'Connect to the internet first to change wallpaper resolution'}
                    </span>
                  </div>
                  <div
                    className={`glass-segmented rounded-full inline-flex gap-0.5 text-xs ${
                      !isOnline ? 'pointer-events-none grayscale' : ''
                    }`}
                  >
                    {WALLPAPER_RESOLUTIONS.map((res) => {
                      const active = preferences.wallpaperResolution === res.id;
                      return (
                        <button
                          key={res.id}
                          type="button"
                          disabled={!isOnline}
                          aria-pressed={active}
                          onClick={async () => {
                            if (!isOnline) return;
                            updatePreferences({ wallpaperResolution: res.id as WallpaperResolution });
                            await purgeOtherWallpaperResolutions(res.id as WallpaperResolution);
                            pushToast(
                              isHe
                                ? `רזולוציית הרקע שונתה ל-${res.label}`
                                : `Wallpaper resolution set to ${res.label}`,
                              'success'
                            );
                          }}
                          className={`rounded-full px-3 h-7 font-semibold transition-all whitespace-nowrap ${
                            isOnline ? 'cursor-pointer' : 'cursor-not-allowed'
                          } ${active ? 'lg-seg-active' : ''}`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {res.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
            )}

            {/* Group 4: Custom Theme Studio */}
            {!preferences.simpleMode && (
            <section ref={customStudioRef} className="space-y-2 scroll-mt-24">
              <h2
                className="text-[12.5px] font-medium tracking-wide px-2"
                style={{ color: 'var(--text-muted)' }}
              >
                {copy.customThemeStudio}
              </h2>
              <form onSubmit={handleSaveCustomTheme} className="lg-grouped-list">
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.themeName}</span>
                  <input
                    ref={customNameInputRef}
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={copy.themeName}
                    maxLength={40}
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[36px] w-full sm:w-60"
                  />
                </div>

                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.darkModePalette}</span>
                  <NativeSwitch
                    checked={customIsDark}
                    label={copy.darkModePalette}
                    onToggle={() => setCustomIsDark((v) => !v)}
                  />
                </div>

                <div className="lg-grouped-row flex-wrap">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                    {[
                      { label: copy.bgColor, value: customBg, setter: setCustomBg },
                      { label: copy.surfaceColor, value: customSurface, setter: setCustomSurface },
                      { label: copy.textColor, value: customText, setter: setCustomText },
                      { label: copy.accentColor, value: customAccent, setter: setCustomAccent },
                    ].map((field) => (
                      <div
                        key={field.label}
                        className="flex items-center justify-between gap-2 text-xs font-medium rounded-xl px-2.5 py-2 bg-[var(--fill-quaternary)] border border-[var(--separator)]"
                      >
                        <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                          {field.label}
                        </span>
                        <ColorPicker
                          value={field.value}
                          onChange={field.setter}
                          variant="swatch"
                          size="md"
                          label={field.label}
                          title={field.label}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg-grouped-row justify-end">
                  <button
                    type="submit"
                    className="glass-tile-primary rounded-full px-5 h-9 text-[13.5px] font-semibold cursor-pointer"
                  >
                    {copy.saveTheme}
                  </button>
                </div>
              </form>
            </section>
            )}
          </div>
        )}

        {/* Button Editor Studio Tab */}
        {tab === 'buttons' && <ButtonEditorSection />}

        {/* Storage Management Tab */}
        {tab === 'storage' && (
          <div className="space-y-6">
            <section className="space-y-2">
              <div className="flex items-center justify-between px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.storageTitle}
                </h2>
                {trashedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrashOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 cursor-pointer hover:opacity-80"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{copy.emptyTrashBtn}</span>
                  </button>
                )}
              </div>

              <div className="lg-grouped-list p-4 sm:p-5 space-y-4">
                <div
                  className="rounded-[12px] p-3 flex items-start gap-2.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--fill-quaternary)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{copy.storageNotice}</span>
                </div>

                {usagePct >= 75 && (
                  <div className="rounded-[12px] border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
                    {copy.storageWarningHigh}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span>
                      {copy.storageUsed}: {formatBytes(storageEstimate?.usage ?? totalBookBytes)}
                    </span>
                    {storageEstimate && storageEstimate.quota > 0 && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        {copy.storageQuota}: {formatBytes(storageEstimate.quota)} ({usagePct}%)
                      </span>
                    )}
                  </div>
                  <div className="lg-slider-track h-2.5">
                    <div
                      className="lg-slider-fill"
                      style={{
                        width: `${Math.max(3, usagePct)}%`,
                        background: usagePct >= 75 ? '#EF4444' : undefined,
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2
                className="text-[12.5px] font-medium tracking-wide px-2"
                style={{ color: 'var(--text-muted)' }}
              >
                {copy.storagePerDoc}
              </h2>
              <div className="lg-grouped-list">
                {sortedBySize.length === 0 ? (
                  <p className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    {copy.emptyLibraryTitle}
                  </p>
                ) : (
                  sortedBySize.map((b) => (
                    <div key={b.id ?? b.contentHash} className="lg-grouped-row text-sm">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.displayName || b.title}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {b.contentType.toUpperCase()}
                          {b.deletedAt !== null ? ` · ${copy.trash}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className="text-xs font-mono-num"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {formatBytes(b.byteSize)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            typeof b.id === 'number' && void deleteBookForever(b.id)
                          }
                          aria-label={copy.deleteForever}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-red-500 cursor-pointer hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* ZIP Backup & Restore Tab */}
        {tab === 'backup' && (
          <section className="space-y-2">
            <h2
              className="text-[12.5px] font-medium tracking-wide px-2"
              style={{ color: 'var(--text-muted)' }}
            >
              {copy.backupTitle}
            </h2>
            <div className="lg-grouped-list p-5 space-y-5">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {copy.backupDesc}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportZip()}
                  className="glass-tile-primary rounded-full inline-flex items-center gap-2 px-5 h-10 text-sm font-semibold cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                  <span>{copy.exportBackupBtn}</span>
                </button>

                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleSelectBackupZip(file);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="glass-tile rounded-full inline-flex items-center gap-2 px-5 h-10 text-sm font-medium cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{copy.restoreBackupBtn}</span>
                </button>
              </div>

              {restorePreview && (
                <div
                  className="rounded-[14px] p-4 space-y-4"
                  style={{ backgroundColor: 'var(--fill-quaternary)' }}
                >
                  <div className="text-xs font-mono-num space-y-1">
                    <div>
                      v{restorePreview.manifest.formatVersion} ·{' '}
                      {restorePreview.manifest.exportedAt.slice(0, 10)}
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      {restorePreview.manifest.counts.books} docs ·{' '}
                      {restorePreview.manifest.counts.annotations} notes/highlights ·{' '}
                      {restorePreview.duplicateCount} duplicates
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="radio"
                        name="restore-mode"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                      />
                      <span>{copy.restoreModeMerge}</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="radio"
                        name="restore-mode"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                      />
                      <span className="text-red-600 dark:text-red-400">
                        {copy.restoreModeReplace}
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRestorePreview(null)}
                      className="glass-tile rounded-full px-4 h-9 text-sm font-medium cursor-pointer"
                    >
                      {copy.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => {
                        if (restoreMode === 'replace') setConfirmReplaceOpen(true);
                        else void executeRestore();
                      }}
                      className="glass-tile-primary rounded-full px-5 h-9 text-sm font-semibold cursor-pointer"
                    >
                      {copy.confirm}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── Factory Reset (Danger Zone) at bottom of Settings ── */}
        <section className="pt-2">
          <div
            className="lg-grouped-list"
            style={{ borderColor: 'rgba(239, 68, 68, 0.32)' }}
          >
            <div className="lg-grouped-row !flex-col sm:!flex-row sm:!items-center gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                  <h2 className="text-[14.5px] font-bold text-red-500">
                    {isHe ? 'איפוס מלא של האפליקציה' : 'Reset Everything'}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {isHe
                    ? 'מוחק לצמיתות את כל הספרים, ההערות, הסימניות, הרקעים שהעלית, המדפים וכל ההגדרות — ומחזיר את Atlas למצב של כניסה ראשונה.'
                    : 'Permanently deletes all books, annotations, bookmarks, uploaded wallpapers, shelves, and settings — returning Atlas to a fresh first visit.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmFactoryResetOpen(true)}
                className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full px-5 h-10 text-sm font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isHe ? 'איפוס הכל' : 'Reset Everything'}</span>
              </button>
            </div>
          </div>
        </section>

      </div>

      {/* Confirm Empty Trash Modal */}
      <ModalDialog
        open={confirmEmptyTrashOpen}
        title={copy.emptyTrashBtn}
        onClose={() => setConfirmEmptyTrashOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {copy.emptyTrashConfirm}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyTrashOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmEmptyTrashOpen(false);
                void emptyTrash();
              }}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Confirm Replace Restore Modal */}
      <ModalDialog
        open={confirmReplaceOpen}
        title={copy.restoreBackupBtn}
        onClose={() => setConfirmReplaceOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {copy.restoreConfirmReplace}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReplaceOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              disabled={isRestoring}
              onClick={() => void executeRestore()}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Confirm Factory Reset Warning Modal */}
      <ModalDialog
        open={confirmFactoryResetOpen}
        title={isHe ? 'אזהרה: איפוס מלא של Atlas' : 'Warning: Reset Everything'}
        onClose={() => {
          if (!isResettingApp) setConfirmFactoryResetOpen(false);
        }}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 p-3.5">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-sm leading-relaxed">
              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {isHe
                  ? 'האם אתם בטוחים שברצונכם להמשיך?'
                  : 'Are you sure you want to continue?'}
              </p>
              <p style={{ color: 'var(--text-secondary)' }}>
                {isHe
                  ? 'פעולה זו תמחק לצמיתות את כל הספרים, ההדגשות, הציורים, ההערות, הסימניות, המדפים, הרקעים האישיים וההגדרות. האפליקציה תיפתח מחדש כאילו זו הפעם הראשונה. לא ניתן לבטל פעולה זו.'
                  : 'This will permanently delete all your books, highlights, drawings, notes, bookmarks, shelves, custom wallpapers, and settings. The app will reload as if opened for the very first time. This action cannot be undone.'}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isResettingApp}
              onClick={() => setConfirmFactoryResetOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              disabled={isResettingApp}
              onClick={async () => {
                setIsResettingApp(true);
                try {
                  await performFactoryReset({
                    clearDatabase: async () => {
                      await Promise.all([
                        libraryDb.bookMeta.clear(),
                        libraryDb.books.clear(),
                        libraryDb.annotations.clear(),
                        libraryDb.shelves.clear(),
                        libraryDb.assets.clear(),
                      ]);
                      libraryDb.close();
                    },
                  });
                } finally {
                  window.location.replace(window.location.pathname || './');
                }
              }}
              className="inline-flex items-center gap-2 rounded-full px-5 h-10 text-sm font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {isResettingApp
                  ? isHe
                    ? 'מאפס...'
                    : 'Resetting...'
                  : isHe
                    ? 'כן, אפס הכל'
                    : 'Yes, Reset Everything'}
              </span>
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
