import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { haptic } from '../utils/haptics';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useNavItems } from '../hooks/useNavItems';
import { useLiquidRefraction } from '../hooks/useLiquidRefraction';

const TAB = 48; // px, icon slot (LiquidPillBar's 48dp tab)
const MAX_VISIBLE = 4;

// Spring constants of LiquidPillBar's lens
const TRAVEL = { stiffness: 420, damping: 2 * 0.62 * Math.sqrt(420) };
const STRETCH = { stiffness: 420, damping: 2 * 0.5 * Math.sqrt(420) };
const PRESS = { stiffness: 900, damping: 2 * Math.sqrt(900) };

type Spring = { value: number; velocity: number; target: number };
const step = (s: Spring, c: { stiffness: number; damping: number }, dt: number) => {
    s.velocity += (-c.stiffness * (s.value - s.target) - c.damping * s.velocity) * dt;
    s.value += s.velocity * dt;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Mobile/tablet navigation (< lg): liquid-glass pill adapted from LiquidBar (the native app uses the
 * library itself). The active tab expands with its name under a lime lens that springs between tabs,
 * stretches with its speed and can be dragged: while held it grows and turns into clear glass.
 * On desktop the left Sidebar takes over.
 */
export const FloatingNavbar: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { items, pendingDots, markSectionAsRead } = useNavItems();
    const [showMore, setShowMore] = useState(false);
    useEscapeKey(showMore, () => setShowMore(false));

    const needsMore = items.length > MAX_VISIBLE + 1;
    const visibleItems = needsMore ? items.slice(0, MAX_VISIBLE) : items;
    const hiddenItems = needsMore ? items.slice(MAX_VISIBLE) : [];
    const activeIndex = visibleItems.findIndex(item => item.path === location.pathname);
    const hiddenActive = hiddenItems.some(item => item.path === location.pathname);
    const sliderIndex = activeIndex !== -1 ? activeIndex : hiddenActive ? visibleItems.length : -1;

    const glassRef = useRef<HTMLDivElement>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const lensRef = useRef<HTMLSpanElement>(null);
    const glassStyle = useLiquidRefraction(glassRef);

    const anim = useRef({
        x: { value: 0, velocity: 0, target: 0 } as Spring,
        w: { value: TAB, velocity: 0, target: TAB } as Spring,
        press: { value: 0, velocity: 0, target: 0 } as Spring,
        ready: false, dragging: false, raf: 0, last: 0,
    });
    const sliderRef = useRef(sliderIndex);
    sliderRef.current = sliderIndex;

    const slots = () => Array.from(rowRef.current?.children ?? []) as HTMLElement[];
    const centre = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2;

    const frame = useCallback((now: number) => {
        const a = anim.current;
        a.raf = 0;
        const lens = lensRef.current;
        const slot = slots()[sliderRef.current];
        if (!lens || !slot) return;
        // Followed every frame: the tab's width changes while its label unfolds
        if (!a.dragging) { a.x.target = centre(slot); a.w.target = slot.offsetWidth; }
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!a.ready || reduced) {
            a.x.value = a.x.target; a.w.value = a.w.target; a.x.velocity = a.w.velocity = 0; a.ready = true;
        } else {
            let left = Math.min((now - a.last) / 1000, 0.05);
            while (left > 0) { const dt = Math.min(left, 1 / 240); if (!a.dragging) step(a.x, TRAVEL, dt); step(a.w, STRETCH, dt); step(a.press, PRESS, dt); left -= dt; }
        }
        a.last = now;
        // Also "pressed" while travelling towards its tab, as in the library
        a.press.target = a.dragging || Math.abs(a.x.value - a.x.target) > 8 ? 1 : 0;
        const p = Math.min(1, Math.max(0, a.press.value));
        const v = Math.min(Math.abs(a.x.velocity) / 2000, 0.22);
        const w = a.w.value * lerp(1, 1.18, p) * (1 + v);
        const h = TAB * lerp(1, 1.3, p) * (1 - v * 0.45);
        lens.style.width = `${w}px`;
        lens.style.height = `${h}px`;
        lens.style.transform = `translate(${a.x.value - w / 2}px, ${(TAB - h) / 2}px)`;
        lens.style.background = `rgb(200 245 60 / ${1 - 0.82 * p})`;
        lens.style.backdropFilter = p > 0.01 ? 'blur(1px) saturate(1.6)' : '';
        lens.style.setProperty('-webkit-backdrop-filter', lens.style.backdropFilter);
        lens.style.boxShadow = `inset 0 0 0 0.8px rgb(255 255 255 / ${0.18 + 0.32 * p}), 0 ${6 * p}px ${18 * p}px rgb(0 0 0 / ${0.25 * p})`;
        const moving = Math.abs(a.x.velocity) > 1 || Math.abs(a.w.velocity) > 1 || Math.abs(a.x.value - a.x.target) > 0.3
            || Math.abs(a.w.value - a.w.target) > 0.3 || Math.abs(a.press.value - a.press.target) > 0.005 || a.dragging;
        if (moving) a.raf = requestAnimationFrame(frame);
    }, []);

    const kick = useCallback(() => {
        const a = anim.current;
        if (!a.raf) { a.last = performance.now(); a.raf = requestAnimationFrame(frame); }
    }, [frame]);

    useLayoutEffect(() => { kick(); }, [kick, sliderIndex, items.length]);
    useEffect(() => {
        window.addEventListener('resize', kick);
        return () => { window.removeEventListener('resize', kick); cancelAnimationFrame(anim.current.raf); anim.current.raf = 0; };
    }, [kick]);
    // Label unfolding runs ~400 ms after the route changes
    useEffect(() => { const id = setTimeout(kick, 450); return () => clearTimeout(id); }, [kick, sliderIndex]);

    const handleNavClick = async (path: string) => {
        haptic('light');
        setShowMore(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        await markSectionAsRead(path);
    };

    // The lens sits under the tabs: a drag starts on the active tab, and only past a small slop (a tap stays a tap)
    const dragStart = useRef<number | null>(null);
    const onLensDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const onActive = (e.target as HTMLElement).closest('[aria-current="page"], [data-active-more]');
        dragStart.current = onActive && !showMore ? e.clientX : null;
    };
    const onLensMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const a = anim.current;
        if (!rowRef.current || dragStart.current === null) return;
        if (!a.dragging) {
            if (Math.abs(e.clientX - dragStart.current) < 6) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            a.dragging = true;
            kick();
        }
        const list = slots();
        const nx = e.clientX - rowRef.current.getBoundingClientRect().left;
        const min = list[0].offsetLeft;
        const last = list[list.length - 1];
        a.x.value = a.x.target = Math.min(last.offsetLeft + last.offsetWidth, Math.max(min, nx));
        const nearest = list.reduce((best, el) => (Math.abs(centre(el) - a.x.value) < Math.abs(centre(best) - a.x.value) ? el : best), list[0]);
        a.w.target = nearest.offsetWidth;
    };
    const onLensUp = () => {
        const a = anim.current;
        dragStart.current = null;
        if (!a.dragging) return;
        a.dragging = false;
        const list = slots();
        const target = list.reduce((best, el, i) => (Math.abs(centre(el) - a.x.value) < Math.abs(centre(list[best]) - a.x.value) ? i : best), 0);
        kick();
        if (target >= visibleItems.length) { setShowMore(true); return; }
        const item = visibleItems[target];
        if (item && item.path !== location.pathname) { navigate(item.path); void handleNavClick(item.path); }
    };

    const pendingMore = hiddenItems.some(item => pendingDots.has(item.path));

    return (
        <>
        {/* Click-away layer; kept outside the translated <nav> so `fixed` covers the viewport */}
        {showMore && <div className="lg:hidden fixed inset-0 z-nav" onClick={() => setShowMore(false)} aria-hidden="true" />}
        <nav aria-label="Navegación principal" className="lg:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-nav max-w-[calc(100vw-1rem)]">
            <div className="relative p-2 rounded-full">
                {/* Own layer without children: the lens refracts it (and a backdrop-filter parent would blind the lens) */}
                <div ref={glassRef} aria-hidden="true" className="liquid-glass absolute inset-0 rounded-full" style={glassStyle} />
                <div
                    ref={rowRef}
                    className="relative flex items-center gap-0.5"
                    onPointerDown={onLensDown}
                    onPointerMove={onLensMove}
                    onPointerUp={onLensUp}
                    onPointerCancel={onLensUp}
                >
                    {visibleItems.map((item) => {
                        const isActive = location.pathname === item.path;
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                aria-label={item.label}
                                aria-current={isActive ? 'page' : undefined}
                                title={item.label}
                                draggable={false}
                                onClick={() => { void handleNavClick(item.path); }}
                                className={`relative z-10 flex items-center justify-center h-12 px-3 rounded-full transition-colors duration-300 ${isActive ? 'text-ink touch-none' : 'text-ink/70 dark:text-white/70 hover:text-ink dark:hover:text-white'}`}
                            >
                                <Icon size={24} strokeWidth={isActive ? 2.5 : 2} className={isActive ? 'animate-pop' : ''} aria-hidden="true" />
                                <span aria-hidden="true" className={`overflow-hidden whitespace-nowrap text-sm font-bold transition-[max-width,opacity,margin] duration-300 ease-spring ${isActive ? 'max-w-[7rem] opacity-100 ml-[7px]' : 'max-w-0 opacity-0 ml-0'}`}>{item.label}</span>
                                {pendingDots.has(item.path) && (
                                    <span className="absolute top-2.5 right-2 w-2.5 h-2.5 bg-coral rounded-full ring-2 ring-white/70 dark:ring-black/40" aria-hidden="true" />
                                )}
                            </Link>
                        );
                    })}

                    {needsMore && (
                        <div className="relative z-10">
                            <button
                                onClick={() => setShowMore(!showMore)}
                                aria-label="Más secciones"
                                aria-expanded={showMore}
                                data-active-more={hiddenActive || undefined}
                                className={`relative flex items-center justify-center h-12 w-12 rounded-full transition-colors duration-300 ${hiddenActive ? 'text-ink' : 'text-ink/70 dark:text-white/70 hover:text-ink dark:hover:text-white'}`}
                            >
                                <MoreHorizontal size={24} aria-hidden="true" />
                                {pendingMore && <span className="absolute top-2.5 right-2 w-2.5 h-2.5 bg-coral rounded-full ring-2 ring-white/70 dark:ring-black/40" aria-hidden="true" />}
                            </button>

                            {showMore && (
                                <div className="card absolute bottom-full right-0 mb-4 flex flex-col gap-1 p-2 min-w-[190px] shadow-float animate-pop origin-bottom-right">
                                    {hiddenItems.map((item) => {
                                        const isActive = location.pathname === item.path;
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={item.path}
                                                to={item.path}
                                                aria-current={isActive ? 'page' : undefined}
                                                onClick={() => { void handleNavClick(item.path); }}
                                                className={`flex items-center gap-3 px-4 py-3 rounded-full font-bold text-sm transition-colors ${isActive
                                                    ? 'bg-lime text-ink'
                                                    : 'text-ink dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                            >
                                                <span className="relative">
                                                    <Icon size={18} aria-hidden="true" />
                                                    {pendingDots.has(item.path) && (
                                                        <span className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-coral rounded-full ring-2 ring-white dark:ring-slate-900" aria-hidden="true" />
                                                    )}
                                                </span>
                                                {item.label}
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                {sliderIndex !== -1 && (
                    <span
                        ref={lensRef}
                        aria-hidden="true"
                        className="absolute top-2 left-2 rounded-full pointer-events-none"
                        style={{ width: TAB, height: TAB, zIndex: 0, background: '#C8F53C' }}
                    />
                )}
            </div>
        </nav>
        </>
    );
};
