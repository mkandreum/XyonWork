import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { closingService } from '../services/api';
import { MonthlyClosing } from '../types';

const monthName = (year: number, month: number) =>
    new Date(year, month - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
const hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')} min`;

/** Month that just ended (the one the worker is asked to confirm). */
const lastMonth = () => {
    const d = new Date();
    const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return { year: prev.getFullYear(), month: prev.getMonth() + 1 };
};

/**
 * Monthly closing of the worker's own time record: once the month is over they confirm it is right
 * (or ask for a correction from the calendar). Good practice for a reliable record (ET art. 34.9);
 * if a manager changes the record afterwards the confirmation is asked again.
 */
export const MonthlyClosingCard: React.FC<{ onReview?: () => void }> = ({ onReview }) => {
    const { year, month } = lastMonth();
    const [data, setData] = useState<MonthlyClosing | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try { setData(await closingService.get(year, month)); } catch { setData(null); }
    }, [year, month]);
    useEffect(() => { void load(); }, [load]);

    // A malformed answer (old server, proxy page) must not render "NaN h"
    if (!data || typeof data.status !== 'string' || data.status === 'NO_RECORDS' || !Number.isFinite(data.totalHours) || !Number.isFinite(data.daysWorked)) return null;

    const confirm = async () => {
        setBusy(true);
        try {
            await closingService.acknowledge(year, month);
            toast.success('Registro confirmado');
            await load();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'No se pudo confirmar el mes');
        } finally { setBusy(false); }
    };

    const done = data.status === 'CONFIRMED';
    return (
        <section aria-label="Cierre del mes" className={`rounded-card border-thick border-ink px-5 py-4 flex flex-wrap items-center gap-4 ${done ? 'bg-lime-soft text-ink dark:bg-slate-900 dark:text-white' : 'bg-sun text-ink'}`}>
            {done ? <CheckCircle2 size={24} aria-hidden="true" /> : <ClipboardCheck size={24} aria-hidden="true" />}
            <div className="flex-1 min-w-[14rem]">
                <p className="font-display font-black text-lg tracking-tight first-letter:uppercase">
                    {done ? `${monthName(year, month)}: registro confirmado` : `Confirma tu registro de ${monthName(year, month)}`}
                </p>
                <p className="text-sm opacity-80">
                    {data.daysWorked} días · {hm(data.totalHours)} fichadas.{' '}
                    {data.status === 'CHANGED' && 'Se corrigió algún fichaje después de tu confirmación: vuelve a revisarlo. '}
                    {!done && 'Si algo no cuadra, pide un ajuste desde el calendario antes de confirmar.'}
                    {done && data.acknowledgedAt && `Confirmado el ${new Date(data.acknowledgedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.`}
                </p>
            </div>
            {!done && (
                <div className="flex gap-2">
                    {onReview && <button type="button" className="btn-secondary" onClick={onReview}><RotateCcw size={16} aria-hidden="true" />Ver {new Date(year, month - 1, 1).toLocaleDateString('es-ES', { month: 'long' })}</button>}
                    <button type="button" className="btn-primary" onClick={confirm} disabled={busy || !data.canConfirm}>{busy ? 'Confirmando...' : 'Es correcto'}</button>
                </div>
            )}
        </section>
    );
};
