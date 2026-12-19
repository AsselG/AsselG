import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Text colours read from app/globals.css, checked against WCAG AA (4.5:1 for normal text)
 * in light and dark mode. Found by the phone sweep (axe-core) on 2026-12-19.
 */
const css = readFileSync(path.join(import.meta.dirname, '../../app/globals.css'), 'utf8');

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))));
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
const dark = { ...light, ...tokens(css.slice(darkStart, css.indexOf('}', css.indexOf('{', css.indexOf('{', darkStart) + 1)))) };

/** The colour a rule gives `prop`, with var(--x) resolved in the given theme. */
function ruleColour(selector: string, prop: 'color' | 'background', theme: Record<string, string>): string {
  const rule = new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css);
  if (!rule) throw new Error(`no rule ${selector}`);
  const v = new RegExp(`(^|[;\\s])${prop}:\\s*([^;]+);`).exec(rule[2])?.[2].trim();
  if (!v) throw new Error(`${selector} has no ${prop}`);
  const ref = /^var\(--([\w-]+)\)$/.exec(v);
  return ref ? theme[ref[1]] : v;
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe('text contrast (WCAG AA 4.5:1)', () => {
  it.each([['light', light], ['dark', dark]] as const)('the invitation "Reply" button is readable in %s mode', (_n, theme) => {
    const ratio = contrast(ruleColour('.invite-btn', 'color', theme), ruleColour('.invite-btn', 'background', theme));
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
