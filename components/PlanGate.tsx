import React from 'react';
import { Lock } from 'lucide-react';
import type { PlanFeature } from '../services/api';
import { usePlan, FEATURE_PLAN_LABEL } from '../hooks/usePlan';

const FEATURE_TITLE: Record<PlanFeature, string> = {
    payroll: 'Nóminas',
    managers: 'Responsables de equipo',
    adjustments: 'Ajustes de fichaje',
    lateNotices: 'Avisos de asistencia',
    push: 'Notificaciones push',
    shifts: 'Turnos',
    import: 'Importación de empleados',
    emailTemplates: 'Plantillas de email',
    widgets: 'Diseño del inicio',
};

/** Shows the page only when the contracted plan includes the module; otherwise explains which plan does. */
export const PlanGate: React.FC<{ feature: PlanFeature; children: React.ReactNode }> = ({ feature, children }) => {
    const { plan, has } = usePlan();
    if (has(feature)) return <>{children}</>;
    return (
        <div className="max-w-lg mx-auto mt-10 rounded-card border-thick border-ink bg-white dark:bg-slate-900 p-6 text-center space-y-3">
            <span className="mx-auto grid place-items-center w-12 h-12 rounded-full bg-sun text-ink" aria-hidden="true"><Lock size={22} /></span>
            <h1 className="text-xl font-black text-ink dark:text-white">{FEATURE_TITLE[feature]}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
                Esta función está incluida a partir del plan <strong>{FEATURE_PLAN_LABEL[feature]}</strong>.
                {plan ? <> Tu empresa tiene el plan <strong>{plan.label}</strong>.</> : null}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">Para ampliarlo, la administración de tu empresa puede escribir a su proveedor de XyonWork. Los datos que ya existían se conservan.</p>
        </div>
    );
};
