import React from 'react';
import { CheckCircle2, ExternalLink, AlertCircle } from 'lucide-react';

/** Recipients the company can tick; the privacy notice lists the ticked ones (art. 13.1.e RGPD). */
export const LEGAL_RECIPIENTS: { id: string; label: string; detail: string }[] = [
    { id: 'gestoria', label: 'Gestoría o asesoría laboral', detail: 'para nóminas, altas, bajas y seguros sociales (como encargada del tratamiento)' },
    { id: 'tgss', label: 'Tesorería General de la Seguridad Social', detail: 'altas, bajas y cotizaciones (obligación legal)' },
    { id: 'aeat', label: 'Agencia Tributaria', detail: 'retenciones del IRPF (obligación legal)' },
    { id: 'itss', label: 'Inspección de Trabajo y Seguridad Social', detail: 'cuando lo requiera, incluido el registro de jornada (art. 34.9 ET)' },
    { id: 'rlt', label: 'Representación legal de las personas trabajadoras', detail: 'en los casos que prevé la ley (p. ej. registro de jornada, copia básica de contratos)' },
    { id: 'prevencion', label: 'Servicio de prevención de riesgos laborales', detail: 'vigilancia de la salud y prevención (Ley 31/1995)' },
    { id: 'mutua', label: 'Mutua colaboradora con la Seguridad Social', detail: 'gestión de incapacidades temporales y accidentes de trabajo' },
    { id: 'banco', label: 'Entidad bancaria', detail: 'pago de la nómina' },
    { id: 'fundae', label: 'FUNDAE', detail: 'formación bonificada, si la empresa la usa' },
    { id: 'seguros', label: 'Aseguradora', detail: 'seguro colectivo o de convenio, si lo hay' },
];

export const parseRecipients = (v?: string | null) => String(v || '').split(',').map(s => s.trim()).filter(Boolean);

const REQUIRED: { key: string; label: string }[] = [
    { key: 'legal.name', label: 'Razón social' },
    { key: 'legal.taxId', label: 'NIF' },
    { key: 'legal.address', label: 'Domicilio' },
    { key: 'privacyEmail', label: 'Email de privacidad' },
];

interface Props {
    settings: Record<string, string>;
    setSetting: (key: string, value: string) => void;
}

const Field: React.FC<{ id: string; label: string; hint?: string; value?: string; onChange: (v: string) => void; type?: string; placeholder?: string; required?: boolean; textarea?: boolean; max?: number }> =
    ({ id, label, hint, value, onChange, type = 'text', placeholder, required, textarea, max = 300 }) => (
        <div>
            <label className="label" htmlFor={id}>{label}{required && <span className="text-coral-ink dark:text-coral"> *</span>}</label>
            {textarea ? (
                <textarea id={id} rows={3} maxLength={max} className="field resize-none" value={value || ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            ) : (
                <input id={id} type={type} maxLength={max} className="field" value={value || ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            )}
            {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
    );

/**
 * Admin → Configuración → Legal y privacidad. Everything the public notices need (art. 13 RGPD,
 * art. 10 LSSI) as plain fields; saved with the rest of the settings ("legal.*" keys, public).
 */
export const LegalSettingsPanel: React.FC<Props> = ({ settings, setSetting }) => {
    const recipients = parseRecipients(settings['legal.recipients']);
    const toggleRecipient = (id: string) => {
        const next = recipients.includes(id) ? recipients.filter(r => r !== id) : [...recipients, id];
        setSetting('legal.recipients', next.join(','));
    };
    const missing = REQUIRED.filter(r => !String(settings[r.key] || '').trim());

    return (
        <div className="space-y-8">
            <div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-white">Legal y privacidad</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Rellena estos datos y la plantilla verá automáticamente el aviso de privacidad, el aviso legal y la política de cookies
                    completos. Tu empresa es la responsable del tratamiento de los datos de su plantilla.
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                    {[['/privacidad', 'Ver aviso de privacidad'], ['/aviso-legal', 'Ver aviso legal'], ['/cookies', 'Ver cookies']].map(([href, label]) => (
                        <a key={href} href={href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 underline-offset-4 hover:underline">
                            {label} <ExternalLink size={13} aria-hidden="true" />
                        </a>
                    ))}
                </div>
                {missing.length > 0 ? (
                    <p role="status" className="mt-4 flex items-start gap-2 rounded-[1.25rem] bg-sun p-3.5 text-sm font-semibold text-ink">
                        <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
                        Faltan datos obligatorios: {missing.map(m => m.label).join(', ')}.
                    </p>
                ) : (
                    <p role="status" className="mt-4 flex items-center gap-2 rounded-[1.25rem] bg-lime/40 p-3.5 text-sm font-semibold text-ink dark:text-white">
                        <CheckCircle2 size={18} aria-hidden="true" /> Los datos obligatorios están completos.
                    </p>
                )}
            </div>

            <section className="space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Datos de la empresa (responsable del tratamiento)</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field id="legal-name" label="Razón social" required value={settings['legal.name']} onChange={(v) => setSetting('legal.name', v)} placeholder="Ejemplo Servicios, S.L." />
                    <Field id="legal-taxid" label="NIF" required value={settings['legal.taxId']} onChange={(v) => setSetting('legal.taxId', v.toUpperCase())} placeholder="B12345678" max={20} />
                    <div className="md:col-span-2">
                        <Field id="legal-address" label="Domicilio social" required value={settings['legal.address']} onChange={(v) => setSetting('legal.address', v)} placeholder="Calle, número, código postal, ciudad" />
                    </div>
                    <Field id="legal-phone" label="Teléfono de contacto" value={settings['legal.phone']} onChange={(v) => setSetting('legal.phone', v)} type="tel" max={30} />
                    <Field id="privacyEmail2" label="Email de privacidad" required type="email" value={settings.privacyEmail} onChange={(v) => setSetting('privacyEmail', v)}
                        placeholder="privacidad@tuempresa.com" hint="Donde la plantilla ejerce sus derechos." />
                    <div className="md:col-span-2">
                        <Field id="legal-registry" label="Datos registrales" value={settings['legal.registry']} onChange={(v) => setSetting('legal.registry', v)}
                            placeholder="Registro Mercantil de Madrid, tomo 0000, folio 00, hoja M-000000" hint="Obligatorio si la sociedad está inscrita en el Registro Mercantil (art. 10 LSSI)." />
                    </div>
                </div>
            </section>

            <section className="space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Delegado/a de protección de datos (DPD)</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400">Solo si tu empresa lo tiene designado (art. 37 RGPD, art. 34 LOPDGDD). Si no, déjalo vacío.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field id="legal-dpo-name" label="Nombre o empresa del DPD" value={settings['legal.dpoName']} onChange={(v) => setSetting('legal.dpoName', v)} />
                    <Field id="legal-dpo-email" label="Email del DPD" type="email" value={settings['legal.dpoEmail']} onChange={(v) => setSetting('legal.dpoEmail', v)} />
                </div>
            </section>

            <section className="space-y-3">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">A quién se comunican los datos</h4>
                <p className="text-sm text-slate-500 dark:text-slate-400">Marca los que apliquen en tu empresa.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {LEGAL_RECIPIENTS.map(r => (
                        <label key={r.id} className="flex items-start gap-3 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900">
                            <input type="checkbox" className="mt-1 h-4 w-4 accent-blue-600" checked={recipients.includes(r.id)} onChange={() => toggleRecipient(r.id)} />
                            <span>
                                <span className="block font-semibold text-slate-800 dark:text-slate-200">{r.label}</span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400">{r.detail}</span>
                            </span>
                        </label>
                    ))}
                </div>
                {recipients.includes('gestoria') && (
                    <Field id="legal-gestoria" label="Nombre de la gestoría (opcional)" value={settings['legal.gestoriaName']} onChange={(v) => setSetting('legal.gestoriaName', v)} />
                )}
                <Field id="legal-recipients-other" label="Otros destinatarios" textarea max={600} value={settings['legal.recipientsOther']}
                    onChange={(v) => setSetting('legal.recipientsOther', v)} placeholder="Ej: empresa de software de nóminas X (encargado), grupo empresarial Y…" />
            </section>

            <section className="space-y-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Conservación y otros</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field id="legal-payroll-years" label="Años de conservación de nóminas" type="number" max={2}
                        value={settings['legal.payrollRetentionYears']} onChange={(v) => setSetting('legal.payrollRetentionYears', v.replace(/\D/g, '').slice(0, 2))}
                        placeholder="4" hint="Mínimo 4 (Seguridad Social y Agencia Tributaria). Muchas empresas usan 6 (art. 30 Código de Comercio)." />
                    <Field id="legal-jurisdiction" label="Juzgados competentes (ciudad)" value={settings['legal.jurisdiction']} onChange={(v) => setSetting('legal.jurisdiction', v)} placeholder="Madrid" max={80} />
                </div>
                <Field id="legal-extra" label="Información adicional para la plantilla" textarea max={2000} value={settings['legal.extraNotice']}
                    onChange={(v) => setSetting('legal.extraNotice', v)}
                    placeholder="Ej: política de desconexión digital, canal interno de información (Ley 2/2023), videovigilancia…" hint="Se añade al final del aviso de privacidad." />
            </section>
        </div>
    );
};
