// Plan contratado (XYON_PLAN): módulos y límites, sin base de datos
const test = require('node:test');
const assert = require('node:assert');

const plan = require('../src/services/plan');

const withEnv = (vars, fn) => {
    const saved = {};
    for (const k of Object.keys(vars)) { saved[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { return fn(); } finally {
        for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    }
};

test('plan defaults to empresa (nothing is taken from running instances) and ignores unknown values', () => {
    withEnv({ XYON_PLAN: undefined }, () => assert.strictEqual(plan.currentPlan().code, 'empresa'));
    withEnv({ XYON_PLAN: 'gratis' }, () => assert.strictEqual(plan.currentPlan().code, 'empresa'));
    withEnv({ XYON_PLAN: 'basico' }, () => assert.strictEqual(plan.currentPlan().code, 'basico'));
    withEnv({ XYON_PLAN: ' EMPRESA ' }, () => assert.strictEqual(plan.currentPlan().code, 'empresa'));
});

test('each plan unlocks the modules sold on the website', () => {
    withEnv({ XYON_PLAN: 'basico' }, () => {
        assert.strictEqual(plan.hasFeature('payroll'), false);
        assert.strictEqual(plan.currentPlan().maxUsers, 10);
        assert.strictEqual(plan.currentPlan().maxAdmins, 1);
    });
    withEnv({ XYON_PLAN: 'profesional' }, () => {
        assert.ok(plan.hasFeature('payroll') && plan.hasFeature('managers'));
        assert.strictEqual(plan.hasFeature('emailTemplates'), false);
        assert.strictEqual(plan.currentPlan().maxUsers, 50);
    });
    withEnv({ XYON_PLAN: 'empresa' }, () => {
        for (const f of Object.keys(plan.FEATURE_PLAN)) assert.ok(plan.hasFeature(f), f);
        assert.strictEqual(plan.currentPlan().maxUsers, 0);
    });
});

test('XYON_MAX_USERS / XYON_MAX_ADMINS override the plan limits', () => {
    withEnv({ XYON_PLAN: 'basico', XYON_MAX_USERS: '15', XYON_MAX_ADMINS: '0' }, () => {
        assert.strictEqual(plan.currentPlan().maxUsers, 15);
        assert.strictEqual(plan.currentPlan().maxAdmins, 0);
    });
    withEnv({ XYON_PLAN: 'basico', XYON_MAX_USERS: 'abc' }, () => assert.strictEqual(plan.currentPlan().maxUsers, 10));
});

test('requireFeature answers 403 PLAN_REQUIRED with the plan that includes it', () => {
    withEnv({ XYON_PLAN: 'basico' }, () => {
        let status, body, nexted = false;
        const res = { status(c) { status = c; return this; }, json(b) { body = b; return this; } };
        plan.requireFeature('payroll')({}, res, () => { nexted = true; });
        assert.strictEqual(nexted, false);
        assert.strictEqual(status, 403);
        assert.strictEqual(body.code, 'PLAN_REQUIRED');
        assert.strictEqual(body.requiredPlan, 'profesional');
    });
    withEnv({ XYON_PLAN: 'profesional' }, () => {
        let nexted = false;
        plan.requireFeature('payroll')({}, {}, () => { nexted = true; });
        assert.ok(nexted);
    });
});

test('checkRole blocks MANAGER without the module but keeps existing managers editable', async () => {
    const saved = process.env.XYON_PLAN;
    process.env.XYON_PLAN = 'basico';
    try {
        assert.strictEqual((await plan.checkRole('MANAGER', 'EMPLOYEE')).code, 'PLAN_REQUIRED');
        assert.strictEqual(await plan.checkRole('MANAGER', 'MANAGER'), null);
        assert.strictEqual(await plan.checkRole('EMPLOYEE', 'MANAGER'), null);
    } finally {
        if (saved === undefined) delete process.env.XYON_PLAN; else process.env.XYON_PLAN = saved;
    }
});
