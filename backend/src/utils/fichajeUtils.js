const { getScheduleForDay, detectTurno, timeToMinutes, DAY_NAMES_ES, DAY_FIELD_MAP } = require('../services/smartScheduleService');
const { resolveShiftForDay } = require('../services/shiftAssignmentService');
const { applyOverrideToDaySchedule } = require('../services/scheduleOverrideService');


/**
 * Calcula las horas trabajadas en un día basándose en los fichajes
 * Soporta horarios partidos (4 fichajes) y jornada continua (2 fichajes)
 */
function calculateWorkedHours(fichajes) {
    if (fichajes.length === 0) return 0;

    const sorted = [...fichajes].sort((a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Cada ENTRADA se cierra con la siguiente SALIDA; una SALIDA sin entrada (turno de noche que
    // empezo el dia anterior) o una ENTRADA todavia abierta no suman aqui.
    let totalMinutes = 0;
    let open = null;
    for (const f of sorted) {
        if (f.tipo === 'ENTRADA') {
            open = f;
        } else if (f.tipo === 'SALIDA' && open) {
            totalMinutes += (new Date(f.timestamp).getTime() - new Date(open.timestamp).getTime()) / (1000 * 60);
            open = null;
        }
    }

    // Convertir a horas con 2 decimales
    return Math.round((totalMinutes / 60) * 100) / 100;
}

/**
 * Empareja ENTRADA -> SALIDA sobre TODOS los fichajes (no solo los de un dia) para poder repartir
 * los turnos de noche: una entrada a las 22:00 y la salida a las 06:00 del dia siguiente son
 * 2 h de un dia y 6 h del otro. Un cruce de medianoche mayor que el margen de "jornada en curso"
 * (OPEN_ENTRY_MAX_HOURS) se considera una salida olvidada y no se empareja.
 *
 * @returns {{ minutesByDay: Map<string, number>, crossIn: Set<string>, crossOut: Set<string> }}
 *   crossIn: dias que empiezan con la SALIDA de una entrada del dia anterior.
 *   crossOut: dias que terminan con una ENTRADA cerrada al dia siguiente.
 */
function pairSessionsAcrossDays(fichajes) {
    const sorted = [...fichajes].sort((a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    const minutesByDay = new Map();
    const crossIn = new Set();
    const crossOut = new Set();
    const maxCrossMs = openEntryMaxHours() * 3600 * 1000;
    const add = (key, minutes) => minutesByDay.set(key, (minutesByDay.get(key) || 0) + minutes);

    let open = null;
    for (const f of sorted) {
        if (f.tipo === 'ENTRADA') {
            open = f;
            continue;
        }
        if (f.tipo !== 'SALIDA' || !open) continue;

        const start = new Date(open.timestamp);
        const end = new Date(f.timestamp);
        const startKey = localDateKey(start);
        const endKey = localDateKey(end);
        if (startKey === endKey) {
            add(startKey, (end - start) / 60000);
        } else if (end - start <= maxCrossMs) {
            // Reparte la sesion por dias naturales: cada trozo va al dia en que se trabajo
            let cursor = start;
            while (cursor < end) {
                const nextMidnight = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
                const segmentEnd = end < nextMidnight ? end : nextMidnight;
                add(localDateKey(cursor), (segmentEnd - cursor) / 60000);
                cursor = segmentEnd;
            }
            crossOut.add(startKey);
            crossIn.add(endKey);
        }
        open = null;
    }
    return { minutesByDay, crossIn, crossOut };
}

/**
 * Determina si un fichaje de entrada es una llegada tarde.
 * Ahora usa getScheduleForDay para obtener el horario del día específico
 * y detectTurno para calcular inteligentemente el turno.
 * 
 * @param {Object} fichaje - El fichaje a evaluar
 * @param {Object} schedule - El DepartmentSchedule completo (con campos por día)
 * @param {Object} [dayScheduleOverride] - Horario del día ya resuelto (optimización)
 */
function isLateArrival(fichaje, schedule, dayScheduleOverride) {
    if (fichaje.tipo !== 'ENTRADA') return false;

    const fichajeDate = new Date(fichaje.timestamp);

    // Resolve the day's schedule
    const daySchedule = dayScheduleOverride || getScheduleForDay(schedule, fichajeDate);
    if (!daySchedule) return false; // Day off, no late arrivals

    // Si el horario es flexible, no hay llegadas tarde
    if (daySchedule.flexibleSchedule) return false;

    const fichajeHour = fichajeDate.getHours();
    const fichajeMinute = fichajeDate.getMinutes();
    const fichajeTotalMinutes = fichajeHour * 60 + fichajeMinute;

    // Use smart turno detection instead of hardcoded "if >= 12"
    const turnoInfo = detectTurno(fichajeDate, daySchedule);
    if (!turnoInfo || turnoInfo.turno === 'FLEXIBLE') return false;

    const expectedEntryMinutes = timeToMinutes(turnoInfo.expectedEntry);
    if (expectedEntryMinutes === null) return false;

    const maxAllowedMinutes = expectedEntryMinutes + daySchedule.toleranciaMinutos;

    return fichajeTotalMinutes > maxAllowedMinutes;
}

/**
 * Determina si un fichaje de salida es una salida temprana.
 * Ahora usa getScheduleForDay + detectTurno para lógica inteligente.
 */
function isEarlyDeparture(fichaje, schedule, dayScheduleOverride) {
    if (fichaje.tipo !== 'SALIDA') return false;

    const fichajeDate = new Date(fichaje.timestamp);

    // Resolve the day's schedule
    const daySchedule = dayScheduleOverride || getScheduleForDay(schedule, fichajeDate);
    if (!daySchedule) return false;

    // Si el horario es flexible, no hay salidas tempranas
    if (daySchedule.flexibleSchedule) return false;

    const fichajeHour = fichajeDate.getHours();
    const fichajeMinute = fichajeDate.getMinutes();
    const fichajeTotalMinutes = fichajeHour * 60 + fichajeMinute;

    // Use smart turno detection
    const turnoInfo = detectTurno(fichajeDate, daySchedule);
    if (!turnoInfo || turnoInfo.turno === 'FLEXIBLE') return false;

    const expectedExitMinutes = timeToMinutes(turnoInfo.expectedExit);
    if (expectedExitMinutes === null) return false;

    const minAllowedMinutes = expectedExitMinutes - daySchedule.toleranciaMinutos;

    return fichajeTotalMinutes < minAllowedMinutes;
}

/**
 * Agrupa fichajes por día.
 * Now resolves per-day schedules so each day is evaluated against its own schedule.
 */
/**
 * Fecha YYYY-MM-DD en la hora local del proceso (TZ, por defecto Europe/Madrid en docker-compose).
 * Antes se usaba toISOString() (UTC): un fichaje entre las 00:00 y las 02:00 en España caía en el día anterior.
 */
function localDateKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * @param {Array} fichajes
 * @param {Array|Object} schedule - turnos del departamento (DepartmentShift[])
 * @param {Map} [overrideMap] - fecha -> ScheduleOverride
 * @param {Map} [assignmentMap] - fecha -> shiftId asignado por el responsable a este empleado
 */
function groupFichajesByDay(fichajes, schedule, overrideMap, assignmentMap) {
    const groups = new Map();
    const todayKey = localDateKey(new Date());
    const { minutesByDay, crossIn, crossOut } = pairSessionsAcrossDays(fichajes);

    fichajes.forEach(fichaje => {
        const date = localDateKey(fichaje.timestamp);
        if (!groups.has(date)) {
            groups.set(date, []);
        }
        groups.get(date).push(fichaje);
    });

    return Array.from(groups.entries()).map(([date, dayFichajes]) => {
        const sorted = dayFichajes.sort((a, b) =>
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );

        const horasTrabajadas = Math.round(((minutesByDay.get(date) || 0) / 60) * 100) / 100;

        // Fichajes propios del dia: sin la SALIDA que cierra el turno de ayer ni la ENTRADA que
        // se cierra manana (se validan contra el horario del dia en que empezo el turno)
        const startsWithCarry = crossIn.has(date) && sorted[0]?.tipo === 'SALIDA';
        const endsWithCarry = crossOut.has(date) && sorted[sorted.length - 1]?.tipo === 'ENTRADA';
        const core = sorted.slice(startsWithCarry ? 1 : 0, sorted.length - (endsWithCarry ? 1 : 0));

        // Resolve the schedule for this specific day
        let daySchedule = null;
        if (Array.isArray(schedule)) {
            // schedule is a shifts array
            const firstFichaje = sorted.find(f => f.tipo === 'ENTRADA');
            const refDate = firstFichaje ? new Date(firstFichaje.timestamp) : new Date(date + 'T12:00:00');
            const resolvedShift = resolveShiftForDay(schedule, refDate, assignmentMap && assignmentMap.get(date));
            if (resolvedShift) {
                // Check if there are overrides in resolvedShift.scheduleOverrides for this date
                let dayOverride = null;
                if (resolvedShift.scheduleOverrides && typeof resolvedShift.scheduleOverrides === 'object') {
                    // La excepción de una fecha concreta manda sobre la del día de la semana
                    dayOverride = resolvedShift.scheduleOverrides[date] || resolvedShift.scheduleOverrides[DAY_FIELD_MAP[refDate.getDay()]];
                }
                
                if (dayOverride && typeof dayOverride === 'object') {
                    if (dayOverride.dayOff === true) {
                        daySchedule = null;
                    } else {
                        daySchedule = {
                            horaEntrada: dayOverride.horaEntrada || resolvedShift.horaEntrada,
                            horaSalida: dayOverride.horaSalida || resolvedShift.horaSalida,
                            horaEntradaTarde: dayOverride.horaEntradaTarde !== undefined ? dayOverride.horaEntradaTarde : (resolvedShift.horaEntradaTarde || null),
                            horaSalidaMañana: dayOverride.horaSalidaMañana !== undefined ? dayOverride.horaSalidaMañana : (resolvedShift.horaSalidaMañana || null),
                            toleranciaMinutos: dayOverride.toleranciaMinutos !== undefined ? dayOverride.toleranciaMinutos : resolvedShift.toleranciaMinutos,
                            flexibleSchedule: dayOverride.flexibleSchedule !== undefined ? dayOverride.flexibleSchedule : resolvedShift.flexibleSchedule,
                            isOverride: true,
                            dayName: DAY_NAMES_ES[refDate.getDay()]
                        };
                    }
                } else {
                    daySchedule = {
                        horaEntrada: resolvedShift.horaEntrada,
                        horaSalida: resolvedShift.horaSalida,
                        horaEntradaTarde: resolvedShift.horaEntradaTarde || null,
                        horaSalidaMañana: resolvedShift.horaSalidaMañana || null,
                        toleranciaMinutos: resolvedShift.toleranciaMinutos,
                        flexibleSchedule: resolvedShift.flexibleSchedule,
                        isOverride: false,
                        dayName: DAY_NAMES_ES[refDate.getDay()]
                    };
                }
            }
        } else {
            const dateObj = new Date(date + 'T12:00:00'); // Use noon to avoid timezone issues
            daySchedule = getScheduleForDay(schedule, dateObj);
        }

        // Excepcion de horario puntual (usuario/departamento) para este dia: prevalece sobre el turno
        if (overrideMap && overrideMap.get && overrideMap.get(date)) {
            daySchedule = applyOverrideToDaySchedule(daySchedule, overrideMap.get(date), DAY_NAMES_ES[new Date(date + 'T12:00:00').getDay()]);
        }

        // Determinar si el día está completo
        // Horario partido: 4 fichajes, Jornada continua: 2 fichajes
        const hasSplitSchedule = daySchedule?.horaEntradaTarde && daySchedule?.horaSalidaMañana;
        const expectedFichajes = hasSplitSchedule ? 4 : 2;
        const hasCarry = startsWithCarry || endsWithCarry;
        const isComplete = core.length % 2 === 0 && (core.length >= expectedFichajes || hasCarry);


        // Usar la tolerancia máxima configurada en el horario
        let isLate = false;
        let hasEarlyDeparture = false;
        let detectedTurno = null;
        let cumpleHorario = false;


        let validationMessage = '';
        // Fichajes concretos que causan la incidencia (para marcar solo esos y no todo el día)
        const lateFichajeIds = [];
        const earlyFichajeIds = [];
        // Dia que solo contiene un trozo de un turno de noche: no hay nada que validar contra el horario
        const onlyCarry = hasCarry && core.length === 0;
        if (daySchedule && !onlyCarry) {
            const entradas = core.filter(f => f.tipo === 'ENTRADA');
            const salidas = core.filter(f => f.tipo === 'SALIDA');
            const tolerancia = Number(daySchedule.toleranciaMinutos) || 0;
            const FLEX_PAUSA = 5; // margen extra solo para la pausa de comida

            // If flexible schedule, no late/early checks needed
            if (daySchedule.flexibleSchedule) {
                cumpleHorario = true;
                isLate = false;
                hasEarlyDeparture = false;
            } else if (hasSplitSchedule && entradas.length >= 2 && salidas.length >= 2) {
                // Split schedule: 2 entries + 2 exits (e.g., 9-15 + 16-18)
                const entradaManana = new Date(entradas[0].timestamp);
                const salidaManana = new Date(salidas[0].timestamp);
                const entradaTarde = new Date(entradas[1].timestamp);
                const salidaTarde = new Date(salidas[1].timestamp);

                const entradaMananaMinutes = entradaManana.getHours() * 60 + entradaManana.getMinutes();
                const salidaMananaMinutes = salidaManana.getHours() * 60 + salidaManana.getMinutes();
                const entradaTardeMinutes = entradaTarde.getHours() * 60 + entradaTarde.getMinutes();
                const salidaTardeMinutes = salidaTarde.getHours() * 60 + salidaTarde.getMinutes();

                const expectedEntradaManana = timeToMinutes(daySchedule.horaEntrada);
                const expectedSalidaManana = timeToMinutes(daySchedule.horaSalidaMañana);
                const expectedEntradaTarde = timeToMinutes(daySchedule.horaEntradaTarde);
                const expectedSalidaTarde = timeToMinutes(daySchedule.horaSalida);

                // Late arrival: entry is AFTER expected + tolerance
                const entradaMananaLate = entradaMananaMinutes > (expectedEntradaManana + tolerancia);
                const entradaTardeLate = entradaTardeMinutes > (expectedEntradaTarde + tolerancia);

                // Early departure: exit is BEFORE expected - tolerance
                const salidaMananaEarly = salidaMananaMinutes < (expectedSalidaManana - tolerancia);
                const salidaTardeEarly = salidaTardeMinutes < (expectedSalidaTarde - tolerancia);

                // Lunch break check (between morning exit and afternoon entry)
                const pausaMin = 30;
                const pausaMax = 120;
                const pausaComida = (entradaTarde - salidaManana) / (1000 * 60);
                const pausaOK = pausaComida >= (pausaMin - FLEX_PAUSA) && pausaComida <= (pausaMax + FLEX_PAUSA);

                // Set flags independently
                isLate = entradaMananaLate || entradaTardeLate;
                hasEarlyDeparture = salidaMananaEarly || salidaTardeEarly;
                cumpleHorario = !isLate && !hasEarlyDeparture && pausaOK;

                if (entradaMananaLate) lateFichajeIds.push(entradas[0].id);
                if (entradaTardeLate) lateFichajeIds.push(entradas[1].id);
                if (salidaMananaEarly) earlyFichajeIds.push(salidas[0].id);
                if (salidaTardeEarly) earlyFichajeIds.push(salidas[1].id);

                if (entradaMananaLate) validationMessage = 'Entrada de mañana tarde';
                else if (salidaMananaEarly) validationMessage = 'Salida de mañana anticipada';
                else if (!pausaOK) validationMessage = 'Pausa de comida fuera de rango (30min-2h)';
                else if (entradaTardeLate) validationMessage = 'Entrada de tarde tarde';
                else if (salidaTardeEarly) validationMessage = 'Salida de tarde anticipada';
            } else if (!hasSplitSchedule && entradas.length >= 1 && salidas.length >= 1) {
                // Continuous schedule: 1 entry + 1 exit
                const entrada = new Date(entradas[0].timestamp);
                const salida = new Date(salidas[salidas.length - 1].timestamp);
                const entradaMinutes = entrada.getHours() * 60 + entrada.getMinutes();
                const salidaMinutes = salida.getHours() * 60 + salida.getMinutes();

                const expectedEntrada = timeToMinutes(daySchedule.horaEntrada);
                const expectedSalida = timeToMinutes(daySchedule.horaSalida);

                // Late: arrived AFTER expected + tolerance
                isLate = entradaMinutes > (expectedEntrada + tolerancia);
                // Early: left BEFORE expected - tolerance
                hasEarlyDeparture = salidaMinutes < (expectedSalida - tolerancia);
                cumpleHorario = !isLate && !hasEarlyDeparture;

                if (isLate) lateFichajeIds.push(entradas[0].id);
                if (hasEarlyDeparture) earlyFichajeIds.push(salidas[salidas.length - 1].id);

                if (isLate) validationMessage = 'Llegada tarde';
                else if (hasEarlyDeparture) validationMessage = 'Salida anticipada';
            } else if (entradas.length > 0 && salidas.length === 0) {
                // Entrada sin salida: hoy es una jornada en curso; en un día pasado, una salida olvidada
                isLate = false;
                hasEarlyDeparture = false;
                cumpleHorario = false;
                validationMessage = date === todayKey ? 'Jornada en curso' : 'Falta la salida';
            } else {
                // Fichajes que no cuadran con el horario (p. ej. horario partido con solo una pareja):
                // es un día incompleto, no una llegada tarde ni una salida anticipada
                isLate = false;
                hasEarlyDeparture = false;
                cumpleHorario = false;
                validationMessage = 'Faltan fichajes para completar el día';
            }

            if (entradas.length > 0) {
                detectedTurno = detectTurno(new Date(entradas[0].timestamp), daySchedule);
            }
        }

        return {
            date,
            fichajes: sorted,
            horasTrabajadas,
            isComplete,
            isLate,
            isEarlyDeparture: hasEarlyDeparture,
            cumpleHorario: onlyCarry ? true : cumpleHorario,
            turno: detectedTurno,
            validationMessage,
            lateFichajeIds,
            earlyFichajeIds,
            carriesNightShift: hasCarry,
            daySchedule: daySchedule ? {
                horaEntrada: daySchedule.horaEntrada,
                horaSalida: daySchedule.horaSalida,
                horaEntradaTarde: daySchedule.horaEntradaTarde,
                horaSalidaMañana: daySchedule.horaSalidaMañana,
                isOverride: daySchedule.isOverride,
                flexibleSchedule: daySchedule.flexibleSchedule
            } : null
        };
    }).sort((a, b) => b.date.localeCompare(a.date)); // Más reciente primero
}

/**
 * Valida que la secuencia de fichajes sea correcta
 * - El primer fichaje del día debe ser ENTRADA
 * - Debe haber número par de fichajes (cerrar el día con SALIDA)
 * - No puede haber dos fichajes del mismo tipo consecutivos
 */
function validateFichajeSequence(fichajes) {
    if (fichajes.length === 0) return { valid: true };

    const sorted = [...fichajes].sort((a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Validar que el primer fichaje sea ENTRADA
    if (sorted[0].tipo !== 'ENTRADA') {
        return {
            valid: false,
            error: 'El primer fichaje del día debe ser una ENTRADA'
        };
    }

    // Validar número par de fichajes (día cerrado con SALIDA)
    if (sorted.length % 2 !== 0) {
        return {
            valid: false,
            error: 'Debes cerrar el día con una SALIDA. Fichajes incompletos.'
        };
    }

    // Validar que no haya dos fichajes del mismo tipo consecutivos
    for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i].tipo === sorted[i + 1].tipo) {
            return {
                valid: false,
                error: `No puedes tener dos ${sorted[i].tipo === 'ENTRADA' ? 'entradas' : 'salidas'} seguidas`
            };
        }
    }

    return { valid: true };
}

/**
 * Obtiene el último fichaje de un usuario para un día específico
 */
function getLastFichajeOfDay(fichajes) {
    if (fichajes.length === 0) return null;

    return fichajes.reduce((latest, current) => {
        return new Date(current.timestamp) > new Date(latest.timestamp) ? current : latest;
    });
}

/**
 * Determina el tipo de fichaje que debe realizar el usuario a continuación
 */
function getNextFichajeTipo(lastFichaje) {
    if (!lastFichaje) return 'ENTRADA';
    return lastFichaje.tipo === 'ENTRADA' ? 'SALIDA' : 'ENTRADA';
}

/**
 * Obtiene la medianoche local para una fecha dada
 */
function getLocalMidnight(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/**
 * Obtiene el rango del día actual
 */
function getTodayRange(referenceDate = new Date()) {
    const today = getLocalMidnight(referenceDate);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { today, tomorrow };
}

/**
 * Horas máximas que una ENTRADA sin salida sigue considerándose "jornada en curso" al cruzar
 * medianoche (turnos de noche). Pasado ese tiempo se trata como salida olvidada.
 */
function openEntryMaxHours() {
    return Math.max(1, parseInt(process.env.OPEN_ENTRY_MAX_HOURS || '16', 10) || 16);
}

/**
 * ¿El último fichaje es una entrada aún abierta? Sirve para todos los clientes (web, app):
 * misma jornada, o un turno que cruza medianoche dentro del margen.
 */
function isOpenEntry(lastFichaje, now = new Date()) {
    if (!lastFichaje || lastFichaje.tipo !== 'ENTRADA') return false;
    const at = new Date(lastFichaje.timestamp);
    if (localDateKey(at) === localDateKey(now)) return true;
    const ageMs = new Date(now).getTime() - at.getTime();
    return ageMs >= 0 && ageMs <= openEntryMaxHours() * 3600 * 1000;
}

/** Pausa mínima cuando la jornada continua supera las 6 h (ET art. 34.4) y su duración en minutos. */
const BREAK_AFTER_HOURS = 6;
const BREAK_MINUTES = 15;

/**
 * Horas de presencia seguida más largas de un día: los tramos ENTRADA→SALIDA separados por menos de
 * BREAK_MINUTES se consideran continuos (no hay pausa real). Un tramo abierto no cuenta.
 */
function longestStretchHours(fichajes) {
    const sorted = [...fichajes].sort((x, y) => new Date(x.timestamp) - new Date(y.timestamp));
    let longest = 0, runStart = null, openAt = null, lastExit = null;
    for (const f of sorted) {
        const t = new Date(f.timestamp).getTime();
        if (f.tipo === 'ENTRADA') {
            if (openAt !== null) continue; // entrada repetida: se ignora
            openAt = t;
            // Otro tramo salvo que la pausa desde la última salida sea menor que la mínima
            if (runStart === null || lastExit === null || t - lastExit >= BREAK_MINUTES * 60000) runStart = t;
        } else if (openAt !== null) {
            longest = Math.max(longest, (t - runStart) / 3600000);
            lastExit = t;
            openAt = null;
        }
    }
    return Math.round(longest * 100) / 100;
}

/** Horas previstas de un horario de día (partido o continuo, con turno de noche); null si es flexible o no hay. */
function scheduledHours(daySchedule) {
    if (!daySchedule || daySchedule.flexibleSchedule) return null;
    const m = (t) => { const x = timeToMinutes(t); return x === null || Number.isNaN(x) ? null : x; };
    const e = m(daySchedule.horaEntrada), s = m(daySchedule.horaSalida);
    if (e === null || s === null) return null;
    const em = m(daySchedule.horaSalidaMañana), et = m(daySchedule.horaEntradaTarde);
    const span = (a, b) => (b > a ? b - a : b + 1440 - a);
    const minutes = em !== null && et !== null ? span(e, em) + span(et, s) : span(e, s);
    return Math.round((minutes / 60) * 100) / 100;
}

/** Máximo de horas de trabajo efectivo al día salvo distribución distinta por convenio (ET art. 34.3). */
const DAILY_LIMIT_HOURS = 9;
/** Descanso mínimo entre el final de una jornada y el inicio de la siguiente (ET art. 34.3). */
const MIN_REST_HOURS = 12;

/**
 * Días (YYYY-MM-DD) cuya primera entrada llega con menos de `minHours` de descanso desde la última
 * salida del día anterior. Solo avisa: la empresa decide si es una incidencia o lo permite su convenio.
 * @returns {Map<string, number>} fecha -> horas de descanso reales
 */
function findShortRests(fichajes, minHours = MIN_REST_HOURS) {
    const sorted = [...fichajes].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const out = new Map();
    let lastExit = null;
    for (const f of sorted) {
        const at = new Date(f.timestamp);
        if (f.tipo === 'SALIDA') { lastExit = at; continue; }
        if (lastExit && localDateKey(lastExit) !== localDateKey(at)) {
            const rest = (at - lastExit) / 3600000;
            if (rest >= 0 && rest < minHours && !out.has(localDateKey(at))) out.set(localDateKey(at), Math.round(rest * 10) / 10);
        }
        lastExit = null; // solo cuenta la salida inmediatamente anterior a esta entrada
    }
    return out;
}

/**
 * Fecha de una query: 'YYYY-MM-DD' = ese día en hora local (inicio o fin de día); otro valor, un
 * instante ISO tal cual. Devuelve null si no es válida (el cliente recibe un 400, no un 500).
 */
function parseDateParam(value, endOfDay = false) {
    if (value === undefined || value === null || value === '') return null;
    const str = String(value);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    let d;
    if (m) {
        const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
        d = endOfDay ? new Date(y, mo - 1, da, 23, 59, 59, 999) : new Date(y, mo - 1, da, 0, 0, 0, 0);
        if (d.getMonth() !== mo - 1 || d.getDate() !== da) return null;
    } else {
        d = new Date(str);
    }
    return isNaN(d.getTime()) ? null : d;
}

/** Lunes 00:00 local de la semana de `ref` (Date o 'YYYY-MM-DD') y el lunes siguiente. */
function weekBounds(ref) {
    const base = ref instanceof Date ? new Date(ref) : (parseDateParam(ref) || new Date());
    const dow = base.getDay();
    const start = new Date(base.getFullYear(), base.getMonth(), base.getDate() - (dow === 0 ? 6 : dow - 1), 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7, 0, 0, 0, 0);
    return { start, end };
}

module.exports = {
    longestStretchHours,
    scheduledHours,
    BREAK_AFTER_HOURS,
    findShortRests,
    DAILY_LIMIT_HOURS,
    MIN_REST_HOURS,
    parseDateParam,
    weekBounds,
    pairSessionsAcrossDays,
    isOpenEntry,
    openEntryMaxHours,
    localDateKey,
    calculateWorkedHours,
    isLateArrival,
    isEarlyDeparture,
    groupFichajesByDay,
    validateFichajeSequence,
    getLastFichajeOfDay,
    getNextFichajeTipo,
    getLocalMidnight,
    getTodayRange
};
