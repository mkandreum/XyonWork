import React, { useCallback, useEffect, useState } from 'react';
import { CalendarOff, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { holidayService } from '../services/api';
import { Holiday } from '../types';
import { LoadingState } from './PageState';

const longDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Public holidays of the company's work calendar. They are not worked days: reports, the calendar
 * and expected hours no longer count them as an unjustified absence.
 */
export const HolidaysPanel: React.FC = () => {
    const [year, setYear] = useState(new Date().getFullYear());
    const [list, setList] = useState<Holiday[]>([]);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState('');
    const [date, setDate] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try { setList(await holidayService.list(year)); }
        catch { toast.error('No se pudieron cargar los festivos'); }
        finally { setLoading(false); }
    }, [year]);
    useEffect(() => { void load(); }, [load]);

    const add = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            await holidayService.create({ name: name.trim(), date });
            setName(''); setDate('');
            toast.success('Festivo añadido');
            const y = Number(date.slice(0, 4));
            if (y === year) await load(); else setYear(y);
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'No se pudo añadir el festivo');
        } finally { setBusy(false); }
    };

    const remove = async (h: Holiday) => {
        try { await holidayService.remove(h.id); setList(l => l.filter(x => x.id !== h.id)); toast.success('Festivo eliminado'); }
        catch (err: any) { toast.error(err.response?.data?.error || 'No se pudo eliminar'); }
    };

    return (
        <section className="card p-5 sm:p-6 space-y-5" aria-labelledby="holidays-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 id="holidays-title" className="font-display font-black text-xl tracking-tight text-ink dark:text-white flex items-center gap-2"><CalendarOff size={20} aria-hidden="true" />Festivos</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Días no laborables. No cuentan como ausencia en calendarios ni informes.</p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" className="btn-secondary !px-3" onClick={() => setYear(y => y - 1)} aria-label="Año anterior">‹</button>
                    <span className="font-display font-black text-lg tabular-nums w-14 text-center">{year}</span>
                    <button type="button" className="btn-secondary !px-3" onClick={() => setYear(y => y + 1)} aria-label="Año siguiente">›</button>
                </div>
            </div>

            <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto] gap-3 items-end">
                <div>
                    <label htmlFor="hol-name" className="label">Nombre</label>
                    <input id="hol-name" className="field" required maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Fiesta Nacional" />
                </div>
                <div>
                    <label htmlFor="hol-date" className="label">Fecha</label>
                    <input id="hol-date" type="date" className="field" required value={date} onChange={e => setDate(e.target.value)} />
                </div>
                <button type="submit" className="btn-primary" disabled={busy || !name.trim() || !date}><Plus size={16} aria-hidden="true" />Añadir</button>
            </form>

            {loading ? <LoadingState label="Cargando festivos..." /> : list.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No hay festivos en {year}. Añade los del calendario laboral de tu provincia.</p>
            ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-card border-thick border-ink dark:border-slate-700 overflow-hidden">
                    {list.map(h => (
                        <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                            <span className="flex-1 min-w-0">
                                <span className="block font-extrabold text-ink dark:text-white truncate">{h.name}</span>
                                <span className="block text-sm text-slate-500 dark:text-slate-400 first-letter:uppercase">{longDate(String(h.date))}</span>
                            </span>
                            <button type="button" onClick={() => remove(h)} aria-label={`Eliminar ${h.name}`} className="press w-9 h-9 grid place-items-center rounded-full hover:bg-coral-soft hover:text-coral-ink"><Trash2 size={16} /></button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
};
