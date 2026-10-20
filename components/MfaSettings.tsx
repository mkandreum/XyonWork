import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { ShieldCheck, ShieldAlert, Copy, Download, Loader2 } from 'lucide-react';
import { authService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { haptic } from '../utils/haptics';

type Status = { enabled: boolean; required: boolean; recoveryCodesLeft: number };

/**
 * Two-step verification (TOTP): enrol with an authenticator app, show recovery codes once,
 * and turn it off (only when it is not mandatory for the role).
 */
export const MfaSettings: React.FC<{ onEnabled?: () => void }> = ({ onEnabled }) => {
    const { user, updateUser } = useAuth();
    const [status, setStatus] = useState<Status | null>(null);
    const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const enabledUser = useRef<any>(null);

    const load = () => authService.mfaStatus().then(setStatus).catch(() => setStatus(null));
    useEffect(() => { load(); }, []);

    const start = async () => {
        setBusy(true);
        setError(null);
        try {
            const { secret, otpauthUri } = await authService.mfaSetup();
            const qr = await QRCode.toString(otpauthUri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0C0C12', light: '#FFFFFF' } });
            setSetup({ secret, qr });
        } catch (e: any) {
            setError(e?.response?.data?.error || 'No se pudo iniciar la configuración');
        } finally {
            setBusy(false);
        }
    };

    const enable = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const data = await authService.mfaEnable(code.trim());
            setRecoveryCodes(data.recoveryCodes);
            setSetup(null);
            setCode('');
            // The user is updated only after "Ya los he guardado": updating it now would lift the
            // admin gate and unmount this screen before the one-time recovery codes are seen.
            enabledUser.current = { ...(user as any), ...data.user, mfaEnabled: true, mfaSetupRequired: false };
            haptic('success');
            load();
        } catch (e: any) {
            setError(e?.response?.data?.error || 'Código incorrecto');
            haptic('error');
        } finally {
            setBusy(false);
        }
    };

    const disable = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const { user: u } = await authService.mfaDisable(password, code.trim());
            updateUser({ ...(user as any), ...u, mfaEnabled: false });
            setPassword('');
            setCode('');
            toast.success('Verificación en dos pasos desactivada');
            load();
        } catch (e: any) {
            setError(e?.response?.data?.error || 'No se pudo desactivar');
            haptic('error');
        } finally {
            setBusy(false);
        }
    };

    const codesText = (recoveryCodes || []).join('\n');
    const downloadCodes = () => {
        const blob = new Blob([`Códigos de recuperación (${user?.email})\nCada código sirve una sola vez.\n\n${codesText}\n`], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'codigos-recuperacion.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
    };

    if (!status) return <p className="text-sm text-slate-500"><Loader2 className="inline animate-spin mr-2" size={16} />Cargando…</p>;

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3">
                <span className={`grid place-items-center w-10 h-10 rounded-full shrink-0 ${status.enabled ? 'bg-lime text-ink' : 'bg-sun text-ink'}`} aria-hidden="true">
                    {status.enabled ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
                </span>
                <div>
                    <p className="font-black text-ink dark:text-white">
                        Verificación en dos pasos {status.enabled ? 'activada' : 'desactivada'}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {status.enabled
                            ? `Al iniciar sesión se pide un código de tu app autenticadora. Te quedan ${status.recoveryCodesLeft} códigos de recuperación.`
                            : status.required
                                ? 'Obligatoria para administradores: protege los datos de toda la plantilla.'
                                : 'Recomendada: además de la contraseña, se pedirá un código de tu móvil.'}
                    </p>
                </div>
            </div>

            {recoveryCodes && (
                <div className="rounded-card border-thick border-ink bg-sun-soft p-4 space-y-3">
                    <p className="font-black text-ink">Guarda tus códigos de recuperación</p>
                    <p className="text-sm text-ink">Sirven si pierdes el móvil. Cada uno funciona una vez y no se volverán a mostrar.</p>
                    <ul className="grid grid-cols-2 gap-2 font-mono text-sm text-ink">
                        {recoveryCodes.map(c => <li key={c} className="bg-white rounded-control px-2 py-1 text-center">{c}</li>)}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-secondary" onClick={() => navigator.clipboard.writeText(codesText).then(() => toast.success('Copiados'))}><Copy size={16} /> Copiar</button>
                        <button type="button" className="btn-secondary" onClick={downloadCodes}><Download size={16} /> Descargar</button>
                        <button type="button" className="btn-primary" onClick={() => {
                            setRecoveryCodes(null);
                            if (enabledUser.current) updateUser(enabledUser.current);
                            onEnabled?.();
                        }}>Ya los he guardado</button>
                    </div>
                </div>
            )}

            {!status.enabled && !setup && !recoveryCodes && (
                <button type="button" onClick={start} disabled={busy} className="btn-primary">
                    {busy && <Loader2 size={16} className="animate-spin" />} Activar verificación en dos pasos
                </button>
            )}

            {setup && (
                <form onSubmit={enable} className="space-y-4">
                    <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                        <li>Abre tu app autenticadora (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
                        <li>Escanea el código QR o introduce la clave manualmente.</li>
                        <li>Escribe el código de 6 dígitos que muestra la app.</li>
                    </ol>
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="w-44 h-44 rounded-card border-thick border-ink bg-white p-2 [&>svg]:w-full [&>svg]:h-full" role="img" aria-label="Código QR para la app autenticadora" dangerouslySetInnerHTML={{ __html: setup.qr }} />
                        <div className="min-w-0">
                            <span className="label">Clave manual</span>
                            <code className="block font-mono text-sm break-all bg-slate-100 dark:bg-slate-800 rounded-control px-3 py-2">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                        </div>
                    </div>
                    <div>
                        <label htmlFor="mfa-code" className="label">Código de 6 dígitos</label>
                        <input id="mfa-code" className="field max-w-[12rem] font-mono text-lg tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                            value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(null); }} />
                    </div>
                    {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
                    <div className="flex gap-2">
                        <button type="button" className="btn-ghost" onClick={() => { setSetup(null); setCode(''); }}>Cancelar</button>
                        <button type="submit" className="btn-primary" disabled={busy || code.length !== 6}>
                            {busy && <Loader2 size={16} className="animate-spin" />} Activar
                        </button>
                    </div>
                </form>
            )}

            {status.enabled && !status.required && !recoveryCodes && (
                <details className="rounded-card border border-slate-200 dark:border-slate-700 p-4">
                    <summary className="cursor-pointer font-bold text-ink dark:text-white">Desactivar</summary>
                    <form onSubmit={disable} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="mfa-off-pass" className="label">Contraseña</label>
                            <input id="mfa-off-pass" type="password" autoComplete="current-password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} />
                        </div>
                        <div>
                            <label htmlFor="mfa-off-code" className="label">Código o código de recuperación</label>
                            <input id="mfa-off-code" className="field font-mono" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                        </div>
                        {error && <p role="alert" className="sm:col-span-2 text-sm font-bold text-danger">{error}</p>}
                        <div className="sm:col-span-2">
                            <button type="submit" className="btn-danger" disabled={busy || !password || !code}>Desactivar verificación en dos pasos</button>
                        </div>
                    </form>
                </details>
            )}
            {!setup && !recoveryCodes && error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
        </div>
    );
};
