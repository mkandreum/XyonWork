import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Loader2, ShieldCheck, HardDrive, Cloud, Archive } from 'lucide-react';
import { adminService } from '../services/api';
import { haptic } from '../utils/haptics';

/**
 * Admin → Copias y exportación: explains the automatic backups and generates the encrypted full
 * export (.xyonbackup) for moving or restoring the instance on another server.
 */
export const ExportPanel: React.FC = () => {
    const [password, setPassword] = useState('');
    const [passphrase, setPassphrase] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const mismatch = confirm.length > 0 && confirm !== passphrase;
    const valid = password.length > 0 && passphrase.length >= 12 && confirm === passphrase;

    const run = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
            const blob = await adminService.exportAll(password, passphrase);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `xyonempleados-export-${new Date().toISOString().slice(0, 10)}.xyonbackup`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
            haptic('success');
            toast.success('Export descargado. Guárdalo junto a la frase en un lugar seguro.', { duration: 6000 });
            setPassword('');
        } catch (err: any) {
            haptic('error');
            let message = err?.response?.data?.error;
            if (!message && err?.response?.data instanceof Blob) {
                try { message = JSON.parse(await err.response.data.text()).error; } catch { /* */ }
            }
            toast.error(message || 'No se pudo generar el export');
        } finally {
            setBusy(false);
        }
    };

    const Item: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
        <div className="flex gap-3">
            <span className="grid place-items-center w-10 h-10 rounded-full bg-lime text-ink shrink-0" aria-hidden="true">{icon}</span>
            <div>
                <p className="font-black text-ink dark:text-white">{title}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">{children}</p>
            </div>
        </div>
    );

    return (
        <div className="space-y-8">
            <section className="space-y-4">
                <h3 className="text-lg font-medium text-slate-900 dark:text-white">Cómo se protegen tus datos</h3>
                <Item icon={<HardDrive size={18} />} title="Copia automática diaria">
                    Base de datos y documentos, cifrados e incrementales, con 7 copias diarias, 4 semanales y 12 mensuales.
                </Item>
                <Item icon={<Cloud size={18} />} title="Copia fuera del servidor">
                    Si tu plan lo incluye, cada copia se envía cifrada a un almacenamiento externo en la UE.
                </Item>
                <Item icon={<Archive size={18} />} title="Export completo (abajo)">
                    Un único archivo cifrado con todo, para migrar a otro servidor o guardar una copia propia.
                </Item>
            </section>

            <form onSubmit={run} className="rounded-card border-thick border-ink dark:border-slate-700 p-5 space-y-4">
                <div className="flex items-start gap-3">
                    <ShieldCheck className="text-ink dark:text-lime shrink-0" aria-hidden="true" />
                    <div>
                        <h3 className="font-black text-ink dark:text-white">Export completo cifrado</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                            Contiene nóminas, justificantes y datos de toda la plantilla. Se cifra con la frase que elijas:
                            sin ella no se puede abrir y no la guardamos. Queda registrado en la auditoría.
                        </p>
                    </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label htmlFor="exp-pass" className="label">Frase de cifrado (12+ caracteres)</label>
                        <input id="exp-pass" type="password" autoComplete="new-password" className="field" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
                    </div>
                    <div>
                        <label htmlFor="exp-pass2" className="label">Repite la frase</label>
                        <input id="exp-pass2" type="password" autoComplete="new-password" className="field" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} />
                        {mismatch && <p className="mt-1 text-sm font-bold text-danger">No coincide</p>}
                    </div>
                    <div className="sm:col-span-2">
                        <label htmlFor="exp-account" className="label">Tu contraseña (confirmación)</label>
                        <input id="exp-account" type="password" autoComplete="current-password" className="field max-w-sm" value={password} onChange={(e) => setPassword(e.target.value)} />
                    </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    Para restaurar: <code>node scripts/restore-export.js archivo.xyonbackup</code> en el servidor nuevo, con la misma ENCRYPTION_KEY.
                </p>
                <button type="submit" disabled={!valid || busy} className="btn-primary disabled:opacity-50">
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    {busy ? 'Generando…' : 'Descargar export cifrado'}
                </button>
            </form>
        </div>
    );
};
