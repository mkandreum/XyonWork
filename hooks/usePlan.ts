import { useEffect, useState } from 'react';
import { planService, PlanFeature, PlanInfo } from '../services/api';

// One request per page load: the plan only changes when the instance is redeployed.
let cached: Promise<PlanInfo | null> | null = null;
const loadPlan = () => {
    if (!cached) cached = planService.get().catch(() => { cached = null; return null; });
    return cached;
};

/** Labels shown in "available in plan X" messages. */
export const FEATURE_PLAN_LABEL: Record<PlanFeature, string> = {
    payroll: 'Pro', managers: 'Pro', adjustments: 'Pro', lateNotices: 'Pro', push: 'Pro',
    shifts: 'Empresa', import: 'Empresa', emailTemplates: 'Empresa', widgets: 'Empresa',
};

/**
 * Contracted plan of this instance (XYON_PLAN on the server). While it loads, or if it cannot be
 * read, every module counts as included: the server is the one that actually enforces the plan.
 */
export function usePlan() {
    const [plan, setPlan] = useState<PlanInfo | null>(null);
    useEffect(() => {
        let alive = true;
        loadPlan().then(p => { if (alive) setPlan(p); });
        return () => { alive = false; };
    }, []);
    const has = (feature: PlanFeature) => !plan || plan.features.includes(feature);
    return { plan, has };
}
