/**
 * The cookie choice and the privacy page.
 *
 * Google Analytics used to load from the head of every page, for every
 * visitor, before any choice. Now no page names a Google script: the bar is
 * in the HTML of every page with `hidden`, the id of the tag rides on it as
 * data, and assets/js/consent.js loads the tag only for a visitor who has
 * accepted. The privacy page says what the site does, and only that.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadDb } from '../scripts/lib/load.mjs';
import { PAGES, FOOTER_PAGES, LANGS, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildSite, sitePages, listedPages, pageFile } from '../scripts/lib/site.mjs';
import { TEMPLATES, notFound } from '../scripts/lib/pages.mjs';
import { PRIVACY_SECTIONS, monthYear } from '../scripts/lib/blocks.mjs';
import { TITLE_ROOM, DESCRIPTION_ROOM } from '../scripts/lib/details.mjs';
import { googleBeforeConsent } from '../scripts/lib/gates.mjs';
import { buildLlmsTxt } from '../scripts/lib/llms.mjs';
import { CONSENT_KEY, ACCEPTED, DECLINED, choiceOf, decide, tagSource, loadTag, initConsent, analyticsOn } from '../assets/js/consent.js';
import { LEAD_EVENTS, LOCATIONS, leadEvent, linkLocation, leadParams, initLeads } from '../assets/js/leads.js';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-11-15T00:00:00+03:00' } };
const site = db.profile.site;
const tag = db.profile.analytics.tag;

/** Every file the build writes, by its path from the site root. */
const files = buildSite(db);
const html = (page, lang) => files.get(pageFile(page, lang));
/** Every page of the main site a visitor can open: every page with an address, and the 404. */
const everyPage = LANGS.flatMap((lang) => [...sitePages(db), '404'].map((page) => ({ lang, page, at: `${lang}/${page || 'index'}`, doc: html(page, lang) })));

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const headOf = (doc) => doc.slice(0, doc.indexOf('</head>'));
const barOf = (doc) => doc.match(/<div class="consent"[\s\S]*?\n<\/div>/)?.[0];
const footerOf = (doc) => doc.match(/<footer[\s\S]*?<\/footer>/)[0];
const textOf = (markup) => unescape(markup.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Every JSON-LD node on a page, flattened out of its @graph. */
const ldNodes = (doc) =>
  [...doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const parsed = JSON.parse(json.replaceAll('<\\/', '</'));
    return parsed['@graph'] ?? [parsed];
  });

/* ------------------------------------------------------- nothing before */

test('no page loads Google before the visitor accepts: the head names no Google script and starts no dataLayer', () => {
  assert.ok(tag, 'the data carries no tag, so this proves nothing');
  assert.ok(everyPage.length > (PAGES.length + FOOTER_PAGES.length + 1) * LANGS.length, 'the detail and service pages are not in the walk');
  for (const { at, doc } of everyPage) {
    assert.deepEqual(googleBeforeConsent(doc), [], at);
    const head = headOf(doc);
    assert.ok(!head.includes('googletagmanager') && !head.includes('google-analytics'), `${at}: the head names a Google tag host`);
    assert.ok(!/dataLayer|gtag\(/.test(head), `${at}: the head starts the tag`);
    // Nowhere in the page, either: the id travels as data only.
    assert.ok(!doc.includes('googletagmanager.com'), `${at}: the page names googletagmanager.com`);
  }
});

/* The gate validate runs on every page, fed the head the site used to ship and the other ways a tag gets in. */
test('the gate fails a page that would reach Google before the visitor accepts', () => {
  const page = (head, body = '') => `<!DOCTYPE html><html><head><title>T</title>${head}</head><body>${body}</body></html>`;
  const old = page(
    '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-5FG7CGJF"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag(\'js\',new Date());</script>',
  );
  assert.deepEqual(googleBeforeConsent(old), ['a script from https://www.googletagmanager.com/gtm.js?id=GTM-5FG7CGJF', 'an inline script that starts dataLayer or gtag']);
  // The gtag.js form, the frame GTM offers for a browser without scripts, a preconnect, the old Analytics host.
  assert.equal(googleBeforeConsent(page('<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST1234"></script>')).length, 1);
  assert.equal(googleBeforeConsent(page('', '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-X" height="0" width="0"></iframe></noscript>')).length, 1);
  // The typefaces too: a stylesheet or a preconnect to Google Fonts reaches Google before any choice.
  assert.equal(googleBeforeConsent(page('<link href="https://fonts.googleapis.com/css2?family=Figtree&display=swap" rel="stylesheet">')).length, 1);
  assert.equal(googleBeforeConsent(page('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>')).length, 1);
  assert.equal(googleBeforeConsent(page('<link rel="preconnect" href="https://www.googletagmanager.com">')).length, 1);
  assert.equal(googleBeforeConsent(page('<script src="https://www.google-analytics.com/analytics.js"></script>')).length, 1);
  assert.equal(googleBeforeConsent(page('<script>gtag("config", "G-X")</script>')).length, 1);
  // Not an address and not a start: the words, the id as data, a link a visitor clicks, the structured data, a script of the site's own.
  const clean = page(
    '<script type="application/ld+json">{"name":"dataLayer"}</script><script src="/assets/js/main.js" type="module"></script>',
    `<p>Google Tag Manager loads Google Analytics.</p><div id="consent" data-tag="${tag}" hidden></div><a href="https://tagmanager.google.com/">GTM</a>`,
  );
  assert.deepEqual(googleBeforeConsent(clean), []);
  // validate runs it on every page it reads.
  const validate = readFileSync('scripts/validate.mjs', 'utf8');
  assert.ok(validate.includes('for (const hit of googleBeforeConsent(html)) fail('), 'validate does not run the gate');
});

/* ----------------------------------------------------------------- the bar */

test('every page of the main site carries the cookie bar, hidden, with both buttons and the way to the privacy page', () => {
  for (const { lang, at, doc } of everyPage) {
    const c = db.copy[lang];
    assert.equal(doc.split('id="consent"').length - 1, 1, `${at}: one bar`);
    const bar = barOf(doc);
    assert.ok(bar, `${at}: no bar`);
    // In the HTML, hidden until the script decides, a labelled region, the tag as data.
    const open = bar.match(/^<div [^>]*>/)[0];
    assert.match(open, / hidden>$/, `${at}: the bar is not hidden`);
    assert.ok(open.includes(` role="region" aria-label="${c.consent.label}"`), `${at}: the bar is not a labelled region`);
    assert.ok(open.includes(` data-tag="${tag}"`), `${at}: the tag does not ride on the bar`);
    assert.ok(open.includes(' tabindex="-1"'), `${at}: the footer control could not move focus to the bar`);
    // Both buttons, in one weight, neither chosen.
    const buttons = [...bar.matchAll(/<button class="([^"]*)" type="button" data-consent-choice="([^"]*)">([^<]*)<\/button>/g)].map((m) => ({ cls: m[1], choice: m[2], label: m[3] }));
    assert.deepEqual(buttons.map((b) => [b.choice, b.label]), [[ACCEPTED, c.consent.accept], [DECLINED, c.consent.decline]], at);
    assert.equal(new Set(buttons.map((b) => b.cls)).size, 1, `${at}: the two buttons differ in weight`);
    assert.ok(!/autofocus|aria-pressed|checked|×|&times;/.test(bar), `${at}: a choice is made for the visitor, or a close mark stands in for one`);
    // The sentence, then the privacy page in the language of the page.
    assert.ok(bar.includes(`<p class="consent__text">${c.consent.text} <a href="${pagePath('privacy', lang)}">${c.nav.privacy}</a></p>`), `${at}: the sentence or the link`);
    // Outside the page's content, straight after the skip link: met first, before the header.
    assert.ok(doc.indexOf('id="consent"') < doc.indexOf('<header') && doc.indexOf('id="consent"') > doc.indexOf('class="skip-link"'), `${at}: the bar is not right after the skip link`);
    assert.ok(doc.indexOf('id="consent"') < doc.indexOf('<main'), `${at}: the bar is inside the content`);
  }
});

test('the bar says one short sentence, with no figure and no em dash, in both languages', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang].consent;
    assert.equal((c.text.match(/[.!?؟]/g) ?? []).length, 1, `${lang}: "${c.text}" is not one sentence`);
    // Three short lines beside the buttons of a phone, with the link after it: a longer one put the buttons on a row of their own, over the buttons of the page.
    assert.ok(c.text.endsWith('.') && c.text.length <= 80, `${lang}: "${c.text}" (${c.text.length})`);
    for (const words of Object.values(c)) assert.ok(!/\d/.test(words) && !words.includes('—'), `${lang}: "${words}"`);
    assert.ok(c.text.includes('Google Analytics'), `${lang}: the bar does not name what it asks about`);
  }
  // Two buttons that say what they do, and an Arabic bar written in Arabic but for the name of the tool.
  assert.deepEqual([db.copy.en.consent.accept, db.copy.en.consent.decline], ['Accept', 'Decline']);
  for (const key of ['label', 'accept', 'decline', 'settings']) assert.ok(!/[A-Za-z]/.test(db.copy.ar.consent[key]), `ar: ${key}`);
});

/** A stylesheet without its comments, and what it says for one selector outside every media query. */
const sheet = (name) => readFileSync(`assets/css/${name}.css`, 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const ruleOf = (css, selector) => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

/* It used to stand in the middle of the foot of the screen, on the laptop
   over the WhatsApp button of the home page. The hero keeps its words and
   buttons at the start of the line, so the far corner is the empty one. */
test('on a wide screen the bar is a small card in the far corner, with two answers of one size', () => {
  const css = sheet('layout');
  const bar = ruleOf(css, '.consent');
  assert.match(bar, /inset-inline-end: 0;/);
  assert.ok(!/inset-inline:|inset-inline-start:/.test(bar), 'the bar is not held in the corner');
  const [, width] = bar.match(/max-inline-size: ([\d.]+)rem;/) ?? [];
  assert.ok(Number(width) <= 25, `the card is ${width}rem wide`);
  assert.match(ruleOf(css, '.consent__actions'), /display: grid;\s+grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(ruleOf(css, '.consent__button'), /min-block-size: 44px;/);
});

/* On a first visit the bar stands over the phone's first screen. It used to
   lie on the buttons of the home page, the one thing that screen is there
   for: so the sentence and both answers share one row, and the home page puts
   its buttons above the paragraph. A phone between the browser's own bars
   shows about 650px. */
test('on a phone the bar is one low row above the tabs and leaves the buttons of the home page in view', () => {
  const phone = sheet('phone');
  const bar = ruleOf(phone, '.consent');
  assert.match(bar, /inset-block-end: calc\(var\(--tabs\) - 1px \+ env\(safe-area-inset-bottom, 0px\)\);/);
  assert.match(bar, /inset-inline: 0;/);
  assert.match(ruleOf(phone, '.consent__inner'), /display: flex;\s+flex-wrap: wrap;/);
  assert.match(ruleOf(phone, '.consent__text'), /flex: 999 1 9rem;/);
  // Both answers keep a full target: no height of their own here, so the 44px of the bar stands.
  assert.ok(!/block-size/.test(ruleOf(phone, '.consent__button').replace(/min-inline-size/g, '')), 'the buttons shrink on a phone');
  // The buttons follow the headline; what comes after them on the screen comes after them in the HTML
  // too, but for the paragraph, which holds nothing that takes focus.
  const older = sheet('responsive').split('@media (max-width: 767px) {')[1].split('\n}\n')[0];
  assert.match(older, /\.hero \.container:has\(> \.hero__name\) \{ display: flex; flex-direction: column; \}/);
  assert.match(older, /\.hero__name ~ \.hero__intro,\s+\.hero__name ~ \.hero__note,\s+\.hero__name ~ \.hero__stack \{ order: 1; \}/);
  for (const lang of LANGS) {
    const hero = html('', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
    assert.ok(hero.includes('<h1 class="hero__name">'), `${lang}: the rule finds no home page`);
    assert.ok(!/<(?:a|button)\b/.test(hero.match(/<p class="hero__intro">[\s\S]*?<\/p>/)[0]), `${lang}: a link in the paragraph the rule moves`);
  }
});

test('every footer links the privacy page and carries the control that reopens the bar, hidden until the script runs', () => {
  for (const { lang, page, at, doc } of everyPage) {
    const c = db.copy[lang];
    const footer = footerOf(doc);
    const mark = page === 'privacy' ? ' aria-current="page"' : '';
    assert.ok(footer.includes(`<li><a href="${pagePath('privacy', lang)}"${mark}>${c.nav.privacy}</a></li>`), `${at}: no link to the privacy page`);
    assert.ok(
      footer.includes(`<li data-consent-settings hidden><button class="footer__button" type="button" data-consent-open aria-controls="consent">${c.consent.settings}</button></li>`),
      `${at}: no cookie settings control`,
    );
  }
});

test('without a tag in the data there is nothing to ask about: no bar and no control', () => {
  const none = { ...db, profile: { ...db.profile, analytics: { tag: null } } };
  for (const lang of LANGS) {
    for (const doc of [TEMPLATES[''](none, lang), TEMPLATES.privacy(none, lang), notFound(none, lang)]) {
      assert.ok(!doc.includes('id="consent"') && !doc.includes('data-consent-open'), lang);
      // The privacy page is still linked from the footer.
      assert.ok(footerOf(doc).includes(`href="${pagePath('privacy', lang)}"`), lang);
    }
  }
});

/* -------------------------------------------------------- the script */

test('the decision loads the tag only for an accepted choice, and asks while there is none', () => {
  assert.equal(CONSENT_KEY, 'nt-analytics-consent');
  assert.deepEqual(decide(null, tag), { ask: true, load: false });
  assert.deepEqual(decide(ACCEPTED, tag), { ask: false, load: true });
  assert.deepEqual(decide(DECLINED, tag), { ask: false, load: false });
  // Anything else under the key is no choice at all: the bar asks again and nothing loads.
  for (const value of ['', 'yes', 'true', 'Accepted', 'accepted ', undefined]) assert.deepEqual(decide(value, tag), { ask: true, load: false }, String(value));
  // An accepted choice loads only a tag that is really an id.
  for (const id of [undefined, '', 'GTM-', 'gtm-abc123', 'UA-1234-1', 'GTM-X"><script>']) assert.equal(decide(ACCEPTED, id).load, false, String(id));
  assert.equal(choiceOf('declined'), DECLINED);
  assert.equal(choiceOf('no'), null);
  // The two forms Analytics hands out.
  assert.equal(tagSource('GTM-TEST123'), 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123');
  assert.equal(tagSource('G-TEST1234'), 'https://www.googletagmanager.com/gtag/js?id=G-TEST1234');
});

/* A stand-in for a link, with what leads.js asks of one: its address and the parts of the page around it. */
function fakeLink(href, { inside = [], section = null } = {}) {
  const link = {
    getAttribute: (name) => (name === 'href' ? href : null),
    closest: (selector) => {
      if (selector === 'a[href]') return link;
      if (selector === 'section[id]') return section ? { id: section } : null;
      return inside.includes(selector) ? {} : null;
    },
  };
  return link;
}

/* A stand-in for the page, with what consent.js and leads.js touch and nothing more. */
function fakePage({ stored = null, id = tag, storage = true } = {}) {
  const values = new Map(stored === null ? [] : [[CONSENT_KEY, stored]]);
  let focused = null;
  const node = (extra = {}) => {
    const listeners = [];
    const n = {
      hidden: false,
      dataset: {},
      addEventListener: (type, fn) => listeners.push([type, fn]),
      click: () => listeners.filter(([type]) => type === 'click').forEach(([, fn]) => fn()),
      focus: () => {
        focused = n;
      },
      ...extra,
    };
    return n;
  };
  const accept = node({ dataset: { consentChoice: ACCEPTED } });
  const decline = node({ dataset: { consentChoice: DECLINED } });
  const bar = node({ hidden: true, dataset: { tag: id }, offsetHeight: 96, querySelectorAll: (q) => (q === '[data-consent-choice]' ? [accept, decline] : []) });
  const opener = node({ dataset: { consentOpen: '' } });
  const item = node({ hidden: true });
  const scripts = [];
  const vars = new Map();
  const heard = [];
  const doc = {
    getElementById: (name) => (name === 'consent' ? bar : null),
    querySelectorAll: (q) => ({ '[data-consent-settings]': [item], '[data-consent-open]': [opener] })[q] ?? [],
    createElement: (name) => ({ name }),
    head: { appendChild: (el) => scripts.push(el) },
    documentElement: { style: { setProperty: (k, v) => vars.set(k, v), removeProperty: (k) => vars.delete(k) } },
    addEventListener: (type, fn) => heard.push([type, fn]),
  };
  const refuse = () => {
    throw new Error('storage is off');
  };
  const win = {
    localStorage: storage ? { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) } : { getItem: refuse, setItem: refuse },
    location: { pathname: '/en/services/whatsapp-ai-assistant', search: '?ref=x', hash: '#pricing' },
  };
  initConsent(doc, win);
  initLeads(doc, win);
  // A click as the document hears it, on a link with this address, inside the
  // fixed parts `inside` names (selectors) and the section with the id `section`.
  const click = (href, { inside = [], section = null } = {}) => {
    const link = fakeLink(href, { inside, section });
    heard.filter(([type]) => type === 'click').forEach(([, fn]) => fn({ target: link }));
  };
  return { win, doc, bar, accept, decline, opener, item, scripts, vars, values, heard, click, focused: () => focused };
}

test('on a page, the bar shows while no choice is stored, and the tag loads only once it is accepted', () => {
  // No choice yet: the bar shows and takes its room at the foot of the page, nothing loads.
  const fresh = fakePage();
  assert.equal(fresh.bar.hidden, false);
  assert.equal(fresh.vars.get('--consent-space'), '96px');
  assert.equal(fresh.scripts.length, 0);
  assert.equal(fresh.win.dataLayer, undefined, 'the tag was started before any choice');
  assert.equal(fresh.item.hidden, false, 'the footer control stays hidden with the script running');

  // Declined on an earlier page: no bar, nothing loads.
  const declined = fakePage({ stored: DECLINED });
  assert.equal(declined.bar.hidden, true);
  assert.deepEqual([declined.scripts.length, declined.win.dataLayer], [0, undefined]);

  // Accepted on an earlier page: no bar, the container loads once, told when the page started.
  const accepted = fakePage({ stored: ACCEPTED });
  assert.equal(accepted.bar.hidden, true);
  assert.deepEqual(accepted.scripts.map((s) => [s.name, s.src, s.async]), [['script', tagSource(tag), true]]);
  assert.equal(accepted.win.dataLayer.length, 1);
  assert.equal(accepted.win.dataLayer[0].event, 'gtm.js');
  assert.equal(typeof accepted.win.dataLayer[0]['gtm.start'], 'number');

  // Something else stored is no choice: the bar asks, nothing loads.
  const odd = fakePage({ stored: 'yes' });
  assert.deepEqual([odd.bar.hidden, odd.scripts.length], [false, 0]);
});

test('declining stores the choice and loads nothing; accepting stores it and loads the tag once', () => {
  const no = fakePage();
  no.decline.click();
  assert.equal(no.values.get(CONSENT_KEY), DECLINED);
  assert.equal(no.bar.hidden, true);
  assert.ok(!no.vars.has('--consent-space'), 'the page keeps the room of a bar that is gone');
  assert.deepEqual([no.scripts.length, no.win.dataLayer], [0, undefined]);

  const yes = fakePage();
  yes.accept.click();
  assert.equal(yes.values.get(CONSENT_KEY), ACCEPTED);
  assert.equal(yes.bar.hidden, true);
  assert.equal(yes.scripts.length, 1);
  // Reopened and accepted again: still one tag on the page.
  yes.opener.click();
  yes.accept.click();
  assert.equal(yes.scripts.length, 1);
});

test('the footer control reopens the bar, takes focus to it and back, and a change to decline holds on the next page', () => {
  const page = fakePage({ stored: ACCEPTED });
  page.opener.click();
  assert.equal(page.bar.hidden, false);
  assert.equal(page.focused(), page.bar, 'focus does not move to the reopened bar');
  page.decline.click();
  assert.equal(page.values.get(CONSENT_KEY), DECLINED);
  assert.equal(page.bar.hidden, true);
  assert.equal(page.focused(), page.opener, 'focus does not return to the control that opened the bar');
  // The next page reads the new choice: no tag again.
  const next = fakePage({ stored: page.values.get(CONSENT_KEY) });
  assert.deepEqual([next.bar.hidden, next.scripts.length], [true, 0]);
});

test('with storage refused, the bar asks on every page and an acceptance holds for the page it was made on', () => {
  const page = fakePage({ storage: false });
  assert.equal(page.bar.hidden, false);
  page.accept.click();
  assert.deepEqual([page.bar.hidden, page.scripts.length], [true, 1]);
  assert.equal(fakePage({ storage: false }).scripts.length, 0);
});

test('a G- stream loads gtag.js and is named, the way Analytics gives it', () => {
  const doc = { createElement: (name) => ({ name }), head: { appendChild: (el) => doc.added.push(el) }, added: [] };
  const win = {};
  assert.equal(loadTag(doc, win, 'G-TEST1234'), true);
  assert.equal(doc.added[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-TEST1234');
  // gtag.js reads the arguments objects themselves.
  assert.deepEqual(win.dataLayer.map((entry) => Object.prototype.toString.call(entry)), ['[object Arguments]', '[object Arguments]']);
  assert.equal(win.dataLayer[0][0], 'js');
  assert.deepEqual([...win.dataLayer[1]], ['config', 'G-TEST1234']);
  // Once per page, and never for something that is not an id.
  assert.equal(loadTag(doc, win, 'G-TEST1234'), false);
  assert.equal(loadTag(doc, {}, 'not-an-id'), false);
  assert.equal(doc.added.length, 1);
});

/* --------------------------------------------------------- lead events */

/* Analytics recorded no lead. A click on WhatsApp, a call or an email is now
   an event, sent only for a visitor who accepted, and it carries the path of
   the page and where the link stands: never the number, the address or the
   first line of the message the WhatsApp link carries. */
test('a link to WhatsApp, a call or an email is a lead event; every other link is none', () => {
  assert.deepEqual(LEAD_EVENTS, { whatsapp: 'whatsapp_click', phone: 'phone_click', email: 'email_click' });
  for (const href of ['https://wa.me/966500000000?text=Hello', 'https://WA.ME/966500000000', 'https://api.whatsapp.com/send?phone=966500000000', 'whatsapp://send?phone=1']) assert.equal(leadEvent(href), 'whatsapp_click', href);
  assert.equal(leadEvent('tel:+966500000000'), 'phone_click');
  assert.equal(leadEvent('mailto:someone@example.com'), 'email_click');
  assert.equal(leadEvent(' MAILTO:someone@example.com '), 'email_click');
  for (const href of ['/en/contact', 'https://www.linkedin.com/in/x/', 'https://example.com/wa.me/', '#pricing', '', null, undefined]) assert.equal(leadEvent(href), null, String(href));

  // Where the link stands: a fixed part of the page first, then the id of its section, else the body.
  assert.deepEqual(LOCATIONS.map(([, name]) => name), ['consent', 'header', 'menu', 'footer', 'hero', 'cta']);
  assert.equal(linkLocation(fakeLink('x', { inside: ['.hero'], section: null })), 'hero');
  assert.equal(linkLocation(fakeLink('x', { inside: ['.site-footer'] })), 'footer');
  assert.equal(linkLocation(fakeLink('x', { inside: ['.site-header'] })), 'header');
  assert.equal(linkLocation(fakeLink('x', { inside: ['.sheet'] })), 'menu', 'the sheet with every page, on a phone');
  assert.equal(linkLocation(fakeLink('x', { inside: ['#consent'] })), 'consent');
  assert.equal(linkLocation(fakeLink('x', { inside: ['.cta'] })), 'cta');
  assert.equal(linkLocation(fakeLink('x', { section: 'pricing' })), 'pricing');
  assert.equal(linkLocation(fakeLink('x', { section: 'questions' })), 'questions');
  assert.equal(linkLocation(fakeLink('x')), 'body');

  // The path alone, and nothing else.
  assert.deepEqual(leadParams('/en/contact', 'hero'), { page_path: '/en/contact', link_location: 'hero' });
  assert.deepEqual(leadParams('/en/contact?x=1#y', 'body'), { page_path: '/en/contact', link_location: 'body' });

  // The parts of the page the selectors name are on every page of the main site.
  for (const { at, doc } of everyPage) {
    for (const part of ['id="consent"', 'class="site-header"', 'class="site-footer"']) assert.ok(doc.includes(part), `${at}: ${part}`);
  }
  // Every way to reach him on a page is one of the three kinds.
  const links = everyPage.flatMap(({ doc }) => [...doc.matchAll(/href="((?:https:\/\/wa\.me|tel:|mailto:)[^"]*)"/g)].map((m) => unescape(m[1])));
  assert.ok(links.length > 100);
  for (const href of links) assert.ok(leadEvent(href), href);
});

test('a click on a way to reach him is sent only once the visitor has accepted, with no personal data', () => {
  const wa = `https://wa.me/966500000000?text=${encodeURIComponent('Hello Nour, about ')}`;
  const sent = (page) => (page.win.dataLayer ?? []).filter((entry) => Object.prototype.toString.call(entry) === '[object Arguments]' && entry[0] === 'event');

  // No choice yet: nothing is defined, loaded or sent, and the click still does what it does.
  const fresh = fakePage();
  fresh.click(wa, { inside: ['.hero'] });
  assert.deepEqual([fresh.win.dataLayer, fresh.win.gtag, fresh.scripts.length, analyticsOn(fresh.win)], [undefined, undefined, 0, false]);

  // Declined: the same.
  const declined = fakePage({ stored: DECLINED });
  declined.click('tel:+966500000000');
  assert.deepEqual([declined.win.dataLayer, declined.scripts.length], [undefined, 0]);

  // Accepted on an earlier page: the container gets the standard gtag, and each click is one event.
  const accepted = fakePage({ stored: ACCEPTED });
  assert.equal(analyticsOn(accepted.win), true);
  assert.equal(typeof accepted.win.gtag, 'function');
  assert.equal(accepted.win.dataLayer.length, 1, 'gtag pushed something before any click');
  accepted.click(wa, { inside: ['.hero'] });
  accepted.click('tel:+966500000000', { section: 'links' });
  accepted.click('mailto:nouraldeentofi@gmail.com', { inside: ['.site-footer'] });
  accepted.click('/en/contact', { inside: ['.hero'] });
  accepted.click('https://www.linkedin.com/in/nouraldeentofi/');
  const events = sent(accepted).map((entry) => [...entry]);
  const path = '/en/services/whatsapp-ai-assistant';
  assert.deepEqual(events, [
    ['event', 'whatsapp_click', { page_path: path, link_location: 'hero' }],
    ['event', 'phone_click', { page_path: path, link_location: 'links' }],
    ['event', 'email_click', { page_path: path, link_location: 'footer' }],
  ]);
  // Nothing personal in any of them: not the number, the address, the message, the query or the fragment.
  assert.ok(!/966|@|Hello|text=|ref=|#/.test(JSON.stringify(events)), JSON.stringify(events));
  // Still one tag on the page: a click loads nothing.
  assert.equal(accepted.scripts.length, 1);

  // Accepted on this page: from then on.
  const now = fakePage();
  now.click(wa);
  now.accept.click();
  now.click(wa, { inside: ['.cta'] });
  assert.deepEqual(sent(now).map((entry) => [...entry][2].link_location), ['cta']);

  // Accepted, then declined on the same page: the tag stays, and nothing more is sent.
  const changed = fakePage({ stored: ACCEPTED });
  changed.opener.click();
  changed.decline.click();
  changed.click(wa, { inside: ['.hero'] });
  assert.equal(sent(changed).length, 0);
  assert.equal(analyticsOn(changed.win), false);

  // With storage refused, an acceptance on the page still counts for that page.
  const refused = fakePage({ storage: false });
  refused.accept.click();
  refused.click('mailto:x@example.com');
  assert.equal(sent(refused).length, 1);
});

test('main.js starts the lead count after the cookie choice, and the privacy page already names it', () => {
  const main = readFileSync('assets/js/main.js', 'utf8');
  assert.match(main, /import \{\n {2}initLeads,\n\} from '\.\/leads\.js';/);
  assert.match(main, /\[initConsent, initLeads, [^\]]*\]\.forEach\(run\);/);
  const script = readFileSync('assets/js/leads.js', 'utf8');
  // One listener on the document; the href is read to decide, and never sent.
  assert.equal((script.match(/addEventListener\(/g) ?? []).length, 1);
  assert.match(script, /win\.gtag\('event', name, leadParams\(win\.location\.pathname, linkLocation\(link\)\)\)/);
  // What the page says Analytics records covers a click on a link.
  assert.match(db.copy.en.privacy.sections.analytics.body[0], /actions such as a click on a link or a download/);
  assert.match(db.copy.ar.privacy.sections.analytics.body[0], /وبأفعال مثل النقر على رابط أو تنزيل ملف/);
  // There is no form that sends anything: the only forms close a dialog, so there is no form event.
  for (const { at, doc } of everyPage) for (const [form] of doc.matchAll(/<form\b[^>]*>/g)) assert.equal(form, '<form method="dialog">', at);
});

test('the markup and the script agree on every name between them', () => {
  const script = readFileSync('assets/js/consent.js', 'utf8');
  const doc = html('', 'en');
  for (const name of ['id="consent"', 'data-tag=', 'data-consent-choice=', 'data-consent-open', 'data-consent-settings']) assert.ok(doc.includes(name), name);
  for (const query of ["getElementById('consent')", 'dataset.tag', "'[data-consent-choice]'", 'dataset.consentChoice', "'[data-consent-open]'", "'[data-consent-settings]'"]) assert.ok(script.includes(query), query);
  // main.js starts it, through run(), as every other part.
  const main = readFileSync('assets/js/main.js', 'utf8');
  assert.match(main, /import \{\n {2}initConsent,\n\} from '\.\/consent\.js';/);
  assert.match(main, /\[initConsent, [^\]]*\]\.forEach\(run\);/);
});

/* The privacy page names what the site keeps in the browser. A new thing kept
   there, or anything sent from the browser, must reach that page first. */
test('what the scripts keep in the browser is what the privacy page names, and they send nothing anywhere', () => {
  const scripts = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.js')) scripts.push(readFileSync(path, 'utf8'));
    }
  };
  walk('assets/js');
  const all = [...scripts, ...everyPage.slice(0, 1).map(({ doc }) => headOf(doc))].join('\n');
  assert.equal((all.match(/localStorage\.setItem\(/g) ?? []).length, 3, 'something new is kept in the browser: say so on the privacy page, then here');
  for (const key of ["'nt-theme'", "'nt-lang'", `'${CONSENT_KEY}'`]) assert.ok(all.includes(key), key);
  assert.ok(!/document\.cookie|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|fetch\(/.test(all), 'a script keeps or sends something the privacy page does not name');
  // And the page names all three, in both languages.
  const device = { en: ['light or dark', 'language', 'cookie choice'], ar: ['الفاتح أو الداكن', 'اللغة', 'اختيارك بشأن ملفات تعريف الارتباط'] };
  for (const lang of LANGS) {
    const text = db.copy[lang].privacy.sections.device.body.join(' ');
    for (const word of device[lang]) assert.ok(text.includes(word), `${lang}: ${word}`);
  }
});

/* --------------------------------------------------------- the page */

test('the privacy page is a page of the site in both languages, in the sitemap, and in no navigation', () => {
  assert.deepEqual(FOOTER_PAGES, ['privacy']);
  assert.ok(!PAGES.includes('privacy'));
  assert.ok(sitePages(db).includes('privacy') && listedPages(db).includes('privacy'));
  const sitemap = files.get('sitemap.xml');
  const llms = buildLlmsTxt(db);
  for (const lang of LANGS) {
    const doc = html('privacy', lang);
    const own = `${site}${pagePath('privacy', lang)}`;
    assert.ok(doc, `${lang}: not written`);
    assert.equal(pageFile('privacy', lang), lang === 'ar' ? 'privacy.html' : 'en/privacy.html');
    assert.ok(sitemap.includes(`<loc>${own}</loc>`), `${lang}: not in the sitemap`);
    // The head of any page meant for search.
    assert.ok(doc.includes(`<link rel="canonical" href="${own}">`), `${lang}: canonical`);
    assert.deepEqual([...doc.matchAll(/<meta name="robots" content="([^"]*)">/g)].map((m) => m[1]), ['max-image-preview:large, max-snippet:-1, max-video-preview:-1']);
    for (const l of LANGS) assert.ok(doc.includes(`<link rel="alternate" hreflang="${l}" href="${site}${pagePath('privacy', l)}">`), `${lang}: hreflang ${l}`);
    assert.ok(doc.includes(`<link rel="alternate" hreflang="x-default" href="${site}${pagePath('privacy', 'en')}">`));
    // Neither the header nor the tab bar names it, on any page; the footer does.
    for (const page of [...PAGES, 'privacy']) {
      const other = html(page, lang);
      for (const nav of other.match(/<nav class="(?:site-nav|mobile-tabs)"[\s\S]*?<\/nav>/g)) assert.ok(!nav.includes(`href="${pagePath('privacy', lang)}"`), `${lang}/${page}: in a navigation`);
    }
    // It is about the site, not about him.
    assert.ok(doc.includes('<meta property="og:type" content="website">'));
  }
  // llms.txt walks the navigation in "Start here", and the privacy page is not part of it.
  assert.ok(!llms.includes('/privacy)'), 'llms.txt lists the privacy page');
});

test('the privacy page is titled and described in its own words, and headed "Privacy"', () => {
  assert.equal(db.copy.en.privacy.title, 'Privacy');
  assert.equal(db.copy.ar.privacy.title, 'الخصوصية');
  for (const lang of LANGS) {
    const doc = html('privacy', lang);
    const c = db.copy[lang];
    assert.deepEqual([...doc.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((m) => m[1]), [c.privacy.title]);
    // The heading is its one name, so there is no line above it.
    assert.equal(c.nav.privacy, c.privacy.title);
    assert.ok(!doc.includes('class="hero__eyebrow"'), `${lang}: a line above the heading says it again`);
    const title = unescape(doc.match(/<title>([^<]*)<\/title>/)[1]);
    const description = unescape(doc.match(/<meta name="description" content="([^"]*)">/)[1]);
    assert.equal(title, c.meta.pages.privacy.title);
    assert.ok(title.length <= TITLE_ROOM && title.endsWith(`| ${db.profile.name[lang]}`), `${lang}: "${title}" (${title.length})`);
    assert.ok(description.length > 40 && description.length <= DESCRIPTION_ROOM && description.includes(db.profile.name[lang]), `${lang}: ${description.length}`);
    for (const text of [title, description]) assert.ok(!/\d/.test(text) && !text.includes('—'), `${lang}: ${text}`);
  }
});

test('the privacy page says its facts from the data: his name, his city, the address to write to and the day it changed', () => {
  for (const lang of LANGS) {
    const doc = html('privacy', lang);
    const p = db.profile;
    const main = doc.slice(doc.indexOf('<main'), doc.indexOf('</main>'));
    const said = textOf(main);
    for (const fact of [p.name[lang], p.location.city[lang], p.location.country[lang], db.copy[lang].consent.settings]) assert.ok(said.includes(fact), `${lang}: ${fact}`);
    // The address is a link, read from the data, and in no paragraph of the copy.
    assert.equal(main.split(`<a href="mailto:${p.email}" dir="ltr">${p.email}</a>`).length - 1, 2, `${lang}: the address to write to`);
    assert.ok(!JSON.stringify(db.copy[lang].privacy).includes(p.email), `${lang}: the address is typed into the copy`);
    // Every placeholder was filled.
    assert.ok(!/[{}]/.test(said), `${lang}: a placeholder is left: ${said.match(/.{0,20}[{}].{0,20}/)?.[0]}`);
    // The day it changed, as the site shows a date.
    assert.ok(main.includes(`<p class="hero__intro hero__updated">${db.copy[lang].privacy.updated} <time datetime="${p.privacyUpdated}">${monthYear(p.privacyUpdated, lang)}</time></p>`), `${lang}: the date`);
  }
});

test('the privacy page is short parts with headings, the same parts in both languages, in plain words', () => {
  for (const lang of LANGS) {
    const parts = db.copy[lang].privacy.sections;
    assert.deepEqual(Object.keys(parts), PRIVACY_SECTIONS, `${lang}: the parts`);
    const doc = html('privacy', lang);
    assert.deepEqual([...doc.matchAll(/<section class="policy__part" id="([^"]*)" data-reveal>\s*<h2>([^<]*)<\/h2>/g)].map((m) => [m[1], unescape(m[2])]), PRIVACY_SECTIONS.map((id) => [id, parts[id].title]), lang);
    for (const id of PRIVACY_SECTIONS) {
      assert.equal(parts[id].body.length, db.copy.en.privacy.sections[id].body.length, `${lang}: ${id} has a different number of paragraphs`);
      assert.ok(parts[id].body.length <= 3, `${lang}: ${id} is not short`);
    }
  }
  // No figure and no em dash anywhere in its words or the bar's.
  for (const lang of LANGS) {
    for (const text of JSON.stringify([db.copy[lang].privacy, db.copy[lang].consent, db.copy[lang].meta.pages.privacy]).match(/"(?:[^"\\]|\\.)*"/g).map((s) => JSON.parse(s))) {
      assert.ok(!/\d/.test(text) && !text.includes('—'), `${lang}: "${text}"`);
    }
  }
});

/* He is one person, and the page claims nothing the site does not do. */
test('the privacy page speaks as one person and promises no more than the site does', () => {
  const words = (lang) => JSON.stringify([db.copy[lang].privacy, db.copy[lang].consent]);
  // No "we": first person singular, as the rest of the site.
  assert.ok(!/\b(?:we|our|ours|us)\b/i.test(words('en')), 'en: "we"');
  assert.ok(!/نحن|لدينا|نستخدم|نحتفظ|نجمع/.test(words('ar')), 'ar: "we"');
  assert.match(words('en'), /\bI use it\b/);
  // No law, no retention period, no officer, no reply time.
  for (const lang of LANGS) {
    assert.ok(!/GDPR|PDPL|CCPA|comply|complian|regulation|law\b|retain|retention|data protection officer|\bDPO\b|within|business days|hours|days|weeks|months|years/i.test(words(lang)), `${lang}: a promise or a law`);
    assert.ok(!/قانون|نظام حماية|الامتثال|متوافق|مسؤول حماية|خلال|يوم|ساعة|أسبوع|شهر|سنة/.test(words(lang)), `${lang}: a promise or a law`);
  }
  // The tools by their names, in Latin letters in both languages.
  for (const name of ['Google Analytics', 'Google Tag Manager', 'Cloudflare']) {
    for (const lang of LANGS) assert.ok(words(lang).includes(name), `${lang}: ${name}`);
  }
});

test('the privacy page carries the slim Person node and its trail, and nothing more', () => {
  for (const lang of LANGS) {
    const nodes = ldNodes(html('privacy', lang));
    assert.deepEqual(nodes.map((n) => n['@type']).sort(), ['BreadcrumbList', 'Person', 'WebSite']);
    const person = nodes.find((n) => n['@type'] === 'Person');
    assert.deepEqual(Object.keys(person).sort(), Object.keys(ldNodes(html('chat', lang)).find((n) => n['@type'] === 'Person')).sort(), `${lang}: not the slim node`);
    const trail = nodes.find((n) => n['@type'] === 'BreadcrumbList').itemListElement;
    assert.deepEqual(trail.map((i) => [i.name, i.item]), [
      [db.copy[lang].nav.home, `${site}${pagePath('', lang)}`],
      [db.copy[lang].nav.privacy, `${site}${pagePath('privacy', lang)}`],
    ]);
  }
});

/* The typefaces are served from the site itself, so no page asks Google for
   one before a visitor has chosen. The stylesheet names only files that are
   there, by addresses that start at the site root, and every page links it. */
test('the fonts come from the site: every file the stylesheet names exists, and no page asks another host', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync('assets/css/fonts.css', 'utf8');
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(urls.length > 0, 'the stylesheet names no file');
  for (const url of urls) {
    assert.match(url, /^\/assets\/fonts\/[a-z0-9-]+\.woff2$/, url);
    const file = fs.readFileSync(url.slice(1));
    assert.equal(file.subarray(0, 4).toString(), 'wOF2', `${url} is not a WOFF2 file`);
  }
  // Nothing left over in the folder, and both families of tokens.css are covered.
  assert.deepEqual(fs.readdirSync('assets/fonts').sort(), [...new Set(urls)].map((u) => u.split('/').pop()).sort());
  for (const family of ['Figtree', 'IBM Plex Sans Arabic']) assert.ok(css.includes(`font-family: '${family}';`), family);
  assert.ok(!/https?:/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'the stylesheet names another host');
  for (const name of ['index.html', 'en/index.html', 'privacy.html', 'en/showcase.html', '404.html']) {
    const doc = fs.readFileSync(name, 'utf8');
    assert.match(doc, /<link rel="stylesheet" href="\/assets\/css\/fonts\.css\?v=[0-9a-f]+">/, `${name}: the fonts stylesheet`);
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(doc), `${name}: asks Google for a font`);
  }
});
