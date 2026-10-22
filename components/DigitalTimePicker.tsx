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
}

const pad = (n: number) => String(n).padStart(2, '0');
const wrap = (v: number, count: number) => ((v % count) + count) % count;

/** A time of day picked on a big digital clock: arrows (hold to repeat), wheel, drag, keyboard or typing digits. */
export const DigitalTimePicker: React.FC<Props> = ({ id, label, value, onChange, error }) => {
    const [h, m] = value.split(':').map(Number);
    return (
        <div>
            <span id={`${id}-label`} className="label flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> {label}</span>
            <div
                role="group"
                aria-labelledby={`${id}-label`}
                className={`inline-flex items-center gap-1.5 p-2 rounded-card border-thick bg-white dark:bg-slate-900 ${error ? 'border-danger' : 'border-ink dark:border-slate-700'}`}
            >
                <DigitColumn name="Horas" value={h} count={24} onChange={(v) => onChange(`${pad(v)}:${pad(m)}`)} />
                <span aria-hidden="true" className="font-display text-5xl font-black text-ink dark:text-white pb-1">:</span>
                <DigitColumn name="Minutos" value={m} count={60} onChange={(v) => onChange(`${pad(h)}:${pad(v)}`)} />
            </div>
            {error && <p role="alert" className="text-sm font-bold text-danger mt-1.5">{error}</p>}
        </div>
    );
};

/** One pair of clock digits (hours or minutes) that wraps around. */
const DigitColumn: React.FC<{ name: string; value: number; count: number; onChange: (v: number) => void }> = ({ name, value, count, onChange }) => {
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
            <RepeatArrow label={`Subir ${name.toLowerCase()}`} onStep={() => step(1)}><ChevronUp size={26} strokeWidth={3} /></RepeatArrow>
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
                className="min-w-[5.5rem] px-2 rounded-control bg-slate-100 dark:bg-slate-800 text-center cursor-ns-resize select-none touch-none outline-none focus-visible:ring-4 focus-visible:ring-primary-300"
            >
                <RollingText text={pad(value)} className="font-display text-5xl font-black tracking-tight text-ink dark:text-white leading-tight" />
            </div>
            <RepeatArrow label={`Bajar ${name.toLowerCase()}`} onStep={() => step(-1)}><ChevronDown size={26} strokeWidth={3} /></RepeatArrow>
        </div>
    );
};

/** Arrow that steps once on press and keeps stepping while held. */
const RepeatArrow: React.FC<{ label: string; onStep: () => void; children: React.ReactNode }> = ({ label, onStep, children }) => {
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
            className="w-16 h-10 flex items-center justify-center rounded-control text-primary-600 dark:text-primary-300 hover:bg-slate-100 dark:hover:bg-slate-800 select-none touch-none"
        >
            {children}
        </button>
    );
};
