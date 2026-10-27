import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, LifeBuoy, ShieldOff, ShieldCheck } from 'lucide-react';
import { adminService } from '../services/api';
import type { SupportAccessInfo } from '../types';
import { LoadingState } from './PageState';

const HOURS = [2, 8, 24, 48, 72];

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

const ACTION_LABEL: Record<string, string> = {
    SUPPORT_ACCESS_GRANTED: 'Acceso activado',
    SUPPORT_ACCESS_REVOKED: 'Acceso cerrado',
    SUPPORT_LOGIN: 'Soporte conectado',
    SUPPORT_LOGIN_FAILED: 'Intento con código no válido',
    SUPPORT_REQUEST: 'Acción del soporte',
};

/**
 * Admin → Configuración → Soporte. Xyon Platforms solo entra a los datos cuando la empresa lo
 * activa aquí: acceso temporal con un código de un solo uso, revocable y con todo registrado.
 */
export const SupportAccessPanel: React.FC = () => {
    const [info, setInfo] = useState<SupportAccessInfo | null>(null);
    const [hours, setHours] = useState(24);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [issued, setIssued] = useState<{ code: string; until: string } | null>(null);

    const load = async () => {
        try { setInfo(await adminService.getSupportAccess()); } catch { toast.error('No se pudo cargar el acceso de soporte'); }
    };
    useEffect(() => { void load(); }, []);

    if (!info) return <LoadingState label="Cargando acceso de soporte..." />;

    const grant = async () => {
        setBusy(true);
        try {
            const r = await adminService.grantSupportAccess(hours, reason.trim());
            setIssued({ code: r.code, until: r.until });
            setReason('');
            await load();
        } catch (e: any) {
            toast.error(e?.response?.data?.error || 'No se pudo activar el acceso');
        } finally {
            setBusy(false);
        }
    };

    const revoke = async () => {
        setBusy(true);
        try {
            await adminService.revokeSupportAccess();
            setIssued(null);
            toast.success('Acceso de soporte cerrado');
            await load();
        } catch {
            toast.error('No se pudo cerrar el acceso');
        } finally {
            setBusy(false);
        }
    };

    const copy = (text: string) => {
        navigator.clipboard?.writeText(text).then(() => toast.success('Copiado')).catch(() => toast.error('No se pudo copiar'));
    };

    return (
        <div className="space-y-8">
            <div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-white flex items-center gap-2"><LifeBuoy size={20} aria-hidden="true" /> Soporte de Xyon Platforms</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Xyon Platforms no tiene cuenta en vuestro portal y solo accede a los datos cuando lo activáis aquí. El acceso es temporal,
                    se abre con un código de un solo uso que le dais vosotros, podéis cerrarlo en cualquier momento y todo lo que hace queda registrado abajo.
                </p>
            </div>

            {info.active ? (
                <section className="rounded-[1.5rem] bg-sun p-5 text-ink space-y-2">
                    <p className="font-extrabold flex items-center gap-2"><ShieldCheck size={18} aria-hidden="true" /> Acceso de soporte activo hasta el {fmt(info.until)}</p>
                    <p className="text-sm">Activado por {info.grantedBy || '—'} el {fmt(info.grantedAt)}. Motivo: {info.reason || '—'}. {info.used ? 'El soporte ya ha entrado con el código.' : 'El código aún no se ha usado.'}</p>
                    <button type="button" onClick={revoke} disabled={busy} className="btn-primary !bg-ink !text-white inline-flex items-center gap-2">
                        <ShieldOff size={16} aria-hidden="true" /> Cerrar el acceso ahora
                    </button>
                </section>
            ) : (
                <section className="space-y-4">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200">Dar acceso temporal</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="label" htmlFor="support-hours">Duración</label>
                            <select id="support-hours" className="field" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                                {HOURS.filter(h => h <= info.maxHours).map(h => <option key={h} value={h}>{h} horas</option>)}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="label" htmlFor="support-reason">Motivo</label>
                            <input id="support-reason" className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
                                placeholder="Ej: revisar por qué no se generan los informes de marzo" />
                        </div>
                    </div>
                    <button type="button" onClick={grant} disabled={busy || reason.trim().length < 5} className="btn-primary">
                        {busy ? 'Activando...' : 'Generar código de soporte'}
                    </button>
                </section>
            )}

            {issued && (
                <section role="status" className="rounded-[1.5rem] border-2 border-ink dark:border-lime p-5 space-y-3">
                    <p className="font-bold text-slate-800 dark:text-slate-200">Código de soporte (solo se muestra ahora)</p>
                    <div className="flex flex-wrap items-center gap-3">
                        <code className="text-2xl font-mono font-black tracking-[0.12em] text-ink dark:text-white">{issued.code}</code>
                        <button type="button" onClick={() => copy(issued.code)} className="inline-flex items-center gap-1 text-sm font-bold text-blue-600 dark:text-blue-400"><Copy size={14} aria-hidden="true" /> Copiar</button>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        Dáselo al soporte de Xyon Platforms por teléfono o por el canal de soporte. Vale una sola vez y caduca el {fmt(issued.until)}.
                        No lo envíes por un canal público.
                    </p>
                </section>
            )}

            <section className="space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Registro de accesos y acciones del soporte</h4>
                {info.history.length === 0 ? (
                    <p className="text-sm text-slate-500">Xyon Platforms no ha accedido nunca a vuestros datos.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-slate-500 dark:text-slate-400">
                                    <th className="py-2 pr-3 font-semibold">Fecha</th>
                                    <th className="py-2 pr-3 font-semibold">Qué</th>
                                    <th className="py-2 font-semibold">Detalle</th>
                                </tr>
                            </thead>
                            <tbody>
                                {info.history.map(h => (
                                    <tr key={h.id} className="border-t border-slate-100 dark:border-slate-800 align-top">
                                        <td className="py-2 pr-3 whitespace-nowrap">{fmt(h.at)}</td>
                                        <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-200">{ACTION_LABEL[h.action] || h.action}</td>
                                        <td className="py-2 text-slate-600 dark:text-slate-400">
                                            {h.method && <code className="text-xs">{h.method} {h.path}</code>}
                                            {h.byName && <>Por {h.byName}. </>}
                                            {h.reason && <>Motivo: {h.reason}. </>}
                                            {h.until && <>Hasta el {fmt(h.until)}.</>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
};
