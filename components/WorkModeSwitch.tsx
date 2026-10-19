import React from 'react';
import { Building2, Home } from 'lucide-react';
import type { WorkMode } from '../types';
import { haptic } from '../utils/haptics';

const OPTIONS: { value: WorkMode; label: string; Icon: typeof Home }[] = [
    { value: 'OFFICE', label: 'Oficina', Icon: Building2 },
    { value: 'REMOTE', label: 'Casa', Icon: Home },
];

/**
 * Office / home pill for the clock-in hero (on the blue field). A lime thumb slides between
 * the two options; locked while a shift is in progress (the mode belongs to the entry).
 */
export const WorkModeSwitch: React.FC<{ value: WorkMode; onChange: (v: WorkMode) => void; disabled?: boolean }> = ({ value, onChange, disabled }) => {
    const index = value === 'REMOTE' ? 1 : 0;
    const select = (v: WorkMode) => {
        if (disabled || v === value) return;
        haptic('light');
        onChange(v);
    };
    return (
        <div
            role="radiogroup"
            aria-label="Dónde trabajas hoy"
            onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') select('OFFICE');
                if (e.key === 'ArrowRight') select('REMOTE');
            }}
            className={`relative grid grid-cols-2 w-64 h-12 p-1 rounded-full bg-white/15 text-white ${disabled ? 'opacity-70' : ''}`}
        >
            <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-lime shadow-pop transition-transform duration-500 ease-spring"
                style={{ transform: `translateX(${index * 100}%)` }}
            />
            {OPTIONS.map(({ value: v, label, Icon }) => {
                const active = v === value;
                return (
                    <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        disabled={disabled && !active}
                        onClick={() => select(v)}
                        className={`relative z-10 flex items-center justify-center gap-2 rounded-full font-extrabold text-sm transition-colors ${active ? 'text-ink' : 'text-white/85 hover:text-white'} disabled:cursor-not-allowed`}
                    >
                        <Icon size={17} strokeWidth={2.6} aria-hidden="true" />
                        {label}
                    </button>
                );
            })}
        </div>
    );
};
