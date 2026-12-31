import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyDeviceProfile, formatDeviceMemoryLabel, getRecommendedDefaults } from './deviceProfile';

test('classifyDeviceProfile and getRecommendedDefaults adapt properly across 4GB, 6GB, and 8GB+ devices', () => {
  const ram4 = classifyDeviceProfile(4, 4);
  assert.equal(ram4.tier, 'low');
  assert.equal(getRecommendedDefaults(ram4).simpleMode, false);
  assert.equal(getRecommendedDefaults(ram4).glassType, 'frosted');
  assert.equal(getRecommendedDefaults(ram4).pdfRenderConcurrency, 1);

  const ram6 = classifyDeviceProfile(6, 6);
  assert.equal(ram6.tier, 'balanced');
  assert.equal(getRecommendedDefaults(ram6).simpleMode, false);
  assert.equal(getRecommendedDefaults(ram6).glassType, 'frosted');
  assert.equal(getRecommendedDefaults(ram6).wallpaperResolution, '720p');

  // Chromium caps navigator.deviceMemory at 8 even on 12GB S24 Ultra & 16GB+ devices
  const ram8 = classifyDeviceProfile(8, 8);
  assert.equal(ram8.tier, 'high');
  assert.equal(getRecommendedDefaults(ram8).simpleMode, false);
  assert.equal(getRecommendedDefaults(ram8).wallpaperResolution, '1080p');
  assert.equal(getRecommendedDefaults(ram8).pdfRenderConcurrency, 3);
  assert.match(formatDeviceMemoryLabel(8, false), /8GB\+/);
  assert.match(formatDeviceMemoryLabel(8, true), /8GB\+/);

  const ram16 = classifyDeviceProfile(16, 12);
  assert.equal(ram16.tier, 'high');
  assert.equal(getRecommendedDefaults(ram16).simpleMode, false);
  assert.equal(getRecommendedDefaults(ram16).wallpaperResolution, '1080p');
  assert.equal(getRecommendedDefaults(ram16).pdfRenderConcurrency, 3);
});

test('classifyDeviceProfile falls back gracefully when deviceMemory is unavailable', () => {
  const lowCores = classifyDeviceProfile(undefined, 4);
  assert.equal(lowCores.tier, 'low');
  assert.equal(getRecommendedDefaults(lowCores).simpleMode, false);
  assert.equal(getRecommendedDefaults(lowCores).glassType, 'frosted');

  const highCores = classifyDeviceProfile(undefined, 8);
  assert.equal(highCores.tier, 'high');
  assert.equal(getRecommendedDefaults(highCores).simpleMode, false);

  const unknown = classifyDeviceProfile(null, null);
  assert.equal(unknown.tier, 'high');
});
