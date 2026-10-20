import React, { useState } from 'react';
import { X, Clock, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import { fichajeAdjustmentService } from '../services/api';
import { Fichaje } from '../types';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface Props {
    /** The open ENTRADA that has no exit */
    entry: Fichaje;
    onClose: () => void;
    onSent: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Employee asks to add the exit they forgot to clock; a manager/admin approves it. */
export const RequestExitModal: React.FC<Props> = ({ entry, onClose, onSent }) => {
    const [time, setTime] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEscapeKey(!busy, onClose);

    const entryDate = new Date(entry.timestamp);
    const dayLabel = entryDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const entryTime = `${pad(entryDate.getHours())}:${pad(entryDate.getMinutes())}`;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const [h, m] = time.split(':').map(Number);
            const exit = new Date(entryDate);
            exit.setHours(h, m, 0, 0); // same day as the entry, local time
            await fichajeAdjustmentService.create({ fichajeId: entry.id, requestedTimestamp: exit.toISOString(), reason: reason.trim(), kind: 'ADD_EXIT' });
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
            <form role="dialog" aria-modal="true" aria-labelledby="exit-title" onSubmit={submit} className="modal-panel max-w-md animate-scale-in p-6 space-y-4">
                <div className="flex justify-between items-start gap-3">
                    <div>
                        <h3 id="exit-title" className="text-xl font-black text-ink dark:text-white flex items-center gap-2"><LogOut size={22} aria-hidden="true" /> Solicitar salida</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Entrada del {dayLabel} a las {entryTime}.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>
                <div>
                    <label htmlFor="exit-time" className="label flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> ¿A qué hora saliste?</label>
                    <input id="exit-time" type="time" required value={time} min={entryTime} onChange={(e) => setTime(e.target.value)} className="field max-w-[10rem]" />
                </div>
                <div>
                    <label htmlFor="exit-reason" className="label">Motivo</label>
                    <textarea id="exit-reason" required minLength={5} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: Me olvidé de fichar al salir" className="field resize-none" />
                </div>
                {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
                <div className="flex gap-2 justify-end">
                    <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
                    <button type="submit" className="btn-primary" disabled={busy || !time || reason.trim().length < 5}>Enviar solicitud</button>
                </div>
            </form>
        </div>
    );
};
