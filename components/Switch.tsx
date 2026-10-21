import React, { useId } from 'react';
import { haptic } from '../utils/haptics';

interface SwitchProps {
    checked: boolean;
    onChange: (value: boolean) => void;
    label: string;
    description?: string;
    disabled?: boolean;
}

/**
 * Setting row with a real switch: role="switch", named by its label, 44 px touch area, keyboard
 * (Space/Enter) and a light haptic tick. Use it instead of a bare checkbox for on/off preferences.
 */
export const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, description, disabled }) => {
    const id = useId();
    return (
        <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
                <p id={`${id}-l`} className="font-medium text-slate-800 dark:text-slate-200">{label}</p>
                {description && <p id={`${id}-d`} className="text-sm text-slate-500 dark:text-slate-400">{description}</p>}
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-labelledby={`${id}-l`}
                aria-describedby={description ? `${id}-d` : undefined}
                disabled={disabled}
                onClick={() => { haptic('light'); onChange(!checked); }}
                className="press shrink-0 grid place-items-center min-w-[3.5rem] min-h-[2.75rem] rounded-full disabled:opacity-40"
            >
                <span aria-hidden="true" className={`relative block w-12 h-7 rounded-full border-thick transition-colors duration-300 ${checked ? 'bg-ink border-ink dark:bg-lime dark:border-lime' : 'bg-slate-200 border-slate-300 dark:bg-slate-700 dark:border-slate-600'}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-300 ease-spring ${checked ? 'translate-x-5 bg-lime dark:bg-ink' : 'bg-white dark:bg-slate-300'}`} />
                </span>
            </button>
        </div>
    );
};
