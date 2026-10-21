import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, AlertCircle, Users, Download, PlusCircle, ChevronLeft, ChevronRight, ClipboardCheck, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import { closingService, fichajeAdjustmentService, lateNotificationService } from '../services/api';
import { AttendanceReportDialog } from './AttendanceReportDialog';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../hooks/usePlan';
import { ConfirmModal } from './ConfirmModal';
import { TeamWeekFichajes, formatHoursClock } from './TeamWeekFichajes';
import { DayPunchesDialog } from './DayPunchesDialog';
import { StatCard } from './StatCard';
import { ManualFichajeDialog } from './ManualFichajeDialog';
import { TeamEmployeeWeek, isoDay, summarizeDay, useTeamWeek } from '../hooks/useTeamWeek';

interface OpenedDay { userId: string; dateStr: string }
interface WarningTarget { userId: string; fichajeId: string; fecha: string; userName: string }

const weekLabel = (days: Date[]) => {
    const [first, last] = [days[0], days[6]];
    const sameMonth = first.getMonth() === last.getMonth();
    const d = (x: Date, withMonth: boolean) => x.toLocaleDateString('es-ES', { day: 'numeric', ...(withMonth ? { month: 'short' } : {}) });
    return `${d(first, !sameMonth)} – ${d(last, true)} ${last.getFullYear()}`;
};

interface Person { id: string; name: string }

interface Props {
    department: string;
    /** Departments offered in the report dialog */
    departments: string[];
    /** ADMIN may correct anyone's punches, a manager everyone's but their own */
    isAdmin: boolean;
    loadManualUsers: () => Promise<Person[]>;
    loadReportUsers: (department: string) => Promise<Person[]>;
}

/** Week board of a department: who clocked what, incidents, and correcting/adding punches. */
export const TeamFichajesView: React.FC<Props> = ({ department, departments, isAdmin, loadManualUsers, loadReportUsers }) => {
    const { user } = useAuth() as any;
    const { has } = usePlan();
    const hasAdjustments = has('adjustments');
    const [weekOffset, setWeekOffset] = useState(0); // 0 = current week
    const { weekData, weekDays, loading, error, reload } = useTeamWeek(department, weekOffset);

    const [opened, setOpened] = useState<OpenedDay | null>(null);
    const [manualOpen, setManualOpen] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [warning, setWarning] = useState<WarningTarget | null>(null);
    const [sending, setSending] = useState(false);
    const [pendingAdjustments, setPendingAdjustments] = useState(0);

    useEffect(() => {
        if (!hasAdjustments) return;
        fichajeAdjustmentService.getPending().then(list => setPendingAdjustments(list.length)).catch(() => setPendingAdjustments(0));
    }, [hasAdjustments]);

    // Last month's closing: how many people already confirmed their record
    const [closing, setClosing] = useState<{ confirmed: number; pending: number; label: string } | null>(null);
    useEffect(() => {
        const d = new Date();
        const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
        closingService.team(prev.getFullYear(), prev.getMonth() + 1, department)
            .then(r => setClosing({ confirmed: r.confirmed, pending: r.pending, label: prev.toLocaleDateString('es-ES', { month: 'long' }) }))
            .catch(() => setClosing(null));
    }, [department]);

    const todayStr = isoDay(new Date());
    const stats = useMemo(() => {
        let hours = 0, incidents = 0, missingExit = 0;
        for (const e of weekData) {
            hours += e.totalHours;
            for (const day of weekDays) {
                const s = summarizeDay(e, day);
                if (s.fichajes.length === 0) continue;
                if (s.hasIssues) incidents++;
                else if (s.info && !s.info.isComplete && s.dayStr !== todayStr) missingExit++;
            }
        }
        return { people: weekData.filter(e => e.fichajes.length > 0).length, hours: Math.round(hours * 100) / 100, incidents, missingExit };
    }, [weekData, weekDays, todayStr]);

    const openEmployee: TeamEmployeeWeek | undefined = opened ? weekData.find(e => e.userId === opened.userId) : undefined;
    const openSummary = opened && openEmployee ? summarizeDay(openEmployee, new Date(`${opened.dateStr}T12:00:00`)) : null;
    const lateWithoutNotice = openSummary?.fichajes.find(f => f.isLate && !f.hasNotification);

    const confirmWarning = async () => {
        if (!warning) return;
        setSending(true);
        try {
            await lateNotificationService.send({ userId: warning.userId, fichajeId: warning.fichajeId, fecha: warning.fecha });
            toast.success('Aviso enviado');
            setWarning(null);
            reload();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'No se pudo enviar el aviso');
        } finally {
            setSending(false);
        }
    };

    const missingTipo = openSummary && openSummary.entradas.length > openSummary.salidas.length ? 'SALIDA' : 'ENTRADA';

    return (
        <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 animate-slide-up">
                <h2 className="font-display font-black text-xl tracking-tight text-ink dark:text-white">Semana del {weekLabel(weekDays)}</h2>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1" role="group" aria-label="Cambiar de semana">
                        <button onClick={() => setWeekOffset(o => o - 1)} className="btn-secondary !px-3" aria-label="Semana anterior"><ChevronLeft size={18} /></button>
                        <button onClick={() => setWeekOffset(0)} disabled={weekOffset === 0} className="btn-secondary">Esta semana</button>
                        <button onClick={() => setWeekOffset(o => o + 1)} disabled={weekOffset >= 0} className="btn-secondary !px-3" aria-label="Semana siguiente"><ChevronRight size={18} /></button>
                    </div>
                    <button onClick={() => { setOpened(null); setManualOpen(true); }} className="btn-secondary" title="Añadir una entrada o salida olvidada">
                        <PlusCircle size={18} aria-hidden="true" /> Añadir fichaje
                    </button>
                    <button onClick={() => setReportOpen(true)} disabled={!department} className="btn-primary" title="Informe en PDF o CSV del equipo o de una persona">
                        <Download size={18} aria-hidden="true" /> Informes
                    </button>
                </div>
            </div>

            {pendingAdjustments > 0 && (
                <Link to="/manager/adjustments" className="press flex items-center gap-3 rounded-card border-thick border-ink bg-sun px-5 py-4 text-ink animate-slide-up">
                    <ClipboardCheck size={22} aria-hidden="true" />
                    <span className="flex-1 font-extrabold">
                        {pendingAdjustments === 1 ? 'Hay 1 solicitud de ajuste esperando tu respuesta' : `Hay ${pendingAdjustments} solicitudes de ajuste esperando tu respuesta`}
                    </span>
                    <span className="font-extrabold underline">Revisar</span>
                </Link>
            )}

            {closing && (closing.confirmed + closing.pending) > 0 && (
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300 animate-slide-up">
                    Cierre de {closing.label}: {closing.confirmed} {closing.confirmed === 1 ? 'persona ha confirmado' : 'personas han confirmado'} su registro
                    {closing.pending > 0 ? ` y ${closing.pending} ${closing.pending === 1 ? 'falta' : 'faltan'}.` : '. Están todas.'}
                </p>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={Users} tone="plain" label="Personas con fichajes" value={stats.people} caption={`de ${weekData.length} en el equipo`} delay="delay-75" />
                <StatCard icon={Clock} tone="lime" label="Horas trabajadas" value={formatHoursClock(stats.hours)} delay="delay-75" />
                <StatCard icon={AlertCircle} tone="coral" label="Días con incidencia" value={stats.incidents} caption="Tarde o salida anticipada" delay="delay-100" />
                <StatCard icon={LogOut} tone="sun" label="Salidas sin fichar" value={stats.missingExit} caption="Días pasados" delay="delay-100" />
            </div>

            <TeamWeekFichajes
                weekData={weekData}
                weekDays={weekDays}
                loading={loading}
                error={error}
                onRetry={reload}
                onOpenDay={(employee, day) => setOpened({ userId: employee.userId, dateStr: isoDay(day) })}
            />

            <DayPunchesDialog
                isOpen={!!(opened && openEmployee && openSummary && !manualOpen)}
                onClose={() => setOpened(null)}
                employeeName={openEmployee?.userName || ''}
                dateStr={opened?.dateStr || todayStr}
                punches={openSummary?.fichajes || []}
                hours={openSummary?.hours}
                note={openSummary?.info?.message}
                canEdit={!!openEmployee && (isAdmin || openEmployee.userId !== user?.id)}
                onChanged={reload}
                onAdd={() => setManualOpen(true)}
                onSendWarning={lateWithoutNotice && openEmployee && has('lateNotices') ? () => setWarning({
                    userId: openEmployee.userId, fichajeId: lateWithoutNotice.id, fecha: opened!.dateStr, userName: openEmployee.userName,
                }) : undefined}
            />

            <ManualFichajeDialog
                isOpen={manualOpen}
                onClose={() => setManualOpen(false)}
                loadUsers={loadManualUsers}
                onSaved={reload}
                initial={opened ? { userId: opened.userId, date: opened.dateStr, tipo: missingTipo } : undefined}
            />

            <AttendanceReportDialog
                isOpen={reportOpen}
                onClose={() => setReportOpen(false)}
                departments={departments}
                initialDepartment={department}
                loadUsers={loadReportUsers}
            />

            <ConfirmModal
                isOpen={!!warning}
                isLoading={sending}
                onClose={() => setWarning(null)}
                onConfirm={confirmWarning}
                title="Enviar aviso de llegada tarde"
                message={`${warning?.userName} recibirá una notificación y un correo, y podrá justificar la llegada tarde.`}
                confirmText="Enviar aviso"
                cancelText="Cancelar"
                type="warning"
            />
        </div>
    );
};
