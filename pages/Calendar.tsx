import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SignatureModal from '../components/SignatureModal';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X, Download, FileText, AlertTriangle, AlertCircle, Clock, Plane, Radio, TrendingUp, Coffee, RefreshCw, Hourglass } from 'lucide-react';
import { CalendarMonthSummary } from '../components/CalendarMonthSummary';
import { MonthlyClosingCard } from '../components/MonthlyClosingCard';
import { BlobIcon } from '../components/Shapes';
import { fichajeService, vacationService, fichajeAdjustmentService, scheduleService, holidayService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { FichajeDayStats, VacationRequest, VacationStatus, Fichaje, FichajeAdjustment, FichajeAdjustmentStatus, DepartmentSchedule, DayScheduleOverride, WorkMode } from '../types';
import { useSettings } from '../hooks/useSettings';
import { useFichaje } from '../hooks/useFichaje';
import { AdjustFichajeModal } from '../components/AdjustFichajeModal';
import { RequestExitModal } from '../components/RequestExitModal';
import { RequestDayModal } from '../components/RequestDayModal';
import { WorkModeSwitch } from '../components/WorkModeSwitch';
import { TeamCalendarView } from '../components/TeamCalendarView';
import { DayDetailPanel } from '../components/DayDetailPanel';
import { userShiftAssignmentService } from '../services/userShiftAssignmentService';
import { toast } from 'react-hot-toast';
import { downloadAttendanceReport } from '../utils/attendanceReport';
import { AttendanceReportDialog } from '../components/AttendanceReportDialog';
import { usePlan } from '../hooks/usePlan';
import { parseDateOnly, toLocalISODate } from '../utils/dateUtils';
import { addDayRequestsOn, expectedHoursFor, formatHM, hasUnresolvedIssue, isOvertime, liveEntry, workedHours } from '../utils/calendarDay';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useMediaQuery } from '../hooks/useMediaQuery';

function isBetween(target: Date, start: Date, end: Date) {
  const t = target.getTime();
  return t >= start.getTime() && t <= end.getTime();
}

const weekdayLabels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

type DayBadge = {
  color: string;       // tailwind bg class for the dot
  textColor: string;   // tailwind text class 
  label: string;       // full label for detail panel
  shortLabel: string;  // 1-2 char for mobile dot
  detail?: string;
  range?: {
    isStart: boolean;
    isEnd: boolean;
  };
};

// Color palette for shifts/schedules
const SHIFT_COLORS = [
  { bg: 'bg-blue-500', bgLight: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800', hex: '#3B82F6' },
  { bg: 'bg-violet-500', bgLight: 'bg-violet-50 dark:bg-violet-900/20', text: 'text-violet-700 dark:text-violet-300', border: 'border-violet-200 dark:border-violet-800', hex: '#8B5CF6' },
  { bg: 'bg-emerald-500', bgLight: 'bg-emerald-50 dark:bg-emerald-900/20', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800', hex: '#10B981' },
  { bg: 'bg-amber-500', bgLight: 'bg-amber-50 dark:bg-amber-900/20', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800', hex: '#F59E0B' },
  { bg: 'bg-rose-500', bgLight: 'bg-rose-50 dark:bg-rose-900/20', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-800', hex: '#F43F5E' },
  { bg: 'bg-cyan-500', bgLight: 'bg-cyan-50 dark:bg-cyan-900/20', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-200 dark:border-cyan-800', hex: '#06B6D4' },
  { bg: 'bg-orange-500', bgLight: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-700 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-800', hex: '#F97316' },
];

export const CalendarPage: React.FC = () => {
  const { user } = useAuth() as any;
  const { settings } = useSettings();
  const { has } = usePlan();
  const [currentMonth, setCurrentMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [fichajeDays, setFichajeDays] = useState<Record<string, FichajeDayStats>>({});
  const [vacations, setVacations] = useState<VacationRequest[]>([]);
  // Public holidays of the visible year (YYYY-MM-DD -> name): not an unjustified absence
  const [holidays, setHolidays] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  // Minute tick: today's open entry counts up to now
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [myRecordOpen, setMyRecordOpen] = useState(false);
  const generatingRef = useRef(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [adjustments, setAdjustments] = useState<FichajeAdjustment[]>([]);
  const [adjustingFichaje, setAdjustingFichaje] = useState<Fichaje | null>(null);
  // Employee shift assignments for cuadrante
  const [myShiftAssignments, setMyShiftAssignments] = useState<any[]>([]);
  const [departmentSchedules, setDepartmentSchedules] = useState<DepartmentSchedule[]>([]);
  // Same clock-in action as Home, available from the selected day (today only)
  const { checking: checkingFichaje, submitting: submittingFichaje, hasActiveEntry, toggleFichaje, reloadToday } = useFichaje();
  const [requestExitFor, setRequestExitFor] = useState<Fichaje | null>(null);
  const [requestDayFor, setRequestDayFor] = useState<Date | null>(null);
  const [workMode, setWorkMode] = useState<WorkMode>(() => {
    try { return localStorage.getItem('workMode') === 'REMOTE' ? 'REMOTE' : 'OFFICE'; } catch { return 'OFFICE'; }
  });
  const chooseWorkMode = (mode: WorkMode) => {
    setWorkMode(mode);
    try { localStorage.setItem('workMode', mode); } catch { /* storage unavailable */ }
  };

  // For managers/admins only show 'calendario' and 'equipo'
  const isManagerOrAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const [view, setView] = useState<'calendario' | 'cuadrante' | 'equipo'>('calendario');

  const loadData = async (reference: Date) => {
    if (!user) return;
    setLoading(true);
    try {
      const firstDay = new Date(reference.getFullYear(), reference.getMonth(), 1);
      const lastDay = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);

      const [monthStats, vacs, myAdjustments] = await Promise.all([
        fichajeService.getMonth(user.id, reference.getFullYear(), reference.getMonth() + 1),
        vacationService.getAll(),
        fichajeAdjustmentService.getMyRequests()
      ]);

      const statsMap: Record<string, FichajeDayStats> = {};
      if (Array.isArray(monthStats)) {
        monthStats.forEach(s => {
          statsMap[s.date] = s;
        });
      }
      setFichajeDays(statsMap);
      setVacations(vacs);
      setAdjustments(myAdjustments);

      // Department schedule: scheduled hours of the month (everyone) and cuadrante view (employees)
      try {
        const schedules = await scheduleService.get(user.department || 'General');
        if (Array.isArray(schedules)) setDepartmentSchedules(schedules);
        else setDepartmentSchedules(schedules ? [schedules] : []);
      } catch { setDepartmentSchedules([]); }

      // Employee's own shift assignments for the cuadrante view
      if (!isManagerOrAdmin) {
        try {
          const shifts = await userShiftAssignmentService.getUserShifts(
            user.id,
            reference.getMonth() + 1,
            reference.getFullYear()
          );
          setMyShiftAssignments(shifts);
        } catch { setMyShiftAssignments([]); }
      }
    } catch (error) {
      console.error('Error loading calendar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const holidayYear = currentMonth.getFullYear();
  useEffect(() => {
    let alive = true;
    holidayService.list(holidayYear)
      .then(list => { if (alive) setHolidays(Object.fromEntries(list.map(h => [String(h.date).slice(0, 10), h.name]))); })
      .catch(() => { if (alive) setHolidays({}); });
    return () => { alive = false; };
  }, [holidayYear]);

  useEffect(() => {
    loadData(currentMonth);
  }, [currentMonth, user]);

  const monthLabel = currentMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));

  const days = useMemo(() => {
    const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
    const lastDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);

    const firstDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
    const startPadding = [];
    for (let i = firstDayOfWeek; i > 0; i--) {
      startPadding.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1 - i));
    }

    const monthDays = [];
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      monthDays.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), i));
    }

    const lastDayOfWeek = (lastDayOfMonth.getDay() + 6) % 7;
    const endPadding = [];
    for (let i = 1; i < (7 - lastDayOfWeek); i++) {
      endPadding.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, i));
    }

    return [...startPadding, ...monthDays, ...endPadding];
  }, [currentMonth]);

  const handleDownloadClick = () => {
    setShowSignatureModal(true);
  };

  const handleSignatureConfirm = async (signature: string) => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setDownloading(true);
    try {
      await downloadAttendanceReport({
        employeeName: user?.name || '',
        monthLabel,
        month: currentMonth.getMonth() + 1,
        year: currentMonth.getFullYear(),
        fichajeDays,
        vacations,
        logoUrl: settings?.logoUrl,
        signature,
      });
      setShowSignatureModal(false);
      toast.success('Informe descargado');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('No se pudo generar el informe. Inténtalo de nuevo.');
    } finally {
      generatingRef.current = false;
      setDownloading(false);
    }
  };

  /** Day status, same palette as the native app: lime ok · sun incident · coral missing · lilac absence · blue vacation. */
  const getDayBadge = (date: Date): DayBadge | null => {
    const isoString = toLocalISODate(date);
    const stats = fichajeDays[isoString];

    const approvedVacations = vacations.filter(v =>
      v.status === 'APPROVED' &&
      isBetween(date, parseDateOnly(v.startDate), parseDateOnly(v.endDate))
    );

    if (approvedVacations.length > 0) {
      const v = approvedVacations[0];
      const labelMap = {
        VACATION: 'Vacaciones',
        SICK_LEAVE: 'Horas médicas',
        MEDICAL_LEAVE: 'Baja médica',
        PERSONAL: 'Asunto propio / permiso',
        OVERTIME: 'Compensación de horas',
        OTHER: 'Ausencia'
      };
      const isVacation = v.type === 'VACATION';
      const start = parseDateOnly(v.startDate);
      const end = parseDateOnly(v.endDate);

      return {
        color: isVacation ? 'bg-blue-600' : 'bg-lilac',
        textColor: isVacation ? 'text-white' : 'text-ink',
        label: labelMap[v.type as keyof typeof labelMap] || 'Ausencia',
        shortLabel: isVacation ? 'V' : 'A',
        detail: v.hours ? `${v.hours}h` : isVacation ? 'Vac.' : 'Aus.',
        outline: !isVacation,
        range: { isStart: toLocalISODate(date) === toLocalISODate(start), isEnd: toLocalISODate(date) === toLocalISODate(end) }
      } as any;
    }

    if (!stats || stats.fichajes.length === 0) {
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      if (isWeekend) return null;
      if (holidays[isoString]) return { color: 'bg-lilac', textColor: 'text-ink', label: `Festivo · ${holidays[isoString]}`, shortLabel: 'F', detail: 'Festivo' };
      if (date > new Date()) return null;
      if (addDayRequestsOn(adjustments, date).some(r => r.status === FichajeAdjustmentStatus.PENDING)) {
        return { color: 'bg-sun', textColor: 'text-ink', label: 'Día pendiente de aprobación', shortLabel: '⏳', detail: 'Pendiente' };
      }
      return { color: 'bg-coral', textColor: 'text-ink', label: 'Sin fichar · ausencia no justificada', shortLabel: '!', detail: 'Sin fichar' };
    }

    if (liveEntry(stats, now)) {
      return { color: 'bg-blue-600', textColor: 'text-white', label: 'Jornada en curso', shortLabel: '●' };
    }

    const goodDay = stats.isComplete && !stats.isLate && !stats.isEarlyDeparture;
    if (goodDay) {
      return { color: 'bg-lime', textColor: 'text-ink', label: 'Fichado correcto', shortLabel: '✓' };
    }

    return { color: 'bg-sun', textColor: 'text-ink', label: 'Incidencia', shortLabel: '!' };
  };

  const selectedBadge = selectedDay ? getDayBadge(selectedDay) : null;
  const selectedIsToday = !!selectedDay && toLocalISODate(selectedDay) === toLocalISODate(new Date());

  const handleDayToggle = async () => {
    await toggleFichaje(workMode);
    await loadData(currentMonth);
  };

  // Day management: today can clock in/out from here; past/future days only allow adjustments
  const dayAction = selectedIsToday ? (
    <div className="rounded-control border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-ink dark:text-white">{hasActiveEntry ? 'Jornada en curso' : 'Fuera de jornada'}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Mismo registro que el botón de Inicio.</p>
      </div>
      <WorkModeSwitch value={workMode} onChange={chooseWorkMode} disabled={hasActiveEntry || submittingFichaje} />
      <button
        type="button"
        onClick={handleDayToggle}
        disabled={checkingFichaje || submittingFichaje}
        className="btn-primary !min-h-0 py-2.5 px-4 disabled:opacity-60"
      >
        {submittingFichaje ? 'Guardando…' : hasActiveEntry ? 'Fichar salida' : 'Fichar entrada'}
      </button>
    </div>
  ) : null;

  // ── Day model: worked/scheduled hours, overtime, unresolved issues, absence ──
  const todayIso = toLocalISODate(now);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mainSchedule = departmentSchedules[0] ?? null;
  const absenceFor = (date: Date) => vacations.find(v =>
    v.status === 'APPROVED' && isBetween(date, parseDateOnly(v.startDate), parseDateOnly(v.endDate)));

  const dayInfo = (date: Date) => {
    const iso = toLocalISODate(date);
    const stats = fichajeDays[iso];
    const isToday = iso === todayIso;
    const absence = absenceFor(date);
    const worked = workedHours(stats, now, isToday);
    const holiday = holidays[iso];
    const expected = absence || (holiday && !(stats && stats.fichajes.length > 0)) ? 0 : expectedHoursFor(date, stats, mainSchedule);
    const hasRecords = !!stats && stats.fichajes.length > 0;
    const dayRequests = addDayRequestsOn(adjustments, date);
    const pendingDay = dayRequests.some(a => a.status === FichajeAdjustmentStatus.PENDING);
    return {
      iso, stats, isToday, absence, worked, expected, hasRecords, pendingDay,
      live: !!liveEntry(stats, now),
      issue: hasUnresolvedIssue(stats, adjustments, isToday, now),
      overtime: isOvertime(worked, expected),
      // A forgotten day with a request already sent is being handled: it is not "missed" any more
      missed: !hasRecords && !absence && !pendingDay && expected > 0 && date < startOfToday,
    };
  };

  const month = (() => {
    const m = { worked: 0, scheduled: 0, daysWorked: 0, workingDays: 0, overtimeHours: 0, overtimeDays: 0, issues: 0, vacationDays: 0, absenceDays: 0, missedDays: 0, pendingDays: 0, live: false, reviewDays: [] as Date[] };
    days.filter(d => d.getMonth() === currentMonth.getMonth()).forEach(d => {
      const i = dayInfo(d);
      m.worked += i.worked;
      m.scheduled += i.expected;
      if (i.expected > 0) m.workingDays++;
      if (i.hasRecords) m.daysWorked++;
      if (i.overtime) { m.overtimeDays++; m.overtimeHours += i.worked - i.expected; }
      if (i.issue) m.issues++;
      if (i.absence) { if (i.absence.type === 'VACATION') m.vacationDays++; else m.absenceDays++; }
      if (i.missed) m.missedDays++;
      if (i.pendingDay) m.pendingDays++;
      if (i.issue || i.missed) m.reviewDays.push(d);
      if (i.live) m.live = true;
    });
    return m;
  })();

  const legend: { icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; tone: string; label: string; count?: number }[] = [
    { icon: Clock, tone: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300', label: 'Trabajado', count: month.daysWorked },
    ...(month.live ? [{ icon: Radio, tone: 'bg-lime text-ink', label: 'Fichando ahora' }] : []),
    { icon: TrendingUp, tone: 'bg-sun-soft text-sun-ink dark:bg-amber-900/30 dark:text-amber-300', label: 'Horas extra', count: month.overtimeDays },
    { icon: AlertTriangle, tone: 'bg-sun text-ink', label: 'Incidencias sin resolver', count: month.issues },
    { icon: AlertCircle, tone: 'bg-coral-soft text-coral-ink dark:bg-red-900/30 dark:text-red-300', label: 'Sin fichar', count: month.missedDays },
    { icon: Hourglass, tone: 'bg-sun-soft text-sun-ink dark:bg-amber-900/30 dark:text-amber-300', label: 'Pendiente de aprobación', count: month.pendingDays },
    { icon: Plane, tone: 'bg-blue-600 text-white', label: 'Vacaciones', count: month.vacationDays },
    { icon: Coffee, tone: 'bg-lilac-soft text-lilac-ink dark:bg-lilac/20 dark:text-lilac', label: 'Otras ausencias', count: month.absenceDays },
  ];

  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const remindReviewer = async (request: FichajeAdjustment) => {
    try {
      await fichajeAdjustmentService.remind(request.id);
      toast.success('Hemos recordado la solicitud a tu responsable');
    } catch (err: any) {
      // 429 = already reminded recently: the server says when it can be repeated
      toast.error(err.response?.data?.error || 'No se pudo enviar el recordatorio');
    }
  };

  const closeDay = () => setSelectedDay(null);
  useEscapeKey(!!selectedDay, closeDay);
  const goToday = () => {
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDay(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  };

  const views: { id: typeof view; label: string; show: boolean }[] = [
    { id: 'calendario', label: 'Mi calendario', show: true },
    { id: 'cuadrante', label: 'Cuadrante', show: !isManagerOrAdmin },
    { id: 'equipo', label: 'Equipo', show: isManagerOrAdmin },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-slide-up">
        <div>
          <h1 className="page-title">Calendario</h1>
          <p className="page-subtitle">Tus fichajes, ausencias y turnos del mes</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* View switch: flat pills like the app's chips */}
          <div role="tablist" aria-label="Vista" className="flex gap-1 p-1 rounded-full bg-white dark:bg-slate-900 border-thick border-ink dark:border-slate-700">
            {views.filter(v => v.show).map(v => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={`press px-4 h-9 rounded-full text-sm font-extrabold transition-colors ${view === v.id ? 'bg-lime text-ink' : 'text-slate-600 dark:text-slate-300 hover:text-ink dark:hover:text-white'}`}
              >
                {v.label}
              </button>
            ))}
          </div>
          {view === 'calendario' && (
            <button onClick={handleDownloadClick} disabled={downloading} className="btn-secondary" title="Informe mensual firmado">
              {downloading ? <Clock className="animate-spin" size={18} aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
              {downloading ? 'Generando…' : 'Informe'}
            </button>
          )}
          <button onClick={() => setMyRecordOpen(true)} className="btn-secondary" title="Tu registro de jornada en PDF o CSV, del periodo que elijas">
            <FileText size={18} aria-hidden="true" /> Mi registro
          </button>
        </div>
      </header>

      {view === 'calendario' && (
        <>
          <MonthlyClosingCard onReview={() => { const d = new Date(); setCurrentMonth(new Date(d.getFullYear(), d.getMonth() - 1, 1)); }} />
          <SignatureModal
            isOpen={showSignatureModal}
            onClose={() => setShowSignatureModal(false)}
            onConfirm={handleSignatureConfirm}
            loading={downloading}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Month */}
            <section className="card p-1.5 pt-4 sm:p-6 lg:col-span-7 animate-slide-up delay-75" aria-label={`Calendario de ${monthLabel}`}>
              <div className="flex items-center justify-between gap-2 mb-4">
                <button aria-label="Mes anterior" onClick={prevMonth} className="press w-11 h-11 grid place-items-center rounded-full border-thick border-ink dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <h2 className="font-display font-black text-lg sm:text-xl tracking-tight text-center first-letter:uppercase text-ink dark:text-white">{monthLabel}</h2>
                <div className="flex items-center gap-1.5">
                  <button onClick={goToday} className="press hidden sm:inline-flex h-11 items-center px-3 rounded-full text-sm font-extrabold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">Hoy</button>
                  <button aria-label="Actualizar" onClick={() => loadData(currentMonth)} disabled={loading} className="press hidden sm:grid w-11 h-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50">
                    <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                  </button>
                  <button aria-label="Mes siguiente" onClick={nextMonth} className="press w-11 h-11 grid place-items-center rounded-full border-thick border-ink dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {month.reviewDays.length > 0 && (
                <div className="mb-3 mx-1.5 sm:mx-0 flex flex-wrap items-center gap-2 rounded-control bg-sun-soft dark:bg-amber-900/20 px-3 py-2 text-sm text-sun-ink dark:text-amber-300">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span className="flex-1 min-w-[10rem] font-bold">
                    {month.reviewDays.length === 1 ? '1 día por revisar este mes' : `${month.reviewDays.length} días por revisar este mes`}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary !min-h-0 py-1.5 px-3 text-xs"
                    onClick={() => {
                      const list = month.reviewDays;
                      const cur = selectedDay ? list.findIndex(d => toLocalISODate(d) === toLocalISODate(selectedDay)) : -1;
                      setSelectedDay(list[(cur + 1) % list.length]);
                    }}
                  >
                    {selectedDay && month.reviewDays.some(d => toLocalISODate(d) === toLocalISODate(selectedDay)) ? 'Siguiente' : 'Revisar'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-7 gap-[3px] sm:gap-2 mb-1.5">
                {weekdayLabels.map(l => (
                  <div key={l} className="py-1 text-center text-xs font-extrabold text-slate-500 dark:text-slate-400">{l.charAt(0)}</div>
                ))}
              </div>

              {loading && Object.keys(fichajeDays).length === 0 ? (
                <div className="h-[340px] grid place-items-center">
                  <div className="flex flex-col items-center gap-2 text-slate-500">
                    <Clock className="animate-spin text-blue-600" size={28} aria-hidden="true" />
                    <p className="text-sm font-semibold">Cargando el mes…</p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-[3px] sm:gap-2">
                  {days.map((d, i) => {
                    const inMonth = d.getMonth() === currentMonth.getMonth();
                    if (!inMonth) return <div key={i} aria-hidden="true" />;
                    const info = dayInfo(d);
                    const badge = getDayBadge(d);
                    const isSelected = !!selectedDay && info.iso === toLocalISODate(selectedDay);
                    const isVacation = info.absence?.type === 'VACATION';
                    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                    // Flat state colours, same palette as the app: lilac absence · blue vacation · coral missed
                    const surface = isSelected
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : info.absence
                        ? isVacation ? 'bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800 text-ink dark:text-white' : 'bg-lilac-soft border-lilac dark:bg-lilac/15 dark:border-lilac/40 text-ink dark:text-white'
                        : info.pendingDay
                          ? 'bg-sun-soft border-sun dark:bg-amber-900/20 dark:border-amber-700/60 text-ink dark:text-white'
                        : info.missed
                          ? 'bg-coral-soft border-coral/40 dark:bg-red-900/20 dark:border-red-800/50 text-ink dark:text-white'
                          : isWeekend
                            ? 'bg-slate-50 border-slate-100 dark:bg-slate-900/40 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                            : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800 text-ink dark:text-slate-100 hover:border-blue-300';
                    const hoursLabel = info.hasRecords ? formatHM(info.worked) : info.pendingDay ? 'Pend.' : info.absence ? (isVacation ? 'Vac.' : 'Aus.') : '';
                    return (
                      <button
                        key={i}
                        onClick={() => setSelectedDay(d)}
                        aria-label={`${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}${badge ? ` — ${badge.label}` : ''}${info.issue ? ' — incidencia sin resolver' : ''}${info.pendingDay ? ' — día pendiente de aprobación' : ''}`}
                        aria-pressed={isSelected}
                        className={`press relative rounded-control border min-h-[3.6rem] sm:min-h-[4.5rem] p-1.5 sm:p-2 flex flex-col justify-between text-left transition-colors duration-200
                          ${surface} ${info.isToday ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                      >
                        <span className="flex items-start justify-between gap-1">
                          <span className={`text-sm sm:text-base leading-none ${info.isToday || isSelected ? 'font-black' : 'font-semibold'}`}>{d.getDate()}</span>
                          {info.issue && <AlertTriangle size={14} className={isSelected ? 'text-sun' : 'text-warning'} aria-hidden="true" />}
                          {info.pendingDay && !info.issue && <Hourglass size={14} className={isSelected ? 'text-sun' : 'text-sun-ink dark:text-amber-300'} aria-hidden="true" />}
                          {info.live && !info.issue && <span className="w-2 h-2 mt-0.5 rounded-full bg-lime ring-2 ring-lime/40 animate-pulse" aria-hidden="true" />}
                        </span>
                        <span className={`text-[0.7rem] sm:text-xs font-extrabold tabular-nums leading-none ${isSelected ? (info.overtime ? 'text-sun' : 'text-white') : info.overtime ? 'text-warning' : 'text-slate-600 dark:text-slate-300'}`}>
                          {hoursLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Legend with the month's counts */}
              <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                {legend.map(({ icon: Icon, tone, label, count }) => (
                  <li key={label} className="flex items-center gap-2.5">
                    <span className={`w-8 h-8 rounded-control grid place-items-center shrink-0 ${tone}`} aria-hidden="true"><Icon size={15} strokeWidth={2.4} /></span>
                    <span className="leading-tight">{label}{count !== undefined ? ` (${count})` : ''}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Side: month summary + selected day */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <CalendarMonthSummary
                workedHours={month.worked}
                scheduledHours={month.scheduled}
                daysWorked={month.daysWorked}
                workingDays={month.workingDays}
                overtimeHours={month.overtimeHours}
              />

              {selectedDay ? (() => {
                const dayPanel = (
                  <DayDetailPanel
                    date={selectedDay}
                    badgeLabel={selectedBadge?.label}
                    badgeDetail={selectedBadge?.detail}
                    stats={fichajeDays[toLocalISODate(selectedDay)]}
                    adjustments={adjustments}
                    workedHours={dayInfo(selectedDay).worked}
                    expectedHours={dayInfo(selectedDay).expected}
                    onAdjust={has('adjustments') ? setAdjustingFichaje : undefined}
                    onRemind={has('adjustments') ? remindReviewer : undefined}
                    onRequestExit={has('adjustments') ? setRequestExitFor : undefined}
                    onRequestDay={has('adjustments') ? setRequestDayFor : undefined}
                    dayAction={dayAction}
                    onClose={closeDay}
                  />
                );
                // Desktop: panel in the side column. Phones: bottom sheet in a portal, so it sits
                // above the floating navbar (the page content has its own stacking context).
                return isDesktop ? dayPanel : createPortal(
                  <div className="fixed inset-0 z-modal flex items-end">
                    <button type="button" aria-label="Cerrar detalle" tabIndex={-1} onClick={closeDay} className="absolute inset-0 bg-ink/50" />
                    <div className="relative w-full max-h-[88vh] overflow-y-auto overscroll-contain rounded-t-modal pb-[env(safe-area-inset-bottom)] animate-slide-up">
                      {dayPanel}
                    </div>
                  </div>,
                  document.body,
                );
              })() : (
                <div className="card p-5 flex items-center gap-4 animate-slide-up delay-300">
                  <BlobIcon icon={<CalendarIcon size={22} />} color="#C9B6FF" size={56} />
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    <b className="text-ink dark:text-white">Toca un día</b> para ver tus fichajes, las horas y pedir un ajuste si algo no cuadra.
                  </p>
                </div>
              )}
            </div>
          </div>

          {adjustingFichaje && (
            <AdjustFichajeModal
              fichaje={adjustingFichaje}
              onClose={() => setAdjustingFichaje(null)}
              onSuccess={() => {
                toast.success('Solicitud enviada correctamente');
                loadData(currentMonth);
              }}
            />
          )}

          {requestDayFor && (
            <RequestDayModal
              date={requestDayFor}
              onClose={() => setRequestDayFor(null)}
              onSent={() => {
                void reloadToday();
                void loadData(currentMonth);
              }}
            />
          )}

          {requestExitFor && (
            <RequestExitModal
              entry={requestExitFor}
              onClose={() => setRequestExitFor(null)}
              onSent={() => {
                void reloadToday();
                void loadData(currentMonth);
              }}
            />
          )}
        </>
      )}

      {/* Vista Cuadrante (Employee only - clean mobile/desktop view) */}
      {view === 'cuadrante' && !isManagerOrAdmin && (
        <EmployeeCuadranteView
          currentMonth={currentMonth}
          prevMonth={prevMonth}
          nextMonth={nextMonth}
          days={days}
          fichajeDays={fichajeDays}
          vacations={vacations}
          myShiftAssignments={myShiftAssignments}
          departmentSchedules={departmentSchedules}
          loading={loading}
        />
      )}

      {/* Vista Calendario Equipo (Manager/Admin Only) */}
      {view === 'equipo' && isManagerOrAdmin && (
        <TeamCalendarView mode="both" />
      )}
      <AttendanceReportDialog isOpen={myRecordOpen} onClose={() => setMyRecordOpen(false)} departments={[]} selfOnly />
    </div>
  );
};

// ─────────────────────────────────────────────────────────
// Employee Cuadrante View (Mobile-friendly shift calendar)
// ─────────────────────────────────────────────────────────
interface EmployeeCuadranteProps {
  currentMonth: Date;
  prevMonth: () => void;
  nextMonth: () => void;
  days: Date[];
  fichajeDays: Record<string, FichajeDayStats>;
  vacations: VacationRequest[];
  myShiftAssignments: any[];
  departmentSchedules: DepartmentSchedule[];
  loading: boolean;
}

const EmployeeCuadranteView: React.FC<EmployeeCuadranteProps> = ({
  currentMonth, prevMonth, nextMonth, days, fichajeDays, vacations, myShiftAssignments, departmentSchedules, loading
}) => {
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const monthLabel = currentMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

  // Build a color map for unique shift names
  const shiftColorMap = useMemo(() => {
    const map = new Map<string, typeof SHIFT_COLORS[0]>();
    const uniqueShifts = new Set<string>();

    // From assigned shifts
    myShiftAssignments.forEach(a => {
      if (a.shift?.name) uniqueShifts.add(a.shift.name);
    });

    // From department schedules
    departmentSchedules.forEach(s => {
      if (s.name) uniqueShifts.add(s.name);
    });

    let colorIdx = 0;
    uniqueShifts.forEach(name => {
      map.set(name, SHIFT_COLORS[colorIdx % SHIFT_COLORS.length]);
      colorIdx++;
    });
    return map;
  }, [myShiftAssignments, departmentSchedules]);

  // Get shift for a given date
  const getShiftForDate = (date: Date) => {
    const dateStr = toLocalISODate(date);
    // First check assigned shifts
    const assignment = myShiftAssignments.find(a => {
      const aDate = parseDateOnly(a.date);
      return toLocalISODate(aDate) === dateStr;
    });
    if (assignment?.shift) {
      return {
        name: assignment.shift.name,
        horaEntrada: assignment.shift.horaEntrada,
        horaSalida: assignment.shift.horaSalida,
        color: shiftColorMap.get(assignment.shift.name) || SHIFT_COLORS[0]
      };
    }

    // Fall back to department schedule (based on day of week)
    if (departmentSchedules.length > 0) {
      const dayMap: Record<number, string> = {
        0: 'scheduleDomingo', 1: 'scheduleLunes', 2: 'scheduleMartes',
        3: 'scheduleMiercoles', 4: 'scheduleJueves', 5: 'scheduleViernes', 6: 'scheduleSabado'
      };
      const dayField = dayMap[date.getDay()] as keyof DepartmentSchedule;

      // Use first schedule
      const schedule = departmentSchedules[0];
      const dayOverride = schedule[dayField] as DayScheduleOverride | null;

      if (dayOverride && typeof dayOverride === 'object') {
        if (dayOverride.dayOff) return null; // Day off
        return {
          name: schedule.name || 'General',
          horaEntrada: dayOverride.horaEntrada || schedule.horaEntrada,
          horaSalida: dayOverride.horaSalida || schedule.horaSalida,
          color: shiftColorMap.get(schedule.name) || SHIFT_COLORS[0]
        };
      }

      // No override, use general
      return {
        name: schedule.name || 'General',
        horaEntrada: schedule.horaEntrada,
        horaSalida: schedule.horaSalida,
        color: shiftColorMap.get(schedule.name) || SHIFT_COLORS[0]
      };
    }

    return null;
  };

  // Get vacation for a date
  const getVacationForDate = (date: Date) => {
    return vacations.find(v => {
      const start = parseDateOnly(v.startDate);
      const end = parseDateOnly(v.endDate);
      return isBetween(date, start, end) && v.status === 'APPROVED';
    });
  };

  const selectedShift = selectedDay ? getShiftForDate(selectedDay) : null;
  const selectedVac = selectedDay ? getVacationForDate(selectedDay) : null;
  const selectedStats = selectedDay ? fichajeDays[toLocalISODate(selectedDay)] : null;

  return (
    <div className="space-y-4">
      {/* Color Legend Bar */}
      <div className="card p-4">
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
          <CalendarIcon size={16} className="text-blue-600" />
          Mi Cuadrante de Horarios
        </h3>
        <div className="flex flex-wrap gap-3">
          {Array.from(shiftColorMap.entries()).map(([name, color]) => {
            const schedule = departmentSchedules.find(s => s.name === name);
            const shiftAssign = myShiftAssignments.find(a => a.shift?.name === name);
            const entry = shiftAssign?.shift?.horaEntrada || schedule?.horaEntrada || '';
            const exit = shiftAssign?.shift?.horaSalida || schedule?.horaSalida || '';

            return (
              <div key={name} className={`flex items-center gap-2 px-3 py-2 rounded-control border ${color.border} ${color.bgLight} transition-all`}>
                <span className={`w-3 h-3 rounded-full ${color.bg} shadow-sm shrink-0`} />
                <div className="min-w-0">
                  <span className={`text-xs font-bold ${color.text} block`}>{name}</span>
                  {entry && exit && (
                    <span className="text-2xs text-slate-500 dark:text-slate-400 font-mono">{entry} - {exit}</span>
                  )}
                </div>
              </div>
            );
          })}
          {/* Vacation/Absence legend */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-control border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20">
            <span className="w-3 h-3 rounded-full bg-green-500 shadow-sm shrink-0" />
            <span className="text-xs font-bold text-green-700 dark:text-green-300">Vacaciones</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-control border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
            <span className="w-3 h-3 rounded-full bg-amber-500 shadow-sm shrink-0" />
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300">Ausencia</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-control border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
            <span className="w-3 h-3 rounded-full bg-slate-300 dark:bg-slate-600 shadow-sm shrink-0" />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Libre</span>
          </div>
        </div>
      </div>

      {/* Calendar */}
      <div className="card overflow-hidden">
        {/* Month Header */}
        <div className="p-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-800 dark:text-white first-letter:uppercase">{monthLabel}</h2>
          <div className="flex gap-2">
            <button aria-label="Anterior" onClick={prevMonth} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-control transition-colors border border-slate-100 dark:border-slate-800 shadow-sm">
              <ChevronLeft size={18} />
            </button>
            <button aria-label="Siguiente" onClick={nextMonth} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-control transition-colors border border-slate-100 dark:border-slate-800 shadow-sm">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {/* Weekday labels */}
        <div className="grid grid-cols-7 border-b border-slate-50 dark:border-slate-800/50">
          {weekdayLabels.map(l => (
            <div key={l} className="py-2 text-center text-2xs sm:text-xs font-bold text-slate-500 uppercase tracking-widest">{l}</div>
          ))}
        </div>

        {/* Calendar Grid */}
        {loading ? (
          <div className="h-[320px] flex items-center justify-center">
            <Clock className="animate-spin text-blue-600" size={28} />
          </div>
        ) : (
          <div className="grid grid-cols-7">
            {days.map((d, i) => {
              const isToday = toLocalISODate(d) === toLocalISODate(new Date());
              const isCurrentMonth = d.getMonth() === currentMonth.getMonth();
              const isSelected = selectedDay && toLocalISODate(d) === toLocalISODate(selectedDay);
              const isWeekend = d.getDay() === 0 || d.getDay() === 6;
              const shift = getShiftForDate(d);
              const vac = getVacationForDate(d);

              return (
                <button
                  key={i}
                  onClick={() => setSelectedDay(d)}
                  className={`relative flex flex-col items-center justify-center aspect-square transition-all duration-200 p-0.5
                    ${!isCurrentMonth ? 'opacity-20' : ''}
                    ${isSelected ? 'ring-2 ring-blue-500 bg-blue-50/60 dark:bg-blue-900/30 z-10 rounded-control' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}
                    ${isWeekend && !shift && !vac ? 'bg-slate-50/40 dark:bg-slate-900/30' : ''}
                  `}
                >
                  {/* Day number */}
                  <span className={`text-xs font-semibold leading-none mb-0.5 
                    ${isToday ? 'text-blue-600 dark:text-blue-400 font-bold' : isCurrentMonth ? 'text-slate-700 dark:text-slate-200' : 'text-slate-500'}
                  `}>
                    {d.getDate()}
                    {isToday && <span className="absolute top-0.5 right-0.5 w-1 h-1 bg-blue-600 rounded-full" />}
                  </span>

                  {/* Colored dot for shift */}
                  {vac ? (
                    <span className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shadow-sm ${vac.type === 'VACATION' ? 'bg-green-500' : 'bg-amber-500'}`} />
                  ) : shift ? (
                    <span className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shadow-sm ${shift.color.bg}`} />
                  ) : isWeekend || !isCurrentMonth ? (
                    <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
                  ) : null}

                  {/* Desktop: show schedule name */}
                  <span className="hidden sm:block text-2xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-full px-0.5">
                    {vac ? (vac.type === 'VACATION' ? 'Vac' : 'Aus') : shift?.name || ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Day Detail */}
      {selectedDay && isCurrentMonth(selectedDay) && (
        <div className="card p-4 animate-in slide-in-from-bottom-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-800 dark:text-white">
              {selectedDay.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
            </h3>
            <button aria-label="Cerrar" onClick={() => setSelectedDay(null)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-control">
              <X size={16} className="text-slate-500" />
            </button>
          </div>

          <div className="space-y-2">
            {selectedShift && (
              <div className={`flex items-center gap-3 p-3 rounded-control ${selectedShift.color.bgLight} border ${selectedShift.color.border}`}>
                <span className={`w-4 h-4 rounded-full ${selectedShift.color.bg} shadow-sm shrink-0`} />
                <div>
                  <span className={`text-sm font-bold ${selectedShift.color.text}`}>{selectedShift.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-2 font-mono">{selectedShift.horaEntrada} - {selectedShift.horaSalida}</span>
                </div>
              </div>
            )}

            {selectedVac && (
              <div className={`flex items-center gap-3 p-3 rounded-control ${selectedVac.type === 'VACATION' ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800' : 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800'}`}>
                <span className={`w-4 h-4 rounded-full ${selectedVac.type === 'VACATION' ? 'bg-green-500' : 'bg-amber-500'} shadow-sm shrink-0`} />
                <span className={`text-sm font-bold ${selectedVac.type === 'VACATION' ? 'text-green-700 dark:text-green-300' : 'text-amber-700 dark:text-amber-300'}`}>
                  {selectedVac.type === 'VACATION' ? 'Vacaciones' : selectedVac.type === 'SICK_LEAVE' ? 'Horas Médicas' : selectedVac.type === 'MEDICAL_LEAVE' ? 'Baja Médica' : selectedVac.type === 'PERSONAL' ? 'Asuntos Propios' : 'Ausencia'}
                </span>
              </div>
            )}

            {selectedStats && selectedStats.fichajes.length > 0 && (
              <div className="p-3 rounded-control bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-2">Fichajes del día</span>
                <div className="flex flex-wrap gap-2">
                  {selectedStats.fichajes.map((f, idx) => (
                    <span key={idx} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${f.tipo === 'ENTRADA' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'}`}>
                      {f.tipo === 'ENTRADA' ? '→' : '←'} {new Date(f.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ))}
                </div>
                {selectedStats.horasTrabajadas > 0 && (
                  <span className="text-xs text-slate-500 mt-2 block">{selectedStats.horasTrabajadas}h trabajadas</span>
                )}
              </div>
            )}

            {!selectedShift && !selectedVac && (!selectedStats || selectedStats.fichajes.length === 0) && (
              <div className="p-3 rounded-control bg-slate-50 dark:bg-slate-800/50 text-center">
                <span className="text-xs text-slate-500">Sin horario ni registros para este día</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  function isCurrentMonth(date: Date): boolean {
    return date.getMonth() === currentMonth.getMonth() && date.getFullYear() === currentMonth.getFullYear();
  }
};

const LegendDot: React.FC<{ color: string; label: string; outline?: boolean }> = ({ color, label, outline }) => (
  <div className="flex items-center gap-1.5">
    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${outline ? 'border-2 border-current' : color}`} />
    <span>{label}</span>
  </div>
);

export default CalendarPage;

