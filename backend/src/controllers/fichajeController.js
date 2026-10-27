const { PrismaClient, FichajeTipo } = require('@prisma/client');
const prisma = require('../lib/prisma');
const {
    calculateWorkedHours,
    isLateArrival,
    isEarlyDeparture,
    groupFichajesByDay,
    validateFichajeSequence,
    getLastFichajeOfDay,
    getNextFichajeTipo,
    getTodayRange,
    isOpenEntry,
    localDateKey,
    findShortRests,
    longestStretchHours,
    scheduledHours,
    BREAK_AFTER_HOURS,
    DAILY_LIMIT_HOURS,
    parseDateParam,
    weekBounds
} = require('../utils/fichajeUtils');
const { selectClosestShift, resolveShiftForDay, loadAssignmentMaps } = require('../services/shiftAssignmentService');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');
const { validateFichajeLocation } = require('../utils/gpsUtils');
const locationPolicy = require('../services/locationPolicyService');
const realtime = require('../services/realtime');
const { loadOverrideMap, applyOverrideToShift } = require('../services/scheduleOverrideService');

// Custom error class for validation errors
class ValidationError extends Error {
    constructor(message, code, extra) {
        super(message);
        this.name = 'ValidationError';
        this.statusCode = code === 'SEQUENCE_MISMATCH' ? 409 : 400;
        this.code = code;
        this.extra = extra;
    }
}

/**
 * POST /api/fichajes
 * Crear nuevo fichaje (entrada o salida)
 */
exports.createFichaje = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { tipo } = req.body;
        let { latitude, longitude, accuracy } = req.body;
        // Las coordenadas llegan como número (0 es válido); cualquier otra cosa se ignora
        const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
        latitude = finite(latitude); longitude = finite(longitude); accuracy = finite(accuracy);

        if (!tipo || !Object.values(FichajeTipo).includes(tipo)) {
            return res.status(400).json({ error: 'Tipo de fichaje inválido' });
        }
        // Oficina o teletrabajo (por defecto oficina, como hasta ahora)
        const workMode = req.body.workMode === 'REMOTE' ? 'REMOTE' : 'OFFICE';

        // Fichaje hecho sin conexión en la app: llega después con la hora del dispositivo.
        // Se acepta dentro de un margen y queda marcado (source APP_OFFLINE) para que sea trazable.
        let offlineAt = null;
        if (req.body.offline === true) {
            offlineAt = new Date(req.body.clientTimestamp);
            const ageMs = Date.now() - offlineAt.getTime();
            const maxHours = Math.max(1, parseInt(process.env.OFFLINE_MAX_HOURS || '12', 10) || 12);
            if (isNaN(offlineAt.getTime()) || ageMs < -2 * 60 * 1000) {
                return res.status(400).json({ error: 'Hora del fichaje sin conexión no válida', code: 'OFFLINE_INVALID' });
            }
            if (ageMs > maxHours * 3600 * 1000) {
                return res.status(400).json({ error: `El fichaje sin conexión tiene más de ${maxHours} h: pide a tu responsable que lo registre`, code: 'OFFLINE_TOO_OLD' });
            }
        }
        const source = offlineAt ? 'APP_OFFLINE' : (String(req.headers['x-client'] || '').toLowerCase() === 'web' ? 'WEB' : 'APP');

        // Use transaction to prevent race conditions
        const result = await prisma.$transaction(async (tx) => {
            // Un fichaje a la vez por empleado: si la petición se duplica (doble toque,
            // web + app) la segunda espera y ve la secuencia ya actualizada. Misma clave
            // que el trigger de cadena (007_fichaje_traceability.sql).
            // $executeRaw y no $queryRaw: la funcion devuelve `void` y Prisma no puede leer esa
            // columna ("Failed to deserialize column of type 'void'"), lo que daba un 500 al fichar.
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'fichaje:' + userId}::text))`;

            // Capture timestamp at the start for consistency (offline: the device time)
            const now = offlineAt || new Date();

            // Obtener usuario para department dentro de la transacción
            const user = await tx.user.findUnique({
                where: { id: userId },
                select: { department: true }
            });

            if (!user) {
                throw new ValidationError('Usuario no encontrado');
            }

            // Validar que el usuario tenga un departamento asignado
            if (!user.department) {
                throw new ValidationError('Usuario sin departamento asignado. Contacta con administración.');
            }

            // ✅ VALIDACIÓN GPS
            // Obtener ubicación de oficina del departamento
            const officeLocationSetting = await tx.globalSettings.findUnique({
                where: { key: `officeLocation_${user.department}` }
            });

            let gpsValidation = { valid: true, distance: null, message: null };

            // Minimización (art. 5.1.c RGPD, art. 90 LOPDGDD): la ubicación solo se guarda si la
            // empresa la ha activado para esta persona y modalidad; si no, se descarta lo que llegue.
            const policy = locationPolicy.resolve(await locationPolicy.getPolicy(tx), {
                userId, department: user.department, hasGeofence: !!officeLocationSetting?.value,
            });
            const takeLocation = workMode === 'REMOTE' ? policy.remote : policy.office;
            if (!takeLocation) { latitude = undefined; longitude = undefined; accuracy = undefined; }

            // La geovalla solo se comprueba en oficina; en teletrabajo la ubicación solo se registra
            if (workMode === 'OFFICE' && takeLocation && officeLocationSetting && officeLocationSetting.value) {
                let officeLocation = null;
                try {
                    officeLocation = JSON.parse(officeLocationSetting.value);
                } catch (parseError) {
                    // Configuración corrupta: no se puede validar, pero tampoco tumbar el fichaje
                    console.error('Error parsing office location:', parseError);
                }

                if (officeLocation) {
                    // Si hay configuración de oficina, validar ubicación
                    if (latitude !== undefined && longitude !== undefined) {
                        gpsValidation = validateFichajeLocation(
                            officeLocation,
                            { latitude, longitude, accuracy },
                            officeLocation.maxDistance || 500 // maxDistance configurable por departamento
                        );

                        if (!gpsValidation.valid) {
                            throw new ValidationError(gpsValidation.message);
                        }
                    } else if (officeLocation.required) {
                        // Si la oficina requiere GPS pero no se envió
                        throw new ValidationError('Se requiere ubicación GPS para fichar en este departamento. Habilita los permisos de ubicación.');
                    }
                }
            }

            // Obtener fichajes del día actual dentro de la transacción
            const { today, tomorrow } = getTodayRange(now);

            const todayFichajes = await tx.fichaje.findMany({
                where: {
                    userId,
                    timestamp: {
                        gte: today,
                        lt: tomorrow
                    }
                },
                orderBy: { timestamp: 'asc' }
            });

            // Un fichaje sin conexión no puede quedar antes de otro ya registrado ese día
            if (offlineAt && todayFichajes.some(f => new Date(f.timestamp) > offlineAt)) {
                throw new ValidationError('Ya hay fichajes posteriores a este fichaje sin conexión: solicita un ajuste a tu responsable', 'OFFLINE_CONFLICT');
            }

            // Reenvío de un fichaje offline cuya respuesta se perdió: ya está registrado, no es un error
            if (offlineAt) {
                const already = await tx.fichaje.findFirst({ where: { userId, tipo, timestamp: offlineAt } });
                if (already) return { fichaje: already, department: user.department, gpsValidation, duplicate: true };
            }

            // Validar secuencia con el último fichaje REAL del empleado (no solo el de hoy):
            // un turno de noche cierra su salida pasada la medianoche.
            const lastFichaje = await tx.fichaje.findFirst({
                where: { userId, timestamp: { lte: now } },
                orderBy: { timestamp: 'desc' }
            });
            const open = isOpenEntry(lastFichaje, now);
            const expectedTipo = open ? FichajeTipo.SALIDA : FichajeTipo.ENTRADA;

            if (tipo !== expectedTipo) {
                // El cliente tenía un estado desfasado (p. ej. fichó en otra plataforma): se le
                // devuelve el estado real para que se resincronice en vez de un error ambiguo.
                const hhmm = lastFichaje ? new Date(lastFichaje.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
                throw new ValidationError(
                    open
                        ? `Ya tienes una entrada en curso desde las ${hhmm} (¿fichaste en otro dispositivo?). Hemos actualizado tu estado.`
                        : `Tu jornada ya está cerrada${hhmm ? ` (última salida a las ${hhmm})` : ''}. Hemos actualizado tu estado.`,
                    'SEQUENCE_MISMATCH',
                    { status: { hasActiveEntry: open, currentFichaje: open ? lastFichaje : null } }
                );
            }

            // Crear fichaje con coordenadas GPS
            const fichaje = await tx.fichaje.create({
                data: {
                    userId,
                    tipo,
                    department: user.department,
                    timestamp: now,
                    workMode,
                    source,
                    latitude: latitude ?? null,
                    longitude: longitude ?? null,
                    accuracy: accuracy ?? null
                }
            });

            return { fichaje, department: user.department, gpsValidation, location: policy };
        });

        // Otros dispositivos de la persona (widget de la app, otra pestaña) se enteran al momento
        try { realtime.publish(userId, 'fichaje', { tipo, at: result.fichaje.timestamp }); } catch (e) { /* sin conexiones */ }

        if (result.duplicate) {
            return res.json({
                fichaje: result.fichaje,
                status: { hasActiveEntry: tipo === FichajeTipo.ENTRADA, currentFichaje: tipo === FichajeTipo.ENTRADA ? result.fichaje : null },
                turno: null, assignedShift: null, warning: null, gpsValidation: result.gpsValidation, duplicate: true
            });
        }

        // Determinar estado actual
        const hasActiveEntry = tipo === FichajeTipo.ENTRADA;

        // Buscar todos los horarios del departamento y asignar el más cercano
        let assignedShift = null;
        let turnoInfo = null;
        let shiftWarning = null;
        
        try {
            let shifts = await prisma.departmentShift.findMany({
                where: { department: result.department }
            });

            // Excepcion de horario del dia (usuario/departamento): ajusta o anula los turnos de hoy
            const todayStr = localDateKey(result.fichaje.timestamp);
            const todayOverride = (await loadOverrideMap(result.department, userId, todayStr, todayStr)).get(todayStr);
            if (todayOverride) {
                shifts = shifts.map(sh => applyOverrideToShift(sh, todayOverride)).filter(Boolean);
                if (todayOverride.dayOff) {
                    shiftWarning = 'Hoy tienes un dia libre configurado por la empresa.';
                } else if (shifts.length === 0 && todayOverride.horaEntrada && todayOverride.horaSalida) {
                    shifts = [{ id: 'override', department: result.department, name: 'Horario especial', activeDays: 'LUNES,MARTES,MIERCOLES,JUEVES,VIERNES,SABADO,DOMINGO',
                        horaEntrada: todayOverride.horaEntrada, horaSalida: todayOverride.horaSalida, horaEntradaTarde: null, horaSalidaMañana: null,
                        toleranciaMinutos: todayOverride.toleranciaMinutos != null ? todayOverride.toleranciaMinutos : 10, flexibleSchedule: false }];
                }
            }

            if (shifts && shifts.length > 0) {
                // El turno que el responsable asignó a esta persona ese día manda sobre el más cercano
                const assignedId = (await loadAssignmentMaps([userId], todayStr, todayStr)).get(userId)?.get(todayStr);
                assignedShift = resolveShiftForDay(shifts, new Date(result.fichaje.timestamp), assignedId);

                if (assignedShift && tipo === FichajeTipo.ENTRADA) {
                    const fichajeTime = new Date(result.fichaje.timestamp);
                    const fichajeMinutes = fichajeTime.getHours() * 60 + fichajeTime.getMinutes();
                    const entryMinutes = parseInt(assignedShift.horaEntrada.split(':')[0]) * 60 + parseInt(assignedShift.horaEntrada.split(':')[1]);
                    const diffMinutes = Math.abs(fichajeMinutes - entryMinutes);
                    
                    // Usar detectTurno si es necesario, adaptando a la estructura de shift
                    turnoInfo = {
                        label: assignedShift.name, // clients read `label`
                        turno: assignedShift.name,
                        expectedEntry: assignedShift.horaEntrada,
                        expectedExit: assignedShift.horaSalida,
                        tolerancia: assignedShift.toleranciaMinutos,
                        diffMinutes: diffMinutes
                    };
                    
                    // Si la diferencia es mayor a 30 minutos, avisar al usuario
                    if (diffMinutes > 30) {
                        shiftWarning = `Fichaje asignado al turno "${assignedShift.name}" (${assignedShift.horaEntrada}-${assignedShift.horaSalida}). Si no es correcto, contacta con tu supervisor.`;
                    }
                    
                } else if (!assignedShift && !shiftWarning) {
                    shiftWarning = 'No se pudo asignar un turno automáticamente. Contacta con tu supervisor.';
                }
            }
        } catch (e) {
            console.error('[fichajeController] Error asignando turno:', e);
        }

        res.json({
            fichaje: result.fichaje,
            status: {
                hasActiveEntry,
                currentFichaje: hasActiveEntry ? result.fichaje : null,
                location: result.location
            },
            turno: turnoInfo,
            assignedShift,
            warning: shiftWarning,
            gpsValidation: result.gpsValidation // Información de validación GPS
        });
    } catch (error) {
        console.error('Error creating fichaje:', {
            userId: req.user?.userId,
            tipo: req.body?.tipo,
            workMode: req.body?.workMode,
            code: error?.code,
            message: error?.message,
        }, error);

        // Handle specific validation errors
        if (error instanceof ValidationError) {
            return res.status(error.statusCode).json({ error: error.message, ...(error.code ? { code: error.code } : {}), ...(error.extra || {}) });
        }

        res.status(500).json({ error: 'Error al crear fichaje. Por favor, inténtalo de nuevo.' });
    }
};

/**
 * GET /api/fichajes/current
 * Obtener fichaje activo del usuario autenticado
 */
exports.getCurrentFichaje = async (req, res) => {
    try {
        const userId = req.user.userId;

        // Último fichaje real: la misma regla que al fichar (incluye turnos que cruzan medianoche)
        const lastFichaje = await prisma.fichaje.findFirst({
            where: { userId },
            orderBy: { timestamp: 'desc' }
        });
        const hasActiveEntry = isOpenEntry(lastFichaje, new Date());

        let turnoInfo = null;
        if (hasActiveEntry) {
            try {
                const user = await prisma.user.findUnique({ where: { id: userId } });
                const shifts = await prisma.departmentShift.findMany({
                    where: { department: user.department }
                });
                if (shifts && shifts.length > 0) {
                    const assignedShift = selectClosestShift(shifts, new Date(lastFichaje.timestamp));
                    if (assignedShift) {
                        const fichajeTime = new Date(lastFichaje.timestamp);
                        const fichajeMinutes = fichajeTime.getHours() * 60 + fichajeTime.getMinutes();
                        const entryMinutes = parseInt(assignedShift.horaEntrada.split(':')[0]) * 60 + parseInt(assignedShift.horaEntrada.split(':')[1]);
                        const diffMinutes = Math.abs(fichajeMinutes - entryMinutes);
                        turnoInfo = {
                            label: assignedShift.name, // clients read `label`
                            turno: assignedShift.name,
                            expectedEntry: assignedShift.horaEntrada,
                            expectedExit: assignedShift.horaSalida,
                            tolerancia: assignedShift.toleranciaMinutos,
                            diffMinutes: diffMinutes
                        };
                    }
                }
            } catch (e) {
                console.error('Error detecting current turno:', e);
            }
        }

        // Entrada demasiado antigua para ser una jornada en curso: salida olvidada
        const missingExit = lastFichaje?.tipo === FichajeTipo.ENTRADA && !hasActiveEntry ? lastFichaje : null;

        // Si hay que pedir la ubicación al fichar en cada modalidad: los clientes no la piden si no
        let location = { office: false, remote: false };
        try {
            const me = await prisma.user.findUnique({ where: { id: userId }, select: { department: true } });
            location = await locationPolicy.forUser(userId, me?.department);
        } catch (e) {
            console.error('Error resolving location policy:', e);
        }

        res.json({
            hasActiveEntry,
            currentFichaje: hasActiveEntry ? lastFichaje : null,
            turno: turnoInfo,
            missingExit,
            location
        });
    } catch (error) {
        console.error('Error getting current fichaje:', error);
        res.status(500).json({ error: 'Error al obtener fichaje actual' });
    }
};

/**
 * GET /api/fichajes/history
 * Historial de fichajes con filtros
 */
exports.getHistory = async (req, res) => {
    try {
        const { userId, startDate, endDate, department } = req.query;
        const requestUserId = req.user.userId;
        const userRole = req.user.role;

        const from = parseDateParam(startDate);
        const to = parseDateParam(endDate, true);
        if ((startDate && !from) || (endDate && !to)) {
            return res.status(400).json({ error: 'startDate/endDate no válidas (YYYY-MM-DD o ISO 8601)' });
        }

        // Solo admins pueden ver fichajes de otros usuarios
        const targetUserId = (userRole === 'ADMIN' && userId) ? userId : requestUserId;

        const where = {
            userId: targetUserId
        };

        if (from || to) {
            where.timestamp = {};
            if (from) where.timestamp.gte = from;
            if (to) where.timestamp.lte = to;
        }

        if (department && userRole === 'ADMIN') {
            where.department = department;
            delete where.userId; // Si filtramos por departamento, no filtrar por usuario
        }

        const fichajes = await prisma.fichaje.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        department: true
                    }
                }
            },
            orderBy: { timestamp: 'desc' },
            take: 5000
        });

        res.json(fichajes);
    } catch (error) {
        console.error('Error getting fichaje history:', error);
        res.status(500).json({ error: 'Error al obtener historial' });
    }
};

/**
 * GET /api/fichajes/week/:userId
 * Fichajes de la semana de un usuario
 */
exports.getWeek = async (req, res) => {
    try {
        const { userId } = req.params;
        const requestUserId = req.user.userId;
        const userRole = req.user.role;

        // Admins: todos. Managers: solo su departamento. Resto: solo el propio.
        if (userId !== requestUserId && userRole !== 'ADMIN') {
            if (userRole !== 'MANAGER') {
                return res.status(403).json({ error: 'No autorizado' });
            }
            const target = await prisma.user.findUnique({ where: { id: userId }, select: { department: true } });
            if (!target || target.department !== req.user.department) {
                return res.status(403).json({ error: 'No autorizado' });
            }
        }

        // Semana pedida (?weekStart=YYYY-MM-DD, cualquier día de ella) o la actual
        if (req.query.weekStart && !parseDateParam(req.query.weekStart)) {
            return res.status(400).json({ error: 'weekStart debe tener formato YYYY-MM-DD' });
        }
        const { start: startOfWeek, end: endOfWeek } = weekBounds(req.query.weekStart || new Date());

        const fichajes = await prisma.fichaje.findMany({
            where: {
                userId,
                timestamp: {
                    gte: startOfWeek,
                    lt: endOfWeek
                }
            },
            orderBy: { timestamp: 'asc' }
        });

        // Obtener horario del departamento
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { department: true }
        });

        if (!user || !user.department) {
            return res.status(404).json({ error: 'Usuario o departamento no encontrado' });
        }

        // Get shifts (DepartmentShift) - unified model
        const shifts = await prisma.departmentShift.findMany({
            where: { department: user.department }
        });

        const overrideMap = await loadOverrideMap(user.department, userId,
            localDateKey(startOfWeek), localDateKey(endOfWeek));
        const assignments = (await loadAssignmentMaps([userId], localDateKey(startOfWeek), localDateKey(endOfWeek))).get(userId);
        const grouped = groupFichajesByDay(fichajes, shifts, overrideMap, assignments);

        res.json(grouped);
    } catch (error) {
        console.error('Error getting week fichajes:', error);
        res.status(500).json({ error: 'Error al obtener fichajes de la semana' });
    }
};

/**
 * GET /api/fichajes/month/:userId
 * Fichajes del mes completo
 */
exports.getMonth = async (req, res) => {
    try {
        const { userId } = req.params;
        const requestUserId = req.user.userId;
        const userRole = req.user.role;

        // Admins: todos. Managers: solo su departamento. Resto: solo el propio.
        if (userId !== requestUserId && userRole !== 'ADMIN') {
            if (userRole !== 'MANAGER') {
                return res.status(403).json({ error: 'No autorizado' });
            }
            const target = await prisma.user.findUnique({ where: { id: userId }, select: { department: true } });
            if (!target || target.department !== req.user.department) {
                return res.status(403).json({ error: 'No autorizado' });
            }
        }

        // Mes pedido (?year=YYYY&month=1-12) o, por defecto, el actual
        const now = new Date();
        const qYear = parseInt(req.query.year, 10);
        const qMonth = parseInt(req.query.month, 10);
        const year = Number.isInteger(qYear) && qYear >= 2000 && qYear <= 2100 ? qYear : now.getFullYear();
        const monthIdx = Number.isInteger(qMonth) && qMonth >= 1 && qMonth <= 12 ? qMonth - 1 : now.getMonth();
        const startOfMonth = new Date(year, monthIdx, 1);
        const endOfMonth = new Date(year, monthIdx + 1, 0, 23, 59, 59, 999);

        const fichajes = await prisma.fichaje.findMany({
            where: {
                userId,
                timestamp: {
                    gte: startOfMonth,
                    lte: endOfMonth
                }
            },
            orderBy: { timestamp: 'asc' }
        });

        // Obtener horario del departamento
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { department: true }
        });

        if (!user || !user.department) {
            return res.status(404).json({ error: 'Usuario o departamento no encontrado' });
        }

        // Get shifts (DepartmentShift) - unified model
        const shifts = await prisma.departmentShift.findMany({
            where: { department: user.department }
        });

        const overrideMap = await loadOverrideMap(user.department, userId,
            localDateKey(startOfMonth), localDateKey(endOfMonth));
        const assignments = (await loadAssignmentMaps([userId], localDateKey(startOfMonth), localDateKey(endOfMonth))).get(userId);
        const grouped = groupFichajesByDay(fichajes, shifts, overrideMap, assignments);

        res.json(grouped);
    } catch (error) {
        console.error('Error getting month fichajes:', error);
        res.status(500).json({ error: 'Error al obtener fichajes del mes' });
    }
};

/**
 * Celda CSV segura: neutraliza fórmulas (inyección CSV en Excel) y quita separadores/saltos de línea.
 */
function csvCell(value) {
    let v = String(value ?? '').replace(/[;\r\n]+/g, ' ').trim();
    if (/^[=+\-@\t]/.test(v)) v = `'${v}`;
    return v;
}

/**
 * Construye las lineas CSV del reporte mensual de un usuario (compartido por reporte individual y de departamento)
 */
// Hora local de los informes. El contenedor corre en UTC: sin esto las horas del CSV/PDF salian
// 1-2 h desplazadas respecto a la hora real en Espana. Configurable por instancia (p. ej. Atlantic/Canary).
const REPORT_TIMEZONE = process.env.REPORT_TIMEZONE || 'Europe/Madrid';
const reportClock = (ts) => new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: REPORT_TIMEZONE });

const WORK_MODE_LABEL = { OFFICE: 'Oficina', REMOTE: 'Teletrabajo', MIXED: 'Mixta' };

const REPORT_DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const REPORT_ABSENCE_TYPES = {
    'VACATION': 'Vacaciones',
    'PERSONAL': 'Permiso personal',
    'SICK_LEAVE': 'Horas médicas',
    'MEDICAL_LEAVE': 'Baja médica',
    'OVERTIME': 'Compensación horas',
    'OTHER': 'Otro permiso'
};

/**
 * Datos del informe de asistencia de un usuario entre dos fechas (inclusive), un dia por fila.
 * Fuente unica para el CSV y para el PDF (format=json), asi ambos muestran lo mismo.
 * @param {Date} start - inicio del primer dia (00:00)
 * @param {Date} end - fin del ultimo dia (23:59:59.999)
 */
async function buildUserReport(user, start, end) {
    const targetUserId = user.id;
    const shifts = await prisma.departmentShift.findMany({ where: { department: user.department } });

    const fichajes = await prisma.fichaje.findMany({
        where: { userId: targetUserId, timestamp: { gte: start, lte: end } },
        orderBy: { timestamp: 'asc' }
    });
    // Solo las ausencias aprobadas: una solicitud pendiente o rechazada no justifica ni sustituye un día
    const vacations = await prisma.vacationRequest.findMany({
        where: {
            userId: targetUserId,
            status: 'APPROVED',
            startDate: { lte: end },
            endDate: { gte: start }
        }
    });

    // Festivos del calendario laboral: no son ausencias sin justificar
    const holidayRows = await prisma.holiday.findMany({ where: { date: { gte: new Date(start.getTime() - 86400000), lte: new Date(end.getTime() + 86400000) } } });
    const holidays = new Map(holidayRows.map(h => [new Date(h.date).toISOString().slice(0, 10), h.name]));

    const overrideMap = await loadOverrideMap(user.department, targetUserId,
        localDateKey(start), localDateKey(end));
    const assignments = (await loadAssignmentMaps([targetUserId], localDateKey(start), localDateKey(end))).get(targetUserId);
    const grouped = groupFichajesByDay(fichajes, shifts, overrideMap, assignments);
    const shortRests = findShortRests(fichajes);
    const fichajeMap = {};
    grouped.forEach(day => { fichajeMap[day.date] = day; });

    const days = [];
    const summary = { daysWorked: 0, daysVacation: 0, daysAbsent: 0, daysLate: 0, daysIncident: 0, daysRemote: 0, daysOverLimit: 0, daysShortRest: 0, daysNoBreak: 0, overtimeHours: 0, totalHours: 0 };
    const now = new Date();
    const todayKey = localDateKey(now);

    for (let date = new Date(start); date <= end; date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)) {
        const dateKey = localDateKey(date);
        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
        const isFuture = date > now;
        const isToday = dateKey === todayKey;

        // Check vacation/absence
        const vacation = vacations.find(v => {
            const vStart = new Date(v.startDate);
            const vEnd = new Date(v.endDate);
            vStart.setHours(0, 0, 0, 0);
            vEnd.setHours(23, 59, 59, 999);
            return date >= vStart && date <= vEnd;
        });

        const stats = fichajeMap[dateKey];
        const day = { date: dateKey, dayName: REPORT_DAY_NAMES[date.getDay()], firstEntry: null, lastExit: null, hours: null, status: '', kind: 'none', observations: '', workMode: null };

        if (isWeekend && !stats) {
            day.status = 'Fin de semana';
            day.kind = 'weekend';
        } else if (isFuture) {
            day.status = '-';
            day.kind = 'future';
        } else if (vacation && !stats) {
            day.status = REPORT_ABSENCE_TYPES[vacation.type] || vacation.type;
            day.kind = 'absence';
            day.observations = 'Aprobado';
            if (vacation.type === 'VACATION') summary.daysVacation++;
        } else if (stats) {
            const sortedFichajes = stats.fichajes.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            const entradas = sortedFichajes.filter(f => f.tipo === 'ENTRADA');
            const salidas = sortedFichajes.filter(f => f.tipo === 'SALIDA');

            if (sortedFichajes.some(f => f.source === 'APP_OFFLINE')) {
                day.observations = [day.observations, 'Fichaje sin conexión'].filter(Boolean).join(', ');
            }
            if (entradas.length > 0) {
                day.firstEntry = reportClock(entradas[0].timestamp);
                // Modalidad del día: la de las entradas (mixta si hubo de ambas)
                const modes = new Set(entradas.map(f => f.workMode).filter(Boolean));
                day.workMode = modes.size > 1 ? 'MIXED' : (modes.values().next().value || null);
                if (day.workMode === 'REMOTE' || day.workMode === 'MIXED') summary.daysRemote++;
            }
            if (salidas.length > 0) {
                day.lastExit = reportClock(salidas[salidas.length - 1].timestamp);
            }

            day.hours = Number(stats.horasTrabajadas.toFixed(2));
            // Avisos de jornada (ET art. 34.3): informativos, no cambian el estado del día
            const legalNotes = [];
            if (stats.horasTrabajadas > DAILY_LIMIT_HOURS) { legalNotes.push(`Más de ${DAILY_LIMIT_HOURS} h de trabajo`); summary.daysOverLimit++; }
            if (shortRests.has(dateKey)) { legalNotes.push(`Descanso de ${String(shortRests.get(dateKey)).replace('.', ',')} h desde la salida anterior (mínimo 12 h)`); summary.daysShortRest++; }
            // Pausa de 15 min si la jornada continua supera 6 h (ET art. 34.4): no se registra la pausa, se deduce de los fichajes
            if (longestStretchHours(stats.fichajes) > BREAK_AFTER_HOURS) { legalNotes.push(`Más de ${BREAK_AFTER_HOURS} h seguidas sin pausa de 15 min`); summary.daysNoBreak++; }
            // Horas extra estimadas frente al horario del turno (ET art. 35.5); no se calculan en turnos de noche ni flexibles
            const planned = stats.carriesNightShift ? null : scheduledHours(stats.daySchedule);
            if (planned !== null && stats.horasTrabajadas - planned > 0.25) {
                const extra = Math.round((stats.horasTrabajadas - planned) * 100) / 100;
                legalNotes.push(`Horas extra estimadas: ${String(extra).replace('.', ',')} h`);
                summary.overtimeHours = Math.round((summary.overtimeHours + extra) * 100) / 100;
            }
            if (legalNotes.length) day.observations = [day.observations, ...legalNotes].filter(Boolean).join(', ');
            summary.totalHours += stats.horasTrabajadas;
            summary.daysWorked++;

            if (vacation) day.observations = [day.observations, `${REPORT_ABSENCE_TYPES[vacation.type] || vacation.type} aprobado`].filter(Boolean).join(', ');

            if (isToday && !stats.isComplete && !stats.isLate && !stats.isEarlyDeparture) {
                // Jornada de hoy todavía abierta: no es una incidencia
                day.status = 'En curso';
                day.kind = 'ok';
            } else if (stats.isComplete && !stats.isLate && !stats.isEarlyDeparture) {
                day.status = 'Correcto';
                day.kind = 'ok';
            } else {
                const issues = [];
                if (stats.isLate) { issues.push('Llegada tarde'); summary.daysLate++; }
                if (stats.isEarlyDeparture) issues.push('Salida anticipada');
                if (!stats.isComplete) issues.push('Incompleto');
                day.status = 'Incidencia';
                day.kind = 'incident';
                day.observations = [day.observations, issues.join(', ')].filter(Boolean).join(', ');
                summary.daysIncident++;
            }
        } else if (holidays.has(dateKey)) {
            day.status = 'Festivo';
            day.kind = 'weekend';
            day.observations = holidays.get(dateKey);
        } else if (isToday) {
            // Hoy aún puede fichar: no se da por ausente hasta que termine el día
            day.status = '-';
            day.kind = 'future';
        } else if (!isWeekend) {
            day.status = 'No fichado';
            day.kind = 'missing';
            day.observations = 'Ausencia sin justificar';
            summary.daysAbsent++;
        }
        days.push(day);
    }
    summary.totalHours = Number(summary.totalHours.toFixed(2));

    return {
        user: { id: user.id, name: user.name, email: user.email, department: user.department, position: user.position || null },
        days,
        summary
    };
}

/** Lineas CSV (separador ";", celdas de texto neutralizadas con csvCell) de un informe. */
function reportToCsvLines(report, periodLabel) {
    const { user, days, summary } = report;
    const lines = [];
    lines.push(`Reporte de Asistencia - ${csvCell(periodLabel)}`);
    lines.push(`Empleado;${csvCell(user.name)}`);
    lines.push(`Departamento;${csvCell(user.department)}`);
    lines.push(`Puesto;${csvCell(user.position || '-')}`);
    lines.push('');
    lines.push('Fecha;Día;Primera Entrada;Última Salida;Horas Trabajadas;Estado;Observaciones;Modalidad');
    for (const d of days) {
        lines.push(`${d.date};${d.dayName};${d.firstEntry || '-'};${d.lastExit || '-'};${d.hours == null ? '-' : d.hours.toFixed(2)};${csvCell(d.status)};${csvCell(d.observations)};${WORK_MODE_LABEL[d.workMode] || ''}`);
    }
    lines.push('');
    lines.push('RESUMEN');
    lines.push(`Días trabajados;${summary.daysWorked}`);
    lines.push(`Días vacaciones;${summary.daysVacation}`);
    lines.push(`Días ausente;${summary.daysAbsent}`);
    lines.push(`Llegadas tarde;${summary.daysLate}`);
    lines.push(`Días en teletrabajo;${summary.daysRemote}`);
    lines.push(`Días con más de 9 h;${summary.daysOverLimit}`);
    lines.push(`Días con descanso inferior a 12 h;${summary.daysShortRest}`);
    lines.push(`Días con más de 6 h seguidas sin pausa;${summary.daysNoBreak}`);
    lines.push(`Horas extra estimadas;${summary.overtimeHours.toFixed(2)}`);
    lines.push(`Total horas;${summary.totalHours.toFixed(2)}`);
    return lines;
}

const REPORT_MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const REPORT_MAX_DAYS = 366;

/**
 * Periodo del informe: from/to (YYYY-MM-DD, inclusive, max. 366 dias) o month/year (compatibilidad).
 * @returns {{ start: Date, end: Date, label: string, fileKey: string } | { error: string }}
 */
function parseReportPeriod(query) {
    const { from, to, month, year } = query;
    if (from || to) {
        const re = /^\d{4}-\d{2}-\d{2}$/;
        if (!re.test(String(from || '')) || !re.test(String(to || ''))) return { error: 'from/to deben ser fechas YYYY-MM-DD' };
        const [fy, fm, fd] = String(from).split('-').map(Number);
        const [ty, tm, td] = String(to).split('-').map(Number);
        const start = new Date(fy, fm - 1, fd, 0, 0, 0, 0);
        const end = new Date(ty, tm - 1, td, 23, 59, 59, 999);
        // new Date normaliza fechas imposibles (2026-02-31): comprobar que no ha cambiado
        if (start.getMonth() !== fm - 1 || start.getDate() !== fd || end.getMonth() !== tm - 1 || end.getDate() !== td) {
            return { error: 'Fecha no valida' };
        }
        if (fy < 2000 || ty > 2100 || start > end) return { error: 'Rango de fechas no valido' };
        const days = Math.round((new Date(ty, tm - 1, td) - new Date(fy, fm - 1, fd)) / 86400000) + 1;
        if (days > REPORT_MAX_DAYS) return { error: `El rango maximo es de ${REPORT_MAX_DAYS} dias` };
        const fmt = (y, m, d) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        return { start, end, label: `${fmt(fy, fm, fd)} - ${fmt(ty, tm, td)}`, fileKey: `${from}_${to}` };
    }
    const reportMonth = month ? parseInt(month) : new Date().getMonth() + 1;
    const reportYear = year ? parseInt(year) : new Date().getFullYear();
    if (!(reportMonth >= 1 && reportMonth <= 12) || !(reportYear >= 2000 && reportYear <= 2100)) {
        return { error: 'month/year invalidos' };
    }
    return {
        start: new Date(reportYear, reportMonth - 1, 1),
        end: new Date(reportYear, reportMonth, 0, 23, 59, 59, 999),
        label: `${REPORT_MONTH_NAMES[reportMonth - 1]} ${reportYear}`,
        fileKey: `${reportYear}-${String(reportMonth).padStart(2, '0')}`
    };
}

/**
 * GET /api/fichajes/report
 * Informe de asistencia por empleado o por departamento.
 * Query params:
 *  - from, to (YYYY-MM-DD, inclusive, max. 366 dias) o month (1-12) + year (compatibilidad)
 *  - userId (opcional) o department (opcional, todo el departamento)
 *  - format: csv (por defecto) | json (datos para el PDF que genera la web)
 * Permisos:
 *  - ADMIN: cualquier usuario o departamento.
 *  - MANAGER: solo usuarios/departamento propios (403 si se pide otro departamento/usuario ajeno).
 *  - EMPLOYEE: siempre el propio (userId/department se ignoran).
 */
exports.getAttendanceReport = async (req, res) => {
    try {
        const requestUserId = req.user.userId;
        const userRole = req.user.role;
        const { userId, department } = req.query;
        const format = req.query.format === 'json' ? 'json' : 'csv';

        const period = parseReportPeriod(req.query);
        if (period.error) return res.status(400).json({ error: period.error });

        const select = { id: true, name: true, email: true, department: true, position: true };
        let targets = [];
        let fileLabel;
        let scope;

        if (department && (userRole === 'ADMIN' || userRole === 'MANAGER')) {
            if (userRole === 'MANAGER' && department !== req.user.department) {
                return res.status(403).json({ error: 'No autorizado para este departamento', code: 'DEPARTMENT_FORBIDDEN' });
            }
            targets = await prisma.user.findMany({ where: { department: String(department) }, select, orderBy: { name: 'asc' } });
            if (targets.length === 0) return res.status(404).json({ error: 'Departamento sin usuarios' });
            fileLabel = 'dept-' + String(department);
            scope = { type: 'department', department: String(department) };
        } else {
            let targetUserId = requestUserId;
            if (userId && userId !== requestUserId) {
                if (userRole === 'ADMIN') {
                    targetUserId = String(userId);
                } else if (userRole === 'MANAGER') {
                    const t = await prisma.user.findUnique({ where: { id: String(userId) }, select: { department: true } });
                    if (!t || t.department !== req.user.department) {
                        return res.status(403).json({ error: 'No autorizado', code: 'DEPARTMENT_FORBIDDEN' });
                    }
                    targetUserId = String(userId);
                } // EMPLOYEE: se ignora userId (comportamiento previo)
            }
            const user = await prisma.user.findUnique({ where: { id: targetUserId }, select });
            if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
            targets = [user];
            fileLabel = user.name;
            scope = { type: 'user', userId: user.id };
        }

        const reports = [];
        for (const target of targets) reports.push(await buildUserReport(target, period.start, period.end));
        // Responsabilidad proactiva: quién descarga registros de jornada de otras personas
        if (scope.type === 'department' || scope.userId !== requestUserId) {
            await logAudit(requestUserId, AUDIT_ACTIONS.REPORT_GENERATED, 'REPORT', scope.type === 'department' ? scope.department : scope.userId,
                { from: localDateKey(period.start), to: localDateKey(period.end), format, people: targets.length }, req);
        }
        const safeLabel = String(fileLabel).replace(/[^A-Za-z0-9_-]+/g, '_');
        const fileBase = `reporte-asistencia-${safeLabel}-${period.fileKey}`;

        res.setHeader('Cache-Control', 'private, no-store');
        if (format === 'json') {
            return res.json({
                period: { from: localDateKey(period.start), to: localDateKey(period.end), label: period.label },
                scope,
                generatedAt: new Date().toISOString(),
                fileBase,
                reports
            });
        }

        const lines = [];
        reports.forEach((report, i) => {
            if (i > 0) { lines.push(''); lines.push(''); }
            lines.push(...reportToCsvLines(report, period.label));
        });
        const BOM = '\uFEFF'; // Excel UTF-8
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.csv"`);
        res.send(BOM + lines.join('\r\n'));
    } catch (error) {
        console.error('Error generating attendance report:', error);
        res.status(500).json({ error: 'Error al generar reporte de asistencia' });
    }
};


/**
 * GET /api/fichajes/department/:dept/month?year=YYYY&month=1-12
 * Monthly fichajes for a whole department (managers: own department, admins: any).
 * Same response shape as the weekly endpoint so the UI can reuse its table.
 */
exports.getDepartmentMonth = async (req, res) => {
    try {
        const { dept } = req.params;
        const role = req.user.role;
        if (role !== 'ADMIN' && role !== 'MANAGER') {
            return res.status(403).json({ error: 'No autorizado' });
        }
        if (role === 'MANAGER' && dept !== req.user.department) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        const now = new Date();
        const qYear = parseInt(req.query.year, 10);
        const qMonth = parseInt(req.query.month, 10);
        const year = Number.isInteger(qYear) && qYear >= 2000 && qYear <= 2100 ? qYear : now.getFullYear();
        const month = Number.isInteger(qMonth) && qMonth >= 1 && qMonth <= 12 ? qMonth : now.getMonth() + 1;

        const startOfMonth = new Date(year, month - 1, 1, 0, 0, 0, 0);
        const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);

        const users = await prisma.user.findMany({
            where: { department: dept, role: { not: 'ADMIN' } },
            select: { id: true, name: true, email: true, position: true, active: true }
        });

        const shifts = await prisma.departmentShift.findMany({ where: { department: dept } });

        const fichajes = await prisma.fichaje.findMany({
            where: { department: dept, timestamp: { gte: startOfMonth, lte: endOfMonth } },
            include: {
                user: { select: { id: true, name: true, email: true } },
                lateNotifications: { select: { id: true, leido: true, justificado: true } }
            },
            orderBy: { timestamp: 'asc' }
        });

        const deptOverrides = await prisma.scheduleOverride.findMany({
            where: { department: dept, date: { gte: localDateKey(startOfMonth), lte: localDateKey(endOfMonth) } }
        });

        const assignmentMaps = await loadAssignmentMaps(users.map(u => u.id), localDateKey(startOfMonth), localDateKey(endOfMonth));

        const userFichajes = users.map(user => {
            const overrideMap = new Map();
            deptOverrides.filter(o => o.userKey === '').forEach(o => overrideMap.set(o.date, o));
            deptOverrides.filter(o => o.userKey === user.id).forEach(o => overrideMap.set(o.date, o));
            return {
                user,
                fichajes: groupFichajesByDay(
                    fichajes.filter(f => f.userId === user.id),
                    shifts,
                    overrideMap,
                    assignmentMaps.get(user.id),
                )
            };
        });

        res.json({
            department: dept,
            year,
            month,
            schedule: shifts && shifts.length > 0 ? shifts[0] : null,
            shifts,
            users: userFichajes
        });
    } catch (error) {
        console.error('Error getting department month fichajes:', error);
        res.status(500).json({ error: 'Error al obtener fichajes del departamento' });
    }
};

/**
 * GET /api/fichajes/department/:dept/week
 * Fichajes semanales por departamento (solo managers/admins)
 */
exports.getDepartmentWeek = async (req, res) => {
    try {
        const { dept } = req.params;
        const userRole = req.user.role;
        const userDepartment = req.user.department;

        // Managers solo pueden ver su departamento, admins pueden ver todos
        if (userRole === 'MANAGER' && dept !== userDepartment) {
            return res.status(403).json({ error: 'No autorizado' });
        }

        if (userRole !== 'ADMIN' && userRole !== 'MANAGER') {
            return res.status(403).json({ error: 'No autorizado' });
        }

        // Semana pedida (?weekStart=YYYY-MM-DD, cualquier día de ella) o la actual
        if (req.query.weekStart && !parseDateParam(req.query.weekStart)) {
            return res.status(400).json({ error: 'weekStart debe tener formato YYYY-MM-DD' });
        }
        const { start: startOfWeek, end: endOfWeek } = weekBounds(req.query.weekStart || new Date());

        // Obtener todos los usuarios del departamento (excluyendo admins)
        const users = await prisma.user.findMany({
            where: {
                department: dept,
                role: { not: 'ADMIN' }
            },
            select: {
                id: true,
                name: true,
                email: true,
                position: true,
                active: true
            }
        });

        // Obtener turnos del departamento (DepartmentShift)
        const shifts = await prisma.departmentShift.findMany({
            where: { department: dept }
        });

        // Obtener fichajes de todos los usuarios del departamento
        const fichajes = await prisma.fichaje.findMany({
            where: {
                department: dept,
                timestamp: {
                    gte: startOfWeek,
                    lt: endOfWeek
                }
            },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true
                    }
                },
                lateNotifications: {
                    select: {
                        id: true,
                        leido: true,
                        justificado: true
                    }
                }
            },
            orderBy: { timestamp: 'asc' }
        });

        // Agrupar por usuario
        const deptOverrides = await prisma.scheduleOverride.findMany({
            where: { department: dept, date: { gte: localDateKey(startOfWeek), lte: localDateKey(endOfWeek) } }
        });
        const assignmentMaps = await loadAssignmentMaps(users.map(u => u.id), localDateKey(startOfWeek), localDateKey(endOfWeek));
        const userFichajes = users.map(user => {
            const userFichajesData = fichajes.filter(f => f.userId === user.id);
            const overrideMap = new Map();
            deptOverrides.filter(o => o.userKey === '').forEach(o => overrideMap.set(o.date, o));
            deptOverrides.filter(o => o.userKey === user.id).forEach(o => overrideMap.set(o.date, o));
            const grouped = groupFichajesByDay(userFichajesData, shifts, overrideMap, assignmentMaps.get(user.id));

            return {
                user,
                fichajes: grouped
            };
        });

        res.json({
            department: dept,
            weekStart: localDateKey(startOfWeek),
            schedule: shifts && shifts.length > 0 ? shifts[0] : null,
            shifts,
            users: userFichajes
        });
    } catch (error) {
        console.error('Error getting department week fichajes:', error);
        res.status(500).json({ error: 'Error al obtener fichajes del departamento' });
    }
};
