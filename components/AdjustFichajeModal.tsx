import React, { useState } from 'react';
import { X, Clock } from 'lucide-react';
import { fichajeAdjustmentService } from '../services/api';
import { Fichaje } from '../types';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { toLocalISODate, toLocalTime } from '../utils/dateUtils';

interface AdjustFichajeModalProps {
    fichaje: Fichaje;
    onClose: () => void;
    onSuccess: () => void;
}

/** Employee asks for the time of a punch to be corrected; a manager or admin decides. */
export const AdjustFichajeModal: React.FC<AdjustFichajeModalProps> = ({ fichaje, onClose, onSuccess }) => {
    const [requestedDate, setRequestedDate] = useState(() => toLocalISODate(new Date(fichaje.timestamp)));
    const [requestedTime, setRequestedTime] = useState(() => toLocalTime(fichaje.timestamp));
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEscapeKey(!loading, onClose);

    const original = new Date(fichaje.timestamp);
    const unchanged = requestedDate === toLocalISODate(original) && requestedTime === toLocalTime(original);
    const tipoLabel = fichaje.tipo === 'ENTRADA' ? 'entrada' : 'salida';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        // Local date and time of the browser (no "Z": that would read it as UTC)
        const requested = new Date(`${requestedDate}T${requestedTime}:00`);
        if (isNaN(requested.getTime())) { setError('Indica una fecha y una hora válidas'); return; }
        if (requested.getTime() > Date.now()) { setError('No puedes pedir una hora que todavía no ha llegado'); return; }

        setLoading(true);
        try {
            await fichajeAdjustmentService.create({
                fichajeId: fichaje.id,
                requestedTimestamp: requested.toISOString(),
                reason: reason.trim()
            });
            onSuccess();
            onClose();
        } catch (err: any) {
            console.error('Error creating adjustment:', err);
            setError(err.response?.data?.error || 'No se pudo enviar la solicitud');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !loading) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="adjust-title" onSubmit={handleSubmit} className="modal-panel max-w-md max-h-[90vh] overflow-y-auto animate-scale-in p-6 space-y-4">
                <div className="flex justify-between items-start gap-3">
                    <div>
                        <h3 id="adjust-title" className="text-xl font-black text-ink dark:text-white flex items-center gap-2"><Clock size={22} aria-hidden="true" /> Corregir {tipoLabel}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Ahora consta a las {toLocalTime(original)} del {original.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}. Tu responsable revisará el cambio.
                        </p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="press p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="adjust-date" className="label">Fecha correcta</label>
                        <input id="adjust-date" type="date" required max={toLocalISODate()} value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} className="field" />
                    </div>
                    <div>
                        <label htmlFor="adjust-time" className="label">Hora correcta</label>
                        <input id="adjust-time" type="time" required value={requestedTime} onChange={(e) => setRequestedTime(e.target.value)} className="field" />
                    </div>
                </div>

                <div>
                    <label htmlFor="adjust-reason" className="label">Motivo</label>
                    <textarea id="adjust-reason" required minLength={5} maxLength={500} rows={3} placeholder="Ej: Fiché al llegar al aparcamiento, no a mi puesto" value={reason} onChange={(e) => setReason(e.target.value)} className="field resize-none" />
                </div>

                {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}

                <div className="flex gap-2 justify-end">
                    <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>Cancelar</button>
                    <button type="submit" className="btn-primary" disabled={loading || unchanged || reason.trim().length < 5}>
                        {loading ? 'Enviando...' : 'Enviar solicitud'}
                    </button>
                </div>
            </form>
        </div>
    );
};
