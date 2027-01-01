import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME_PRESETS } from '../data/themes';
import {
  INTERFACE_SCALE_PRESETS,
  blurPxToPct,
  clampNumber,
  computeCalculatorPalette,
  computeContrastText,
  computeGlassVars,
  computeWallpaperVeilGradient,
  fontScalePctToPx,
  getUiFontStacks,
  isValidHexColor,
  matchesThemeCategory,
  pctToBlurPx,
  resolveFontScalePct,
  resolveGlassType,
} from './glassTheme';

test('computeContrastText returns legible foreground for light and dark accents', () => {
  assert.equal(computeContrastText('#FFFFFF'), '#0B0F17');
  assert.equal(computeContrastText('#FACC15'), '#0B0F17');
  assert.equal(computeContrastText('#1D4ED8'), '#FFFFFF');
  assert.equal(computeContrastText('#0F172A'), '#FFFFFF');
  assert.equal(computeContrastText('not-a-color', '#FFFFFF'), '#FFFFFF');
});

test('isValidHexColor accepts 3- and 6-digit hex codes and rejects invalid values', () => {
  assert.equal(isValidHexColor('#2563EB'), true);
  assert.equal(isValidHexColor('#fff'), true);
  assert.equal(isValidHexColor('blue'), false);
  assert.equal(isValidHexColor('#12345'), false);
});

test('computeGlassVars respects overrides, glassType, button blur/dim, opacity clamping, and dramatic corner radii', () => {
  const theme = THEME_PRESETS[0];
  const vars = computeGlassVars(theme, {
    glassType: 'frosted',
    surfaceOpacity: 120,
    cornerStyle: 'squircle',
    tileStyle: 'glass',
    accentOverride: '#FACC15',
    fontScalePct: 115,
    buttonBlur: 18,
    buttonDim: 40,
  });
  assert.equal(vars.accentPrimary, '#FACC15');
  assert.equal(vars.accentText, '#0B0F17');
  assert.equal(vars.glassBlur, '18px');
  assert.equal(vars.barBlur, '18px');
  assert.equal(vars.btnDimStrength, '40%');
  assert.equal(vars.surfaceAlpha, '100%');
  assert.equal(vars.radiusTile, '22px');
  assert.equal(vars.radiusPanel, '36px');
  assert.equal(vars.radiusPill, '9999px');
  assert.equal(vars.fontScale, fontScalePctToPx(115));
  assert.equal(vars.glassType, 'frosted');

  const sharp = computeGlassVars(theme, {
    glassType: 'liquid',
    surfaceOpacity: 45,
    cornerStyle: 'sharp',
    tileStyle: 'outlined',
    accentOverride: '',
    fontScalePct: 100,
    buttonBlur: 0,
    buttonDim: 10,
  });
  assert.equal(sharp.glassBlur, '0px');
  assert.equal(sharp.barBlur, '0px');
  assert.equal(sharp.radiusTile, '3px');
  assert.equal(sharp.radiusPill, '4px');
  assert.equal(sharp.glassType, 'liquid');
  assert.notEqual(sharp.glassSurfaceBg, vars.glassSurfaceBg);
  assert.notEqual(sharp.btnDimBg, vars.btnDimBg);
});

test('computeGlassVars buttonDim darkens buttons and toolbars in both dark and light modes', () => {
  const parseRgba = (value: string) => {
    const match = value.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    assert.ok(match, `Expected rgba string, got ${value}`);
    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3]),
      a: Number(match[4]),
    };
  };

  const basePrefs = {
    glassType: 'liquid' as const,
    surfaceOpacity: 60,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScalePct: 100,
    buttonBlur: 18,
    tintGlassWithTheme: false,
  };

  const darkTheme = THEME_PRESETS.find((t) => t.tokens.isDark)!;
  const darkLow = computeGlassVars(darkTheme, { ...basePrefs, buttonDim: 0 });
  const darkHigh = computeGlassVars(darkTheme, { ...basePrefs, buttonDim: 75 });
  assert.ok(parseRgba(darkHigh.btnDimBg).a > parseRgba(darkLow.btnDimBg).a + 0.4);
  assert.ok(parseRgba(darkHigh.barTintBg).a > parseRgba(darkLow.barTintBg).a + 0.25);

  const lightTheme = THEME_PRESETS.find((t) => !t.tokens.isDark)!;
  const lightLow = computeGlassVars(lightTheme, { ...basePrefs, buttonDim: 0 });
  const lightHigh = computeGlassVars(lightTheme, { ...basePrefs, buttonDim: 75 });
  const lightBtnLow = parseRgba(lightLow.btnDimBg);
  const lightBtnHigh = parseRgba(lightHigh.btnDimBg);
  assert.ok(lightBtnHigh.r < lightBtnLow.r - 120, `Expected darker light-mode button RGB, got ${lightBtnLow.r} -> ${lightBtnHigh.r}`);
  assert.ok(parseRgba(lightHigh.barTintBg).r < parseRgba(lightLow.barTintBg).r - 100);
});

test('computeGlassVars glassType distinguishes liquid and frosted optics and maps legacy types', () => {
  const darkTheme = THEME_PRESETS.find((t) => t.tokens.isDark)!;
  const base = {
    surfaceOpacity: 64,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScalePct: 100,
    buttonBlur: 18,
    buttonDim: 20,
  };
  const liquid = computeGlassVars(darkTheme, { ...base, glassType: 'liquid' });
  const frosted = computeGlassVars(darkTheme, { ...base, glassType: 'frosted' });
  assert.equal(liquid.glassType, 'liquid');
  assert.equal(frosted.glassType, 'frosted');
  assert.notEqual(liquid.glassSaturate, frosted.glassSaturate);
  assert.notEqual(liquid.glassPopoverBg, frosted.glassPopoverBg);
  assert.equal(resolveGlassType('tinted'), 'frosted');
  assert.equal(resolveGlassType('frosted'), 'frosted');
  assert.equal(resolveGlassType('aurora'), 'liquid');
  assert.equal(resolveGlassType('crystal'), 'liquid');
  assert.equal(resolveGlassType('clear'), 'liquid');
  assert.equal(resolveGlassType('balanced'), 'frosted');
  assert.equal(resolveGlassType(undefined), 'frosted');
  assert.equal(resolveFontScalePct(undefined, 'comfortable'), 110);
  assert.equal(resolveFontScalePct(150), 130);
  assert.equal(resolveFontScalePct(40), 80);
  assert.equal(INTERFACE_SCALE_PRESETS.length, 4);
  assert.equal(blurPxToPct(20), 50);
  assert.equal(pctToBlurPx(50), 20);
  assert.equal(pctToBlurPx(0), 0);
  assert.equal(pctToBlurPx(100), 40);
  const ultraClear = computeGlassVars(darkTheme, { ...base, surfaceOpacity: 1, buttonDim: 0 });
  assert.equal(ultraClear.surfaceAlpha, '1%');
  const fullDim = computeGlassVars(darkTheme, { ...base, surfaceOpacity: 50, buttonDim: 100 });
  assert.equal(fullDim.btnDimStrength, '100%');
});

test('computeCalculatorPalette adapts full key and LCD palette harmoniously for dark, dark pink, and light casings', () => {
  const dark = computeCalculatorPalette('#1E222A');
  assert.equal(dark.isLight, false);
  assert.equal(dark.textColor, '#F8FAFC');
  assert.notEqual(dark.numKeyTop, dark.fnKeyTop);
  assert.notEqual(dark.specialKeyTop, dark.numKeyTop);
  assert.notEqual(dark.specialKeyTop, dark.fnKeyTop);

  const darkPink = computeCalculatorPalette('#8B1E4F');
  assert.equal(darkPink.isLight, false);
  // Number keys should be bright contrasting pink (higher luminance than dark pink body)
  const hexLum = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  assert.ok(hexLum(darkPink.numKeyTop) > 0.78, `Expected light pink num keys, got ${darkPink.numKeyTop}`);
  // Red channel should remain stronger than green for pink-family keys
  const numR = parseInt(darkPink.numKeyTop.slice(1, 3), 16);
  const numG = parseInt(darkPink.numKeyTop.slice(3, 5), 16);
  assert.ok(numR > numG, `Expected pink tint on num keys, got ${darkPink.numKeyTop}`);
  // Special DEL/AC keys must be distinct from both body/fn keys and num keys AND in the warm rose/berry family (not green)
  const specR = parseInt(darkPink.specialKeyTop.slice(1, 3), 16);
  const specG = parseInt(darkPink.specialKeyTop.slice(3, 5), 16);
  assert.ok(specR > specG, `Expected harmonious non-green special key on dark pink, got ${darkPink.specialKeyTop}`);
  assert.notEqual(darkPink.specialKeyTop, darkPink.fnKeyTop);
  assert.notEqual(darkPink.specialKeyTop, darkPink.numKeyTop);

  const light = computeCalculatorPalette('#EFECE6');
  assert.equal(light.isLight, true);
  assert.ok(hexLum(light.textColor) < 0.18, `Expected dark legible text on light body, got ${light.textColor}`);
  assert.ok(hexLum(light.numKeyTop) < 0.45, `Expected dark contrasting num keys on light body, got ${light.numKeyTop}`);
});

test('getUiFontStacks returns distinct sans stacks for catalog fonts', () => {
  const rubik = getUiFontStacks('rubik');
  assert.match(rubik.sans, /Rubik/);
  const fallback = getUiFontStacks('default');
  assert.match(fallback.sans, /Noto Sans Hebrew/);
});

test('computeWallpaperVeilGradient clamps dim percentages safely', () => {
  const low = computeWallpaperVeilGradient(-10, false);
  const high = computeWallpaperVeilGradient(150, true);
  assert.ok(low.includes('0%'));
  assert.ok(high.includes('72%'));
  assert.equal(clampNumber(NaN, 0, 24, 6), 6);
});

test('matchesThemeCategory filters flagship glass, light, and dark themes', () => {
  const glassCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'glass')).length;
  const darkCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'dark')).length;
  const lightCount = THEME_PRESETS.filter((t) => matchesThemeCategory(t, 'light')).length;
  assert.ok(glassCount >= 6, `Expected >= 6 glass themes, got ${glassCount}`);
  assert.ok(darkCount >= 8, `Expected >= 8 dark themes, got ${darkCount}`);
  assert.ok(lightCount >= 6, `Expected >= 6 light themes, got ${lightCount}`);
});

test('computeGlassVars guarantees readable accentOnWhite and accentText on every theme preset', () => {
  const relLum = (hex: string) => {
    const clean = hex.replace('#', '');
    const f = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * f(parseInt(clean.slice(0, 2), 16)) +
      0.7152 * f(parseInt(clean.slice(2, 4), 16)) +
      0.0722 * f(parseInt(clean.slice(4, 6), 16))
    );
  };
  const ratio = (a: string, b: string) => {
    const l1 = relLum(a);
    const l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  for (const theme of THEME_PRESETS) {
    const vars = computeGlassVars(theme, {
      glassType: 'liquid',
      surfaceOpacity: 64,
      cornerStyle: 'squircle',
      tileStyle: 'glass',
      accentOverride: '',
      fontScalePct: 100,
      buttonBlur: 18,
      buttonDim: 20,
    });
    assert.ok(
      ratio(vars.accentOnWhite, '#FFFFFF') >= 5.0,
      `${theme.id}: accentOnWhite ${vars.accentOnWhite} lacks contrast on white`
    );
    assert.ok(
      ratio(vars.accentText, vars.accentPrimary) >= 4.5,
      `${theme.id}: accentText ${vars.accentText} lacks contrast on ${vars.accentPrimary}`
    );
  }
});

test('computeGlassVars honors popupOpacity independently of surfaceOpacity for reader popups and TOC', () => {
  const theme = THEME_PRESETS.find((t) => t.tokens.isDark)!;
  const parseRgbaAlpha = (value: string) => {
    const match = value.match(/rgba\(\d+,\s*\d+,\s*\d+,\s*([\d.]+)\)/);
    assert.ok(match, `Expected rgba string, got ${value}`);
    return Number(match[1]);
  };
  const base = {
    glassType: 'liquid' as const,
    surfaceOpacity: 35,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScalePct: 100,
    buttonBlur: 18,
    buttonDim: 20,
  };
  const defaultVars = computeGlassVars(theme, base);
  const clearerVars = computeGlassVars(theme, { ...base, popupOpacity: 30 });
  const solidVars = computeGlassVars(theme, { ...base, popupOpacity: 95 });
  assert.ok(parseRgbaAlpha(defaultVars.glassPopoverBg) >= 0.78);
  assert.ok(parseRgbaAlpha(clearerVars.glassPopoverBg) < 0.35);
  assert.ok(parseRgbaAlpha(solidVars.glassPopoverBg) >= 0.9);
  assert.ok(
    parseRgbaAlpha(clearerVars.glassPopoverBg) < parseRgbaAlpha(defaultVars.glassPopoverBg) &&
      parseRgbaAlpha(defaultVars.glassPopoverBg) < parseRgbaAlpha(solidVars.glassPopoverBg)
  );
  assert.equal(defaultVars.surfaceAlpha, '35%');
});

test('computeGlassVars drives readerBarBg, readerTileBg, and readerPopoverBg from readerUiOpacity and readerUiDim', () => {
  const parseRgba = (value: string) => {
    const match = value.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    assert.ok(match, `Expected rgba string, got ${value}`);
    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3]),
      a: Number(match[4]),
    };
  };
  const base = {
    glassType: 'frosted' as const,
    surfaceOpacity: 50,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScalePct: 100,
    buttonBlur: 18,
    buttonDim: 0,
    tintGlassWithTheme: false,
  };
  const darkTheme = THEME_PRESETS.find((t) => t.tokens.isDark)!;
  const lightTheme = THEME_PRESETS.find((t) => !t.tokens.isDark)!;

  const lowOpacity = computeGlassVars(darkTheme, { ...base, readerUiOpacity: 10, readerUiDim: 0 });
  const highOpacity = computeGlassVars(darkTheme, { ...base, readerUiOpacity: 95, readerUiDim: 0 });
  assert.ok(parseRgba(lowOpacity.readerBarBg).a < 0.14);
  assert.ok(parseRgba(highOpacity.readerBarBg).a >= 0.94);
  assert.ok(parseRgba(lowOpacity.readerTileBg).a < 0.12);
  assert.ok(parseRgba(highOpacity.readerPopoverBg).a >= 0.95);
  assert.ok(parseInt(lowOpacity.readerChromeBlur, 10) < parseInt(highOpacity.readerChromeBlur, 10));

  const darkBright = computeGlassVars(darkTheme, { ...base, readerUiOpacity: 50, readerUiDim: 0 });
  const darkDimmed = computeGlassVars(darkTheme, { ...base, readerUiOpacity: 50, readerUiDim: 90 });
  assert.ok(parseRgba(darkDimmed.readerBarBg).b < parseRgba(darkBright.readerBarBg).b - 40);
  assert.ok(parseRgba(darkDimmed.readerBarBg).a > parseRgba(darkBright.readerBarBg).a + 0.25);

  const brightReader = computeGlassVars(lightTheme, { ...base, readerUiOpacity: 84, readerUiDim: 0 });
  const dimmedReader = computeGlassVars(lightTheme, { ...base, readerUiOpacity: 84, readerUiDim: 80 });
  assert.ok(parseRgba(dimmedReader.readerBarBg).r < parseRgba(brightReader.readerBarBg).r - 150);
  assert.ok(parseRgba(dimmedReader.readerPopoverBg).r < parseRgba(brightReader.readerPopoverBg).r - 150);
});


