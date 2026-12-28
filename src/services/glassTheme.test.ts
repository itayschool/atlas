import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME_PRESETS } from '../data/themes';
import {
  clampNumber,
  computeCalculatorPalette,
  computeContrastText,
  computeGlassVars,
  computeWallpaperVeilGradient,
  getUiFontStacks,
  isValidHexColor,
  matchesThemeCategory,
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

test('computeGlassVars respects overrides, blur intensity, button blur/dim, opacity clamping, and corner radii', () => {
  const theme = THEME_PRESETS[0];
  const vars = computeGlassVars(theme, {
    glassIntensity: 'frosted',
    surfaceOpacity: 120,
    cornerStyle: 'squircle',
    tileStyle: 'glass',
    accentOverride: '#FACC15',
    fontScale: 'comfortable',
    buttonBlur: 18,
    buttonDim: 40,
  });
  assert.equal(vars.accentPrimary, '#FACC15');
  assert.equal(vars.accentText, '#0B0F17');
  assert.equal(vars.glassBlur, '18px');
  assert.equal(vars.barBlur, '18px');
  assert.equal(vars.btnDimStrength, '40%');
  assert.equal(vars.surfaceAlpha, '100%');
  assert.equal(vars.radiusTile, '18px');
  assert.equal(vars.fontScale, '17.5px');

  const translucent = computeGlassVars(theme, {
    glassIntensity: 'clear',
    surfaceOpacity: 45,
    cornerStyle: 'squircle',
    tileStyle: 'glass',
    accentOverride: '',
    fontScale: 'default',
    buttonBlur: 0,
    buttonDim: 10,
  });
  assert.equal(translucent.glassBlur, '0px');
  assert.equal(translucent.barBlur, '0px');
  assert.notEqual(translucent.glassSurfaceBg, vars.glassSurfaceBg);
  assert.notEqual(translucent.btnDimBg, vars.btnDimBg);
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
    glassIntensity: 'balanced' as const,
    surfaceOpacity: 60,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScale: 'default' as const,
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

test('computeGlassVars glassIntensity visibly changes saturation, panel translucency, and popover frost', () => {
  const darkTheme = THEME_PRESETS.find((t) => t.tokens.isDark)!;
  const base = {
    surfaceOpacity: 64,
    cornerStyle: 'squircle' as const,
    tileStyle: 'glass' as const,
    accentOverride: '',
    fontScale: 'default' as const,
    buttonBlur: 18,
    buttonDim: 20,
  };
  const clear = computeGlassVars(darkTheme, { ...base, glassIntensity: 'clear' });
  const frosted = computeGlassVars(darkTheme, { ...base, glassIntensity: 'frosted' });
  assert.notEqual(clear.glassSaturate, frosted.glassSaturate);
  assert.notEqual(clear.glassSurfaceBg, frosted.glassSurfaceBg);
  assert.notEqual(clear.glassPopoverBg, frosted.glassPopoverBg);
});

test('computeCalculatorPalette adapts text contrast for dark and light casings', () => {
  const dark = computeCalculatorPalette('#1E222A');
  assert.equal(dark.isLight, false);
  assert.equal(dark.textColor, '#F8FAFC');

  const light = computeCalculatorPalette('#EFECE6');
  assert.equal(light.isLight, true);
  assert.equal(light.textColor, '#0F172A');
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
