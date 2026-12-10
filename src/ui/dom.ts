import { createElement, type IconNode } from 'lucide';
import gsap from 'gsap';
import { play } from '../core/audio.ts';
import { settings } from '../core/store.ts';

type Child = Node | string | null | undefined | false;

/** h('div.card.big', { onclick }, ...children) */
export function h<K extends keyof HTMLElementTagNameMap>(
  sel: K | `${K}.${string}` | `.${string}`,
  attrs: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [tagRaw, ...classes] = sel.split('.');
  const el = document.createElement((tagRaw || 'div') as K);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style' && typeof v === 'object')
      for (const [p, val] of Object.entries(v as Record<string, string>)) {
        if (p.startsWith('--')) el.style.setProperty(p, val);
        else (el.style as unknown as Record<string, string>)[p] = val;
      }
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c != null && c !== false) el.append(c);
  return el;
}

export function icon(node: IconNode, size = 22): SVGElement {
  return createElement(node, { width: size, height: size, 'stroke-width': 2.4 });
}

export const reduced = () => settings.reducedMotion;

/**
 * Make an element feel like a physical button: squash on press (at press time, never on
 * release), spring back, soft tap sound, quiet hover tick.
 */
export function juicy<T extends HTMLElement>(el: T, onTap?: (e: Event) => void, sound = true): T {
  el.addEventListener('pointerdown', () => {
    if (sound) play('ui_tap', { rate: 0.95 + Math.random() * 0.1 });
    if (reduced()) return;
    gsap.killTweensOf(el, 'scale');
    gsap.to(el, { scale: 0.9, duration: 0.07, ease: 'power2.out' });
  });
  const release = () => {
    if (reduced()) return;
    gsap.to(el, { scale: 1, duration: 0.55, ease: 'elastic.out(1.1, 0.4)' });
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointerleave', release);
  el.addEventListener('pointerenter', (e) => {
    if ((e as PointerEvent).pointerType === 'mouse') play('ui_hover');
  });
  if (onTap) el.addEventListener('click', onTap);
  return el;
}

export function button(label: Child | Child[], cls: string, onTap: (e: Event) => void, attrs: Record<string, unknown> = {}) {
  const kids = Array.isArray(label) ? label : [label];
  return juicy(h('button.btn', { class: 'btn ' + cls, type: 'button', ...attrs }, ...kids), onTap);
}

export function fmt(n: number): string {
  return n.toLocaleString('en-US');
}
