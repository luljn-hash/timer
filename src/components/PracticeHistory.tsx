import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { PracticeLogEntry } from '../types/breathing';

interface PracticeHistoryProps {
  entries: PracticeLogEntry[];
  onClearHistory: () => void;
}

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMinutesShort(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  if (mins <= 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

function formatEntryTime(iso: string, todayKey: string, dateKey: string): string {
  try {
    const dt = new Date(iso);
    const time = dt.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    if (dateKey === todayKey) return `Hoy · ${time}`;
    const day = dt.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    return `${day} · ${time}`;
  } catch {
    return dateKey;
  }
}

export function computeTodaySeconds(entries: PracticeLogEntry[]): number {
  const todayKey = getLocalDateKey();
  return entries.reduce((sum, e) => (e.dateKey === todayKey ? sum + e.totalSeconds : sum), 0);
}

function computeStreakDays(entries: PracticeLogEntry[]): number {
  if (entries.length === 0) return 0;
  const days = new Set(entries.map((e) => e.dateKey));
  const cursor = new Date();
  const todayKey = getLocalDateKey(cursor);
  if (!days.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(getLocalDateKey(cursor))) return 0;
  }
  let streak = 0;
  while (days.has(getLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const PracticeHistory: React.FC<PracticeHistoryProps> = ({ entries, onClearHistory }) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const todayKey = getLocalDateKey();

  const stats = useMemo(() => {
    const todayEntries = entries.filter((e) => e.dateKey === todayKey);
    const todaySec = todayEntries.reduce((s, e) => s + e.totalSeconds, 0);
    const todayCycles = todayEntries.reduce((s, e) => s + e.cyclesCompleted, 0);
    const totalSec = entries.reduce((s, e) => s + e.totalSeconds, 0);
    const streak = computeStreakDays(entries);
    return { todaySec, todayCycles, totalSec, streak, totalSessions: entries.length };
  }, [entries, todayKey]);

  const recentEntries = entries.slice(0, 8);

  return (
    <div className="space-y-3.5">
      {/* Compact metrics row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-[#232321] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#A8A89F]">Hoy</div>
          <div className="text-sm font-semibold font-mono-tabular text-[#A8D8B9]">
            {formatMinutesShort(stats.todaySec)}
          </div>
          <div className="text-[11px] font-mono-tabular text-[#8E8E85]">
            {stats.todayCycles} ciclos
          </div>
        </div>

        <div className="rounded-lg bg-[#232321] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#A8A89F]">Racha</div>
          <div className="text-sm font-semibold font-mono-tabular text-[#F3F2EA]">
            {stats.streak} {stats.streak === 1 ? 'día' : 'días'}
          </div>
          <div className="text-[11px] font-mono-tabular text-[#8E8E85]">
            {stats.totalSessions} {stats.totalSessions === 1 ? 'sesión' : 'sesiones'}
          </div>
        </div>

        <div className="rounded-lg bg-[#232321] border border-white/10 px-2.5 py-2">
          <div className="text-[11px] text-[#A8A89F]">Acumulado</div>
          <div className="text-sm font-semibold font-mono-tabular text-[#F3F2EA]">
            {formatMinutesShort(stats.totalSec)}
          </div>
          <div className="text-[11px] text-[#8E8E85]">registrado</div>
        </div>
      </div>

      {/* Recent sessions list */}
      {recentEntries.length === 0 ? (
        <p className="text-xs text-[#8E8E85] leading-relaxed">
          Al terminar una sesión con <strong>Finalizar</strong> o desde el aviso cada 5 ciclos, se
          guardará aquí tu registro diario.
        </p>
      ) : (
        <div className="space-y-2">
          <ul className="divide-y divide-white/[0.06] rounded-lg bg-[#232321] border border-white/10 overflow-hidden">
            {recentEntries.map((entry) => (
              <li
                key={entry.id}
                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-[#E2E1D5] truncate">
                    {formatEntryTime(entry.completedAt, todayKey, entry.dateKey)}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#8E8E85]">
                    Inhala {entry.startInhale}s
                    {entry.peakInhale !== entry.startInhale ? ` → ${entry.peakInhale}s` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-tabular">
                  <div className="text-[#A8D8B9] font-medium">
                    {formatMinutesShort(entry.totalSeconds)}
                  </div>
                  <div className="text-[11px] text-[#8E8E85]">
                    {entry.cyclesCompleted} {entry.cyclesCompleted === 1 ? 'ciclo' : 'ciclos'}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-end gap-2">
            {confirmClear ? (
              <>
                <span className="text-[11px] text-[#F2A6A6]">¿Borrar todo el historial?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="px-2 py-1 rounded bg-[#F2A6A6]/20 hover:bg-[#F2A6A6]/30 text-[#F2A6A6] text-[11px] font-medium transition-colors cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded hover:bg-white/[0.06] text-[#A8A89F] text-[11px] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#8E8E85] hover:text-[#F2A6A6] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Borrar historial</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
