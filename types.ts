// ─── Dashboard Layout CMS ───────────────────────────────────────────────────
export type DashboardWidgetType =
  | 'FICHAJE' | 'VACATIONS' | 'PAYROLL' | 'EVENTS'
  | 'NEWS' | 'BENEFITS' | 'ALERTS' | 'ADJUSTMENTS' | 'BANNER';

export type DashboardWidgetScope = 'ALL' | 'EMPLOYEE' | 'MANAGER' | 'ADMIN';

export interface DashboardWidget {
  id: string;
  layoutId: string;
  type: DashboardWidgetType;
  label: string;
  isActive: boolean;
  order: number;
  scope: DashboardWidgetScope;
  department?: string | null;
  config?: any;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardLayout {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  startDate?: string | null;
  endDate?: string | null;
  widgets: DashboardWidget[];
  createdAt: string;
  updatedAt: string;
}

export interface UserShiftAssignment {
  id: string;
  userId: string;
  shiftId: string;
  date: string;
  shift: DepartmentShift;
  createdAt: string;
  updatedAt: string;
}
export interface DepartmentShift {
  id: string;
  department: string;
  name: string; // Ej: "Mañana", "Tarde", "Noche"
  activeDays: string; // Ej: "LUNES,MARTES,MIERCOLES,JUEVES,VIERNES"
  horaEntrada: string;
  horaSalida: string;
  horaEntradaTarde?: string | null;
  horaSalidaMañana?: string | null;
  toleranciaMinutos: number;
  flexibleSchedule: boolean;
  scheduleOverrides?: any; // JSON overrides per day (optional)
  createdAt: string;
  updatedAt: string;
}
export enum UserRole {
  EMPLOYEE = 'EMPLOYEE',
  MANAGER = 'MANAGER',
  ADMIN = 'ADMIN'
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  position: string;
  avatarUrl?: string;
  phone?: string;
  address?: string;
  emergencyContact?: string;
  shiftReminderEmail?: boolean; // Email reminder 30 min before shift
  active?: boolean; // false = usuario desactivado (no puede iniciar sesion)
  deletedAt?: string | null; // baja: se conservan fichajes/nominas por obligacion legal
  mfaEnabled?: boolean;
  /** Self sign-up waiting for HR to assign department, job title and role. */
  pendingAssignment?: boolean;
  /** ADMIN without two-step verification: must enable it before using the admin area. */
  mfaSetupRequired?: boolean;
  /** Xyon Platforms support session opened with a company-issued code (temporary, audited). */
  isSupport?: boolean;
  joinDate: string;
}

/** Company-side view of Xyon Platforms' temporary support access. */
export interface SupportAccessInfo {
  active: boolean;
  until: string | null;
  used: boolean;
  grantedAt: string | null;
  grantedBy: string | null;
  reason: string | null;
  maxHours: number;
  history: { id: string; at: string; action: string; byName: string | null; method: string | null; path: string | null; reason: string | null; until: string | null }[];
}

export interface Payroll {
  id: string;
  month: string;
  year: number;
  amount: number;
  pdfUrl: string;
  signedPdfUrl?: string;
  status: 'PAID' | 'PENDING';
}

export enum VacationStatus {
  PENDING = 'PENDING',                   // Legacy
  PENDING_MANAGER = 'PENDING_MANAGER',   // Awaiting Manager approval
  PENDING_ADMIN = 'PENDING_ADMIN',       // Awaiting Admin approval
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED'
}

export interface VacationRequest {
  id: string;
  startDate: string;
  endDate: string;
  days: number;
  hours?: number;
  status: VacationStatus;
  type: 'VACATION' | 'PERSONAL' | 'SICK_LEAVE' | 'MEDICAL_LEAVE' | 'OVERTIME' | 'OTHER';
  subtype?: string;
  justificationUrl?: string;
  user?: User;
  createdAt: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  date: string;
  category: 'CORPORATE' | 'EVENT' | 'URGENT';
  imageUrl?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  date: string;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  expirationTime?: number | null;
}

export interface Event {
  id: string;
  title: string;
  description?: string;
  date: string;
  location?: string;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
  year: number;
}

export interface DepartmentBenefits {
  id?: string;
  department: string;
  vacationDays: number;
  overtimeHoursBank: number;
  sickLeaveHours: number;
  paidAbsenceHours: number;
}

export interface UserBenefitsBalance {
  id: string;
  userId: string;
  vacationDaysUsed: number;
  overtimeHoursUsed: number;
  sickLeaveHoursUsed: number;
  paidAbsenceHoursUsed: number;
  year: number;
}

export interface GlobalSettings {
  id: string;
  key: string;
  value: string;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number; // Users active in last 30 days or similar
  pendingAssignments?: number;
  pendingVacations: number;
  totalPayrollAmount: number; // For current month
}

export enum FichajeTipo {
  ENTRADA = 'ENTRADA',
  SALIDA = 'SALIDA'
}

export interface Fichaje {
  id: string;
  userId: string;
  user?: User;
  tipo: FichajeTipo;
  timestamp: string;
  department: string;
  createdAt: string;
  /** OFFICE | REMOTE (teletrabajo). Older records have no value. */
  workMode?: WorkMode | null;
  /** WEB | APP | APP_OFFLINE | MANUAL (added by a manager). Older records have no value. */
  source?: string | null;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}

export interface DepartmentSchedule {
  id: string;
  department: string;
  name: string; // Nombre o tipo de horario
  horaEntrada: string;
  horaSalida: string;
  horaEntradaTarde?: string;
  horaSalidaMañana?: string;
  toleranciaMinutos: number;
  flexibleSchedule?: boolean;
  // Per-day schedule overrides
  scheduleLunes?: DayScheduleOverride | null;
  scheduleMartes?: DayScheduleOverride | null;
  scheduleMiercoles?: DayScheduleOverride | null;
  scheduleJueves?: DayScheduleOverride | null;
  scheduleViernes?: DayScheduleOverride | null;
  scheduleSabado?: DayScheduleOverride | null;
  scheduleDomingo?: DayScheduleOverride | null;
}

export interface DayScheduleOverride {
  horaEntrada?: string;
  horaSalida?: string;
  horaEntradaTarde?: string | null;
  horaSalidaMañana?: string | null;
  toleranciaMinutos?: number;
  flexibleSchedule?: boolean;
  dayOff?: boolean;
}

export interface TurnoInfo {
  turno: 'MAÑANA' | 'TARDE' | 'COMPLETA' | 'FLEXIBLE';
  expectedEntry: string;
  expectedExit: string;
  label: string;
}

export interface LateArrivalNotification {
  id: string;
  userId: string;
  user?: User;
  managerId: string;
  manager?: User;
  fichajeId: string;
  fichaje?: Fichaje;
  fecha: string;
  justificado: boolean;
  justificacionTexto?: string;
  leido: boolean;
  createdAt: string;
}

export interface MonthlyClosing {
  year: number;
  month: number;
  /** NO_RECORDS | PENDING | CONFIRMED | CHANGED (record corrected after the worker confirmed) */
  status: 'NO_RECORDS' | 'PENDING' | 'CONFIRMED' | 'CHANGED';
  canConfirm: boolean;
  records: number;
  daysWorked: number;
  totalHours: number;
  acknowledgedAt?: string | null;
}

export interface TeamClosing {
  year: number;
  month: number;
  department: string;
  monthEnded: boolean;
  confirmed: number;
  pending: number;
  members: { userId: string; name: string; status: MonthlyClosing['status']; totalHours: number }[];
}

export interface FichajeStatus {
  hasActiveEntry: boolean;
  currentFichaje?: Fichaje;
  turno?: TurnoInfo | null;
  /** Entry from a previous day with no exit afterwards (forgot to clock out). */
  missingExit?: Fichaje | null;
  /** Whether the company takes the location at clock-in for this person, per work mode. */
  location?: LocationFlags;
}

/** true = the location is taken at clock-in in that mode. */
export interface LocationFlags { office?: boolean; remote?: boolean }

/** Company location policy: the most specific level wins (person > department > general). */
export interface LocationPolicy {
  defaults: { office: boolean; remote: boolean };
  departments: Record<string, LocationFlags>;
  users: Record<string, LocationFlags>;
}

export interface FichajeDayStats {
  date: string;
  fichajes: Fichaje[];
  horasTrabajadas: number;
  isComplete: boolean;
  isLate: boolean;
  isEarlyDeparture: boolean;
  /** Ids of the punches that cause the incident (only those are highlighted). */
  lateFichajeIds?: string[];
  earlyFichajeIds?: string[];
  validationMessage?: string;
  /** The day holds a piece of a shift that crosses midnight. */
  carriesNightShift?: boolean;
  turno?: TurnoInfo | null;
  daySchedule?: {
    horaEntrada: string;
    horaSalida: string;
    horaEntradaTarde?: string | null;
    horaSalidaMañana?: string | null;
    isOverride: boolean;
    flexibleSchedule: boolean;
  } | null;
}

export interface InvitationCode {
  id: string;
  code: string;
  isUsed: boolean;
  usedBy?: string;
  createdAt: string;
}

export enum FichajeAdjustmentStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED'
}

export interface FichajeAdjustment {
  id: string;
  /** Empty for ADD_DAY (the day had no clock-ins) */
  fichajeId?: string | null;
  fichaje?: Fichaje | null;
  userId: string;
  user?: User;
  managerId?: string;
  manager?: User;
  originalTimestamp: string;
  requestedTimestamp: string;
  reason: string;
  /** Exit time of a forgotten day (ADD_DAY; requestedTimestamp is then the entry) */
  requestedExitTimestamp?: string | null;
  /** EDIT = corregir la hora de un fichaje; ADD_EXIT = añadir la salida olvidada; ADD_DAY = añadir un día entero */
  kind?: 'EDIT' | 'ADD_EXIT' | 'ADD_DAY';
  status: FichajeAdjustmentStatus;
  rejectionReason?: string;
  resolvedAt?: string;
  createdAt: string;
}

// ── Attendance report (GET /api/fichajes/report?format=json) ──
export interface AttendanceReportParams {
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
  userId?: string;
  department?: string;
}

export type AttendanceDayKind = 'ok' | 'incident' | 'missing' | 'absence' | 'weekend' | 'future' | 'none';

export interface AttendanceReportDay {
  date: string;
  dayName: string;
  firstEntry: string | null;
  lastExit: string | null;
  hours: number | null;
  status: string;
  kind: AttendanceDayKind;
  observations: string;
  workMode: 'OFFICE' | 'REMOTE' | 'MIXED' | null;
}

export interface AttendanceUserReport {
  user: { id: string; name: string; email: string; department: string; position: string | null };
  days: AttendanceReportDay[];
  summary: { daysWorked: number; daysVacation: number; daysAbsent: number; daysLate: number; daysIncident: number; daysRemote: number; totalHours: number };
}

export interface AttendanceReportData {
  period: { from: string; to: string; label: string };
  scope: { type: 'user'; userId: string } | { type: 'department'; department: string };
  generatedAt: string;
  fileBase: string;
  reports: AttendanceUserReport[];
}

export type WorkMode = 'OFFICE' | 'REMOTE';
