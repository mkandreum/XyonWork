import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Loader2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/api';
import { BlobIcon } from '../../components/Shapes';
import { TeamFichajesView } from '../../components/TeamFichajesView';

const FALLBACK_DEPARTMENTS = ['IT', 'RRHH', 'Ventas', 'Marketing', 'Operaciones'];

export const AdminFichajes: React.FC = () => {
    const [departments, setDepartments] = useState<string[]>([]);
    const [department, setDepartment] = useState('');
    const [checkingIntegrity, setCheckingIntegrity] = useState(false);

    useEffect(() => {
        (async () => {
            try {
                const settings = await adminService.getSettings();
                const parsed = settings.DEPARTMENTS ? JSON.parse(settings.DEPARTMENTS) : null;
                setDepartments(Array.isArray(parsed) && parsed.length ? parsed : FALLBACK_DEPARTMENTS);
            } catch (error) {
                console.error('Error loading departments:', error);
                setDepartments(FALLBACK_DEPARTMENTS);
            }
        })();
    }, []);

    const checkIntegrity = async () => {
        setCheckingIntegrity(true);
        try {
            const r = await adminService.fichajeIntegrity();
            if (r.ok) {
                toast.success(`Registro íntegro: ${r.records} fichajes de ${r.users} personas${r.tracedDeletions ? ` (${r.tracedDeletions} borrados con motivo registrado)` : ''}`, { duration: 6000 });
            } else {
                toast.error(`Atención: ${r.problems.length} problema(s) de integridad. ${r.problems[0]?.problem || ''}`, { duration: 10000 });
                console.warn('Integrity problems', r.problems);
            }
        } catch (e: any) {
            toast.error(e?.response?.data?.error || 'No se pudo comprobar la integridad');
        } finally {
            setCheckingIntegrity(false);
        }
    };

    const loadManualUsers = useCallback(async () => {
        const all = await adminService.getUsers();
        return (all as any[])
            .filter(u => u.active !== false && (!department || u.department === department))
            .map(u => ({ id: u.id, name: u.department ? `${u.name} · ${u.department}` : u.name }));
    }, [department]);

    const loadReportUsers = useCallback(async (dept: string) => {
        const all = await adminService.getUsers();
        return (all as any[]).filter(u => u.department === dept).map(u => ({ id: u.id, name: u.name }));
    }, []);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-slide-up">
                <div>
                    <h1 className="page-title">Gestión de fichajes</h1>
                    <p className="page-subtitle">Revisa la jornada de cada departamento y corrige lo que haga falta. Todo cambio queda registrado con su motivo.</p>
                </div>
                <button
                    onClick={checkIntegrity}
                    disabled={checkingIntegrity}
                    className="btn-secondary self-start sm:self-auto"
                    title="Comprueba que ningún fichaje se ha borrado o alterado fuera de la aplicación"
                >
                    {checkingIntegrity ? <Loader2 className="animate-spin" size={18} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}
                    <span>Verificar integridad</span>
                </button>
            </div>

            <div className="card p-5 animate-slide-up delay-75">
                <label htmlFor="fichajes-dept" className="label">Departamento</label>
                <select id="fichajes-dept" value={department} onChange={(e) => setDepartment(e.target.value)} className="field sm:max-w-xs">
                    <option value="">Elige un departamento</option>
                    {departments.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                </select>
            </div>

            {department ? (
                <TeamFichajesView
                    key={department}
                    department={department}
                    departments={departments}
                    isAdmin
                    loadManualUsers={loadManualUsers}
                    loadReportUsers={loadReportUsers}
                />
            ) : (
                <div className="card p-8 flex flex-col items-center text-center gap-3 animate-slide-up delay-100">
                    <BlobIcon icon={<Building2 size={26} />} color="#C8F53C" size={72} />
                    <p className="font-display font-black text-xl tracking-tight text-ink dark:text-white">Elige un departamento</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">Verás los fichajes de su equipo por semana, las incidencias y podrás corregirlos o exportar el informe.</p>
                </div>
            )}
        </div>
    );
};
