import React, { useEffect, useMemo, useState } from 'react';
import { X, FileText, FileSpreadsheet, Loader2, Building2, User as UserIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { fichajeService } from '../services/api';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useSettings } from '../hooks/useSettings';
import { downloadAttendanceRangeReport } from '../utils/attendanceRangeReport';
import { haptic } from '../utils/haptics';

interface ReportUser { id: string; name: string; department?: string }

interface Props {
    isOpen: boolean;
    onClose: () => void;
    /** Departments the viewer can report on (admin: all; manager: only theirs). */
    departments: string[];
    initialDepartment?: string;
    /** Users of a department, for the per-employee report. */
    loadUsers?: (department: string) => Promise<ReportUser[]>;
    /** Employee view: always the signed-in user's own record (right of access, RD-ley 8/2019). */
    selfOnly?: boolean;
}

type Preset = 'this-week' | 'last-week' | 'this-month' | 'last-month' | 'custom';

const PRESETS: { id: Preset; label: string }[] = [
    { id: 'this-week', label: 'Esta semana' },
    { id: 'last-week', label: 'Semana pasada' },
    { id: 'this-month', label: 'Este mes' },
    { id: 'last-month', label: 'Mes pasado' },
    { id: 'custom', label: 'Fechas…' },
];

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Inclusive date range for a preset (weeks start on Monday). */
const presetRange = (preset: Exclude<Preset, 'custom'>, today = new Date()) => {
    const y = today.getFullYear();
    const m = today.getMonth();
    if (preset === 'this-month') return { from: key(new Date(y, m, 1)), to: key(new Date(y, m + 1, 0)) };
    if (preset === 'last-month') return { from: key(new Date(y, m - 1, 1)), to: key(new Date(y, m, 0)) };
    const monday = new Date(y, m, today.getDate() - ((today.getDay() + 6) % 7));
    if (preset === 'last-week') monday.setDate(monday.getDate() - 7);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { from: key(monday), to: key(sunday) };
};

const MAX_DAYS = 366;

export const AttendanceReportDialog: React.FC<Props> = ({ isOpen, onClose, departments, initialDepartment, loadUsers, selfOnly = false }) => {
    const { settings } = useSettings();
    const [scope, setScope] = useState<'department' | 'user'>('department');
    const [department, setDepartment] = useState(initialDepartment || departments[0] || '');
    const [users, setUsers] = useState<ReportUser[]>([]);
    const [userId, setUserId] = useState('');
    const [preset, setPreset] = useState<Preset>('this-month');
    const [custom, setCustom] = useState(() => presetRange('this-month'));
    const [format, setFormat] = useState<'pdf' | 'csv'>('pdf');
    const [busy, setBusy] = useState(false);

    useEscapeKey(isOpen && !busy, onClose);

    useEffect(() => {
        if (isOpen && initialDepartment) setDepartment(initialDepartment);
    }, [isOpen, initialDepartment]);
    useEffect(() => {
        if (!department && departments.length) setDepartment(departments[0]);
    }, [departments, department]);

    useEffect(() => {
        if (!isOpen || selfOnly || !loadUsers || scope !== 'user' || !department) return;
        let cancelled = false;
        loadUsers(department)
            .then(list => {
                if (cancelled) return;
                const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
                setUsers(sorted);
                setUserId(prev => sorted.some(u => u.id === prev) ? prev : (sorted[0]?.id || ''));
            })
            .catch(() => { if (!cancelled) { setUsers([]); setUserId(''); } });
        return () => { cancelled = true; };
    }, [isOpen, scope, department, loadUsers]);

    const range = preset === 'custom' ? custom : presetRange(preset);
    const rangeError = useMemo(() => {
        if (!range.from || !range.to) return 'Elige las dos fechas';
        if (range.from > range.to) return 'La fecha de inicio es posterior a la de fin';
        const days = Math.round((new Date(range.to).getTime() - new Date(range.from).getTime()) / 86400000) + 1;
        if (days > MAX_DAYS) return `El máximo es un año (${MAX_DAYS} días)`;
        return null;
    }, [range.from, range.to]);

    const canSubmit = !busy && !rangeError && (selfOnly || (!!department && (scope === 'department' || !!userId)));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        setBusy(true);
        // selfOnly: the server always returns the caller's own record
        const params = { from: range.from, to: range.to, ...(selfOnly ? {} : scope === 'department' ? { department } : { userId }) };
        try {
            if (format === 'pdf') {
                const data = await fichajeService.getAttendanceReportData(params);
                await downloadAttendanceRangeReport(data, { companyName: settings.companyName, logoUrl: settings.logoUrl });
            } else {
                const blob = await fichajeService.getAttendanceReportCsv(params);
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                const label = selfOnly ? 'mi-registro' : scope === 'department' ? department : (users.find(u => u.id === userId)?.name || 'empleado');
                link.href = url;
                link.download = `reporte-asistencia-${label.replace(/[^A-Za-z0-9_-]+/g, '_')}-${range.from}_${range.to}.csv`;
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 60_000);
            }
            haptic('success');
            toast.success('Informe descargado');
            onClose();
        } catch (error: any) {
            console.error('Attendance report error:', error);
            haptic('error');
            // Blob errors carry the JSON message inside the blob
            let message = error?.response?.data?.error;
            if (!message && error?.response?.data instanceof Blob) {
                try { message = JSON.parse(await error.response.data.text()).error; } catch { /* ignore */ }
            }
            toast.error(message || 'No se pudo generar el informe');
        } finally {
            setBusy(false);
        }
    };

    if (!isOpen) return null;

    const segment = (active: boolean) =>
        `flex-1 inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-extrabold transition-colors ${active
            ? 'bg-ink text-paper dark:bg-lime dark:text-ink'
            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`;

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="attendance-report-title" onSubmit={submit}
                className="modal-panel max-w-lg animate-scale-in">
                <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
                    <h3 id="attendance-report-title" className="text-lg font-black text-ink dark:text-white">{selfOnly ? 'Mi registro de jornada' : 'Informe de asistencia'}</h3>
                    <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar"
                        className="p-2 rounded-control text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-50">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-5 space-y-5">
                    {selfOnly ? (
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                            Tu registro de jornada: entradas, salidas, horas, modalidad e incidencias del periodo que elijas.
                        </p>
                    ) : (<>
                    <fieldset>
                        <legend className="label">Para quién</legend>
                        <div className="flex gap-1 p-1 rounded-full border-thick border-ink dark:border-slate-700">
                            <button type="button" aria-pressed={scope === 'department'} onClick={() => setScope('department')} className={segment(scope === 'department')}>
                                <Building2 size={16} aria-hidden="true" /> Departamento
                            </button>
                            <button type="button" aria-pressed={scope === 'user'} onClick={() => setScope('user')} className={segment(scope === 'user')}>
                                <UserIcon size={16} aria-hidden="true" /> Empleado
                            </button>
                        </div>
                    </fieldset>

                    <div className={`grid gap-3 ${scope === 'user' ? 'sm:grid-cols-2' : ''}`}>
                        <div>
                            <label htmlFor="report-department" className="label">Departamento</label>
                            <select id="report-department" className="field" value={department} disabled={departments.length <= 1}
                                onChange={(e) => setDepartment(e.target.value)}>
                                {departments.map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </div>
                        {scope === 'user' && (
                            <div>
                                <label htmlFor="report-user" className="label">Empleado</label>
                                <select id="report-user" className="field" value={userId} onChange={(e) => setUserId(e.target.value)} disabled={!users.length}>
                                    {!users.length && <option value="">Sin empleados</option>}
                                    {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                </select>
                            </div>
                        )}
                    </div>

                    </>)}

                    <fieldset>
                        <legend className="label">Periodo</legend>
                        <div className="flex flex-wrap gap-2">
                            {PRESETS.map(p => (
                                <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => {
                                    if (p.id === 'custom' && preset !== 'custom') setCustom(range);
                                    setPreset(p.id);
                                }}
                                    className={`chip border-thick ${preset === p.id ? 'bg-lime text-ink border-ink' : 'bg-transparent text-slate-600 border-slate-300 dark:text-slate-300 dark:border-slate-600'}`}>
                                    {p.label}
                                </button>
                            ))}
                        </div>
                        {preset === 'custom' ? (
                            <div className="grid grid-cols-2 gap-3 mt-3">
                                <div>
                                    <label htmlFor="report-from" className="label">Desde</label>
                                    <input id="report-from" type="date" className="field" value={custom.from} max={custom.to || undefined}
                                        onChange={(e) => setCustom(c => ({ ...c, from: e.target.value }))} />
                                </div>
                                <div>
                                    <label htmlFor="report-to" className="label">Hasta</label>
                                    <input id="report-to" type="date" className="field" value={custom.to} min={custom.from || undefined}
                                        onChange={(e) => setCustom(c => ({ ...c, to: e.target.value }))} />
                                </div>
                            </div>
                        ) : (
                            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                                {range.from.split('-').reverse().join('/')} – {range.to.split('-').reverse().join('/')}
                            </p>
                        )}
                        {rangeError && <p role="alert" className="mt-2 text-sm font-bold text-danger">{rangeError}</p>}
                    </fieldset>

                    <fieldset>
                        <legend className="label">Formato</legend>
                        <div className="flex gap-1 p-1 rounded-full border-thick border-ink dark:border-slate-700">
                            <button type="button" aria-pressed={format === 'pdf'} onClick={() => setFormat('pdf')} className={segment(format === 'pdf')}>
                                <FileText size={16} aria-hidden="true" /> PDF
                            </button>
                            <button type="button" aria-pressed={format === 'csv'} onClick={() => setFormat('csv')} className={segment(format === 'csv')}>
                                <FileSpreadsheet size={16} aria-hidden="true" /> CSV (Excel)
                            </button>
                        </div>
                    </fieldset>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        El informe contiene datos personales de la plantilla: guárdalo solo donde sea necesario y no lo compartas fuera de la empresa.
                    </p>
                </div>

                <div className="p-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">Cancelar</button>
                    <button type="submit" disabled={!canSubmit} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
                        {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                        {busy ? 'Generando…' : 'Descargar'}
                    </button>
                </div>
            </form>
        </div>
    );
};
