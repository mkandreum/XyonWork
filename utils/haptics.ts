/**
 * Haptic feedback (Vibration API: Android Chrome / installed PWA; silently ignored elsewhere).
 *
 * Used for confirmations and important actions (clock in/out, approve, reject, save, errors), not on
 * every tap. The person can switch it off in Profile, and it is off when the system asks for reduced motion.
 */

type HapticPattern = number | number[];

const patterns: Record<string, HapticPattern> = {
    /** Subtle tap — navigation, toggles */
    light: 10,
    /** Standard tap — open modal, select filter */
    tap: 20,
    /** Heavier impact — fichaje clock-in/out */
    impact: 40,
    /** Success — approve, save, create */
    success: [10, 60, 30],
    /** Error/reject — reject, delete */
    error: [60, 40, 60],
    /** Double tap — destructive confirm */
    double: [20, 60, 20],
};

const KEY = 'haptics';

/** Vibration is available on this device/browser (so the setting is only offered where it does something). */
export const hapticsSupported = (): boolean => typeof navigator !== 'undefined' && 'vibrate' in navigator;

/** The person has not switched haptics off and the system does not ask for reduced motion. */
export function hapticsEnabled(): boolean {
    try {
        if (localStorage.getItem(KEY) === 'off') return false;
    } catch { /* storage unavailable: default on */ }
    try {
        return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return true;
    }
}

export function setHapticsEnabled(on: boolean): void {
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
    if (on) haptic('tap');
}

/**
 * Trigger haptic vibration using a named preset.
 * Silently ignored when the Vibration API is unavailable or the person turned it off.
 */
export function haptic(preset: keyof typeof patterns = 'tap'): void {
    try {
        if (hapticsSupported() && hapticsEnabled()) {
            navigator.vibrate(patterns[preset] ?? 20);
        }
    } catch {
        // Ignore any errors (e.g., policy restrictions)
    }
}
