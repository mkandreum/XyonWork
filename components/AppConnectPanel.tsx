import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';

const ROOT_DOMAIN = 'xyonwork.com';

/**
 * QR and company code for the Android app's "Conecta con tu empresa" screen.
 * The QR only carries this portal's public address (never a token or credentials).
 */
export const AppConnectPanel: React.FC = () => {
    const origin = window.location.origin;
    const host = window.location.hostname;
    // Short code only exists for *.xyonwork.com; own domains are typed in full
    const code = host.endsWith(`.${ROOT_DOMAIN}`) ? host.slice(0, -(ROOT_DOMAIN.length + 1)) : host;
    const [svg, setSvg] = useState('');
    const [png, setPng] = useState('');

    useEffect(() => {
        const opts = { errorCorrectionLevel: 'M' as const, margin: 1, color: { dark: '#0C0C12', light: '#FFFFFF' } };
        QRCode.toString(origin, { ...opts, type: 'svg' }).then(setSvg).catch(() => setSvg(''));
        QRCode.toDataURL(origin, { ...opts, width: 1024 }).then(setPng).catch(() => setPng(''));
    }, [origin]);

    const copy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success('Copiado');
        } catch {
            toast.error('No se pudo copiar');
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-white">Conectar la app móvil</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Al abrir la app por primera vez, tus empleados eligen la empresa escaneando este QR o escribiendo el código.
                    La app comprueba el servidor y muestra el nombre de la empresa antes de pedir la contraseña.
                </p>
            </div>

            <div className="grid gap-6 md:grid-cols-[auto,1fr] items-start">
                <div className="w-56 h-56 rounded-card border-thick border-ink bg-white p-3 grid place-items-center">
                    {svg
                        ? <div className="w-full h-full [&>svg]:w-full [&>svg]:h-full" role="img" aria-label={`Código QR de ${origin}`} dangerouslySetInnerHTML={{ __html: svg }} />
                        : <Smartphone className="text-slate-400" size={48} aria-hidden="true" />}
                </div>

                <div className="space-y-4">
                    <div>
                        <span className="label">Código de empresa</span>
                        <div className="flex items-center gap-2">
                            <code className="field font-mono text-lg font-black">{code}</code>
                            <button type="button" onClick={() => copy(code)} className="btn-ghost" aria-label="Copiar código"><Copy size={18} /></button>
                        </div>
                    </div>
                    <div>
                        <span className="label">Dirección</span>
                        <div className="flex items-center gap-2">
                            <code className="field font-mono text-sm break-all">{origin}</code>
                            <button type="button" onClick={() => copy(origin)} className="btn-ghost" aria-label="Copiar dirección"><Copy size={18} /></button>
                        </div>
                    </div>
                    {png && (
                        <a href={png} download={`qr-app-${code}.png`} className="btn-secondary inline-flex">
                            <Download size={18} aria-hidden="true" /> Descargar QR para imprimir
                        </a>
                    )}
                </div>
            </div>
        </div>
    );
};
