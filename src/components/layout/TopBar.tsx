import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Menu,
  Settings,
} from 'lucide-react';
import { BUILTIN_BUTTON_CATALOG, resolveBuiltinButton } from '../../data/buttonCatalog';
import { useWorkspace } from '../../context/WorkspaceContext';
import { LIQUID_SPRING, LiquidOrb } from '../glass/LiquidGlass';
import { ButtonIconGlyph } from '../common/CustomButtonRenderer';

interface TopBarProps {
  onOpenDrawer: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenDrawer }) => {
  const {
    copy,
    preferences,
    toggleLanguage,
    importFiles,
    isImporting,
    setCommandPaletteOpen,
    route,
    setRoute,
    setFilter,
    calculatorWindow,
    toggleCalculator,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (preferences.topBarAutoHide && !preferences.simpleMode) {
        if (y > 90 && y > lastScrollYRef.current + 6) {
          setHiddenOnScroll(true);
        } else if (y < lastScrollYRef.current - 6 || y <= 40) {
          setHiddenOnScroll(false);
        }
      } else {
        setHiddenOnScroll(false);
      }
      lastScrollYRef.current = y;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [preferences.topBarAutoHide, preferences.simpleMode]);

  const resolvedImport = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_import')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const resolvedCalc = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_calc')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const resolvedSearch = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_search')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const resolvedLang = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_language')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const calcActive = calculatorWindow.open && !calculatorWindow.minimized;
  const isHe = preferences.language === 'he';

  const navItems = [
    {
      id: 'all',
      label: isHe ? 'ספרייה' : 'Library',
      active: route.view === 'library',
      onClick: () => {
        setFilter({ kind: 'all' });
        setRoute({ view: 'library' });
      },
      Icon: BookOpen,
    },
    {
      id: 'settings',
      label: copy.settings,
      active: route.view === 'settings',
      onClick: () => setRoute({ view: 'settings', tab: 'appearance' }),
      Icon: Settings,
    },
  ];

  const topBarStyle = preferences.topBarStyle ?? 'floating';
  const isDocked = topBarStyle === 'docked';
  const isCompactBar = topBarStyle === 'compact';

  return (
    <header
      className={`fixed top-0 inset-x-0 z-30 safe-pt transition-transform duration-300 pointer-events-none ${
        hiddenOnScroll ? '-translate-y-full' : 'translate-y-0'
      }`}
      style={{
        paddingTop: isDocked ? 'env(safe-area-inset-top, 0px)' : 'calc(env(safe-area-inset-top, 0px) + var(--topbar-offset-px, 20px))',
        paddingBottom: isDocked ? 0 : '0.35rem',
      }}
    >
      <div
        className={`mx-auto w-full ${
          isDocked ? 'max-w-none px-0' : 'max-w-[1180px] safe-px'
        } flex justify-center`}
      >
        <div
          className={`pointer-events-auto lg-optical-pill lg-bar-tint flex items-center justify-between gap-1.5 sm:gap-2 w-full ${
            isDocked
              ? 'rounded-none border-x-0 border-t-0 safe-px py-1.5'
              : isCompactBar
                ? 'rounded-full py-1 px-1.5 sm:px-2 sm:w-auto max-w-full'
                : 'rounded-full p-1.5 sm:px-3 sm:w-auto max-w-full'
          }`}
        >
          {/* Start Cluster: Drawer Orb + Atlas Real Icon & Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LiquidOrb
              label={isHe ? 'פתיחת סרגל הספרים' : 'Open books sidebar'}
              onClick={onOpenDrawer}
              size="sm"
              className="h-9 w-9 border-transparent shadow-none"
            >
              <Menu className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </LiquidOrb>

            {preferences.topBarShowBrand && (
              <button
                type="button"
                onClick={() => {
                  setFilter({ kind: 'all' });
                  setRoute({ view: 'library' });
                }}
                className="h-9 rounded-full px-1.5 pe-2.5 flex items-center gap-2 cursor-pointer shrink-0 transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <img
                  src="./icons/app-icon.svg"
                  alt="Atlas"
                  className="h-6.5 w-6.5 rounded-[7px] shadow-[0_2px_10px_rgba(37,99,235,0.35)] shrink-0"
                  draggable={false}
                />
                <span className="hidden min-[380px]:inline font-display text-[14px] sm:text-[15px] font-bold tracking-[0.04em] text-[var(--text-primary)] whitespace-nowrap">
                  {isHe ? copy.appName : 'Atlas'}
                </span>
              </button>
            )}
          </div>

          <span aria-hidden="true" className="hidden lg:block h-5 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

          {/* Center Nav Links (Desktop) */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-0.5 shrink-0"
          >
            {navItems.map(({ id, label, active, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                className={`relative h-8.5 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'lg-active-pill-host text-[var(--accent-on-white)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="topNavActivePill"
                    transition={LIQUID_SPRING}
                    className="lg-active-pill-bg absolute inset-0 rounded-full bg-white/95 shadow-[0_2px_10px_rgba(0,0,0,0.16)]"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </nav>

          <span aria-hidden="true" className="hidden lg:block h-5 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

          {/* End Utility Cluster (tight, balanced spacing) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Search Button */}
            {!resolvedSearch.hidden && preferences.topBarShowSearch && (
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label={isHe ? resolvedSearch.labelHe : resolvedSearch.labelEn}
                title={
                  resolvedSearch.shortcut
                    ? `${isHe ? resolvedSearch.labelHe : resolvedSearch.labelEn} (${resolvedSearch.shortcut})`
                    : isHe
                      ? resolvedSearch.labelHe
                      : resolvedSearch.labelEn
                }
                className="h-9 w-9 sm:w-auto rounded-full px-0 sm:px-3 flex items-center justify-center gap-1.5 text-[12.5px] font-medium cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--fill-hover)] transition-colors whitespace-nowrap"
                style={{
                  ...(resolvedSearch.bgColor ? { backgroundColor: resolvedSearch.bgColor } : {}),
                  ...(resolvedSearch.textColor ? { color: resolvedSearch.textColor } : {}),
                }}
              >
                <ButtonIconGlyph icon={resolvedSearch.icon} className="w-[15px] h-[15px] shrink-0" />
                {preferences.topBarShowLabels && (
                  <span className="hidden md:inline reader-landscape-compact-hide">
                    {isHe ? resolvedSearch.labelHe : resolvedSearch.labelEn}
                  </span>
                )}
              </button>
            )}

            {/* Scientific Calculator Orb */}
            {!resolvedCalc.hidden && preferences.topBarShowCalc && (
              <LiquidOrb
                label={isHe ? resolvedCalc.labelHe : resolvedCalc.labelEn}
                active={calcActive}
                onClick={toggleCalculator}
                size="sm"
                className="inline-flex h-9 w-9 border-transparent shadow-none"
              >
                <ButtonIconGlyph icon={resolvedCalc.icon} className="w-[16px] h-[16px]" />
              </LiquidOrb>
            )}

          {/* Language Toggle Pill */}
          {!resolvedLang.hidden && preferences.topBarShowLanguage && (
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={isHe ? resolvedLang.labelHe : resolvedLang.labelEn}
              title={isHe ? resolvedLang.labelHe : resolvedLang.labelEn}
              className="inline-flex h-9 rounded-full px-2 sm:px-2.5 items-center gap-1 text-[11.5px] sm:text-[12px] font-semibold cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--fill-hover)] transition-colors whitespace-nowrap"
              style={{
                ...(resolvedLang.bgColor ? { backgroundColor: resolvedLang.bgColor } : {}),
                ...(resolvedLang.textColor ? { color: resolvedLang.textColor } : {}),
              }}
            >
              <ButtonIconGlyph icon={resolvedLang.icon} className="w-3.5 h-3.5 shrink-0" />
              {preferences.topBarShowLabels && <span>{isHe ? 'EN' : 'עב'}</span>}
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void importFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          {/* Primary Action CTA */}
          {!resolvedImport.hidden && (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              transition={LIQUID_SPRING}
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="glass-tile-primary h-9 rounded-full px-3 sm:px-4 inline-flex items-center justify-center gap-1.5 text-[12.5px] cursor-pointer whitespace-nowrap shrink-0"
              aria-label={isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
              title={isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
            >
              <ButtonIconGlyph icon={resolvedImport.icon} className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
              </span>
            </motion.button>
          )}
          </div>
        </div>
      </div>
    </header>
  );
};
