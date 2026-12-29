/**
 * A click on a way to reach him, counted in Google Analytics, and only for a
 * visitor who has accepted the cookie bar.
 *
 * Three kinds of link open a conversation with him: a WhatsApp chat (wa.me),
 * a call (tel:) and an email (mailto:). A click on one is reported as
 * `whatsapp_click`, `phone_click` or `email_click`, with two parameters and no
 * more: `page_path`, the path of the page (no query, no fragment), and
 * `link_location`, the part of the page the link stands in. Never the address
 * of the link, which carries his number, his email or the first line of the
 * message, and never anything a visitor typed.
 *
 * Nothing is sent and nothing is loaded unless the tag is already on the page
 * because the visitor accepted (`analyticsOn` in consent.js): before that, a
 * click does nothing it would not do anyway. The event goes through `gtag`,
 * the standard function consent.js defines when it loads the tag.
 *
 * One listener on the document hears every click. What a link is and where it
 * stands are decided by the plain functions below (`leadEvent`,
 * `linkLocation`, `leadParams`), so a test hands them stand-ins.
 */

import { analyticsOn } from './consent.js';

/** The event each kind of link is reported as. */
export const LEAD_EVENTS = {
  whatsapp: 'whatsapp_click',
  phone: 'phone_click',
  email: 'email_click',
};

/** The event a link's address is reported as, or null for every other link. */
export function leadEvent(href) {
  const address = String(href ?? '').trim().toLowerCase();
  if (/^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//.test(address) || address.startsWith('whatsapp:')) return LEAD_EVENTS.whatsapp;
  if (address.startsWith('tel:')) return LEAD_EVENTS.phone;
  if (address.startsWith('mailto:')) return LEAD_EVENTS.email;
  return null;
}

/**
 * The fixed parts of every page, each with the name a link inside it is
 * reported under, checked in this order: the cookie bar, the header, the
 * sheet with every page that a phone opens from its tab bar, the footer, the
 * hero at the top of a page, and the closing block that ends it.
 */
export const LOCATIONS = [
  ['#consent', 'consent'],
  ['.site-header', 'header'],
  ['.sheet', 'menu'],
  ['.site-footer', 'footer'],
  ['.hero', 'hero'],
  ['.cta', 'cta'],
];

/**
 * Where on the page a link stands: one of the fixed parts above, or else the
 * id of the section it is in (`pricing`, `questions`, `offers`, `links`...),
 * or else `body`. `link` needs only `closest`, as a DOM element has it.
 */
export function linkLocation(link) {
  for (const [selector, name] of LOCATIONS) if (link.closest(selector)) return name;
  return link.closest('section[id]')?.id || 'body';
}

/** The parameters of the event: the path of the page alone, and where the link stands. */
export const leadParams = (pathname, location) => ({ page_path: String(pathname || '/').split(/[?#]/)[0], link_location: location });

/** Listens on the document for a click on a way to reach him, and reports it when the visitor has accepted. */
export function initLeads(doc = document, win = window) {
  doc.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    const name = leadEvent(link.getAttribute('href'));
    if (!name || !analyticsOn(win)) return;
    win.gtag('event', name, leadParams(win.location.pathname, linkLocation(link)));
  });
}
