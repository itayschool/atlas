import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME_PRESETS } from '../data/themes';
import {
  clampNumber,
  computeCalculatorPalette,
  computeContrastText,
  computeGlassVars,
  computeWallpaperVeilGradient,
  fontScalePctToPx,
  getUiFontStacks,
  isValidHexColor,
  matchesThemeCategory,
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

test('computeGlassVars glassType distinguishes liquid, frosted, and crystal optics', () => {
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
  const crystal = computeGlassVars(darkTheme, { ...base, glassType: 'crystal' });
  assert.notEqual(liquid.glassSaturate, frosted.glassSaturate);
  assert.notEqual(crystal.glassSaturate, liquid.glassSaturate);
  assert.notEqual(crystal.glassSurfaceBg, frosted.glassSurfaceBg);
  assert.notEqual(liquid.glassPopoverBg, frosted.glassPopoverBg);
  assert.equal(resolveGlassType('clear'), 'liquid');
  assert.equal(resolveGlassType('balanced'), 'crystal');
  assert.equal(resolveFontScalePct(undefined, 'comfortable'), 112);
  assert.equal(resolveFontScalePct(150), 130);
  assert.equal(resolveFontScalePct(40), 80);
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
