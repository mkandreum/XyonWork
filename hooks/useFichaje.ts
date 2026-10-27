import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { fichajeService } from '../services/api';
import { Fichaje, FichajeTipo, LocationFlags, TurnoInfo, WorkMode } from '../types';
import { haptic } from '../utils/haptics';

type Coords = { latitude?: number; longitude?: number; accuracy?: number };

/**
 * Location at clock-in, only when the company takes it for this person in this work mode
 * (status.location, decided by the admin). Otherwise the browser is never asked.
 */
const getPosition = (): Promise<Coords> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({});
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 },
        );
    });
};

/**
 * State and actions for the clock-in/out button:
 * current status (active entry + shift), today's records and the toggle action.
 *
 * Refreshes when the tab becomes visible again: a clock-in made from the app (or another
 * device) must be reflected without reloading the page.
 */
export const useFichaje = () => {
    const [checking, setChecking] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [hasActiveEntry, setHasActiveEntry] = useState(false);
    const [currentTurno, setCurrentTurno] = useState<TurnoInfo | null>(null);
    const [todayFichajes, setTodayFichajes] = useState<any[]>([]);
    const [missingExit, setMissingExit] = useState<Fichaje | null>(null);
    // The open entry itself: a night shift started yesterday, so it is not in today's list
    const [currentFichaje, setCurrentFichaje] = useState<Fichaje | null>(null);
    const [location, setLocation] = useState<LocationFlags>({});

    const loadStatus = useCallback(async () => {
        try {
            const status = await fichajeService.getCurrent();
            setLocation(status.location ?? {});
            setHasActiveEntry(status.hasActiveEntry);
            setCurrentFichaje(status.hasActiveEntry ? status.currentFichaje ?? null : null);
            setMissingExit(status.missingExit ?? null);
            setCurrentTurno(status.turno ?? null);
        } catch (error) {
            console.error('Error checking fichaje status:', error);
        }
    }, []);

    const loadTodayFichajes = useCallback(async () => {
        try {
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            const end = new Date();
            end.setHours(23, 59, 59, 999);
            const history = await fichajeService.getHistory({
                startDate: start.toISOString(),
                endDate: end.toISOString(),
            });
            setTodayFichajes(history);
        } catch (error) {
            console.error('Error loading today fichajes:', error);
        }
    }, []);

    /** Re-reads status and today's records (after a clock-in, an adjustment or coming back to the tab). */
    const reloadToday = useCallback(async () => {
        await Promise.allSettled([loadStatus(), loadTodayFichajes()]);
    }, [loadStatus, loadTodayFichajes]);

    useEffect(() => {
        (async () => {
            await reloadToday();
            setChecking(false);
        })();
    }, [reloadToday]);

    useEffect(() => {
        const refresh = () => { if (document.visibilityState === 'visible') void reloadToday(); };
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('focus', refresh);
        return () => {
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('focus', refresh);
        };
    }, [reloadToday]);

    const toggleFichaje = useCallback(async (workMode: WorkMode = 'OFFICE') => {
        setSubmitting(true);
        try {
            const tipo = hasActiveEntry ? FichajeTipo.SALIDA : FichajeTipo.ENTRADA;
            const wanted = workMode === 'REMOTE' ? location.remote : location.office;
            const coords = wanted ? await getPosition() : {};
            const result = await fichajeService.create(tipo, workMode, coords);

            setHasActiveEntry(result.status.hasActiveEntry);
            setCurrentFichaje(result.status.hasActiveEntry ? result.status.currentFichaje ?? null : null);
            if (result.turno) setCurrentTurno(result.turno);
            else if (tipo === FichajeTipo.SALIDA) setCurrentTurno(null);

            await reloadToday();

            haptic('impact');
            if (tipo === FichajeTipo.ENTRADA) {
                const turnoStr = result.turno
                    ? ` — ${result.turno.label} (${result.turno.expectedEntry} - ${result.turno.expectedExit})`
                    : '';
                toast.success(`✓ Entrada registrada${workMode === 'REMOTE' ? ' en teletrabajo' : ''}${turnoStr}`, { duration: 5000 });
            } else {
                toast.success('✓ Salida registrada correctamente');
            }
        } catch (error: any) {
            console.error('Error creating fichaje:', error);
            haptic('error');
            const data = error.response?.data;
            // Estado desfasado (p. ej. fichó desde la app): se adopta el estado real del servidor
            if (data?.code === 'SEQUENCE_MISMATCH' && data.status) {
                setHasActiveEntry(!!data.status.hasActiveEntry);
                setCurrentFichaje(data.status.hasActiveEntry ? data.status.currentFichaje ?? null : null);
                toast(data.error, { icon: 'ℹ️', duration: 6000 });
            } else {
                toast.error(data?.error || 'Error al registrar fichaje');
            }
            // Si el estado local estaba desfasado (p.ej. ya fichó desde la app), corregirlo
            await reloadToday();
        } finally {
            setSubmitting(false);
        }
    }, [hasActiveEntry, reloadToday, location]);

    return { checking, submitting, hasActiveEntry, currentFichaje, currentTurno, todayFichajes, missingExit, location, toggleFichaje, reloadToday };
};
