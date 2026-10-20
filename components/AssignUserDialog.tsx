import React, { useEffect, useState } from 'react';
import { X, Loader2, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../services/api';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { haptic } from '../utils/haptics';
import { User } from '../types';
import { usePlan } from '../hooks/usePlan';

/**
 * Completes a self sign-up: HR assigns department, job title and role
 * (employee or department manager). The new user is notified in the app.
 */
export const AssignUserDialog: React.FC<{ user: User | null; departments: string[]; onClose: () => void; onDone: () => void }> = ({ user, departments, onClose, onDone }) => {
    const [department, setDepartment] = useState('');
    const [newDepartment, setNewDepartment] = useState('');
    const [position, setPosition] = useState('');
    const [role, setRole] = useState<'EMPLOYEE' | 'MANAGER'>('EMPLOYEE');
    const { has } = usePlan();
    const [busy, setBusy] = useState(false);
    useEscapeKey(!!user && !busy, onClose);

    const options = departments.filter(d => d !== 'Sin asignar');
    useEffect(() => {
        if (!user) return;
        setDepartment(options[0] || '__new');
        setNewDepartment('');
        setPosition(user.position || '');
        setRole('EMPLOYEE');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    if (!user) return null;
    const dept = department === '__new' ? newDepartment.trim() : department;
    const valid = !!dept && !!position.trim();

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            await adminService.assignUser(user.id, { department: dept, position: position.trim(), role });
            haptic('success');
            toast.success(`${user.name} asignado a ${dept}`);
            onDone();
        } catch (err: any) {
            haptic('error');
            toast.error(err?.response?.data?.error || 'No se pudo asignar');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="assign-title" onSubmit={submit} className="modal-panel max-w-md animate-scale-in">
                <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <span className="grid place-items-center w-10 h-10 rounded-full bg-lime text-ink" aria-hidden="true"><UserCheck size={20} /></span>
                        <div>
                            <h3 id="assign-title" className="text-lg font-black text-ink dark:text-white">Completar alta</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">{user.name} · {user.email}</p>
                        </div>
                    </div>
                    <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="p-2 rounded-control text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
                </div>
                <div className="p-5 space-y-4">
                    <div>
                        <label htmlFor="assign-dept" className="label">Departamento</label>
                        <select id="assign-dept" className="field" value={department} onChange={(e) => setDepartment(e.target.value)}>
                            {options.map(d => <option key={d} value={d}>{d}</option>)}
                            <option value="__new">+ Nuevo departamento…</option>
                        </select>
                        {department === '__new' && (
                            <input className="field mt-2" placeholder="Nombre del departamento" value={newDepartment} onChange={(e) => setNewDepartment(e.target.value)} maxLength={100} autoFocus />
                        )}
                    </div>
                    <div>
                        <label htmlFor="assign-position" className="label">Puesto</label>
                        <input id="assign-position" className="field" value={position} onChange={(e) => setPosition(e.target.value)} placeholder="Ej. Técnico de soporte" maxLength={100} />
                    </div>
                    <fieldset hidden={!has('managers')}>
                        <legend className="label">Rol</legend>
                        <div className="flex gap-1 p-1 rounded-full border-thick border-ink dark:border-slate-700">
                            {([['EMPLOYEE', 'Empleado'], ['MANAGER', 'Responsable del dpto.']] as const).map(([value, label]) => (
                                <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)}
                                    className={`flex-1 rounded-full px-3 py-2 text-sm font-extrabold transition-colors ${role === value ? 'bg-ink text-paper dark:bg-lime dark:text-ink' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                                    {label}
                                </button>
                            ))}
                        </div>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">El responsable aprueba solicitudes y ve los fichajes de su departamento.</p>
                    </fieldset>
                </div>
                <div className="p-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">Más tarde</button>
                    <button type="submit" disabled={!valid || busy} className="btn-primary disabled:opacity-50">
                        {busy && <Loader2 size={16} className="animate-spin" />} Asignar
                    </button>
                </div>
            </form>
        </div>
    );
};
