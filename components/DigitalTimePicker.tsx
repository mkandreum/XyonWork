import React, { useEffect, useRef } from 'react';
import { ChevronUp, ChevronDown, Clock } from 'lucide-react';
import { RollingText } from './Shapes';

interface Props {
    id: string;
    label: string;
    /** "HH:mm" */
    value: string;
    onChange: (hhmm: string) => void;
    error?: string | null;
    /** "" means no time: the picker then offers to add one, and to remove it again */
    optional?: boolean;
    /** Time shown when a time is added (or a required one is blank) */
    defaultValue?: string;
    /** Small digits for dense grids (schedule tables) */
    compact?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const wrap = (v: number, count: number) => ((v % count) + count) % count;
/** "H:mm" / "HH:mm" → [hours, minutes], or null when blank or malformed. */
const parseHhmm = (s: string): [number, number] | null => {
    const r = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
    if (!r) return null;
    const h = Number(r[1]), m = Number(r[2]);
    return h < 24 && m < 60 ? [h, m] : null;
};

/** A time of day picked on a big digital clock: arrows (hold to repeat), wheel, drag, keyboard or typing digits. */
export const DigitalTimePicker: React.FC<Props> = ({ id, label, value, onChange, error, optional = false, defaultValue = '09:00', compact = false }) => {
    const parsed = parseHhmm(value);
    const blank = parsed === null;
    // A required time always holds a value, so the form never waits on an invisible one
    useEffect(() => {
        if (blank && !optional) onChange(defaultValue);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blank, optional]);
    const [h, m] = parsed ?? parseHhmm(defaultValue) ?? [9, 0];
    const heading = (
        <span className={`flex items-center justify-between gap-2 ${compact ? 'mb-0.5' : 'mb-1.5'}`}>
            {compact
                ? <span id={`${id}-label`} className="text-2xs font-medium uppercase text-slate-500 dark:text-slate-400">{label}</span>
                : <span id={`${id}-label`} className="label mb-0 flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> {label}</span>}
            {optional && !blank && (
                <button type="button" onClick={() => onChange('')} className={`${compact ? 'text-2xs' : 'text-sm'} font-bold text-primary-600 dark:text-primary-300 hover:underline`}>Quitar</button>
            )}
        </span>
    );
    if (blank && optional) {
        return (
            <div>
                {heading}
                <div className={`flex items-center justify-between gap-3 ${compact ? 'px-2 py-1 text-xs' : 'min-w-[14rem] px-4 py-2 text-sm'} rounded-card border-thick border-ink dark:border-slate-700 bg-white dark:bg-slate-900`}>
                    <span className="font-bold text-slate-500 dark:text-slate-400">Sin hora</span>
                    <button type="button" aria-describedby={`${id}-label`} onClick={() => onChange(defaultValue)} className="font-bold text-primary-600 dark:text-primary-300 hover:underline">Añadir hora</button>
                </div>
            </div>
        );
    }
    return (
        <div>
            {heading}
            <div
                role="group"
                aria-labelledby={`${id}-label`}
                className={`inline-flex items-center ${compact ? 'gap-0.5 p-1 rounded-control' : 'gap-1.5 p-2 rounded-card'} border-thick bg-white dark:bg-slate-900 ${error ? 'border-danger' : 'border-ink dark:border-slate-700'}`}
            >
                <DigitColumn compact={compact} name="Horas" value={h} count={24} onChange={(v) => onChange(`${pad(v)}:${pad(m)}`)} />
                <span aria-hidden="true" className={`font-display ${compact ? 'text-xl' : 'text-5xl pb-1'} font-black text-ink dark:text-white`}>:</span>
                <DigitColumn compact={compact} name="Minutos" value={m} count={60} onChange={(v) => onChange(`${pad(h)}:${pad(v)}`)} />
            </div>
            {error && <p role="alert" className="text-sm font-bold text-danger mt-1.5">{error}</p>}
        </div>
    );
};

/** One pair of clock digits (hours or minutes) that wraps around. */
const DigitColumn: React.FC<{ name: string; value: number; count: number; onChange: (v: number) => void; compact: boolean }> = ({ name, value, count, onChange, compact }) => {
    // Latest value/handler for the hold-to-repeat timers and native listeners
    const latest = useRef({ value, onChange });
    latest.current = { value, onChange };
    const step = (d: number) => latest.current.onChange(wrap(latest.current.value + d, count));

    const digitsRef = useRef<HTMLDivElement>(null);
    const drag = useRef<{ y: number; acc: number } | null>(null);
    const typed = useRef<{ text: string; at: number }>({ text: '', at: 0 });

    // Wheel needs a non-passive listener so the modal does not scroll under the digits
    useEffect(() => {
        const el = digitsRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (e.deltaY === 0) return;
            e.preventDefault();
            step(e.deltaY < 0 ? 1 : -1);
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [count]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        const moves: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
        if (e.key in moves) { e.preventDefault(); step(moves[e.key]); return; }
        if (e.key === 'Home') { e.preventDefault(); onChange(0); return; }
        if (e.key === 'End') { e.preventDefault(); onChange(count - 1); return; }
        if (/^\d$/.test(e.key)) {
            // Two quick digits make one number ("1","7" → 17); a lone digit stays on its own
            e.preventDefault();
            const now = Date.now();
            const text = now - typed.current.at < 1200 && typed.current.text.length === 1 ? typed.current.text + e.key : e.key;
            typed.current = { text, at: now };
            const n = Number(text);
            onChange(n < count ? n : Number(e.key));
        }
    };

    const onPointerDown = (e: React.PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, acc: 0 };
    };
    const onPointerMove = (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d) return;
        d.acc += e.clientY - d.y;
        d.y = e.clientY;
        while (d.acc <= -18) { d.acc += 18; step(1); }
        while (d.acc >= 18) { d.acc -= 18; step(-1); }
    };
    const endDrag = () => { drag.current = null; };

    return (
        <div className="flex flex-col items-center">
            <RepeatArrow compact={compact} label={`Subir ${name.toLowerCase()}`} onStep={() => step(1)}><ChevronUp size={compact ? 16 : 26} strokeWidth={3} /></RepeatArrow>
            <div
                ref={digitsRef}
                role="spinbutton"
                tabIndex={0}
                aria-label={name}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={count - 1}
                aria-valuetext={pad(value)}
                onKeyDown={onKeyDown}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`${compact ? 'min-w-[2.5rem] px-1' : 'min-w-[5.5rem] px-2'} rounded-control bg-slate-100 dark:bg-slate-800 text-center cursor-ns-resize select-none touch-none outline-none focus-visible:ring-4 focus-visible:ring-primary-300`}
            >
                <RollingText text={pad(value)} className={`font-display ${compact ? 'text-xl' : 'text-5xl'} font-black tracking-tight text-ink dark:text-white leading-tight`} />
            </div>
            <RepeatArrow compact={compact} label={`Bajar ${name.toLowerCase()}`} onStep={() => step(-1)}><ChevronDown size={compact ? 16 : 26} strokeWidth={3} /></RepeatArrow>
        </div>
    );
};

/** Arrow that steps once on press and keeps stepping while held. */
const RepeatArrow: React.FC<{ label: string; onStep: () => void; children: React.ReactNode; compact: boolean }> = ({ label, onStep, children, compact }) => {
    const timer = useRef<number | undefined>(undefined);
    const stepRef = useRef(onStep);
    stepRef.current = onStep;
    const stop = () => { window.clearTimeout(timer.current); timer.current = undefined; };
    useEffect(() => stop, []);

    const start = (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        stepRef.current();
        const repeat = (delay: number) => { timer.current = window.setTimeout(() => { stepRef.current(); repeat(70); }, delay); };
        repeat(400);
    };

    return (
        <button
            type="button"
            aria-label={label}
            onPointerDown={start}
            onPointerUp={stop}
            onPointerLeave={stop}
            onPointerCancel={stop}
            // Keyboard activation (Enter/Space) arrives as a click with no pointer press
            onClick={(e) => { if (e.detail === 0) onStep(); }}
            onContextMenu={(e) => e.preventDefault()}
            className={`${compact ? 'w-10 h-6' : 'w-16 h-10'} flex items-center justify-center rounded-control text-primary-600 dark:text-primary-300 hover:bg-slate-100 dark:hover:bg-slate-800 select-none touch-none`}
        >
            {children}
        </button>
    );
};
