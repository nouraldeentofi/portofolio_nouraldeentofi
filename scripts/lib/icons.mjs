/**
 * The icons of the phone: the tab bar, the sheet with every page, the three
 * ways to reach him and his CV, the way to WhatsApp in the header, the offers.
 *
 * Drawn here, on one grid of 24 with one round stroke, so they read as one
 * set and nothing is downloaded. Each is decoration beside a word or a label:
 * it is hidden from a screen reader, and the word says what the thing is.
 *
 * Pure: a name in, markup out.
 */

const SHAPES = {
  home: '<path d="M4 10.7 12 4l8 6.7v7.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9.6 20.3v-5.2h4.8v5.2"/>',
  about: '<circle cx="12" cy="8" r="3.9"/><path d="M4.7 20.2c.7-3.7 3.6-5.9 7.3-5.9s6.6 2.2 7.3 5.9"/>',
  work: '<rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5"/><path d="M8.8 7.5V6a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.5M3.5 12.7h17"/>',
  projects: '<path d="M12 3.8 20.4 8.3 12 12.8 3.6 8.3z"/><path d="M3.6 12.3 12 16.8l8.4-4.5"/><path d="M3.6 16.3 12 20.8l8.4-4.5"/>',
  showcase: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><path d="M3.5 9.3h17M6.9 6.9h.01M9.6 6.9h.01"/>',
  // The mark of the whole site: a node, a line, and where it leads.
  automation: '<circle cx="5.7" cy="12" r="2.4"/><circle cx="18.3" cy="6" r="2.4"/><circle cx="18.3" cy="18" r="2.4"/><path d="M8.1 12h1.6c3.2 0 2.2-6 6.2-6M9.7 12c3.2 0 2.2 6 6.2 6"/>',
  chat: '<path d="M12 4.2c4.8 0 8.5 3.2 8.5 7.3s-3.7 7.3-8.5 7.3c-1 0-2-.1-2.9-.4L4.7 20l.9-3.6a6.8 6.8 0 0 1-2.1-4.9c0-4.1 3.7-7.3 8.5-7.3z"/><path d="M8.6 11.5h.01M12 11.5h.01M15.4 11.5h.01"/>',
  contact: '<rect x="3.5" y="5" width="17" height="14" rx="2.6"/><circle cx="9.2" cy="10.4" r="1.9"/><path d="M6 15.6c.5-1.5 1.7-2.3 3.2-2.3s2.7.8 3.2 2.3M14.9 10h2.4M14.9 13.6h2.4"/>',
  more: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>',
  whatsapp: '<path d="M12 3.7a8.3 8.3 0 0 0-7.2 12.4L3.7 20.3l4.3-1.1A8.3 8.3 0 1 0 12 3.7z"/><path d="M9.1 8.5c-.7.5-.9 1.3-.7 2.1.6 2.3 2.7 4.4 5 5 .8.2 1.6 0 2.1-.7l.2-.7-1.9-1.2-1 .8c-1-.4-2.1-1.5-2.5-2.5l.8-1-1.2-1.9z"/>',
  email: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="m4.3 7.5 6.4 5a2.1 2.1 0 0 0 2.6 0l6.4-5"/>',
  phone: '<path d="M6.5 4.5h2.8l1.4 3.6-1.9 1.3a11 11 0 0 0 5.3 5.3l1.3-1.9 3.6 1.4V17a1.9 1.9 0 0 1-2 1.9A14.6 14.6 0 0 1 4.6 6.5a1.9 1.9 0 0 1 1.9-2z"/>',
  cv: '<path d="M13.4 3.5H7.2a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9.6a2 2 0 0 0 2-2V8.9z"/><path d="M13.4 3.5v5.4h5.4M12 11.6v5M9.7 14.4l2.3 2.3 2.3-2.3"/>',
  dark: '<path d="M20 14.3A8.2 8.2 0 0 1 9.7 4 8.3 8.3 0 1 0 20 14.3z"/>',
  language: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.3 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.3-3.5-8.5s1.2-6.1 3.5-8.5z"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
};

export const ICONS = Object.keys(SHAPES);

/** One icon, as inline SVG. Its stroke, in the colour of the text around it, is `.icon` in phone.css. */
export function icon(name) {
  const shape = SHAPES[name];
  if (!shape) throw new Error(`icons.mjs: no icon named "${name}"`);
  return `<svg class="icon icon--${name}" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
}
