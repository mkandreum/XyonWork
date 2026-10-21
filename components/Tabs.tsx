import React, { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from '../utils/haptics';

export interface TabItem<T extends string> {
    id: T;
    label: string;
    icon?: React.ComponentType<{ size?: number }>;
}

interface TabsProps<T extends string> {
    tabs: TabItem<T>[];
    active: T;
    onChange: (id: T) => void;
    label?: string;
}

/**
 * Accessible tab bar (brand pill style): arrow keys / Home / End move between tabs, the active tab
 * is kept in view, and soft fades on the edges show when more tabs are hidden by scrolling.
 */
export function Tabs<T extends string>({ tabs, active, onChange, label = 'Secciones' }: TabsProps<T>) {
    const listRef = useRef<HTMLDivElement>(null);
    const [fade, setFade] = useState({ left: false, right: false });

    const measure = useCallback(() => {
        const el = listRef.current;
        if (!el) return;
        setFade({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    }, []);

    useEffect(() => {
        measure();
        const el = listRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [measure, tabs.length]);

    useEffect(() => {
        const el = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
        el?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }, [active]);

    const move = (to: number) => {
        const next = tabs[(to + tabs.length) % tabs.length];
        haptic('light');
        onChange(next.id);
        requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus());
    };

    const mask = fade.left || fade.right
        ? { WebkitMaskImage: `linear-gradient(to right, ${fade.left ? 'transparent' : '#000'}, #000 20px, #000 calc(100% - 20px), ${fade.right ? 'transparent' : '#000'})` }
        : undefined;

    return (
        <div className="w-fit max-w-full rounded-full bg-white dark:bg-slate-900 border-thick border-ink dark:border-slate-700">
            <div
                ref={listRef}
                role="tablist"
                aria-label={label}
                onScroll={measure}
                style={mask}
                className="flex gap-1 overflow-x-auto p-1 rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                onKeyDown={(e) => {
                    const i = tabs.findIndex(t => t.id === active);
                    if (e.key === 'ArrowRight') { e.preventDefault(); move(i + 1); }
                    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(i - 1); }
                    else if (e.key === 'Home') { e.preventDefault(); move(0); }
                    else if (e.key === 'End') { e.preventDefault(); move(tabs.length - 1); }
                }}
            >
                {tabs.map(({ id, label: text, icon: Icon }) => {
                    const selected = id === active;
                    return (
                        <button
                            key={id}
                            role="tab"
                            data-tab={id}
                            aria-selected={selected}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => { haptic('light'); onChange(id); }}
                            className={`press px-4 h-11 rounded-full text-sm font-extrabold whitespace-nowrap transition-colors flex items-center gap-2 ${selected
                                ? 'bg-lime text-ink'
                                : 'text-slate-600 dark:text-slate-300 hover:text-ink dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                        >
                            {Icon && <Icon size={18} />}
                            {text}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
