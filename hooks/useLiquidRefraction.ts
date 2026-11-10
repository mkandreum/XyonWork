import { useEffect, useId, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';

const BAND = 24; // px of edge that bends the background (LiquidGlassStyle.refractionHeight)
const SCALE = 48; // maximum displacement, px

// backdrop-filter: url() only works in Chromium; elsewhere the plain blur of .liquid-glass stays
const supportsRefraction = () => {
    const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands ?? [];
    return brands.some(b => b.brand === 'Chromium') && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
};

/** Displacement map of a capsule: neutral in the middle, bending towards the centre along a circular edge profile. */
const capsuleMap = (w: number, h: number): string => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(w, h);
    const r = h / 2;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            // Signed distance to the capsule's spine gives both the depth and the normal
            const cx = Math.min(Math.max(x + 0.5, r), w - r);
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - r;
            const len = Math.hypot(dx, dy) || 1;
            const depth = Math.max(0, r - len);
            const t = Math.min(1, depth / BAND);
            const strength = 1 - Math.sqrt(1 - (1 - t) * (1 - t)); // circular profile, strongest at the rim
            const i = (y * w + x) * 4;
            img.data[i] = 127.5 + 127.5 * (dx / len) * strength;
            img.data[i + 1] = 127.5 + 127.5 * (dy / len) * strength;
            img.data[i + 2] = 127;
            img.data[i + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
};

/** Adds the refracting edge of LiquidBar's glass to a capsule: returns the style for the glass element. */
export const useLiquidRefraction = (ref: RefObject<HTMLElement | null>): CSSProperties | undefined => {
    const id = `liquid-${useId().replace(/[^a-z0-9]/gi, '')}`;
    const [style, setStyle] = useState<CSSProperties>();

    useEffect(() => {
        const el = ref.current;
        if (!el || !supportsRefraction() || window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
        svg.innerHTML = `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse">
            <feImage result="map" preserveAspectRatio="none" x="0" y="0"/>
            <feDisplacementMap in="SourceGraphic" in2="map" scale="${SCALE}" xChannelSelector="R" yChannelSelector="G"/>
        </filter>`;
        document.body.appendChild(svg);
        const image = svg.querySelector('feImage') as SVGFEImageElement;
        let lastW = 0;
        let lastH = 0;
        const update = () => {
            const w = Math.round(el.offsetWidth);
            const h = Math.round(el.offsetHeight);
            if (!w || !h || (w === lastW && h === lastH)) return;
            lastW = w;
            lastH = h;
            image.setAttribute('width', String(w));
            image.setAttribute('height', String(h));
            image.setAttribute('href', capsuleMap(w, h));
            setStyle({ backdropFilter: `url(#${id}) blur(3px) saturate(1.5)` });
        };
        const observer = new ResizeObserver(update);
        observer.observe(el);
        update();
        return () => { observer.disconnect(); svg.remove(); };
    }, [ref, id]);

    return style;
};
