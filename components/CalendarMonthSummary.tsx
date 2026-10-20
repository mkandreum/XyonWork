import React from 'react';
import { formatHoursMinutes } from '../utils/calendarDay';

interface CalendarMonthSummaryProps {
    /** Hours worked in the month (today's open entry included). */
    workedHours: number;
    /** Hours the schedule expects for the whole month, absences excluded. */
    scheduledHours: number;
    daysWorked: number;
    /** Working days of the month (schedule days not covered by an absence). */
    workingDays: number;
    /** Hours above the daily schedule, summed. */
    overtimeHours: number;
}

const Tile: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone: string }> = ({ label, value, hint, tone }) => (
    <div className={`rounded-control p-3.5 ${tone}`}>
        <p className="text-2xs font-extrabold uppercase tracking-wider opacity-70">{label}</p>
        <p className="mt-1.5 font-display font-black text-xl xl:text-2xl leading-none tracking-tight tabular-nums whitespace-nowrap">{value}</p>
        {hint && <p className="mt-1 text-xs font-semibold opacity-70">{hint}</p>}
    </div>
);

/** Month totals under the calendar: worked vs scheduled hours, days worked and daily average. */
export const CalendarMonthSummary: React.FC<CalendarMonthSummaryProps> = ({ workedHours, scheduledHours, daysWorked, workingDays, overtimeHours }) => {
    const pct = scheduledHours > 0 ? Math.min(100, Math.round((workedHours / scheduledHours) * 100)) : 0;
    const average = daysWorked > 0 ? workedHours / daysWorked : 0;

    return (
        <section className="card p-4 sm:p-5" aria-label="Resumen del mes">
            <div className="grid grid-cols-2 gap-2.5">
                <Tile label="Horas totales" value={formatHoursMinutes(workedHours) || '0h'} tone="bg-lime text-ink" />
                <Tile label="Horas programadas" value={formatHoursMinutes(scheduledHours) || '0h'} tone="bg-slate-100 dark:bg-slate-800 text-ink dark:text-white" />
            </div>
            <div
                className="mt-3 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Horas trabajadas sobre programadas"
            >
                <div className="h-full rounded-full bg-blue-600 transition-[width] duration-700 ease-spring" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{pct}% de las horas del mes</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Tile
                    label="Días trabajados"
                    value={<>{daysWorked}<span className="text-base font-bold opacity-60"> / {workingDays}</span></>}
                    tone="bg-lilac-soft dark:bg-lilac/20 text-ink dark:text-white"
                />
                <Tile
                    label="Media / día"
                    value={formatHoursMinutes(average) || '0h'}
                    hint={overtimeHours > 0.01 ? `+${formatHoursMinutes(overtimeHours)} extra` : undefined}
                    tone="bg-sun-soft dark:bg-sun/20 text-ink dark:text-white"
                />
            </div>
        </section>
    );
};
