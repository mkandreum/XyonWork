import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, X, Loader2 } from 'lucide-react';
import { payrollService } from '../services/api';
import { registerPayrollUnlockPrompt, setPayrollUnlock } from '../utils/payrollUnlock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { haptic } from '../utils/haptics';

/**
 * Asks for the account password before opening payroll files (see utils/payrollUnlock.ts).
 * Mounted once at the app root; ensurePayrollUnlock() opens it and waits for the result.
 */
export const PayrollUnlockDialog: React.FC = () => {
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const resolver = useRef<((token: string | null) => void) | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        registerPayrollUnlockPrompt(() => new Promise<string | null>((resolve) => {
            resolver.current = resolve;
            setPassword('');
            setError(null);
            setOpen(true);
        }));
        return () => registerPayrollUnlockPrompt(null);
    }, []);

    useEffect(() => {
        if (open) setTimeout(() => inputRef.current?.focus(), 50);
    }, [open]);

    const finish = useCallback((token: string | null) => {
        setOpen(false);
        setPassword('');
        resolver.current?.(token);
        resolver.current = null;
    }, []);

    const cancel = useCallback(() => { if (!loading) finish(null); }, [loading, finish]);
    useEscapeKey(open, cancel);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!password || loading) return;
        setLoading(true);
        setError(null);
        try {
            const { unlockToken, expiresIn } = await payrollService.unlock(password);
            setPayrollUnlock(unlockToken, expiresIn);
            haptic('success');
            finish(unlockToken);
        } catch (err: any) {
            const status = err?.response?.status;
            setError(
                status === 429 ? 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
                    : err?.response?.data?.code === 'WRONG_PASSWORD' ? 'Contraseña incorrecta'
                        : 'No se pudo verificar la contraseña'
            );
            haptic('error');
            setPassword('');
            inputRef.current?.focus();
        } finally {
            setLoading(false);
        }
    };

    if (!open) return null;

    return (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) cancel(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="payroll-unlock-title" onSubmit={submit}
                className="modal-panel max-w-sm animate-scale-in">
                <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <span className="grid place-items-center w-10 h-10 rounded-full bg-lime text-ink" aria-hidden="true">
                            <Lock size={20} />
                        </span>
                        <h3 id="payroll-unlock-title" className="text-lg font-black text-ink dark:text-white">Confirma que eres tú</h3>
                    </div>
                    <button type="button" onClick={cancel} disabled={loading} aria-label="Cerrar"
                        className="p-2 rounded-control text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 disabled:opacity-50">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-5 space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                        Las nóminas están protegidas. Introduce la contraseña de tu cuenta para abrirlas durante los próximos minutos.
                    </p>
                    <label htmlFor="payroll-unlock-password" className="label">Contraseña</label>
                    <input ref={inputRef} id="payroll-unlock-password" type="password" autoComplete="current-password"
                        className="field" value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }}
                        aria-invalid={!!error} aria-describedby={error ? 'payroll-unlock-error' : undefined} disabled={loading} />
                    {error && <p id="payroll-unlock-error" role="alert" className="text-sm font-bold text-danger">{error}</p>}
                </div>
                <div className="p-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={cancel} disabled={loading} className="btn-ghost">Cancelar</button>
                    <button type="submit" disabled={!password || loading} className="btn-primary">
                        {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                        Abrir nómina
                    </button>
                </div>
            </form>
        </div>
    );
};
