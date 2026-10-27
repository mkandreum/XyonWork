import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, MapPin, Search, X } from 'lucide-react';
import { adminService } from '../services/api';
import type { LocationFlags, LocationPolicy, User } from '../types';
import { Switch } from './Switch';
import { LoadingState } from './PageState';

type Mode = 'office' | 'remote';
type Tri = 'inherit' | 'on' | 'off';

const toTri = (v?: boolean): Tri => (v === undefined ? 'inherit' : v ? 'on' : 'off');
const fromTri = (t: Tri): boolean | undefined => (t === 'inherit' ? undefined : t === 'on');

/** Applies one tri-state change to a level map, dropping entries that end up empty. */
const setLevel = (map: Record<string, LocationFlags>, key: string, mode: Mode, t: Tri) => {
    const next = { ...map };
    const entry: LocationFlags = { ...(next[key] || {}) };
    const v = fromTri(t);
    if (v === undefined) delete entry[mode]; else entry[mode] = v;
    if (entry.office === undefined && entry.remote === undefined) delete next[key]; else next[key] = entry;
    return next;
};

const TriSelect: React.FC<{ value: Tri; onChange: (t: Tri) => void; inheritLabel: string; label: string }> = ({ value, onChange, inheritLabel, label }) => (
    <select aria-label={label} className="field !py-2 !text-sm" value={value} onChange={(e) => onChange(e.target.value as Tri)}>
        <option value="inherit">{inheritLabel}</option>
        <option value="on">Sí, registrar</option>
        <option value="off">No registrar</option>
    </select>
);

const yesNo = (b: boolean) => (b ? 'sí' : 'no');

/**
 * Admin → Configuración → Ubicación: when the location is taken at clock-in, per work mode,
 * with general / department / person levels (the most specific wins). Server: /admin/location-policy.
 */
export const LocationPolicyPanel: React.FC = () => {
    const [policy, setPolicy] = useState<LocationPolicy | null>(null);
    const [geofenced, setGeofenced] = useState<string[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [query, setQuery] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        (async () => {
            try {
                const [p, u] = await Promise.all([adminService.getLocationPolicy(), adminService.getUsers()]);
                const { geofencedDepartments, ...rest } = p;
                setPolicy(rest);
                setGeofenced(geofencedDepartments || []);
                setUsers(u || []);
            } catch {
                toast.error('No se pudo cargar la política de ubicación');
            }
        })();
    }, []);

    const departments = useMemo(() => {
        const set = new Set<string>([...geofenced, ...Object.keys(policy?.departments || {})]);
        users.forEach(u => u.department && set.add(u.department));
        return [...set].sort((a, b) => a.localeCompare(b, 'es'));
    }, [users, geofenced, policy]);

    if (!policy) return <LoadingState label="Cargando política de ubicación..." />;

    /** What the department gets when it says "como general". */
    const deptDefault = (d: string, mode: Mode) => (mode === 'office' ? geofenced.includes(d) || policy.defaults.office : policy.defaults.remote);
    const effectiveDept = (d: string, mode: Mode) => policy.departments[d]?.[mode] ?? deptDefault(d, mode);
    const usersById = Object.fromEntries(users.map(u => [u.id, u]));
    const overridden = Object.keys(policy.users).filter(id => usersById[id]);
    const matches = query.trim().length < 2 ? [] : users
        .filter(u => !policy.users[u.id])
        .filter(u => `${u.name} ${u.email} ${u.department || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 6);
    const anyRemote = policy.defaults.remote || Object.values(policy.departments).some(l => l.remote) || Object.values(policy.users).some(l => l.remote);

    const save = async () => {
        setSaving(true);
        try {
            setPolicy(await adminService.saveLocationPolicy(policy));
            toast.success('Política de ubicación guardada');
        } catch {
            toast.error('No se pudo guardar');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-8">
            <div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-white flex items-center gap-2"><MapPin size={20} aria-hidden="true" /> Ubicación al fichar</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Decide cuándo se guarda la ubicación en el momento de fichar. Nunca es un seguimiento continuo: solo el punto
                    del fichaje, que se borra automáticamente pasados los días de conservación. Lo más concreto manda: <b>persona → departamento → general</b>.
                </p>
            </div>

            <section className="space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">General (toda la plantilla)</h4>
                <Switch label="Registrar ubicación al fichar en la oficina" description="Los departamentos con ubicación de oficina configurada la registran siempre, salvo que lo desactives abajo."
                    checked={policy.defaults.office} onChange={(v) => setPolicy({ ...policy, defaults: { ...policy.defaults, office: v } })} />
                <Switch label="Registrar ubicación al fichar en teletrabajo" description="Puede revelar el domicilio: actívalo solo si es imprescindible."
                    checked={policy.defaults.remote} onChange={(v) => setPolicy({ ...policy, defaults: { ...policy.defaults, remote: v } })} />
            </section>

            {anyRemote && (
                <p role="note" className="flex items-start gap-2.5 rounded-[1.25rem] bg-sun p-3.5 text-sm font-semibold text-ink">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                        Registrar la ubicación en teletrabajo trata datos del domicilio. Antes de activarlo: justifica que es necesario y
                        proporcionado, haz la evaluación de impacto (EIPD), informa a la plantilla y a la representación legal (art. 90 LOPDGDD
                        y art. 17 Ley 10/2021). La plantilla verá el aviso en /privacidad y al fichar.
                    </span>
                </p>
            )}

            <section className="space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Por departamento</h4>
                {departments.length === 0 ? (
                    <p className="text-sm text-slate-500">Aún no hay departamentos.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-slate-500 dark:text-slate-400">
                                    <th className="py-2 pr-3 font-semibold">Departamento</th>
                                    <th className="py-2 pr-3 font-semibold">Oficina</th>
                                    <th className="py-2 font-semibold">Teletrabajo</th>
                                </tr>
                            </thead>
                            <tbody>
                                {departments.map(d => (
                                    <tr key={d} className="border-t border-slate-100 dark:border-slate-800">
                                        <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                                            {d}
                                            {geofenced.includes(d) && <span className="ml-2 text-xs font-bold text-blue-600 dark:text-blue-400">con ubicación de oficina</span>}
                                        </td>
                                        {(['office', 'remote'] as Mode[]).map(m => (
                                            <td key={m} className="py-2 pr-3 min-w-[11rem]">
                                                <TriSelect label={`${d}: ${m === 'office' ? 'oficina' : 'teletrabajo'}`}
                                                    inheritLabel={`Como general (${yesNo(deptDefault(d, m))})`}
                                                    value={toTri(policy.departments[d]?.[m])}
                                                    onChange={(t) => setPolicy({ ...policy, departments: setLevel(policy.departments, d, m, t) })} />
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Excepciones por persona</h4>
                <div className="relative max-w-md">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input className="field !pl-9" placeholder="Buscar persona para añadir una excepción" value={query}
                        onChange={(e) => setQuery(e.target.value)} aria-label="Buscar persona" />
                    {matches.length > 0 && (
                        <ul className="absolute z-20 mt-1 w-full card p-1 shadow-pop">
                            {matches.map(u => (
                                <li key={u.id}>
                                    <button type="button" className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                                        onClick={() => {
                                            const dept = u.department || '';
                                            setPolicy({ ...policy, users: { ...policy.users, [u.id]: { office: effectiveDept(dept, 'office'), remote: effectiveDept(dept, 'remote') } } });
                                            setQuery('');
                                        }}>
                                        <span className="font-semibold">{u.name}</span> <span className="text-slate-500 text-xs">{u.department || 'Sin departamento'}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {overridden.length > 0 && (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-slate-500 dark:text-slate-400">
                                    <th className="py-2 pr-3 font-semibold">Persona</th>
                                    <th className="py-2 pr-3 font-semibold">Oficina</th>
                                    <th className="py-2 pr-3 font-semibold">Teletrabajo</th>
                                    <th className="py-2"><span className="sr-only">Quitar</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {overridden.map(id => {
                                    const u = usersById[id];
                                    const dept = u.department || '';
                                    return (
                                        <tr key={id} className="border-t border-slate-100 dark:border-slate-800">
                                            <td className="py-2 pr-3">
                                                <span className="font-semibold text-slate-800 dark:text-slate-200">{u.name}</span>
                                                <span className="block text-xs text-slate-500">{dept || 'Sin departamento'}</span>
                                            </td>
                                            {(['office', 'remote'] as Mode[]).map(m => (
                                                <td key={m} className="py-2 pr-3 min-w-[11rem]">
                                                    <TriSelect label={`${u.name}: ${m === 'office' ? 'oficina' : 'teletrabajo'}`}
                                                        inheritLabel={`Como su departamento (${yesNo(effectiveDept(dept, m))})`}
                                                        value={toTri(policy.users[id]?.[m])}
                                                        onChange={(t) => setPolicy({ ...policy, users: setLevel(policy.users, id, m, t) })} />
                                                </td>
                                            ))}
                                            <td className="py-2">
                                                <button type="button" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={`Quitar excepción de ${u.name}`}
                                                    onClick={() => { const next = { ...policy.users }; delete next[id]; setPolicy({ ...policy, users: next }); }}>
                                                    <X size={16} aria-hidden="true" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button type="button" disabled={saving} onClick={save} className="btn-primary">{saving ? 'Guardando...' : 'Guardar política de ubicación'}</button>
            </div>
        </div>
    );
};
