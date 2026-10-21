import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fichajeService } from '../services/api';
import { toLocalISODate } from '../utils/dateUtils';

export interface TeamFichaje {
    id: string;
    tipo: 'ENTRADA' | 'SALIDA';
    timestamp: string;
    date: string;
    source?: string | null;
    workMode?: string | null;
    /** This very punch is the late arrival / early departure of its day. */
    isLate?: boolean;
    isEarlyDeparture?: boolean;
    hasNotification: boolean;
    notificationRead: boolean;
    [key: string]: any;
}

export interface TeamDayInfo {
    hours: number;
    isComplete: boolean;
    isLate: boolean;
    isEarlyDeparture: boolean;
    message: string;
}

export interface TeamEmployeeWeek {
    userId: string;
    userName: string;
    active?: boolean;
    position?: string | null;
    fichajes: TeamFichaje[];
    /** Server-side summary per day (YYYY-MM-DD): hours worked and completeness. */
    days: Record<string, TeamDayInfo>;
    totalHours: number;
}

/** Monday-first week (7 days), shifted by `weekOffset` weeks from the current one. */
export const getWeekDays = (weekOffset: number): Date[] => {
    const today = new Date();
    const currentDay = today.getDay();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (currentDay === 0 ? 6 : currentDay - 1) + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
};

/** ISO date (yyyy-mm-dd, local) used to bucket fichajes by day. */
export const isoDay = (date: Date | string) => toLocalISODate(date);

export interface PunchPair { entrada?: TeamFichaje; salida?: TeamFichaje }

/**
 * Pairs punches in order: each ENTRADA with the SALIDA that closes it. A SALIDA with no entry
 * in the list closes a night shift that began the day before; an ENTRADA with no exit is still open.
 */
export const pairPunches = (fichajes: TeamFichaje[]): PunchPair[] => {
    const sorted = [...fichajes].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const pairs: PunchPair[] = [];
    let open: PunchPair | null = null;
    for (const f of sorted) {
        if (f.tipo === 'ENTRADA') {
            open = { entrada: f };
            pairs.push(open);
        } else if (open) {
            open.salida = f;
            open = null;
        } else {
            pairs.push({ salida: f });
        }
    }
    return pairs;
};

/** Fichajes of one employee for one day, split into entries/exits plus flags. */
export const summarizeDay = (employee: TeamEmployeeWeek, day: Date) => {
    const dayStr = isoDay(day);
    const fichajes = (employee.fichajes || []).filter(f => f.timestamp && isoDay(f.timestamp) === dayStr);
    const info = employee.days?.[dayStr];
    return {
        dayStr,
        fichajes,
        pairs: pairPunches(fichajes),
        entradas: fichajes.filter(f => f.tipo === 'ENTRADA'),
        salidas: fichajes.filter(f => f.tipo === 'SALIDA'),
        info,
        hours: info?.hours ?? 0,
        hasIssues: fichajes.some(f => f.isLate || f.isEarlyDeparture),
        hasNotification: fichajes.some(f => f.hasNotification),
        notificationRead: fichajes.some(f => f.notificationRead),
    };
};

const toEmployee = (userGroup: any): TeamEmployeeWeek => {
    const days: Record<string, TeamDayInfo> = {};
    let totalHours = 0;
    const fichajes: TeamFichaje[] = userGroup.fichajes.flatMap((dayGroup: any) => {
        days[dayGroup.date] = {
            hours: dayGroup.horasTrabajadas || 0,
            isComplete: !!dayGroup.isComplete,
            isLate: !!dayGroup.isLate,
            isEarlyDeparture: !!dayGroup.isEarlyDeparture,
            message: dayGroup.validationMessage || '',
        };
        totalHours += dayGroup.horasTrabajadas || 0;
        const late: string[] | undefined = dayGroup.lateFichajeIds;
        const early: string[] | undefined = dayGroup.earlyFichajeIds;
        return dayGroup.fichajes.map((f: any): TeamFichaje => {
            const notifications = f.lateNotifications || [];
            return {
                ...f,
                date: dayGroup.date,
                // Only the punch that causes the incident is highlighted (older servers: the whole day)
                isLate: late ? late.includes(f.id) : !!dayGroup.isLate,
                isEarlyDeparture: early ? early.includes(f.id) : !!dayGroup.isEarlyDeparture,
                hasNotification: notifications.length > 0,
                notificationRead: notifications.some((n: any) => n.leido),
            };
        });
    });
    return {
        userId: userGroup.user.id,
        userName: userGroup.user.name,
        active: userGroup.user.active,
        position: userGroup.user.position,
        fichajes,
        days,
        totalHours: Math.round(totalHours * 100) / 100,
    };
};

/** Loads the department's fichajes for the week `weekOffset` weeks away from the current one. */
export const useTeamWeek = (department: string | undefined, weekOffset: number) => {
    const [weekData, setWeekData] = useState<TeamEmployeeWeek[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const requestId = useRef(0);

    const weekDays = useMemo(() => getWeekDays(weekOffset), [weekOffset]);
    const weekStart = isoDay(weekDays[0]);

    const load = useCallback(async () => {
        const id = ++requestId.current;
        setLoading(true);
        setError(null);
        try {
            if (department) {
                const response = await fichajeService.getDepartmentWeek(department, weekStart);
                if (id !== requestId.current) return; // a newer week was requested meanwhile
                setWeekData(response && response.users ? response.users.map(toEmployee) : []);
            } else {
                setWeekData([]);
            }
        } catch (err: any) {
            if (id !== requestId.current) return;
            console.error('Error loading week data:', err);
            setWeekData([]);
            setError(err?.response?.data?.error || 'No se pudieron cargar los fichajes del equipo');
        } finally {
            if (id === requestId.current) setLoading(false);
        }
    }, [department, weekStart]);

    useEffect(() => { void load(); }, [load]);

    return { weekData, weekDays, loading, error, reload: load };
};
