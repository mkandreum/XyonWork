import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useSettings } from '../hooks/useSettings';

/**
 * Public legal pages (no login): employee privacy notice, cookies and account deletion
 * (required by Google Play). Summaries of docs/legal/, filled with the company's own data.
 */
const Shell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
    const { settings } = useSettings();
    return (
        <div className="min-h-screen bg-paper dark:bg-slate-950 px-4 py-10">
            <article className="mx-auto max-w-2xl card p-6 sm:p-10 space-y-5 text-slate-700 dark:text-slate-300 leading-relaxed">
                <Link to="/login" className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 dark:text-blue-400"><ArrowLeft size={16} aria-hidden="true" /> Volver</Link>
                <p className="text-sm font-bold text-slate-500">{settings.companyName || 'Tu empresa'}</p>
                <h1 className="page-title">{title}</h1>
                {children}
                <p className="text-xs text-slate-500 pt-4 border-t border-slate-200 dark:border-slate-800">
                    Contacto de privacidad: {settings.privacyEmail ? <a className="font-bold text-blue-600 dark:text-blue-400" href={`mailto:${settings.privacyEmail}`}>{String(settings.privacyEmail)}</a> : 'el departamento de RRHH de tu empresa'}.
                    {' '}Puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
                </p>
            </article>
        </div>
    );
};

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="font-display font-black text-xl text-ink dark:text-white pt-2">{children}</h2>;

export const PrivacyPage: React.FC = () => {
    const { settings } = useSettings();
    const company = settings.companyName || 'tu empresa';
    return (
        <Shell title="Protección de datos">
            <p><b>{company}</b> es responsable del tratamiento de los datos de su plantilla en este portal. El proveedor de la aplicación los trata solo por su cuenta (encargado del tratamiento) y en la Unión Europea.</p>
            <H2>Qué datos y para qué</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li><b>Registro de jornada</b> (obligación legal, art. 34.9 ET): entradas, salidas y modalidad oficina/teletrabajo. Se conserva 4 años.</li>
                <li><b>Ubicación al fichar en la oficina</b>, solo si la empresa la activa y solo en ese momento; se borra a los 30 días. <b>En teletrabajo no se registra tu ubicación.</b></li>
                <li><b>Ausencias, vacaciones y justificantes</b> (contrato y obligaciones laborales). Los justificantes pueden contener datos de salud: se guardan cifrados y solo los ven RRHH y tu responsable.</li>
                <li><b>Nóminas</b>: se guardan cifradas y para abrirlas se pide tu contraseña.</li>
                <li><b>Seguridad</b>: accesos y acciones sensibles quedan registrados para proteger tu cuenta.</li>
            </ul>
            <H2>Tus derechos</H2>
            <p>Acceso, rectificación, supresión, limitación, oposición y portabilidad. Desde el portal puedes descargar <b>tus datos</b> (Perfil → Descargar mis datos) y <b>tu registro de jornada</b> (Calendario → Mi registro). No se toman decisiones automatizadas sobre ti: los avisos de retraso los revisa una persona.</p>
        </Shell>
    );
};

export const CookiesPage: React.FC = () => (
    <Shell title="Cookies">
        <p>El portal <b>no usa cookies de analítica, publicidad ni de terceros</b>, y no carga recursos externos. Solo usa elementos técnicos necesarios, exentos de consentimiento (art. 22.2 LSSI):</p>
        <ul className="list-disc pl-5 space-y-1">
            <li><code>xyon_session</code>: cookie de sesión segura (HttpOnly, 24 horas).</li>
            <li>Almacenamiento local del navegador: tu perfil básico y la caducidad de la sesión, tema y color, menú plegado, «Recordarme» y la última modalidad de fichaje.</li>
        </ul>
    </Shell>
);

export const DeleteAccountPage: React.FC = () => (
    <Shell title="Eliminar tu cuenta">
        <p>Tu cuenta la gestiona tu empresa. Para darte de baja, pídeselo a RRHH o escribe al contacto de privacidad indicado abajo.</p>
        <p>Al darte de baja pierdes el acceso y se borran tus datos de contacto, avatar y notificaciones. <b>El registro de jornada y las nóminas se conservan durante el plazo legal</b> (4 años para el registro de jornada) y después se eliminan.</p>
        <p>Antes puedes descargar una copia de tus datos desde Perfil → Descargar mis datos.</p>
    </Shell>
);
