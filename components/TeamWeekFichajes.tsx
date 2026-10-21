import React from 'react';
import { Users, ChevronRight } from 'lucide-react';
import { LoadingState, EmptyState, ErrorState } from './PageState';
import { TeamEmployeeWeek, summarizeDay, isoDay } from '../hooks/useTeamWeek';

const formatTime = (timestamp?: string) => {
    if (!timestamp) return '--:--';
    return new Date(timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
};

export const formatHours = (h: number) => {
    if (!h) return '0 h';
    const whole = Math.floor(h);
    const min = Math.round((h - whole) * 60);
    return min ? `${whole} h ${String(min).padStart(2, '0')} min` : `${whole} h`;
};

/** 46:02 h — short enough for a stat tile. */
export const formatHoursClock = (h: number) => {
    const whole = Math.floor(h);
    return `${whole}:${String(Math.round((h - whole) * 60)).padStart(2, '0')} h`;
};

type DaySummary = ReturnType<typeof summarizeDay>;
type Tone = 'ok' | 'issue' | 'open' | 'live' | 'empty';

/** How a day reads at a glance: incident (coral), missing exit (sun), shift running today (lilac), fine (lime). */
const dayTone = (s: DaySummary, isToday: boolean): Tone => {
    if (s.fichajes.length === 0) return 'empty';
    if (s.hasIssues) return 'issue';
    const closed = s.info ? s.info.isComplete : s.entradas.length === s.salidas.length;
    if (closed) return 'ok';
    return isToday ? 'live' : 'open';
};

const TONE_STYLE: Record<Tone, { box: string; label: string }> = {
    ok: { box: 'bg-lime-soft border-lime-ink/30 dark:bg-lime/10 dark:border-lime/30', label: '' },
    issue: { box: 'bg-coral-soft border-coral-ink/30 dark:bg-coral/15 dark:border-coral/40', label: 'Incidencia' },
    open: { box: 'bg-sun-soft border-sun-ink/30 dark:bg-sun/15 dark:border-sun/40', label: 'Falta la salida' },
    live: { box: 'bg-lilac-soft border-lilac-ink/30 dark:bg-lilac/15 dark:border-lilac/40', label: 'En curso' },
    empty: { box: 'border-transparent', label: '' },
};

export type OpenDay = (employee: TeamEmployeeWeek, day: Date) => void;

interface TeamWeekFichajesProps {
    weekData: TeamEmployeeWeek[];
    weekDays: Date[];
    loading: boolean;
    error?: string | null;
    onRetry?: () => void;
    onOpenDay: OpenDay;
}

/** The punches of a day as "entry – exit" lines; the one that caused an incident is bold coral. */
const PairLines: React.FC<{ summary: DaySummary; max?: number }> = ({ summary, max = 3 }) => {
    const shown = summary.pairs.slice(0, max);
    const hidden = summary.pairs.length - shown.length;
    return (
        <div className="space-y-0.5">
            {shown.map((p, i) => (
                <p key={i} className="font-mono text-xs tabular-nums text-ink dark:text-slate-100 whitespace-nowrap">
                    <span className={p.entrada?.isLate ? 'font-black text-coral-ink dark:text-coral' : ''}>{p.entrada ? formatTime(p.entrada.timestamp) : '··:··'}</span>
                    <span className="mx-1 text-slate-500" aria-hidden="true">–</span>
                    <span className={p.salida?.isEarlyDeparture ? 'font-black text-coral-ink dark:text-coral' : ''}>{p.salida ? formatTime(p.salida.timestamp) : '--:--'}</span>
                </p>
            ))}
            {hidden > 0 && <p className="text-2xs font-bold text-slate-500">+{hidden} más</p>}
        </div>
    );
};

const describe = (employee: TeamEmployeeWeek, day: Date, s: DaySummary, tone: Tone) => {
    const date = day.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    if (tone === 'empty') return `${employee.userName}, ${date}: sin fichajes. Abrir el día`;
    return `${employee.userName}, ${date}: ${formatHours(s.hours)}${TONE_STYLE[tone].label ? `, ${TONE_STYLE[tone].label.toLowerCase()}` : ''}. Abrir el día`;
};

export const TeamWeekFichajes: React.FC<TeamWeekFichajesProps> = ({ weekData, weekDays, loading, error, onRetry, onOpenDay }) => {
    if (loading) return <div className="card"><LoadingState label="Cargando fichajes..." /></div>;
    if (error) return <div className="card"><ErrorState message={error} onRetry={onRetry} /></div>;
    if (weekData.length === 0) {
        return (
            <div className="card">
                <EmptyState icon={<Users size={40} />} title="No hay empleados en este departamento" hint="Cuando se asignen personas al departamento, sus fichajes aparecerán aquí." />
            </div>
        );
    }

    const todayStr = isoDay(new Date());

    return (
        <>
            <div className="card hidden md:block overflow-hidden animate-slide-up delay-150">
                <div className="overflow-x-auto">
                    <table className="w-full border-separate border-spacing-0">
                        <thead>
                            <tr>
                                <th scope="col" className="sticky left-0 z-10 bg-white dark:bg-slate-900 min-w-[12rem]">Empleado</th>
                                {weekDays.map(day => {
                                    const isToday = isoDay(day) === todayStr;
                                    const weekend = day.getDay() === 0 || day.getDay() === 6;
                                    return (
                                        <th scope="col" key={day.toISOString()} className="!px-2 text-center">
                                            <div className={`inline-flex flex-col items-center rounded-full px-3 py-1 ${isToday ? 'bg-ink text-paper dark:bg-paper dark:text-ink' : weekend ? 'text-slate-400' : ''}`}>
                                                <span className="capitalize">{day.toLocaleDateString('es-ES', { weekday: 'short' })}</span>
                                                <span className="font-black text-base leading-none">{day.getDate()}</span>
                                            </div>
                                        </th>
                                    );
                                })}
                                <th scope="col" className="text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {weekData.map(employee => (
                                <tr key={employee.userId}>
                                    <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                                        <p className="font-extrabold text-ink dark:text-white">{employee.userName}</p>
                                        {employee.active === false ? <p className="text-xs text-slate-500">Desactivado</p> : employee.position ? <p className="text-xs text-slate-500">{employee.position}</p> : null}
                                    </td>
                                    {weekDays.map(day => {
                                        const summary = summarizeDay(employee, day);
                                        const tone = dayTone(summary, isoDay(day) === todayStr);
                                        const style = TONE_STYLE[tone];
                                        return (
                                            <td key={day.toISOString()} className="!px-1.5 !py-2 align-top border-t border-slate-200 dark:border-slate-800">
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenDay(employee, day)}
                                                    aria-label={describe(employee, day, summary, tone)}
                                                    className={`press w-full min-h-[4.25rem] rounded-control border-thick px-2.5 py-2 text-left transition-colors hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${style.box}`}
                                                >
                                                    {tone === 'empty' ? (
                                                        <span className="block text-center text-slate-500 dark:text-slate-500" aria-hidden="true">—</span>
                                                    ) : (
                                                        <>
                                                            <PairLines summary={summary} />
                                                            <p className="mt-1 text-2xs font-extrabold text-slate-600 dark:text-slate-300">{formatHours(summary.hours)}{style.label && <span className="ml-1 text-coral-ink dark:text-slate-200">· {style.label}</span>}</p>
                                                        </>
                                                    )}
                                                </button>
                                            </td>
                                        );
                                    })}
                                    <td className="text-right align-middle border-t border-slate-200 dark:border-slate-800">
                                        <span className="font-display font-black text-lg tracking-tight tabular-nums">{formatHours(employee.totalHours)}</span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="md:hidden space-y-4 animate-slide-up delay-150">
                {weekData.map(employee => (
                    <section key={employee.userId} className="card p-4" aria-label={employee.userName}>
                        <div className="flex items-center justify-between gap-3 mb-3">
                            <h3 className="font-extrabold text-ink dark:text-white truncate">{employee.userName}</h3>
                            <span className="chip bg-ink text-paper dark:bg-paper dark:text-ink shrink-0">{formatHours(employee.totalHours)}</span>
                        </div>
                        <ul className="space-y-2">
                            {weekDays.map(day => {
                                const summary = summarizeDay(employee, day);
                                const tone = dayTone(summary, isoDay(day) === todayStr);
                                if (tone === 'empty') return null;
                                const style = TONE_STYLE[tone];
                                return (
                                    <li key={day.toISOString()}>
                                        <button type="button" onClick={() => onOpenDay(employee, day)} aria-label={describe(employee, day, summary, tone)}
                                            className={`press w-full flex items-center gap-3 rounded-control border-thick px-3 py-2.5 text-left ${style.box}`}>
                                            <span className="w-12 shrink-0 text-center leading-tight">
                                                <span className="block text-2xs font-extrabold capitalize text-slate-600 dark:text-slate-300">{day.toLocaleDateString('es-ES', { weekday: 'short' })}</span>
                                                <span className="block font-display font-black text-xl">{day.getDate()}</span>
                                            </span>
                                            <span className="flex-1 min-w-0">
                                                <PairLines summary={summary} />
                                                <span className="block mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">{formatHours(summary.hours)}{style.label && ` · ${style.label}`}</span>
                                            </span>
                                            <ChevronRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {weekDays.every(d => summarizeDay(employee, d).fichajes.length === 0) && (
                            <p className="text-sm text-slate-500 dark:text-slate-400">Sin fichajes esta semana.</p>
                        )}
                    </section>
                ))}
            </div>
        </>
    );
};
