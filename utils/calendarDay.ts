import { DepartmentSchedule, DayScheduleOverride, Fichaje, FichajeAdjustment, FichajeAdjustmentStatus, FichajeDayStats } from '../types';

/** Same default as the app when a department has no schedule (full-time day). */
export const DEFAULT_DAILY_HOURS = 8;

const WEEKDAY_FIELDS = [
    'scheduleDomingo', 'scheduleLunes', 'scheduleMartes', 'scheduleMiercoles',
    'scheduleJueves', 'scheduleViernes', 'scheduleSabado',
] as const;

const toMinutes = (hhmm?: string | null): number | null => {
    if (!hhmm) return null;
    const [h, m] = hhmm.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

/** Hours between the start and end of a (possibly split) day schedule. */
export const scheduleHours = (s?: {
    horaEntrada?: string | null; horaSalida?: string | null;
    horaEntradaTarde?: string | null; horaSalidaMañana?: string | null;
} | null): number => {
    if (!s) return 0;
    const start = toMinutes(s.horaEntrada);
    const end = toMinutes(s.horaSalida);
    if (start === null || end === null) return 0;
    const lunchStart = toMinutes(s.horaSalidaMañana);
    const lunchEnd = toMinutes(s.horaEntradaTarde);
    const gap = lunchStart !== null && lunchEnd !== null && lunchEnd > lunchStart ? lunchEnd - lunchStart : 0;
    const minutes = (end >= start ? end - start : end + 24 * 60 - start) - gap;
    return Math.max(0, minutes) / 60;
};

/**
 * Hours a person is expected to work on a date. A day with fichajes uses the schedule the server
 * resolved for it; otherwise the department schedule (per-day override first). Weekends are
 * only counted when the schedule says so.
 */
export const expectedHoursFor = (date: Date, stats?: FichajeDayStats, schedule?: DepartmentSchedule | null): number => {
    if (stats?.daySchedule) return scheduleHours(stats.daySchedule);
    if (!schedule) {
        const weekend = date.getDay() === 0 || date.getDay() === 6;
        return weekend ? 0 : DEFAULT_DAILY_HOURS;
    }
    const override = schedule[WEEKDAY_FIELDS[date.getDay()]] as DayScheduleOverride | null | undefined;
    if (override && typeof override === 'object') {
        if (override.dayOff) return 0;
        return scheduleHours({
            horaEntrada: override.horaEntrada || schedule.horaEntrada,
            horaSalida: override.horaSalida || schedule.horaSalida,
            horaEntradaTarde: override.horaEntradaTarde !== undefined ? override.horaEntradaTarde : schedule.horaEntradaTarde,
            horaSalidaMañana: override.horaSalidaMañana !== undefined ? override.horaSalidaMañana : schedule.horaSalidaMañana,
        });
    }
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    return weekend ? 0 : scheduleHours(schedule);
};

/** Same margin as the server (OPEN_ENTRY_MAX_HOURS): an open entry younger than this is a shift in progress. */
export const OPEN_ENTRY_MAX_HOURS = 16;

/** The day's last fichaje when it is an entry still in progress (also a night shift started yesterday). */
export const liveEntry = (stats: FichajeDayStats | undefined, now: Date = new Date()): Fichaje | null => {
    const last = stats?.fichajes?.[stats.fichajes.length - 1];
    if (!last || last.tipo !== 'ENTRADA') return null;
    const ageMs = now.getTime() - new Date(last.timestamp).getTime();
    return ageMs > 0 && ageMs <= OPEN_ENTRY_MAX_HOURS * 3_600_000 ? last : null;
};

/**
 * Worked hours of a day. The server only adds closed pairs, so an open entry is counted up to now
 * (or to midnight when it started on an earlier day: the rest belongs to the next day).
 */
export const workedHours = (stats: FichajeDayStats | undefined, now: Date = new Date(), _isToday = false): number => {
    if (!stats) return 0;
    const open = liveEntry(stats, now);
    if (!open) return stats.horasTrabajadas;
    const start = new Date(open.timestamp);
    const nextMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    const end = now < nextMidnight ? now : nextMidnight;
    return stats.horasTrabajadas + Math.max(0, (end.getTime() - start.getTime()) / 3_600_000);
};

/** "8:34" (cells). */
export const formatHM = (hours: number): string => {
    const total = Math.max(0, Math.round(hours * 60));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** "111h 52m" (summaries). */
export const formatHoursMinutes = (hours: number): string => {
    const total = Math.max(0, Math.round(hours * 60));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}m`;
};

export interface EntryPair {
    /** Null for the exit that closes a night shift started the previous day. */
    entrada: Fichaje | null;
    salida: Fichaje | null;
    /** Hours of the pair; an open entry counts up to `now`, a carried exit from midnight. */
    hours: number;
}

/** ENTRADA→SALIDA pairs of a day, in order. An entry without exit stays open. */
export const pairFichajes = (fichajes: Fichaje[], now: Date = new Date()): EntryPair[] => {
    const sorted = [...fichajes].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const pairs: EntryPair[] = [];
    for (let i = 0; i < sorted.length; i++) {
        const f = sorted[i];
        if (f.tipo === 'SALIDA') {
            // Exit with no entry earlier the same day: it closes yesterday's night shift
            if (i === 0) {
                const t = new Date(f.timestamp);
                const midnight = new Date(t.getFullYear(), t.getMonth(), t.getDate());
                pairs.push({ entrada: null, salida: f, hours: Math.max(0, (t.getTime() - midnight.getTime()) / 3_600_000) });
            }
            continue;
        }
        const next = sorted[i + 1];
        const salida = next && next.tipo === 'SALIDA' ? next : null;
        const end = salida ? new Date(salida.timestamp).getTime() : now.getTime();
        pairs.push({ entrada: f, salida, hours: Math.max(0, (end - new Date(f.timestamp).getTime()) / 3_600_000) });
        if (salida) i++;
    }
    return pairs;
};

/** Requests to add a whole forgotten day (no clock-ins) whose entry falls on `date` (local time). */
export const addDayRequestsOn = (adjustments: FichajeAdjustment[], date: Date): FichajeAdjustment[] =>
    adjustments.filter(a => {
        if (a.kind !== 'ADD_DAY') return false;
        const d = new Date(a.requestedTimestamp);
        return d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth() && d.getDate() === date.getDate();
    });

/** An adjustment (pending or approved) already covers one of the day's fichajes. */
const hasActiveAdjustment = (stats: FichajeDayStats, adjustments: FichajeAdjustment[]) =>
    stats.fichajes.some(f => adjustments.some(a => a.fichajeId === f.id &&
        (a.status === FichajeAdjustmentStatus.PENDING || a.status === FichajeAdjustmentStatus.APPROVED)));

/**
 * Issues of a day that still need action: late arrival, early departure or an entry left open
 * on a past day, with no adjustment request already sent for it.
 */
export const hasUnresolvedIssue = (stats: FichajeDayStats | undefined, adjustments: FichajeAdjustment[], isToday: boolean, now: Date = new Date()): boolean => {
    if (!stats || stats.fichajes.length === 0) return false;
    // A shift still in progress (e.g. started last night) is not an incident yet
    if (liveEntry(stats, now)) return false;
    const incomplete = !isToday && !stats.isComplete;
    if (!(stats.isLate || stats.isEarlyDeparture || incomplete)) return false;
    return !hasActiveAdjustment(stats, adjustments);
};

/** More than 15 minutes over the scheduled hours. */
export const isOvertime = (worked: number, expected: number): boolean => expected > 0 && worked - expected > 0.25;
