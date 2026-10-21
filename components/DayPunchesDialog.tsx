import React, { useEffect, useState } from 'react';
import { X, Pencil, Trash2, PlusCircle, Send, Home, WifiOff, UserCog } from 'lucide-react';
import toast from 'react-hot-toast';
import { fichajeService } from '../services/api';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { toLocalISODate, toLocalTime } from '../utils/dateUtils';
import { TeamFichaje, pairPunches } from '../hooks/useTeamWeek';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    employeeName: string;
    /** YYYY-MM-DD */
    dateStr: string;
    punches: TeamFichaje[];
    /** Worked hours of the day, as computed by the server. */
    hours?: number;
    /** Why the day is flagged (server validation message). */
    note?: string;
    /** false when the viewer may not change these punches (a manager's own punches). */
    canEdit: boolean;
    onChanged: () => void;
    onAdd?: () => void;
    /** Present when a late-arrival notice can still be sent for this day. */
    onSendWarning?: () => void;
}

const time = (ts: string) => new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const hoursLabel = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')} min`;

type Mode = { kind: 'edit'; id: string } | { kind: 'delete'; id: string } | null;

/**
 * One person, one day: every punch with who/how it was recorded, and — for the people who may —
 * correct a time or remove a wrong punch. Every change asks for a reason, is audited and notifies the employee.
 */
export const DayPunchesDialog: React.FC<Props> = ({ isOpen, onClose, employeeName, dateStr, punches, hours, note, canEdit, onChanged, onAdd, onSendWarning }) => {
    const [mode, setMode] = useState<Mode>(null);
    const [date, setDate] = useState('');
    const [clock, setClock] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEscapeKey(isOpen && !busy, () => (mode ? setMode(null) : onClose()));

    useEffect(() => { if (!isOpen) { setMode(null); setError(null); } }, [isOpen]);
    if (!isOpen) return null;

    const sorted = [...punches].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const open = pairPunches(sorted).some(p => p.entrada && !p.salida);
    const dayLabel = new Date(`${dateStr}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

    const startEdit = (p: TeamFichaje) => {
        setMode({ kind: 'edit', id: p.id });
        setDate(toLocalISODate(new Date(p.timestamp)));
        setClock(toLocalTime(p.timestamp));
        setReason('');
        setError(null);
    };
    const startDelete = (p: TeamFichaje) => { setMode({ kind: 'delete', id: p.id }); setReason(''); setError(null); };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!mode) return;
        setBusy(true);
        setError(null);
        try {
            if (mode.kind === 'edit') {
                await fichajeService.updateManual(mode.id, { timestamp: new Date(`${date}T${clock}:00`).toISOString(), reason: reason.trim() });
                toast.success('Fichaje corregido. Se ha avisado al empleado.');
            } else {
                await fichajeService.deleteManual(mode.id, reason.trim());
                toast.success('Fichaje eliminado. Queda en el historial con tu motivo.');
            }
            setMode(null);
            onChanged();
        } catch (err: any) {
            setError(err.response?.data?.error || 'No se pudo guardar el cambio');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-labelledby="day-title" className="modal-panel max-w-lg max-h-[90vh] overflow-y-auto animate-scale-in p-6 space-y-5">
                <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                        <h3 id="day-title" className="font-display font-black text-2xl tracking-tighter text-ink dark:text-white truncate">{employeeName}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 first-letter:uppercase">{dayLabel}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="press p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>

                {(hours !== undefined || note) && (
                    <div className="flex flex-wrap items-center gap-2">
                        {hours !== undefined && <span className="chip bg-ink text-paper dark:bg-paper dark:text-ink">{hoursLabel(hours)} trabajadas</span>}
                        {open && <span className="chip bg-lilac-soft text-lilac-ink">Entrada sin salida</span>}
                        {note && note !== 'Jornada en curso' && <span className="chip bg-sun-soft text-sun-ink">{note}</span>}
                    </div>
                )}

                {sorted.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No hay fichajes este día.</p>
                ) : (
                    <ul className="rounded-card border-thick border-ink dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                        {sorted.map(p => {
                            const entrada = p.tipo === 'ENTRADA';
                            const editing = mode?.id === p.id;
                            return (
                                <li key={p.id} className={`px-4 py-3 ${editing ? 'bg-lime-soft/60 dark:bg-slate-800' : ''}`}>
                                    <div className="flex items-center gap-3">
                                        <span className={`w-3 h-3 rounded-full shrink-0 ring-2 ring-ink ${entrada ? 'bg-lime' : 'bg-coral'}`} aria-hidden="true" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-extrabold text-ink dark:text-white">
                                                {entrada ? 'Entrada' : 'Salida'}
                                                <span className="font-black tabular-nums ml-2">{time(p.timestamp)}</span>
                                                {p.isLate && <span className="chip bg-coral-soft text-coral-ink ml-2">Tarde</span>}
                                                {p.isEarlyDeparture && <span className="chip bg-coral-soft text-coral-ink ml-2">Anticipada</span>}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                                                {p.workMode === 'REMOTE' && <span className="inline-flex items-center gap-1"><Home size={12} aria-hidden="true" />Teletrabajo</span>}
                                                {p.source === 'MANUAL' && <span className="inline-flex items-center gap-1"><UserCog size={12} aria-hidden="true" />Añadido por un responsable</span>}
                                                {p.source === 'APP_OFFLINE' && <span className="inline-flex items-center gap-1"><WifiOff size={12} aria-hidden="true" />Fichado sin conexión</span>}
                                                {p.hasNotification && <span>Aviso {p.notificationRead ? 'leído' : 'enviado'}</span>}
                                            </p>
                                        </div>
                                        {canEdit && !mode && (
                                            <div className="flex gap-1 shrink-0">
                                                <button type="button" onClick={() => startEdit(p)} aria-label={`Corregir el fichaje de ${time(p.timestamp)}`} className="press w-9 h-9 grid place-items-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={16} /></button>
                                                <button type="button" onClick={() => startDelete(p)} aria-label={`Eliminar el fichaje de ${time(p.timestamp)}`} className="press w-9 h-9 grid place-items-center rounded-full hover:bg-coral-soft hover:text-coral-ink"><Trash2 size={16} /></button>
                                            </div>
                                        )}
                                    </div>

                                    {editing && mode && (
                                        <form onSubmit={submit} className="mt-3 space-y-3">
                                            {mode.kind === 'edit' ? (
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label htmlFor="dp-date" className="label">Fecha</label>
                                                        <input id="dp-date" type="date" required max={toLocalISODate()} className="field" value={date} onChange={e => setDate(e.target.value)} />
                                                    </div>
                                                    <div>
                                                        <label htmlFor="dp-time" className="label">Hora</label>
                                                        <input id="dp-time" type="time" required className="field" value={clock} onChange={e => setClock(e.target.value)} />
                                                    </div>
                                                </div>
                                            ) : (
                                                <p className="text-sm font-bold text-coral-ink dark:text-coral">Vas a eliminar este fichaje. El empleado recibirá un aviso y quedará en el historial.</p>
                                            )}
                                            <div>
                                                <label htmlFor="dp-reason" className="label">Motivo</label>
                                                <textarea id="dp-reason" required minLength={3} maxLength={500} rows={2} className="field resize-none" value={reason} onChange={e => setReason(e.target.value)}
                                                    placeholder={mode.kind === 'edit' ? 'Ej: Fichó tarde por un fallo de cobertura' : 'Ej: Fichaje duplicado por error'} />
                                            </div>
                                            {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
                                            <div className="flex gap-2 justify-end">
                                                <button type="button" className="btn-ghost" onClick={() => setMode(null)} disabled={busy}>Cancelar</button>
                                                <button type="submit" className={mode.kind === 'edit' ? 'btn-primary' : 'btn-danger'} disabled={busy || reason.trim().length < 3}>
                                                    {busy ? 'Guardando...' : mode.kind === 'edit' ? 'Guardar corrección' : 'Eliminar fichaje'}
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}

                {!mode && (canEdit && onAdd || onSendWarning) && (
                    <div className="flex flex-wrap gap-2 justify-end">
                        {onSendWarning && (
                            <button type="button" className="btn-secondary" onClick={onSendWarning}><Send size={16} aria-hidden="true" />Enviar aviso de llegada tarde</button>
                        )}
                        {canEdit && onAdd && (
                            <button type="button" className="btn-primary" onClick={onAdd}><PlusCircle size={16} aria-hidden="true" />Añadir fichaje</button>
                        )}
                    </div>
                )}
                {!canEdit && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Tus propios fichajes los corrige un administrador.</p>
                )}
            </div>
        </div>
    );
};
