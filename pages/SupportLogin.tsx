import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, AlertCircle, ShieldCheck } from 'lucide-react';
import { AuthShell, AuthField, PillButton } from '../components/AuthShell';
import { useAuth } from '../context/AuthContext';

/**
 * /soporte — entrada del soporte de Xyon Platforms con el código de un solo uso que da la empresa
 * (Configuración → Soporte). XyonWorkMonitor (Aplicaciones → Soporte) abre /soporte#c=<código>:
 * el código va en el fragmento, que el navegador nunca envía al servidor ni a los logs.
 */
export const SupportLoginPage: React.FC = () => {
    const { supportLogin } = useAuth();
    const navigate = useNavigate();
    const [code, setCode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const tried = useRef(false);

    const submit = async (value: string) => {
        setBusy(true);
        setError(null);
        try {
            await supportLogin(value.trim());
            navigate('/admin', { replace: true });
        } catch (e: any) {
            setError(e?.response?.data?.error || 'No se pudo entrar. Pide un código nuevo a la empresa.');
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        if (tried.current) return;
        tried.current = true;
        const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('c');
        if (fromHash) {
            // Fuera de la barra de direcciones y del historial antes de usarlo
            window.history.replaceState(null, '', window.location.pathname);
            setCode(fromHash);
            void submit(fromHash);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <AuthShell
            headline={'Soporte\ntécnico.'}
            tagline="Acceso temporal de Xyon Platforms autorizado por la empresa."
            title="Acceso de soporte"
            subtitle="Introduce el código que te ha dado la empresa"
        >
            <form onSubmit={(e) => { e.preventDefault(); void submit(code); }} className="space-y-5">
                <AuthField id="support-code" label="Código de soporte" icon={<KeyRound size={20} />} autoComplete="off" required
                    value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XYON-XXXX-XXXX-XXXX"
                    className="font-mono tracking-[0.12em]" />
                {error && (
                    <p role="alert" className="flex items-start gap-2 rounded-[1.375rem] bg-coral/15 px-4 py-3 text-sm font-bold text-coral-ink dark:text-coral">
                        <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
                    </p>
                )}
                <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
                    El código vale una sola vez y caduca cuando decida la empresa. Todo lo que hagas en esta sesión queda registrado y la empresa lo ve.
                </p>
                <PillButton type="submit" loading={busy} loadingText="Entrando…" disabled={!code.trim()}>Entrar como soporte</PillButton>
            </form>
        </AuthShell>
    );
};
