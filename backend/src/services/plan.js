/**
 * Contracted plan of this instance (one instance per company).
 *
 * The plan is chosen in Coolify with XYON_PLAN (basico | profesional | empresa) and decides which
 * modules are on and how many active employees the company may have. XYON_MAX_USERS and
 * XYON_MAX_ADMINS override the plan's limits (0 = no limit). See docs/compliance/18-planes.md.
 *
 * Without XYON_PLAN (instances deployed before plans existed) everything stays on: the default is
 * `empresa`, so updating the code never takes a module away from a running company. New customers
 * get their plan explicitly from deploy/new-tenant.cjs.
 *
 * Changing plan never deletes data: a module that is switched off only stops answering
 * (403 PLAN_REQUIRED) and is hidden in the web and the app; switching it back on shows everything again.
 */
const prisma = require('../lib/prisma');

const PLANS = {
    basico: {
        label: 'Esencial',
        maxUsers: 10,
        maxAdmins: 1,
        features: []
    },
    profesional: {
        label: 'Pro',
        maxUsers: 50,
        maxAdmins: 0,
        features: ['payroll', 'managers', 'adjustments', 'lateNotices', 'push']
    },
    empresa: {
        label: 'Empresa',
        maxUsers: 0,
        maxAdmins: 0,
        features: ['payroll', 'managers', 'adjustments', 'lateNotices', 'push', 'shifts', 'import', 'emailTemplates', 'widgets']
    }
};

/** Minimum plan for each module, used in the "available in plan X" messages. */
const FEATURE_PLAN = {
    payroll: 'profesional',
    managers: 'profesional',
    adjustments: 'profesional',
    lateNotices: 'profesional',
    push: 'profesional',
    shifts: 'empresa',
    import: 'empresa',
    emailTemplates: 'empresa',
    widgets: 'empresa'
};

const FEATURE_NAMES = {
    payroll: 'Nóminas',
    managers: 'Responsables de equipo',
    adjustments: 'Ajustes de fichaje con aprobación',
    lateNotices: 'Avisos de asistencia',
    push: 'Notificaciones push',
    shifts: 'Turnos',
    import: 'Importación de empleados',
    emailTemplates: 'Plantillas de email',
    widgets: 'Diseño del inicio (widgets)'
};

const DEFAULT_PLAN = 'empresa';
let warnedUnknown = false;

const limitFromEnv = (name, fallback) => {
    const raw = process.env[name];
    if (raw === undefined || raw === '') return fallback;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

function currentPlan() {
    const code = String(process.env.XYON_PLAN || DEFAULT_PLAN).trim().toLowerCase();
    if (!PLANS[code] && !warnedUnknown) {
        warnedUnknown = true;
        console.warn(`[PLAN] XYON_PLAN="${process.env.XYON_PLAN}" is not valid (basico | profesional | empresa): using ${DEFAULT_PLAN}.`);
    }
    const key = PLANS[code] ? code : DEFAULT_PLAN;
    const base = PLANS[key];
    return {
        code: key,
        label: base.label,
        maxUsers: limitFromEnv('XYON_MAX_USERS', base.maxUsers),
        maxAdmins: limitFromEnv('XYON_MAX_ADMINS', base.maxAdmins),
        features: [...base.features]
    };
}

const hasFeature = (feature) => currentPlan().features.includes(feature);

function planRequiredBody(feature) {
    const needed = PLANS[FEATURE_PLAN[feature]]?.label || 'superior';
    return {
        error: `${FEATURE_NAMES[feature] || 'Esta función'} está disponible a partir del plan ${needed}.`,
        code: 'PLAN_REQUIRED',
        feature,
        requiredPlan: FEATURE_PLAN[feature] || null
    };
}

/** Route middleware: 403 PLAN_REQUIRED when the module is not part of the contracted plan. */
const requireFeature = (feature) => (req, res, next) => {
    if (hasFeature(feature)) return next();
    return res.status(403).json(planRequiredBody(feature));
};

/** Counts that consume a seat: active, not deleted accounts. */
const activeUsers = () => prisma.user.count({ where: { active: true, deletedAt: null } });
const activeAdmins = () => prisma.user.count({ where: { active: true, deletedAt: null, role: 'ADMIN' } });

/**
 * null when `extra` more active employees fit in the plan; otherwise the error body to return
 * (HTTP 403, code PLAN_LIMIT).
 */
async function checkSeats(extra = 1) {
    const plan = currentPlan();
    if (!plan.maxUsers) return null;
    const used = await activeUsers();
    if (used + extra <= plan.maxUsers) return null;
    return {
        error: `La empresa ha llegado al límite de ${plan.maxUsers} empleados activos del plan ${plan.label}. Desactiva cuentas que ya no se usan o amplía el plan.`,
        code: 'PLAN_LIMIT',
        limit: plan.maxUsers,
        used
    };
}

async function checkAdminSeat() {
    const plan = currentPlan();
    if (!plan.maxAdmins) return null;
    const used = await activeAdmins();
    if (used < plan.maxAdmins) return null;
    return {
        error: `El plan ${plan.label} incluye ${plan.maxAdmins} administrador${plan.maxAdmins === 1 ? '' : 'es'}. Amplía el plan para añadir más.`,
        code: 'PLAN_LIMIT',
        limit: plan.maxAdmins,
        used
    };
}

/** Role check for create/update/assign: MANAGER needs the "managers" module, ADMIN a free admin seat. */
async function checkRole(role, currentRole = null) {
    if (role === 'MANAGER' && currentRole !== 'MANAGER' && !hasFeature('managers')) return planRequiredBody('managers');
    if (role === 'ADMIN' && currentRole !== 'ADMIN') return checkAdminSeat();
    return null;
}

/** Public summary for the web and the app (no secrets). */
async function planSummary() {
    const plan = currentPlan();
    return { ...plan, usedUsers: await activeUsers() };
}

module.exports = {
    PLANS,
    FEATURE_PLAN,
    currentPlan,
    hasFeature,
    requireFeature,
    planRequiredBody,
    checkSeats,
    checkAdminSeat,
    checkRole,
    planSummary
};
