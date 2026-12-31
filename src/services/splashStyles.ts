import type { SplashStyleId } from '../types/library';

export interface SplashStyleOption {
  id: SplashStyleId;
  labelEn: string;
  labelHe: string;
  descEn: string;
  descHe: string;
  accentFrom: string;
  accentTo: string;
  previewBadge?: 'shine' | 'rays' | 'flare' | 'spot';
}

export const DEFAULT_SPLASH_STYLE: SplashStyleId = 'emblem-snap';

export const SPLASH_STYLES: SplashStyleOption[] = [
  {
    id: 'columbia-shine',
    labelEn: 'Columbia Shine',
    labelHe: 'זוהר קולומביה',
    descEn: 'Radiant golden-white sunburst rays blaze behind the Atlas logo',
    descHe: 'קרני אור בוהקות מאירות מאחורי סמל אטלס כמו בפתיח קולנועי',
    accentFrom: '#FDE68A',
    accentTo: '#3B82F6',
    previewBadge: 'rays',
  },
  {
    id: 'prism-sweep',
    labelEn: 'Prism Sweep',
    labelHe: 'הברקת פריזמה',
    descEn: 'Bright diagonal light beam flashes smoothly across the logo',
    descHe: 'הברקת אור אלכסונית חדה חולפת על פני סמל אטלס',
    accentFrom: '#E0F2FE',
    accentTo: '#6366F1',
    previewBadge: 'shine',
  },
  {
    id: 'logo-spotlight',
    labelEn: 'Stage Spotlight',
    labelHe: 'זרקור במה',
    descEn: 'Vertical spotlight beam reveals the Atlas mark from darkness',
    descHe: 'אלומת זרקור מאירה את הסמל מתוך החושך בדרמטיות',
    accentFrom: '#93C5FD',
    accentTo: '#1E3A8A',
    previewBadge: 'spot',
  },
  {
    id: 'horizon-flare',
    labelEn: 'Horizon Flare',
    labelHe: 'הילת אופק',
    descEn: 'Anamorphic horizontal lens flare bursts behind the emblem',
    descHe: 'הבזק עדשה אופקי קולנועי נפתח מאחורי סמל האפליקציה',
    accentFrom: '#38BDF8',
    accentTo: '#F0F9FF',
    previewBadge: 'flare',
  },
  {
    id: 'emblem-snap',
    labelEn: 'Emblem Lock',
    labelHe: 'נעילת סמל',
    descEn: '3D zoom into the Atlas logo with a crisp bright rim flash',
    descHe: 'זום תלת-ממדי אל הסמל עם הבזק מסגרת לבן וחד',
    accentFrom: '#60A5FA',
    accentTo: '#2563EB',
    previewBadge: 'shine',
  },
  {
    id: 'glass-fold',
    labelEn: 'Liquid Fold',
    labelHe: 'קיפול זכוכית',
    descEn: 'Icon glides in as layered sheets unfold softly',
    descHe: 'הסמל נפתח בשכבות זכוכית רכות וזורמות',
    accentFrom: '#3B82F6',
    accentTo: '#4F46E5',
  },
  {
    id: 'aurora-rise',
    labelEn: 'Aurora Rise',
    labelHe: 'זריחת אורורה',
    descEn: 'Ambient luminous halo rises beneath the Atlas mark',
    descHe: 'הילה עדינה עולה מתחת לסמל אטלס',
    accentFrom: '#0EA5E9',
    accentTo: '#6366F1',
  },
  {
    id: 'orbit-ring',
    labelEn: 'Orbital Arc',
    labelHe: 'טבעת מסלול',
    descEn: 'Precision arc traces around the app icon',
    descHe: 'קשת אור נמשכת סביב סמל האפליקציה',
    accentFrom: '#38BDF8',
    accentTo: '#818CF8',
  },
  {
    id: 'pulse-halo',
    labelEn: 'Echo Pulse',
    labelHe: 'פעימת הד',
    descEn: 'Soft concentric ripples expand from the emblem',
    descHe: 'טבעות אור מתפשטות ממרכז הסמל',
    accentFrom: '#60A5FA',
    accentTo: '#A78BFA',
  },
  {
    id: 'kinetic-wordmark',
    labelEn: 'Kinetic Type',
    labelHe: 'טיפוגרפיה דינמית',
    descEn: 'Staggered letter sweep inspired by cinematic intros',
    descHe: 'אותיות מופיעות בתנועה קולנועית מדורגת',
    accentFrom: '#2563EB',
    accentTo: '#0EA5E9',
  },
  {
    id: 'minimal-fade',
    labelEn: 'Calm Fade',
    labelHe: 'כניסה שקטה',
    descEn: 'Fast, understated crossfade straight into your books',
    descHe: 'מעבר מהיר ועדין ישירות אל הספרייה',
    accentFrom: '#64748B',
    accentTo: '#3B82F6',
  },
];

export function resolveSplashStyleId(value: unknown): SplashStyleId {
  if (typeof value === 'string' && SPLASH_STYLES.some((s) => s.id === value)) {
    return value as SplashStyleId;
  }
  return DEFAULT_SPLASH_STYLE;
}

export function getSplashStyleOption(id: SplashStyleId): SplashStyleOption {
  return SPLASH_STYLES.find((s) => s.id === id) ?? SPLASH_STYLES[0];
}
