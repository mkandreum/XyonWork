import React, { useEffect, useState } from 'react';
import { X, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { fichajeService } from '../services/api';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { toLocalISODate } from '../utils/dateUtils';

export interface ManualUser { id: string; name: string }

interface Props {
    isOpen: boolean;
    onClose: () => void;
    /** People the current user may add punches for (manager: own department; admin: chosen department) */
    loadUsers: () => Promise<ManualUser[]>;
    /** Called after a successful save so the page can reload its table */
    onSaved: () => void;
    /** Pre-fill from the day being managed (person, date, and the punch that is probably missing) */
    initial?: { userId?: string; date?: string; tipo?: 'ENTRADA' | 'SALIDA' };
}

const today = () => toLocalISODate();

/** Manager / admin adds an ENTRADA or SALIDA for someone (e.g. a forgotten exit). A reason is required and audited. */
export const ManualFichajeDialog: React.FC<Props> = ({ isOpen, onClose, loadUsers, onSaved, initial }) => {
    const [users, setUsers] = useState<ManualUser[]>([]);
    const [userId, setUserId] = useState('');
    const [tipo, setTipo] = useState<'ENTRADA' | 'SALIDA'>('SALIDA');
    const [date, setDate] = useState(today());
    const [time, setTime] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEscapeKey(isOpen && !busy, onClose);

    useEffect(() => {
        if (!isOpen) return;
        setError(null);
        if (initial?.date) setDate(initial.date);
        if (initial?.tipo) setTipo(initial.tipo);
        loadUsers()
            .then(list => {
                setUsers(list);
                setUserId(prev => (initial?.userId && list.some(u => u.id === initial.userId) ? initial.userId : (prev && list.some(u => u.id === prev) ? prev : list[0]?.id || '')));
            })
            .catch(() => { setUsers([]); setError('No se pudo cargar la lista de personas'); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, loadUsers, initial?.userId, initial?.date, initial?.tipo]);

    if (!isOpen) return null;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const timestamp = new Date(`${date}T${time}:00`).toISOString(); // local time of the browser
            await fichajeService.createManual({ userId, tipo, timestamp, reason: reason.trim() });
            toast.success('Fichaje añadido y registrado en la auditoría');
            setTime(''); setReason('');
            onSaved();
            onClose();
        } catch (err: any) {
            setError(err.response?.data?.error || 'No se pudo añadir el fichaje');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="manual-title" onSubmit={submit} className="modal-panel max-w-md animate-scale-in p-6 space-y-4">
                <div className="flex justify-between items-start gap-3">
                    <div>
                        <h3 id="manual-title" className="text-xl font-black text-ink dark:text-white flex items-center gap-2"><PlusCircle size={22} aria-hidden="true" /> Añadir fichaje manual</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Queda registrado con tu nombre y el motivo, y se avisa al empleado.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Cerrar" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>
                <div>
                    <label htmlFor="manual-user" className="label">Empleado</label>
                    <select id="manual-user" required className="field" value={userId} onChange={(e) => setUserId(e.target.value)}>
                        {users.length === 0 && <option value="">Sin personas disponibles</option>}
                        {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                </div>
                <fieldset>
                    <legend className="label">Tipo</legend>
                    <div className="flex gap-1 p-1 rounded-full border-thick border-ink dark:border-slate-700">
                        {(['ENTRADA', 'SALIDA'] as const).map(t => (
                            <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}
                                className={`flex-1 rounded-full px-3 py-2 text-sm font-extrabold transition-colors ${tipo === t ? 'bg-ink text-paper dark:bg-lime dark:text-ink' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                                {t === 'ENTRADA' ? 'Entrada' : 'Salida'}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="manual-date" className="label">Fecha</label>
                        <input id="manual-date" type="date" required max={today()} className="field" value={date} onChange={(e) => setDate(e.target.value)} />
                    </div>
                    <div>
                        <label htmlFor="manual-time" className="label">Hora</label>
                        <input id="manual-time" type="time" required className="field" value={time} onChange={(e) => setTime(e.target.value)} />
                    </div>
                </div>
                <div>
                    <label htmlFor="manual-reason" className="label">Motivo</label>
                    <textarea id="manual-reason" required minLength={3} maxLength={500} rows={3} className="field resize-none" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: Olvidó fichar la salida" />
                </div>
                {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
                <div className="flex gap-2 justify-end">
                    <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
                    <button type="submit" className="btn-primary" disabled={busy || !userId || !time || reason.trim().length < 3}>Añadir fichaje</button>
                </div>
            </form>
        </div>
    );
};
