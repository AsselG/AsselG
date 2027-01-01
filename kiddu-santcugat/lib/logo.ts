/**
 * The KiDDU logo, drawn as shapes (no font): the two Ds are two friends side by side.
 * One source for the header, the app icon and the share pictures (scripts/share-pictures.mjs makes the last two).
 */
const D = (x: number, fill: string, face: string, look: number) => `<path d="M${x} 4h15a18 18 0 0 1 0 36H${x}a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill="${fill}"/>`
  + `<g fill="${face}"><circle cx="${x + 7 + look}" cy="18" r="2.7"/><circle cx="${x + 18 + look}" cy="18" r="2.7"/></g>`
  + `<path d="M${x + 7.5 + look} 26q5 5.6 10 0" fill="none" stroke="${face}" stroke-width="3" stroke-linecap="round"/>`;

/** One friend on its own, 37 x 36. */
export const friend = (fill: string, face: string, look = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 4 37 36" aria-hidden="true">${D(4, fill, face, look)}</svg>`;

/** The word KiDDU, 171 x 44. `ink`: colour of K, i and U. */
export const wordmark = (ink = 'currentColor') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 44" aria-hidden="true">`
  + `<g fill="none" stroke="${ink}" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round">`
  + `<path d="M5.5 8.5v27M25 8.5 9.5 22 26 35.5M41 20.5v15M137 8.5V22a13.5 13.5 0 0 0 27 0V8.5"/></g>`
  + `<circle cx="41" cy="8.6" r="5.4" fill="#f59e0b"/>`
  + D(56, '#6d5dfc', '#fff', 1.5) + D(95, '#22c3dd', '#0d1124', -1) + '</svg>';

const tile = (round: number, inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b4cf0"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs>`
  + `<rect width="64" height="64" rx="${round}" fill="url(#g)"/>${inner}</svg>`;

/** The home-screen icon: the two friends on the brand colours. The phone rounds the corners itself. */
export const appIcon = () => tile(0, `<g transform="translate(5.6 16.2) scale(.72)">${D(4, '#fff', '#3f31c4', 1.5)}${D(41, '#67e8f9', '#0d1124', -1)}</g>`);
/** The browser tab is too small for two: one friend. */
export const tabIcon = () => tile(16, `<g transform="translate(11.5 6.5) scale(1.16)">${D(4, '#fff', '#3f31c4', 0.5)}</g>`);
