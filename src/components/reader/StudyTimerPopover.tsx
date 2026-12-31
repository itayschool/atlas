import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Flag, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatTimerSeconds } from '../../services/readerUtils';

type TimerMode = 'pomodoro' | 'stopwatch';
type PomodoroPhase = 'focus' | 'break';

interface LapEntry {
  id: number;
  splitSec: number;
  totalSec: number;
}

const DAILY_STORAGE_KEY = 'atlas_study_daily_v1';
const FOCUS_PRESETS = [5, 10, 15, 25, 45, 60];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadDailyStudySeconds(): number {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; seconds?: number };
    return parsed.date === todayKey() && typeof parsed.seconds === 'number'
      ? Math.max(0, Math.floor(parsed.seconds))
      : 0;
  } catch {
    return 0;
  }
}

function saveDailyStudySeconds(seconds: number): void {
  try {
    localStorage.setItem(
      DAILY_STORAGE_KEY,
      JSON.stringify({ date: todayKey(), seconds: Math.max(0, Math.floor(seconds)) })
    );
  } catch {
    // Ignore storage quota issues
  }
}

function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1500);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export const StudyTimerPopover: React.FC = () => {
  const { copy, preferences, pushToast } = useWorkspace();
  const isHe = preferences.language === 'he';
  const rootRef = useRef<HTMLDivElement>(null);

  const initialFocusMin = Math.max(1, Math.min(180, preferences.defaultTimerMinutes || 25));

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [running, setRunning] = useState(false);

  const [focusMinutes, setFocusMinutes] = useState(initialFocusMin);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [autoBreak, setAutoBreak] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [remainingSec, setRemainingSec] = useState(initialFocusMin * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [laps, setLaps] = useState<LapEntry[]>([]);
  const [dailyStudySec, setDailyStudySec] = useState<number>(() => loadDailyStudySeconds());

  // Sync default focus duration when preference changes while timer is idle at full duration
  useEffect(() => {
    const nextMin = Math.max(1, Math.min(180, preferences.defaultTimerMinutes || 25));
    setFocusMinutes(nextMin);
    setRemainingSec((prev) => {
      if (!running && phase === 'focus' && prev === focusMinutes * 60) {
        return nextMin * 60;
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferences.defaultTimerMinutes]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const recordStudySecond = useCallback(() => {
    setDailyStudySec((prev) => {
      const next = prev + 1;
      if (next % 5 === 0) saveDailyStudySeconds(next);
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      saveDailyStudySeconds(dailyStudySec);
    };
  }, [dailyStudySec]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      if (mode === 'stopwatch') {
        setElapsedSec((prev) => prev + 1);
        recordStudySecond();
      } else {
        if (phase === 'focus') {
          recordStudySecond();
        }
        setRemainingSec((prev) => {
          if (prev <= 1) {
            if (soundEnabled) playGentleChime();
            if (phase === 'focus') {
              pushToast(copy.timerDoneNotice, 'success');
              setPhase('break');
              if (!autoBreak) setRunning(false);
              return Math.max(1, breakMinutes) * 60;
            }
            pushToast(isHe ? 'ההפסקה הסתיימה — חזרה ללימוד!' : 'Break finished — back to focus!', 'info');
            setPhase('focus');
            setRunning(false);
            return Math.max(1, focusMinutes) * 60;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, mode, phase, focusMinutes, breakMinutes, autoBreak, soundEnabled, copy.timerDoneNotice, isHe, pushToast, recordStudySecond]);

  const applyFocusMinutes = (mins: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(mins || 1)));
    setFocusMinutes(clamped);
    setRunning(false);
    setPhase('focus');
    setRemainingSec(clamped * 60);
  };

  const applyBreakMinutes = (mins: number) => {
    const clamped = Math.max(1, Math.min(60, Math.round(mins || 1)));
    setBreakMinutes(clamped);
    if (phase === 'break' && !running) {
      setRemainingSec(clamped * 60);
    }
  };

  const handleModeChange = (next: TimerMode) => {
    setRunning(false);
    setMode(next);
  };

  const handleReset = () => {
    setRunning(false);
    if (mode === 'stopwatch') {
      setElapsedSec(0);
      setLaps([]);
    } else {
      setRemainingSec((phase === 'focus' ? focusMinutes : breakMinutes) * 60);
    }
  };

  const handleAddLap = () => {
    if (elapsedSec <= 0) return;
    setLaps((prev) => {
      const lastTotal = prev.length > 0 ? prev[0].totalSec : 0;
      const entry: LapEntry = {
        id: prev.length + 1,
        splitSec: Math.max(0, elapsedSec - lastTotal),
        totalSec: elapsedSec,
      };
      return [entry, ...prev].slice(0, 12);
    });
  };

  const totalPhaseSec = (phase === 'focus' ? focusMinutes : breakMinutes) * 60;
  const progressPct =
    mode === 'pomodoro' && totalPhaseSec > 0
      ? Math.max(0, Math.min(100, ((totalPhaseSec - remainingSec) / totalPhaseSec) * 100))
      : 0;

  const displaySeconds = mode === 'stopwatch' ? elapsedSec : remainingSec;
  const showActiveTime =
    running ||
    (mode === 'stopwatch' && elapsedSec > 0) ||
    (mode === 'pomodoro' && remainingSec !== focusMinutes * 60);
  const dailyMinutes = Math.floor(dailyStudySec / 60);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={copy.studyTimer}
        aria-expanded={open}
        title={copy.studyTimer}
        data-testid="study-timer-trigger"
        className={`glass-tile hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
          running || open ? 'glass-tile-active' : ''
        }`}
        style={!(running || open) ? { color: 'var(--text-secondary)' } : undefined}
      >
        <Timer className="w-4 h-4 shrink-0" />
        {showActiveTime && (
          <span className="font-mono-num text-[11px] tabular-nums">
            {formatTimerSeconds(displaySeconds)}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="study-timer-popover"
          className="lg-popover rounded-[24px] absolute end-0 top-full mt-2 z-40 w-76 max-w-[calc(100vw-2rem)] p-4 space-y-3 daf-anim-pop"
          style={{ color: 'var(--text-primary)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold truncate">{copy.studyTimer}</span>
              {mode === 'pomodoro' && (
                <span
                  className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {phase === 'focus' ? copy.timerFocusLabel : copy.timerBreakLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? (isHe ? 'השתקת צליל סיום' : 'Mute chime') : isHe ? 'הפעלת צליל סיום' : 'Unmute chime'}
              aria-label={soundEnabled ? 'Mute chime' : 'Unmute chime'}
              className="glass-tile w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer"
              style={{ color: soundEnabled ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            >
              {soundEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="glass-segmented grid grid-cols-2 gap-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleModeChange('pomodoro')}
              data-testid="timer-mode-pomodoro"
              className={`folio-radius-inner py-1.5 font-semibold cursor-pointer transition-all ${
                mode === 'pomodoro' ? 'glass-tile-active border' : ''
              }`}
              style={mode !== 'pomodoro' ? { color: 'var(--text-muted)' } : undefined}
            >
              {copy.timerPomodoro}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('stopwatch')}
              data-testid="timer-mode-stopwatch"
              className={`folio-radius-inner py-1.5 font-semibold cursor-pointer transition-all ${
                mode === 'stopwatch' ? 'glass-tile-active border' : ''
              }`}
              style={mode !== 'stopwatch' ? { color: 'var(--text-muted)' } : undefined}
            >
              {copy.timerStopwatch}
            </button>
          </div>

          {/* Readout + Progress bar */}
          <div className="space-y-1.5">
            <div
              dir="ltr"
              data-testid="study-timer-display"
              className="text-center font-mono-num text-3xl font-bold tracking-tight tabular-nums"
            >
              {formatTimerSeconds(displaySeconds)}
            </div>
            {mode === 'pomodoro' && (
              <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--fill-tertiary)]">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: phase === 'break' ? '#10b981' : 'var(--accent-primary)',
                  }}
                />
              </div>
            )}
          </div>

          {mode === 'pomodoro' && (
            <div className="space-y-2.5 text-xs">
              {/* Quick Focus Presets */}
              <div className="grid grid-cols-6 gap-1">
                {FOCUS_PRESETS.map((m) => {
                  const active = phase === 'focus' && focusMinutes === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyFocusMinutes(m)}
                      className={`py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                        active ? 'bg-[var(--accent-soft)]' : ''
                      }`}
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {m}m
                    </button>
                  );
                })}
              </div>

              {/* Custom Focus & Break Duration Controls */}
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    {isHe ? 'מיקוד (דק׳)' : 'Focus (min)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={focusMinutes}
                    data-testid="timer-custom-focus"
                    onChange={(e) => applyFocusMinutes(Number(e.target.value))}
                    className="glass-input w-full h-8 px-2 text-xs font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                    {isHe ? 'הפסקה (דק׳)' : 'Break (min)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={breakMinutes}
                    data-testid="timer-custom-break"
                    onChange={(e) => applyBreakMinutes(Number(e.target.value))}
                    className="glass-input w-full h-8 px-2 text-xs font-mono-num"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoBreak}
                    onChange={(e) => setAutoBreak(e.target.checked)}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>{isHe ? 'מעבר אוטומטי להפסקה' : 'Auto-start break'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    const nextPhase: PomodoroPhase = phase === 'focus' ? 'break' : 'focus';
                    setPhase(nextPhase);
                    setRemainingSec((nextPhase === 'focus' ? focusMinutes : breakMinutes) * 60);
                  }}
                  className="text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {phase === 'focus' ? (isHe ? 'להפסקה' : 'Take break') : isHe ? 'למיקוד' : 'Back to focus'}
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              data-testid="study-timer-start"
              className="glass-tile-primary flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? copy.timerPause : copy.timerStart}</span>
            </button>
            {mode === 'stopwatch' && (
              <button
                type="button"
                onClick={handleAddLap}
                disabled={elapsedSec <= 0}
                data-testid="study-timer-lap"
                title={isHe ? 'הוסף הקפה' : 'Record lap'}
                aria-label={isHe ? 'הוסף הקפה' : 'Record lap'}
                className="glass-tile inline-flex items-center justify-center gap-1 px-2.5 min-h-[36px] text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                style={{ color: 'var(--text-primary)' }}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{isHe ? 'פיצול' : 'Lap'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              aria-label={copy.timerReset}
              title={copy.timerReset}
              className="glass-tile inline-flex items-center justify-center min-w-[36px] min-h-[36px] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Stopwatch Laps List */}
          {mode === 'stopwatch' && laps.length > 0 && (
            <div
              data-testid="study-timer-laps"
              className="max-h-28 overflow-y-auto border-t pt-2 space-y-1 text-[11px] font-mono-num"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {laps.map((lap) => (
                <div key={lap.id} className="flex items-center justify-between gap-2 px-1">
                  <span style={{ color: 'var(--text-muted)' }}>#{lap.id}</span>
                  <span>+{formatTimerSeconds(lap.splitSec)}</span>
                  <span className="font-semibold">{formatTimerSeconds(lap.totalSec)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Daily Study Summary Footer */}
          <div
            className="border-t pt-2 flex items-center justify-between text-[11px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
          >
            <span>{isHe ? 'סה״כ לימוד היום' : 'Studied today'}</span>
            <span className="font-mono-num font-semibold" style={{ color: 'var(--text-primary)' }}>
              {dailyMinutes >= 60
                ? `${Math.floor(dailyMinutes / 60)}h ${dailyMinutes % 60}m`
                : `${dailyMinutes}m`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
