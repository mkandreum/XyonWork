import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { LEGAL_RECIPIENTS, parseRecipients } from '../components/LegalSettingsPanel';

/**
 * Public legal pages (no login): privacy notice (art. 13 RGPD), legal notice (art. 10 LSSI),
 * cookies (art. 22.2 LSSI) and account deletion (Google Play). Filled with what the admin enters
 * in Configuración → Legal y privacidad (GET /api/public/legal); summaries of docs/legal/.
 */
interface LegalInfo {
    companyName: string;
    privacyEmail: string | null;
    legal: Record<string, string>;
    location: { office: boolean; remote: boolean };
    geoRetentionDays: number;
    auditIpRetentionMonths: number;
    fichajeRetentionYears: number;
    provider: { name: string | null; taxId: string | null; address: string | null; email: string | null };
}

const EMPTY: LegalInfo = {
    companyName: '', privacyEmail: null, legal: {}, location: { office: false, remote: false },
    geoRetentionDays: 30, auditIpRetentionMonths: 12, fichajeRetentionYears: 4,
    provider: { name: null, taxId: null, address: null, email: null },
};

const useLegalInfo = () => {
    const [info, setInfo] = useState<LegalInfo>(EMPTY);
    useEffect(() => {
        fetch('/api/public/legal')
            .then(r => (r.ok ? r.json() : Promise.reject()))
            .then((d: LegalInfo) => setInfo({ ...EMPTY, ...d, legal: d.legal || {}, provider: { ...EMPTY.provider, ...(d.provider || {}) } }))
            .catch(() => { /* texto genérico */ });
    }, []);
    return info;
};

const Mail: React.FC<{ to?: string | null; fallback?: string }> = ({ to, fallback = 'el departamento de RRHH de tu empresa' }) =>
    to ? <a className="font-bold text-blue-600 dark:text-blue-400" href={`mailto:${to}`}>{to}</a> : <>{fallback}</>;

const PAGES = [
    { to: '/privacidad', label: 'Privacidad' },
    { to: '/aviso-legal', label: 'Aviso legal' },
    { to: '/cookies', label: 'Cookies' },
    { to: '/eliminar-cuenta', label: 'Eliminar cuenta' },
    { to: '/privacidad-app', label: 'La app' },
];

const Shell: React.FC<{ title: string; info: LegalInfo; children: React.ReactNode }> = ({ title, info, children }) => {
    const navigate = useNavigate();
    const company = info.legal.name || info.companyName || 'Tu empresa';
    return (
        <div className="min-h-screen bg-paper dark:bg-slate-950 px-4 py-10">
            <article className="mx-auto max-w-3xl card p-6 sm:p-10 space-y-5 text-slate-700 dark:text-slate-300 leading-relaxed">
                <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/login'))}
                    className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 dark:text-blue-400">
                    <ArrowLeft size={16} aria-hidden="true" /> Volver
                </button>
                <nav aria-label="Información legal" className="flex flex-wrap gap-2 text-sm">
                    {PAGES.map(p => (
                        <NavLink key={p.to} to={p.to} className={({ isActive }) =>
                            `px-3 py-1.5 rounded-full font-bold ${isActive ? 'bg-ink text-white dark:bg-lime dark:text-ink' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                            {p.label}
                        </NavLink>
                    ))}
                </nav>
                <p className="text-sm font-bold text-slate-500">{company}</p>
                <h1 className="page-title">{title}</h1>
                {children}
                <p className="text-xs text-slate-500 pt-4 border-t border-slate-200 dark:border-slate-800">
                    Contacto de privacidad: <Mail to={info.privacyEmail} />.
                    {' '}Si crees que no se han atendido tus derechos, puedes reclamar ante la Agencia Española de Protección de Datos
                    {' '}(<a className="underline" href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">aepd.es</a>).
                </p>
            </article>
        </div>
    );
};

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="font-display font-black text-xl text-ink dark:text-white pt-2">{children}</h2>;

const Row: React.FC<{ purpose: React.ReactNode; data: React.ReactNode; basis: React.ReactNode; keep: React.ReactNode }> = ({ purpose, data, basis, keep }) => (
    <tr className="border-t border-slate-200 dark:border-slate-800 align-top">
        <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">{purpose}</td>
        <td className="py-2.5 pr-3">{data}</td>
        <td className="py-2.5 pr-3">{basis}</td>
        <td className="py-2.5">{keep}</td>
    </tr>
);

export const PrivacyPage: React.FC = () => {
    const info = useLegalInfo();
    const l = info.legal;
    const company = l.name || info.companyName || 'tu empresa';
    const payrollYears = Math.max(4, parseInt(l.payrollRetentionYears || '4', 10) || 4);
    const recipients = parseRecipients(l.recipients);
    const chosen = LEGAL_RECIPIENTS.filter(r => recipients.includes(r.id));
    const { office, remote } = info.location;

    return (
        <Shell title="Protección de datos" info={info}>
            <p>Esta información explica cómo se tratan tus datos en el portal del empleado, como exige el art. 13 del Reglamento General de Protección de Datos (RGPD) y la Ley Orgánica 3/2018 (LOPDGDD).</p>

            <H2>Responsable del tratamiento</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li><b>{company}</b>{l.taxId && <>, NIF {l.taxId}</>}{l.address && <>, {l.address}</>}.</li>
                <li>Contacto: <Mail to={info.privacyEmail} />{l.phone && <> · {l.phone}</>}.</li>
                {(l.dpoName || l.dpoEmail) && <li>Delegado/a de protección de datos: {l.dpoName}{l.dpoName && l.dpoEmail && ' · '}<Mail to={l.dpoEmail} fallback="" />.</li>}
            </ul>
            <p>
                El software XyonWork es de <b>{info.provider.name || 'Xyon Platforms'}</b>{info.provider.taxId && <> (NIF {info.provider.taxId})</>}, que aloja y mantiene el servicio
                como encargado del tratamiento (art. 28 RGPD): trata los datos solo por cuenta de la empresa y siguiendo sus instrucciones, nunca para fines propios,
                y no los cede ni los vende. Los datos se alojan en la Unión Europea.
            </p>

            <H2>Cómo se protegen tus datos</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li>Todo viaja cifrado (HTTPS).</li>
                <li>
                    Se guardan cifrados (AES-256): tu teléfono, dirección y contacto de emergencia, los importes de tus nóminas, las justificaciones
                    y motivos que escribes, las nóminas y justificantes (pueden contener datos de salud), los secretos de acceso y las copias de seguridad.
                    El nombre, el email y las horas de fichaje no se cifran porque hacen falta para iniciar sesión y calcular la jornada.
                </li>
                <li>
                    {info.provider.name || 'Xyon Platforms'} solo accede a los datos cuando la empresa lo solicita expresamente para darle soporte: su
                    administrador activa un acceso temporal con un código de un solo uso, puede cerrarlo cuando quiera y ve todo lo que hace el soporte.
                    Su personal está obligado a la confidencialidad y no usa tus datos para nada más.
                </li>
                <li>Al terminar el contrato con la empresa, los datos se le devuelven o se borran, según indique.</li>
            </ul>

            <H2>Qué datos, para qué, con qué base y cuánto tiempo</H2>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-left text-slate-500 dark:text-slate-400">
                            <th className="py-2 pr-3">Finalidad</th><th className="py-2 pr-3">Datos</th><th className="py-2 pr-3">Base jurídica</th><th className="py-2">Conservación</th>
                        </tr>
                    </thead>
                    <tbody>
                        <Row purpose="Gestión de la relación laboral" data="Nombre, email, teléfono, dirección, contacto de emergencia, departamento, puesto, foto (opcional)"
                            basis="Ejecución del contrato de trabajo (art. 6.1.b RGPD)" keep="Mientras dure la relación; después, bloqueados durante los plazos legales de reclamación" />
                        <Row purpose="Registro de jornada" data="Hora de entrada y salida, modalidad (oficina / teletrabajo), dispositivo y correcciones"
                            basis="Obligación legal (art. 6.1.c RGPD; art. 34.9 Estatuto de los Trabajadores; art. 14 Ley 10/2021)" keep={`${info.fichajeRetentionYears} años`} />
                        {(office || remote) && (
                            <Row purpose="Ubicación al fichar"
                                data={<>Posición GPS en el momento de fichar{office && remote ? ' en la oficina y en teletrabajo' : office ? ' en la oficina' : ' en teletrabajo'}, solo si la empresa lo ha activado para tu departamento o para ti. <b>Nunca es un seguimiento continuo.</b></>}
                                basis="Control del cumplimiento de las obligaciones laborales (art. 20.3 ET; art. 90 LOPDGDD), con información previa"
                                keep={`${info.geoRetentionDays} días; después se borra y se conserva solo la hora`} />
                        )}
                        <Row purpose="Vacaciones, permisos y ausencias" data="Fechas, tipo de ausencia, justificantes"
                            basis="Contrato y obligaciones laborales (art. 6.1.b y c RGPD)" keep="Mientras dure la relación y 4 años más" />
                        <Row purpose="Justificantes médicos" data="Pueden contener datos de salud. Se guardan cifrados; solo los ven RRHH y tu responsable"
                            basis="Obligaciones en materia laboral y de Seguridad Social (art. 9.2.b RGPD)" keep="Mientras dure la relación y 4 años más" />
                        <Row purpose="Nóminas" data="Documento de la nómina e importes. Cifradas; para abrirlas se pide tu contraseña"
                            basis="Contrato y obligación legal (art. 6.1.b y c RGPD; normativa laboral, de Seguridad Social y tributaria)" keep={`${payrollYears} años`} />
                        <Row purpose="Avisos y comunicaciones" data="Notificaciones, comunicados, emails de servicio"
                            basis="Ejecución del contrato (art. 6.1.b RGPD)" keep="Mientras dure la relación" />
                        <Row purpose="Seguridad del portal" data="Inicios de sesión, IP, navegador, acciones sensibles (registro de auditoría)"
                            basis="Interés legítimo en proteger los datos y obligación de seguridad (arts. 6.1.f y 32 RGPD)" keep={`IP y navegador: ${info.auditIpRetentionMonths} meses; el registro de la acción, el tiempo necesario para acreditar la seguridad`} />
                    </tbody>
                </table>
            </div>
            {!office && !remote && <p><b>Tu empresa no registra tu ubicación al fichar.</b></p>}
            {!remote && (office || remote) && <p><b>En teletrabajo no se registra tu ubicación.</b></p>}

            <H2>¿Es obligatorio facilitar los datos?</H2>
            <p>
                Los datos laborales y el registro de jornada son necesarios para la relación laboral y por obligación legal: sin ellos no se podría
                gestionar tu contrato. El teléfono, la dirección, el contacto de emergencia y la foto de perfil son opcionales.
            </p>

            <H2>De dónde salen los datos</H2>
            <p>Los facilitas tú (al darte de alta y al usar el portal) o los incorpora RRHH a partir de tu contrato. Los fichajes se generan cuando fichas.</p>

            <H2>A quién se comunican</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li>Dentro de la empresa, solo RRHH y tu responsable de departamento, en lo necesario para su función.</li>
                <li>El proveedor de la aplicación, como encargado del tratamiento.</li>
                {chosen.map(r => (
                    <li key={r.id}><b>{r.id === 'gestoria' && l.gestoriaName ? `${r.label} (${l.gestoriaName})` : r.label}</b>: {r.detail}.</li>
                ))}
                {l.recipientsOther && <li>{l.recipientsOther}</li>}
            </ul>
            <p>No se venden ni se ceden datos a terceros fuera de estos casos o de una obligación legal.</p>

            <H2>Transferencias fuera de la Unión Europea</H2>
            <p>
                Los datos se guardan en la Unión Europea. Solo si activas las <b>notificaciones del navegador</b>, el aviso viaja cifrado a través del
                servicio de notificaciones del fabricante de tu navegador (Google, Mozilla, Apple o Microsoft), que puede estar fuera de la UE y se ampara
                en el Marco de Privacidad de Datos UE-EE. UU. o en cláusulas contractuales tipo. El contenido va cifrado de extremo a extremo; ellos solo
                ven datos técnicos de entrega. Puedes desactivarlas en cualquier momento. La app Android recibe los avisos directamente del servidor de la empresa, sin servicios de Google.
            </p>

            <H2>Tus derechos</H2>
            <p>
                Puedes ejercer tus derechos de acceso, rectificación, supresión, limitación, oposición y portabilidad escribiendo a <Mail to={info.privacyEmail} />.
                Desde el propio portal puedes:
            </p>
            <ul className="list-disc pl-5 space-y-1">
                <li>Descargar <b>todos tus datos</b> (Perfil → Descargar mis datos; en la app, Perfil → Seguridad y tus datos).</li>
                <li>Descargar <b>tu registro de jornada</b> (Calendario → Mi registro).</li>
                <li>Corregir tus datos de contacto en el perfil y pedir la corrección de un fichaje.</li>
            </ul>
            <p>
                La supresión tiene límites: el registro de jornada y las nóminas deben conservarse durante el plazo legal. Si alguna vez aceptas algo
                opcional (como las notificaciones del navegador), puedes retirarlo cuando quieras sin que afecte a lo anterior.
            </p>

            <H2>Decisiones automatizadas</H2>
            <p>No se toman decisiones basadas únicamente en tratamientos automatizados. Los avisos de retraso los revisa y envía una persona.</p>

            {l.extraNotice && (<><H2>Información adicional</H2><p className="whitespace-pre-line">{l.extraNotice}</p></>)}
        </Shell>
    );
};

export const LegalNoticePage: React.FC = () => {
    const info = useLegalInfo();
    const l = info.legal;
    const company = l.name || info.companyName || '[razón social pendiente]';
    // "S.L." at the end of a sentence must not get a second full stop
    const companyEnd = company.replace(/\.$/, '');
    return (
        <Shell title="Aviso legal" info={info}>
            <p>En cumplimiento del art. 10 de la Ley 34/2002 de servicios de la sociedad de la información (LSSI-CE):</p>
            <H2>Titular del portal</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li>Razón social: <b>{company}</b></li>
                <li>NIF: {l.taxId || '[pendiente]'}</li>
                <li>Domicilio: {l.address || '[pendiente]'}</li>
                {l.registry && <li>Datos registrales: {l.registry}</li>}
                <li>Contacto: <Mail to={info.privacyEmail} fallback="[pendiente]" />{l.phone && <> · {l.phone}</>}</li>
            </ul>
            <H2>Objeto</H2>
            <p>
                Este portal es una herramienta interna de {company} para su plantilla: registro de jornada, ausencias, nóminas y comunicaciones.
                El acceso está restringido a las personas autorizadas por la empresa con sus credenciales personales, que no deben compartirse.
            </p>
            <H2>Proveedor del software</H2>
            <p>
                XyonWork es un software de {info.provider.name || 'Xyon Platforms'}{info.provider.taxId && <>, NIF {info.provider.taxId}</>}{info.provider.address && <>, {info.provider.address}</>}
                {info.provider.email && <> (<Mail to={info.provider.email} />)</>}, que lo presta a {companyEnd} y actúa como encargado del tratamiento.
            </p>
            <H2>Uso correcto</H2>
            <p>
                Se debe usar el portal de buena fe y conforme a la ley y a las instrucciones de la empresa. Está prohibido intentar acceder a datos
                de otras personas, alterar el registro de jornada fuera de los cauces previstos o comprometer la seguridad del sistema.
            </p>
            <H2>Propiedad intelectual</H2>
            <p>
                El software XyonWork, su diseño y sus marcas pertenecen a {info.provider.name || 'Xyon Platforms'}; los contenidos publicados por la empresa (comunicados, documentos,
                logotipo) pertenecen a {companyEnd}. No se permite su reproducción fuera del uso interno.
            </p>
            <H2>Responsabilidad</H2>
            <p>Se aplican medidas técnicas para que el servicio funcione de forma continua y segura, sin poder garantizar la ausencia total de interrupciones.</p>
            <H2>Ley aplicable y jurisdicción</H2>
            <p>
                Se rige por la legislación española. Para cualquier controversia serán competentes los juzgados y tribunales de {l.jurisdiction || 'la ciudad del domicilio social'},
                salvo que una norma imperativa (por ejemplo, la jurisdicción social) establezca otros.
            </p>
            <p>Información sobre datos personales: <Link className="font-bold text-blue-600 dark:text-blue-400" to="/privacidad">Protección de datos</Link>.</p>
        </Shell>
    );
};

export const CookiesPage: React.FC = () => {
    const info = useLegalInfo();
    return (
        <Shell title="Cookies" info={info}>
            <p>
                El portal <b>no usa cookies de analítica, publicidad ni de terceros</b> y no carga recursos de otros sitios. Solo usa elementos técnicos
                imprescindibles para funcionar, exentos de consentimiento (art. 22.2 LSSI), por eso no verás un banner de cookies.
            </p>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-left text-slate-500 dark:text-slate-400"><th className="py-2 pr-3">Nombre</th><th className="py-2 pr-3">Tipo</th><th className="py-2 pr-3">Para qué</th><th className="py-2">Duración</th></tr>
                    </thead>
                    <tbody>
                        <Row purpose={<code>xyon_session</code>} data="Cookie propia (HttpOnly, segura)" basis="Mantener tu sesión iniciada" keep="24 horas o hasta cerrar sesión" />
                        <Row purpose="Almacenamiento local" data="Navegador (localStorage)" basis="Perfil básico y caducidad de la sesión, tema y color, menú plegado, «Recordarme», última modalidad de fichaje" keep="Hasta cerrar sesión o borrarlo" />
                        <Row purpose="Caché de la aplicación" data="Service worker (PWA)" basis="Que el portal cargue rápido y funcione sin conexión" keep="Hasta la siguiente versión" />
                        <Row purpose="Suscripción a notificaciones" data="Navegador (solo si las activas)" basis="Recibir avisos aunque el portal esté cerrado" keep="Hasta que las desactives" />
                    </tbody>
                </table>
            </div>
            <p>Puedes borrar estos datos desde la configuración de tu navegador; el portal te pedirá iniciar sesión de nuevo.</p>
        </Shell>
    );
};

/**
 * /privacidad-app — the app's own policy (Xyon Platforms), the same in every portal: it is the page
 * Google Play links to and the one the Android app shows before a company is chosen.
 */
export const AppPrivacyPage: React.FC = () => {
    const info = useLegalInfo();
    const provider = info.provider.name || 'Xyon Platforms';
    return (
        <Shell title="Privacidad de la app XyonWork" info={info}>
            <p>
                XyonWork es un software de <b>{provider}</b>{info.provider.taxId && <> (NIF {info.provider.taxId})</>}. La app (web y Android) es la misma para
                todas las empresas, pero <b>cada empresa tiene su propio portal y su propia base de datos</b>: al conectar la app con tu empresa
                (código, dirección o QR), tus datos van solo al servidor de esa empresa.
            </p>
            <H2>Quién trata tus datos</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li><b>Tu empresa</b> es la responsable. Su aviso completo está en su portal, en <Link className="font-bold text-blue-600 dark:text-blue-400" to="/privacidad">/privacidad</Link>, y en la app (inicio de sesión y Perfil → Seguridad, tus datos y privacidad).</li>
                <li><b>{provider}</b> es el encargado del tratamiento: aloja y mantiene el servicio, no usa los datos para nada propio y solo accede cuando la empresa lo solicita, con acceso temporal y registrado.</li>
            </ul>
            <H2>Qué hace la app</H2>
            <ul className="list-disc pl-5 space-y-1">
                <li>Antes de conectar con una empresa no recoge datos personales: solo guarda en el móvil la dirección del portal elegido.</li>
                <li>Ubicación: solo si tu empresa lo tiene activado y solo en el momento de fichar, nunca en segundo plano.</li>
                <li>Sin publicidad, sin analítica de terceros y sin Firebase: los avisos llegan directamente desde el servidor de tu empresa.</li>
                <li>Lo que guarda en el móvil queda en su almacenamiento privado (la sesión y los datos para usarla sin conexión, cifrados) y se borra al cerrar sesión.</li>
            </ul>
            <H2>Eliminar tu cuenta</H2>
            <p>En el portal de tu empresa, en <Link className="font-bold text-blue-600 dark:text-blue-400" to="/eliminar-cuenta">/eliminar-cuenta</Link>.{info.provider.email && <> También puedes escribir a <Mail to={info.provider.email} /> y te pondremos en contacto con tu empresa.</>}</p>
        </Shell>
    );
};

export const DeleteAccountPage: React.FC = () => {
    const info = useLegalInfo();
    const payrollYears = Math.max(4, parseInt(info.legal.payrollRetentionYears || '4', 10) || 4);
    return (
        <Shell title="Eliminar tu cuenta" info={info}>
            <p>Tu cuenta la gestiona tu empresa. Para darte de baja, pídeselo a RRHH o escribe a <Mail to={info.privacyEmail} />.</p>
            <p>
                Al darte de baja pierdes el acceso y se borran tus datos de contacto, tu foto y tus notificaciones. <b>El registro de jornada
                ({info.fichajeRetentionYears} años) y las nóminas ({payrollYears} años) se conservan bloqueados durante el plazo legal</b> y después se eliminan.
            </p>
            <p>Antes puedes descargar una copia de tus datos desde Perfil → Descargar mis datos.</p>
        </Shell>
    );
};
