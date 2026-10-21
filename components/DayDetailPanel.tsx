import React from 'react';
import { X, Pencil, Clock, AlertTriangle, ArrowRight, BellRing, CalendarPlus } from 'lucide-react';
import { Fichaje, FichajeAdjustment, FichajeAdjustmentStatus, FichajeDayStats } from '../types';
import { addDayRequestsOn, formatHoursMinutes, liveEntry, pairFichajes } from '../utils/calendarDay';

interface DayDetailPanelProps {
    date: Date;
    /** Label of the day's badge (vacation type, incident, ok...), if any. */
    badgeLabel?: string;
    badgeDetail?: string;
    stats?: FichajeDayStats;
    adjustments: FichajeAdjustment[];
    /** Hours worked that day (an open entry counts up to now when the day is today). */
    workedHours?: number;
    /** Hours the schedule expects for that day. */
    expectedHours?: number;
    onAdjust?: (fichaje: Fichaje) => void;
    /** Remind the reviewers of a pending adjustment request. */
    onRemind?: (adjustment: FichajeAdjustment) => void;
    /** Open entry without exit: ask a manager to add the exit. */
    onRequestExit?: (entry: Fichaje) => void;
    /** Day with no clock-ins: ask a manager to add the whole day. */
    onRequestDay?: (date: Date) => void;
    /** Extra action for the selected day (today: clock in/out). */
    dayAction?: React.ReactNode;
    onClose: () => void;
}

const formatTime = (timestamp: string) =>
    new Date(timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

const ADJUSTMENT_STYLE: Record<string, { label: string; className: string }> = {
    [FichajeAdjustmentStatus.PENDING]: { label: 'Esperando aprobación del responsable', className: 'bg-sun-soft text-sun-ink dark:bg-amber-900/30 dark:text-amber-300' },
    [FichajeAdjustmentStatus.APPROVED]: { label: 'Ajuste aprobado', className: 'bg-lime-soft text-lime-ink dark:bg-green-900/30 dark:text-green-300' },
    [FichajeAdjustmentStatus.REJECTED]: { label: 'Ajuste rechazado', className: 'bg-coral-soft text-coral-ink dark:bg-red-900/30 dark:text-red-300' },
};

/** A clock time that can be adjusted (pencil) when the plan allows requests. */
const TimeButton: React.FC<{ fichaje: Fichaje; request?: FichajeAdjustment; onAdjust?: (f: Fichaje) => void }> = ({ fichaje, request, onAdjust }) => {
    const canAdjust = !!onAdjust && (!request || request.status !== FichajeAdjustmentStatus.PENDING);
    const time = formatTime(fichaje.timestamp);
    if (!canAdjust) {
        return <span className="font-display font-black text-lg tabular-nums text-ink dark:text-white">{time}</span>;
    }
    return (
        <button
            type="button"
            onClick={() => onAdjust!(fichaje)}
            aria-label={`Solicitar ajuste del fichaje de ${time}`}
            title="Solicitar ajuste"
            className="press group inline-flex items-center gap-1.5 rounded-control px-2 py-1 -mx-2 underline decoration-dotted decoration-slate-400 underline-offset-4 hover:bg-lime-soft dark:hover:bg-blue-900/30"
        >
            <span className="font-display font-black text-lg tabular-nums text-ink dark:text-white">{time}</span>
            <Pencil size={15} className="text-slate-500 group-hover:text-ink" aria-hidden="true" />
        </button>
    );
};

/** Details of the selected calendar day: status, entry/exit sessions, adjustment requests and the total. */
export const DayDetailPanel: React.FC<DayDetailPanelProps> = ({
    date, badgeLabel, badgeDetail, stats, adjustments, workedHours, expectedHours, onAdjust, onRemind, onRequestExit, onRequestDay, dayAction, onClose,
}) => {
    const fichajes = stats?.fichajes ?? [];
    const pairs = pairFichajes(fichajes);
    // A shift still in progress is not a forgotten exit: no "incomplete" tag or exit request for it
    const inProgress = !!liveEntry(stats);
    const lastPair = pairs[pairs.length - 1];
    const openEntry = !inProgress && lastPair && lastPair.entrada && !lastPair.salida ? lastPair.entrada : null;
    const issues = [
        stats?.isLate && 'Entrada tarde',
        stats?.isEarlyDeparture && 'Salida temprana',
        stats && fichajes.length > 0 && !stats.isComplete && !inProgress && 'Registro incompleto',
    ].filter(Boolean) as string[];
    const total = workedHours ?? stats?.horasTrabajadas ?? 0;
    // A whole forgotten day: past (or today's) day with no clock-ins, within the 60 days the server accepts
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const ageDays = Math.round((todayStart.getTime() - dayStart.getTime()) / 86400000);
    const dayRequests = addDayRequestsOn(adjustments, date);
    const hasPendingDay = dayRequests.some(a => a.status === FichajeAdjustmentStatus.PENDING);
    const canRequestDay = !!onRequestDay && fichajes.length === 0 && ageDays >= 0 && ageDays <= 60 && !hasPendingDay;

    return (
        <section className="card p-4 sm:p-5 animate-fade-in" aria-label="Detalle del día">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="font-display font-black text-lg sm:text-xl tracking-tight uppercase text-ink dark:text-white">
                        {date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </h3>
                    {badgeLabel && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                            {badgeLabel}{badgeDetail && !badgeLabel.toLowerCase().includes(badgeDetail.toLowerCase()) ? ` · ${badgeDetail}` : ''}
                        </p>
                    )}
                </div>
                <button onClick={onClose} aria-label="Cerrar detalle" className="press w-10 h-10 -m-1 grid place-items-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <X size={18} />
                </button>
            </div>

            {issues.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                    {issues.map(issue => (
                        <li key={issue} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-sun-soft text-sun-ink dark:bg-amber-900/30 dark:text-amber-300">
                            <AlertTriangle size={12} aria-hidden="true" />{issue}
                        </li>
                    ))}
                </ul>
            )}

            {stats?.daySchedule && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <Clock size={14} aria-hidden="true" />
                    Horario previsto: {stats.daySchedule.horaEntrada} - {stats.daySchedule.horaSalida}
                </p>
            )}

            {pairs.length > 0 ? (
                <ul className="mt-4 flex flex-col gap-2">
                    {pairs.map(p => {
                        const reqIn = p.entrada ? adjustments.find(a => a.fichajeId === p.entrada!.id) : undefined;
                        const reqOut = p.salida ? adjustments.find(a => a.fichajeId === p.salida!.id) : undefined;
                        const request = reqIn || reqOut;
                        const style = request ? ADJUSTMENT_STYLE[request.status] : undefined;
                        const pending = request?.status === FichajeAdjustmentStatus.PENDING;
                        return (
                            <li
                                key={(p.entrada ?? p.salida)!.id}
                                className={`rounded-control border-l-4 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 ${pending ? 'border-sun' : p.salida ? 'border-lime' : 'border-blue-600'}`}
                                data-carried={p.entrada ? undefined : 'true'}
                            >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    {p.entrada
                                        ? <TimeButton fichaje={p.entrada} request={reqIn} onAdjust={onAdjust} />
                                        : <span className="text-sm font-bold text-slate-500 dark:text-slate-400">Turno de ayer</span>}
                                    <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                                    {p.salida
                                        ? <TimeButton fichaje={p.salida} request={reqOut} onAdjust={onAdjust} />
                                        : <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" aria-hidden="true" />En curso</span>}
                                    <span className="ml-auto px-2 py-0.5 rounded-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 tabular-nums">
                                        {formatHoursMinutes(p.hours)}
                                    </span>
                                </div>
                                {style && (
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <p className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${style.className}`}>{style.label}</p>
                                        {pending && request && onRemind && (
                                            <button
                                                type="button"
                                                onClick={() => onRemind(request)}
                                                className="press inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                                            >
                                                <BellRing size={12} aria-hidden="true" />Recordar al responsable
                                            </button>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : dayRequests.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No hay fichajes registrados este día.</p>
            ) : null}

            {dayRequests.map(r => {
                const style = ADJUSTMENT_STYLE[r.status];
                const pending = r.status === FichajeAdjustmentStatus.PENDING;
                return (
                    <div key={r.id} className={`mt-4 rounded-control border-l-4 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 ${pending ? 'border-sun' : r.status === FichajeAdjustmentStatus.APPROVED ? 'border-lime' : 'border-coral'}`}>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Día olvidado · solicitud</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-display font-black text-lg tabular-nums text-ink dark:text-white">
                            {formatTime(r.requestedTimestamp)}
                            <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                            {r.requestedExitTimestamp ? formatTime(r.requestedExitTimestamp) : '--:--'}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <p className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${style.className}`}>
                                {pending ? 'Pendiente de aprobación de tu responsable' : style.label.replace('Ajuste', 'Solicitud')}
                            </p>
                            {pending && onRemind && (
                                <button type="button" onClick={() => onRemind(r)} className="press inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800">
                                    <BellRing size={12} aria-hidden="true" />Recordar al responsable
                                </button>
                            )}
                        </div>
                        {r.status === FichajeAdjustmentStatus.REJECTED && r.rejectionReason && (
                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Motivo: {r.rejectionReason}</p>
                        )}
                    </div>
                );
            })}

            {pairs.length > 0 && onAdjust && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    ¿Una hora no es correcta? Pulsa sobre ella para pedir la corrección; tu responsable la revisa.
                </p>
            )}

            {openEntry && onRequestExit && (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-control border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3">
                    <p className="flex-1 text-sm text-amber-800 dark:text-amber-300">
                        Entrada de las {formatTime(openEntry.timestamp)} sin salida registrada.
                    </p>
                    <button type="button" onClick={() => onRequestExit(openEntry)} className="btn-secondary !min-h-0 py-2">
                        Solicitar salida
                    </button>
                </div>
            )}

            {canRequestDay && (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-control border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3">
                    <p className="flex-1 text-sm text-slate-600 dark:text-slate-300">¿Trabajaste este día y no fichaste?</p>
                    <button type="button" onClick={() => onRequestDay!(date)} className="btn-secondary !min-h-0 py-2">
                        <CalendarPlus size={16} aria-hidden="true" /> Añadir día
                    </button>
                </div>
            )}

            {dayAction && <div className="mt-3">{dayAction}</div>}

            {(pairs.length > 0 || (expectedHours ?? 0) > 0) && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-control bg-lime text-ink px-4 py-3">
                    <span className="font-extrabold">Total</span>
                    <span className="text-right">
                        <span className="font-display font-black text-xl tabular-nums">{formatHoursMinutes(total) || '0h'}</span>
                        {(expectedHours ?? 0) > 0 && <span className="block text-xs font-semibold text-ink/70">de {formatHoursMinutes(expectedHours!)} previstas</span>}
                    </span>
                </div>
            )}
        </section>
    );
};
