import React, { useState } from 'react';
import { X, Clock, CalendarPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { fichajeAdjustmentService } from '../services/api';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface Props {
    /** The day with no clock-ins that the worker forgot to clock */
    date: Date;
    onClose: () => void;
    onSent: () => void;
}

/** Employee asks to add a whole forgotten day (entry and exit); a manager/admin approves it. */
export const RequestDayModal: React.FC<Props> = ({ date, onClose, onSent }) => {
    const [entry, setEntry] = useState('');
    const [exit, setExit] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEscapeKey(!busy, onClose);

    const dayLabel = date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const at = (hhmm: string) => {
        const [h, m] = hhmm.split(':').map(Number);
        const d = new Date(date);
        d.setHours(h, m, 0, 0); // same local day
        return d.toISOString();
    };
    const orderOk = !entry || !exit || exit > entry;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await fichajeAdjustmentService.create({
                kind: 'ADD_DAY', requestedTimestamp: at(entry), requestedExitTimestamp: at(exit), reason: reason.trim(),
            });
            toast.success('Solicitud enviada. Tu responsable la revisará.');
            onSent();
            onClose();
        } catch (err: any) {
            setError(err.response?.data?.error || 'No se pudo enviar la solicitud');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="day-title" onSubmit={submit} className="modal-panel max-w-md animate-scale-in p-6 space-y-4">
                <div className="flex justify-between items-start gap-3">
                    <div>
                        <h3 id="day-title" className="text-xl font-black text-ink dark:text-white flex items-center gap-2"><CalendarPlus size={22} aria-hidden="true" /> Añadir día olvidado</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 first-letter:uppercase">{dayLabel}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="day-entry" className="label flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> Entrada</label>
                        <input id="day-entry" type="time" required value={entry} onChange={(e) => setEntry(e.target.value)} className="field" />
                    </div>
                    <div>
                        <label htmlFor="day-exit" className="label flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> Salida</label>
                        <input id="day-exit" type="time" required value={exit} min={entry || undefined} onChange={(e) => setExit(e.target.value)} className="field" />
                    </div>
                </div>
                {!orderOk && <p role="alert" className="text-sm font-bold text-danger">La salida tiene que ser posterior a la entrada.</p>}
                <div>
                    <label htmlFor="day-reason" className="label">Motivo</label>
                    <textarea id="day-reason" required minLength={5} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: Me olvidé de fichar este día" className="field resize-none" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Se añadirá a tu registro solo si tu responsable lo aprueba.</p>
                {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
                <div className="flex gap-2 justify-end">
                    <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
                    <button type="submit" className="btn-primary" disabled={busy || !entry || !exit || !orderOk || reason.trim().length < 5}>Enviar solicitud</button>
                </div>
            </form>
        </div>
    );
};
