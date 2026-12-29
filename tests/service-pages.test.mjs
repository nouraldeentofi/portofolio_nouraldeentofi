/**
 * A page for each service, at /services/<id>.
 *
 * Asked who builds a WhatsApp assistant or a restaurant site in Saudi
 * Arabia, an assistant cites pages whose title and address are that service.
 * The site had none: its pages sell a whole kind of work, or show one thing
 * he made. These tests hold the service pages to what makes them worth an
 * address, and every sentence on them to the data it stands on: the work
 * behind a claim is a real page and is described by its own data, the
 * questions in the markup are the questions on the page, and no price is
 * typed anywhere but data/showcase.json.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadDb, servicesProblems } from '../scripts/lib/load.mjs';
import { LANGS, PAGES, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildSite, sitePages, listedPages, pageFile } from '../scripts/lib/site.mjs';
import {
  SERVICE_PARENTS,
  TITLE_LIMIT,
  TITLE_ROOM,
  DESCRIPTION_ROOM,
  detailPages,
  detailName,
  detailHeadline,
  detailIndexable,
  servicePages,
  servicesOf,
  servicesFor,
  serviceProofs,
  serviceDemo,
  serviceTitle,
  serviceDescription,
} from '../scripts/lib/details.mjs';
import { OFFERS, websitePrices, homeOffers, PRICES_ANCHOR } from '../scripts/lib/offers.mjs';
import { TEMPLATES } from '../scripts/lib/pages.mjs';
import { whatsappUrl, whatsappFirst } from '../scripts/lib/contact.mjs';
import { serviceMarkupProblems } from '../scripts/lib/gates.mjs';
import { planCards, ROBOTS_INDEXABLE, yearOf } from '../scripts/lib/blocks.mjs';
import { buildLlmsTxt, buildLlmsFullTxt } from '../scripts/lib/llms.mjs';
import { buildApiProfile } from '../scripts/lib/api.mjs';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-11-15T00:00:00+03:00' } };
const site = db.profile.site;
const files = buildSite(db);
const services = servicePages(db);
const html = (page, lang) => files.get(pageFile(page, lang));

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** What a visitor can read: the body, without scripts, tags or screen-reader notes. */
const visibleText = (doc) =>
  unescape(
    doc
      .slice(doc.indexOf('<body'))
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')
      .replace(/<\/?(?:a|em|b|strong)\b[^>]*>/g, '')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ');

/** Every JSON-LD node on a page, flattened out of its @graph. */
const ldNodes = (doc) =>
  [...doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const parsed = JSON.parse(json.replaceAll('<\\/', '</'));
    return parsed['@graph'] ?? [parsed];
  });

const titleOf = (doc) => unescape(doc.match(/<title>([^<]*)<\/title>/)[1]);
const descriptionOf = (doc) => unescape(doc.match(/<meta name="description" content="([^"]*)"/)[1]);
const heroOf = (doc) => unescape(doc.match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
/** One section of a page by its id, unescaped. */
const sectionOf = (doc, id) => unescape(doc.split(`<section class="section" id="${id}">`)[1]?.split('</section>')[0] ?? '');
/** The ids of a page's sections, in order; the hero and the closing block have none. */
const sectionIds = (doc) => [...doc.matchAll(/<section class="(?:section|hero)"(?: id="([^"]*)")?/g)].map((m) => m[1] ?? null);

/* ----------------------------------------------------------- the pages */

test('the five services are in the data, newest first, each belonging to a page that sells its kind of work', () => {
  assert.deepEqual(
    services.map((d) => [d.id, d.parent, d.entry.pricing]),
    [
      ['personal-website', 'showcase', 'plans'],
      ['frontend-developer', 'projects', 'words'],
      ['whatsapp-ai-assistant', 'automation', 'automation'],
      ['restaurant-website', 'showcase', 'plans'],
      ['search-and-ai-visibility', 'showcase', 'words'],
    ],
  );
  // The projects page sells no service of its own words, but its products prove the frontend work.
  assert.deepEqual(SERVICE_PARENTS, ['automation', 'showcase', 'projects']);
  for (const d of services) {
    assert.equal(d.page, `services/${d.id}`);
    for (const lang of LANGS) assert.ok(d.text[lang], `${lang}: ${d.id} has no words`);
  }
  // A service is not a detail page of the list it belongs to: no list page of its own exists.
  assert.ok(!detailPages(db).some((d) => d.page.startsWith('services/')));
});

test('every service page is written in both languages, at its own clean address, and is meant to be found', () => {
  const sitemap = files.get('sitemap.xml');
  const state = JSON.parse(files.get('scripts/lastmod.json'));
  for (const d of services) {
    assert.ok(sitePages(db).includes(d.page) && listedPages(db).includes(d.page), d.page);
    assert.equal(pageFile(d.page, 'ar'), `services/${d.id}.html`);
    assert.equal(pageFile(d.page, 'en'), `en/services/${d.id}.html`);
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const own = `${site}${pagePath(d.page, lang)}`;
      assert.ok(doc, `${at}: not written`);
      assert.ok(doc.includes(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`), at);
      assert.deepEqual([...doc.matchAll(/<meta name="robots" content="([^"]*)">/g)].map((m) => m[1]), [ROBOTS_INDEXABLE], `${at}: one robots meta, open`);
      assert.deepEqual([...doc.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]), [own], `${at}: canonical`);
      const alternates = Object.fromEntries([...doc.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));
      assert.deepEqual(alternates, { [lang]: own, [lang === 'ar' ? 'en' : 'ar']: `${site}${pagePath(d.page, lang === 'ar' ? 'en' : 'ar')}`, 'x-default': `${site}${pagePath(d.page, 'en')}` }, `${at}: hreflang`);
      assert.equal(sitemap.split(`<loc>${own}</loc>`).length - 1, 1, `${at}: the sitemap`);
      assert.ok(state[pagePath(d.page, lang)]?.date, `${at}: not dated`);
      assert.equal((doc.match(/<h1[ >]/g) ?? []).length, 1, `${at}: one heading`);
      assert.ok(!doc.includes('—') && !/>undefined<|href="(null|undefined|)"/.test(doc), at);
    }
  }
});

test('a service page opens with its name, its lead and the two ways to write to him, under a trail through its page', () => {
  for (const d of services) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const c = db.copy[lang];
      const t = d.text[lang];
      const at = `${lang}/${d.page}`;
      const hero = heroOf(doc);

      assert.ok(hero.includes(`<h1>${t.name}</h1>`), `${at}: the heading`);
      assert.ok(hero.includes(`<p class="hero__headline hero__headline--lead">${t.lead}</p>`), `${at}: the lead`);
      assert.ok(hero.indexOf('<h1>') < hero.indexOf('hero__headline--lead'), `${at}: order`);
      // Where he is and in which languages: the line the home page opens with.
      assert.ok(hero.includes(`<p class="hero__eyebrow">${c.home.eyebrow}</p>`), `${at}: the line above the heading`);

      // The same two buttons as the other pages, WhatsApp first in Arabic, with this service's own first line.
      const buttons = [...hero.matchAll(/<a class="(btn(?: btn--ghost)?)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]);
      const contact = pagePath('contact', lang);
      const wa = whatsappUrl(db.profile, t.whatsappText);
      assert.deepEqual(buttons, whatsappFirst(lang) ? [['btn', wa], ['btn btn--ghost', contact]] : [['btn', contact], ['btn btn--ghost', wa]], `${at}: the buttons`);

      // The trail: home, the page it belongs to, then the service, the same in the page and in the markup.
      const trail = [...hero.match(/<nav class="crumbs"[\s\S]*?<\/nav>/)[0].matchAll(/<li(?: aria-current="page")?>(?:<a href="([^"]*)">)?([^<]*)(?:<\/a>)?<\/li>/g)].map((m) => [m[1], m[2]]);
      assert.deepEqual(trail, [[pagePath('', lang), c.nav.home], [pagePath(d.parent, lang), c.nav[d.parent]], [undefined, t.name]], `${at}: the trail`);
      const crumbs = ldNodes(doc).find((n) => n['@type'] === 'BreadcrumbList').itemListElement;
      assert.deepEqual(crumbs.map((s) => [s.item, s.name]), [
        [`${site}${pagePath('', lang)}`, c.nav.home],
        [`${site}${pagePath(d.parent, lang)}`, c.nav[d.parent]],
        [`${site}${pagePath(d.page, lang)}`, t.name],
      ], `${at}: the trail in the markup`);
      // The navigation marks the page it belongs to.
      assert.ok(doc.includes(`<a href="${pagePath(d.parent, lang)}" aria-current="true">${c.nav[d.parent]}</a>`), `${at}: the navigation`);
    }
  }
});

test('the parts of a service page come in one order, each saying what its copy says', () => {
  for (const d of services) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const c = db.copy[lang];
      const t = d.text[lang];
      const at = `${lang}/${d.page}`;
      assert.deepEqual(sectionIds(doc), [null, 'what-you-get', 'how-it-goes', 'work', 'questions', 'pricing', null], `${at}: the parts`);

      const gets = sectionOf(doc, 'what-you-get');
      assert.ok(gets.includes(`<h2>${c.services.getsTitle}</h2>`), at);
      assert.deepEqual([...gets.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]), t.gets, `${at}: what you get`);
      assert.ok(t.gets.length >= 4 && t.gets.length <= 6, `${at}: ${t.gets.length} lines of what you get`);

      const steps = sectionOf(doc, 'how-it-goes');
      assert.ok(steps.includes(`<h2>${c.services.stepsTitle}</h2>`), at);
      const numbered = [...steps.matchAll(/<span class="steps__num" aria-hidden="true">(\d+)<\/span>\s*<p>([^<]*)<\/p>/g)];
      assert.deepEqual(numbered.map((m) => m[2]), t.steps, `${at}: the steps`);
      assert.deepEqual(numbered.map((m) => Number(m[1])), t.steps.map((_, i) => i + 1), `${at}: numbered`);
      assert.ok(t.steps.length >= 3 && t.steps.length <= 4, `${at}: ${t.steps.length} steps`);

      const work = sectionOf(doc, 'work');
      assert.ok(work.includes(`<h2>${c.services.workTitle}</h2>`) && work.includes(`<p class="section__lead">${t.workLead}</p>`), at);

      assert.ok(sectionOf(doc, 'questions').includes(`<h2>${c.services.faqTitle}</h2>`), at);
      // The questions a buyer asks, no more: the WhatsApp page answers eight.
      assert.ok(t.faq.length >= 3 && t.faq.length <= 8, `${at}: ${t.faq.length} questions`);
      assert.equal(new Set(t.faq.map((f) => f.q)).size, t.faq.length, `${at}: a question asked twice`);
      // Fixed prices stand under their own name: "How it is priced" over them sounded like "it depends".
      assert.ok(sectionOf(doc, 'pricing').includes(`<h2>${c.services[d.entry.pricing === 'plans' ? 'plansTitle' : 'pricingTitle']}</h2>`), at);

      // It ends in its own words, or as the page it belongs to does, with the same two buttons as the hero.
      const last = unescape(doc.slice(doc.lastIndexOf('<section'), doc.indexOf('</main>')));
      assert.ok(last.includes('<div class="cta">') && last.includes(`<h2>${t.ctaTitle ?? c[d.parent].ctaTitle}</h2>`) && last.includes(`<p>${t.ctaBody ?? c[d.parent].ctaBody}</p>`), `${at}: the closing block`);
      assert.ok(last.includes(`href="${pagePath('contact', lang)}"`) && last.includes(`href="${whatsappUrl(db.profile, t.whatsappText)}"`), `${at}: its buttons`);
    }
  }
});

/* A buyer who lands here from a search asks for one service. The page used to
   close as its parent does, so a restaurant owner was asked for a LinkedIn
   profile, and every message opened "I am writing from your website about",
   whatever it was about. */
test('a service page closes on its own service, and its WhatsApp message names it', () => {
  const opening = { en: 'Hello Nour, I am writing from your website about ', ar: 'السلام عليكم نور، أكتب لك من موقعك بخصوص ' };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    assert.equal(c.contact.whatsappText, opening[lang]);
    const lines = services.map((d) => d.text[lang].whatsappText);
    for (const line of lines) {
      assert.ok(line.startsWith(opening[lang]) && line.length > opening[lang].length, `${lang}: "${line}"`);
      // It stops where the reader goes on: at a colon and one space.
      assert.match(line, /[^\s:]: $/, `${lang}: "${line}"`);
    }
    assert.equal(new Set(lines).size, services.length, `${lang}: two services send the same line`);
    // No other page sends one of them.
    for (const page of sitePages(db).filter((x) => !x.startsWith('services/'))) {
      const doc = unescape(html(page, lang));
      for (const line of lines) assert.ok(!doc.includes(whatsappUrl(db.profile, line)), `${lang}/${page || 'index'}: "${line}"`);
    }
  }

  // The words a page closes in ask for what that service starts from, as its own steps and answers do.
  const text = (id, lang) => services.find((d) => d.id === id).text[lang];
  assert.match(text('restaurant-website', 'en').ctaBody, /^Send me your restaurant's or shop's Google Maps listing\./);
  assert.match(text('restaurant-website', 'ar').ctaBody, /^أرسل لي رابط مطعمك أو محلك على خرائط غوغل\./);
  assert.match(text('restaurant-website', 'en').steps[0], /^Send me your restaurant's or shop's Google Maps listing\.$/);
  assert.match(text('whatsapp-ai-assistant', 'en').ctaBody, /^Send me the questions your customers repeat/);
  assert.match(text('whatsapp-ai-assistant', 'ar').ctaBody, /^أرسل لي الأسئلة التي يكرّرها عملاؤك/);
  assert.match(text('search-and-ai-visibility', 'en').ctaBody, /^Send me the address of your website\./);
  assert.match(text('search-and-ai-visibility', 'ar').ctaBody, /^أرسل لي رابط موقعك\./);
  assert.match(text('personal-website', 'en').ctaBody, /^Send me the link to your LinkedIn profile/);
  assert.match(text('personal-website', 'ar').ctaBody, /^أرسل لي رابط ملفك الشخصي على LinkedIn/);
  for (const d of services.filter((x) => x.id !== 'personal-website')) {
    for (const lang of LANGS) assert.ok(!/LinkedIn/.test(`${d.text[lang].ctaBody ?? ''}${d.text[lang].whatsappText}`), `${lang}: ${d.id} asks for a LinkedIn profile`);
  }
});

/* An owner who is offered a website tries one before he reads about it, and
   the cards of the work are most of a page further down. */
test('a page that sells websites shows one working, under its first buttons', () => {
  assert.deepEqual(services.filter((d) => serviceDemo(db, d)).map((d) => [d.id, serviceDemo(db, d).id]), [
    ['personal-website', 'alaa-tofi'],
    ['restaurant-website', 'alreem-mashwi'],
  ]);
  for (const d of services) {
    const demo = serviceDemo(db, d);
    for (const lang of LANGS) {
      const at = `${lang}/${d.page}`;
      const hero = heroOf(html(d.page, lang));
      const c = db.copy[lang];
      assert.equal(hero.includes('hero__note'), Boolean(demo), at);
      if (!demo) continue;
      const line = `<p class="hero__note hero__note--after">${c.services.demoLabel} <a href="${demo.url}" target="_blank" rel="noopener noreferrer">${demo.name[lang]}<span class="visually-hidden"> (${c.ui.opensInNewTab})</span></a></p>`;
      // A phone shows its picture in the same link.
      assert.ok(hero.replace(/<img class="only-phone"[^>]*>/, '').includes(line), `${at}: the way to a working site`);
      assert.ok(hero.indexOf('hero__actions') < hero.indexOf('hero__note--after'), `${at}: above the buttons`);
      // The kind of site the page sells, one of the pieces of work it names itself.
      assert.equal(demo.segment, d.entry.segment, at);
      assert.ok(serviceProofs(db, d).some((p) => p.entry === demo), at);
    }
  }
});

/* The work leads to the service, not only the service to the work: a reader
   who lands on one restaurant's site finds the page that sells such a site. */
test('the page of a piece of work leads to the service that offers work like it', () => {
  const reached = new Set();
  for (const d of detailPages(db)) {
    const own = servicesFor(db, d);
    for (const lang of LANGS) {
      const at = `${lang}/${d.page}`;
      const doc = unescape(html(d.page, lang));
      const rows = [...doc.matchAll(/<p class="service-links" data-reveal>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
      assert.equal(rows.length, own.length ? 1 : 0, `${at}: rows`);
      if (!own.length) continue;
      assert.ok(rows[0].startsWith(`<span>${db.copy[lang].detail.wantOne}</span>`), at);
      assert.deepEqual([...rows[0].matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]), own.map((s) => [pagePath(s.page, lang), s.text[lang].name]), at);
      // Right after the entry's own story, before its neighbours and the closing block.
      assert.ok(sectionOf(html(d.page, lang), 'overview').includes('class="service-links"'), `${at}: outside the overview`);
    }
    for (const s of own) reached.add(s.id);
  }
  assert.deepEqual([...reached].sort(), services.map((s) => s.id).sort(), 'a service no piece of work leads to');

  // Every client site of a kind a service sells leads to it, named as a proof or not.
  const of = (kind, id) => servicesFor(db, detailPages(db).find((d) => d.kind === kind && d.id === id)).map((s) => s.id);
  for (const s of db.showcase.sites) {
    const wanted = { people: ['personal-website'], shops: ['restaurant-website'], companies: [] }[s.segment];
    assert.deepEqual(of('site', s.id), s.id === 'gambit-tournaments' ? ['frontend-developer'] : wanted, s.id);
  }
  assert.deepEqual(of('project', 'circle'), ['frontend-developer', 'search-and-ai-visibility']);
  assert.deepEqual(of('system', 'whatsapp-booking'), ['whatsapp-ai-assistant']);
  assert.deepEqual(of('system', 'smart-lead-finder'), []);
  // A service that sells a kind of site proves it with sites of that kind.
  for (const d of services.filter((x) => x.entry.segment)) {
    assert.equal(d.parent, 'showcase', d.id);
    for (const p of serviceProofs(db, d)) assert.equal(p.entry.segment, d.entry.segment, `${d.id}: ${p.id}`);
  }
});

/* ------------------------------------------------- the work behind it */

test('every piece of work a service names is a page on this site, and its card says only what its data says', () => {
  for (const d of services) {
    const proofs = serviceProofs(db, d);
    assert.deepEqual(proofs.map((p) => [p.kind, p.id]), d.entry.proofs.map((p) => [p.kind, p.id]), d.id);
    for (const lang of LANGS) {
      const c = db.copy[lang];
      const at = `${lang}/${d.page}`;
      const work = sectionOf(html(d.page, lang), 'work');
      const cards = work.split('<article data-reveal class="card">').slice(1).map((card) => card.split('</article>')[0]);
      assert.equal(cards.length, proofs.length + (d.text[lang].example ? 1 : 0), `${at}: one card per piece of work`);

      proofs.forEach((p, i) => {
        const card = cards[i];
        const x = p.entry;
        const where = `${at}: ${p.page}`;
        // The page it leads to exists in this language, and the card names it by its name.
        assert.ok(files.has(pageFile(p.page, lang)), `${where}: no page to lead to`);
        assert.ok(card.includes(`<h3 class="card__title"><a href="${pagePath(p.page, lang)}">${detailName(p, lang)}</a></h3>`), `${where}: the title`);
        assert.ok(card.includes(`<span>${yearOf(x.year, lang)}</span>`), `${where}: the year`);
        if (p.kind === 'system') {
          // The status the automation page gives it, what it is and what starts it.
          assert.ok(card.includes(`<span class="status status--${x.status}">${c.ui.status[x.status]}</span><span>${x.kind[lang]}</span>`), `${where}: status and kind`);
          assert.ok(card.includes(`<p class="card__body">${detailHeadline(p, lang)}</p>`), `${where}: headline`);
          assert.ok(card.includes(`<dt>${c.ui.trigger}</dt><dd>${x.trigger[lang]}</dd>`), `${where}: what starts it`);
        } else if (p.kind === 'site') {
          assert.ok(card.includes(`<span>${c.showcase.segments[x.segment]}</span>`) && card.includes(`<p class="card__body">${x.role[lang]}</p>`), `${where}: segment and role`);
          assert.ok(card.includes(`href="${x.url}" target="_blank" rel="noopener noreferrer">${c.ui.visitSite}<`), `${where}: the live site`);
        } else {
          assert.ok(card.includes(`<span>${x.category[lang]}</span>`) && card.includes(`<p class="card__body">${x.role[lang]}</p>`), `${where}: category and role`);
          for (const m of x.metrics ?? []) assert.ok(card.includes(`<span class="proof__value" data-count>${m.value}</span><span class="proof__label">${m.label[lang]}</span>`), `${where}: ${m.value}`);
        }
        // Nothing else: every word of the card is one of the entry's own, or a label of the site.
        const own = [c.ui.status[x.status], x.kind?.[lang], yearOf(x.year, lang), detailName(p, lang), p.kind === 'system' ? detailHeadline(p, lang) : '', c.ui.trigger, x.trigger?.[lang],
          c.showcase.segments[x.segment], x.role?.[lang], c.ui.visitSite, x.category?.[lang], ...(x.metrics ?? []).flatMap((m) => [m.value, m.label[lang]]), c.ui.visitLive, c.ui.visitBeta, c.ui.visitPlay];
        const said = visibleText(`<body>${card}`).trim();
        const rest = own.filter(Boolean).sort((a, b) => b.length - a.length).reduce((text, word) => text.replace(word, ''), said);
        assert.equal(rest.replace(/[\s·]+/g, ''), '', `${where}: the card says more than its data: "${rest.trim()}"`);
      });
    }
  }

  // A proof with no page of its own stops the build: an id that is in no
  // data, a workflow with only a card, and a workflow shown on its product's page.
  const restaurant = services.find((d) => d.id === 'restaurant-website');
  const naming = (kind, id) => ({ ...restaurant, entry: { ...restaurant.entry, proofs: [{ kind, id }] } });
  assert.throws(() => serviceProofs(db, naming('site', 'no-such-site')), /proof site "no-such-site" has no page/);
  assert.throws(() => serviceProofs(db, naming('system', 'crm-lead-cleaner')), /proof system "crm-lead-cleaner" has no page/);
  assert.throws(() => serviceProofs(db, naming('system', 'cv-screener')), /proof system "cv-screener" has no page/);
  assert.throws(() => serviceProofs(db, naming('project', 'alreem-mashwi')), /proof project "alreem-mashwi" has no page/);
  assert.doesNotThrow(() => serviceProofs(db, naming('project', 'cv-screener')));
});

/* The WhatsApp assistant is offered, not shown running for anyone. The work
   behind it says where each part stands: the booking bot on WhatsApp is built
   and tested, the tutor's assistant runs for a client on Telegram, and the
   unified inbox is built and tested. The receipt check, which runs behind a
   website, is no proof of a chat assistant and is not listed. */
test('the WhatsApp page says where each system stands, and claims no WhatsApp assistant running for a client', () => {
  const d = services.find((x) => x.id === 'whatsapp-ai-assistant');
  const byId = Object.fromEntries(serviceProofs(db, d).map((p) => [p.id, p.entry]));
  assert.deepEqual(Object.keys(byId), ['whatsapp-booking', 'teacher-assistant-bot', 'unified-inbox']);
  assert.deepEqual(Object.values(byId).map((w) => w.status), ['built', 'client', 'built']);
  // Of the systems behind it, none that runs for a client is started by WhatsApp.
  for (const w of Object.values(byId).filter((x) => x.status === 'client')) assert.ok(!/WhatsApp/.test(w.trigger.en), `${w.id} runs for a client on WhatsApp: the page may now say so`);
  assert.match(byId['teacher-assistant-bot'].trigger.en, /Telegram/);
  assert.match(byId['whatsapp-booking'].trigger.en, /WhatsApp/);

  for (const lang of LANGS) {
    const work = sectionOf(html(d.page, lang), 'work');
    const c = db.copy[lang];
    assert.equal(work.split(`>${c.ui.status.built}<`).length - 1, 2, `${lang}: the two built systems`);
    assert.equal(work.split(`>${c.ui.status.client}<`).length - 1, 1, `${lang}: the one running for a client`);
  }
  // Its own words promise a service, never a delivery.
  const words = JSON.stringify(d.text.en);
  assert.ok(!/\bclients?\b|\blive with\b|\bdeployed\b|\bdelivered\b|\bin production\b/i.test(words), 'the copy of the WhatsApp page speaks of a delivery');
  assert.ok(!/عميل لدي|سلّمته|يعمل لدى/.test(JSON.stringify(d.text.ar)));
  // It says it is automated when asked, and it hands over a complaint, a payment and a request for a person.
  assert.match(words, /automated/);
  assert.match(words, /complaint, a payment/);
  assert.match(JSON.stringify(d.text.ar), /مساعد آلي/);
});

/* The search ChatGPT itself sent for a WhatsApp assistant was «مستقل تطوير شات
   بوت واتساب ذكاء اصطناعي حجز مواعيد الخبر الدمام الشرقية». The page says those
   things, each once, in sentences, and answers the questions a buyer asks from
   the data alone: no price, no duration, and no client it does not have. */
test('the WhatsApp page says what a buyer searches for, once each, and answers from the data', () => {
  const d = services.find((x) => x.id === 'whatsapp-ai-assistant');
  const ar = d.text.ar;
  const en = d.text.en;
  const said = (t) => [t.lead, ...t.gets, ...t.steps, t.workLead, ...t.faq.flatMap((f) => [f.q, f.a])].join('\n');
  // A whole phrase, with or without the و joined to it: «ويحجز المواعيد» is not «حجز المواعيد».
  const once = (text, phrase) => text.match(new RegExp(`(?<![\\u0621-\\u064A])و?${phrase}(?![\\u0621-\\u064A])`, 'g'))?.length ?? 0;
  for (const phrase of ['حجز المواعيد', 'استقبال الطلبات', 'الرد باللهجة السعودية', 'تحويل المحادثة لموظف', 'الخبر والدمام والمنطقة الشرقية']) {
    assert.equal(once(said(ar), phrase), 1, `ar: «${phrase}» is not said once`);
  }
  // The phrase it was found by stays in the lead, and he is one freelancer who works with the owner.
  assert.match(ar.lead, /^مساعد ذكي على واتساب/);
  assert.match(ar.lead, /مطوّر مستقل، أعمل مباشرة مع أصحاب الأنشطة/);
  assert.match(en.lead, /I am a freelancer and work directly with business owners in Al Khobar, Dammam/);

  // The questions the brief gave, word for word, in Arabic.
  const asked = ar.faq.map((f) => f.q);
  for (const q of ['كم تكلفة شات بوت واتساب بالذكاء الاصطناعي؟', 'هل يشتغل على رقم الواتساب الحالي؟', 'هل يحجز المواعيد ويؤكدها تلقائياً؟', 'ماذا يحدث إذا سأل العميل سؤالاً لا يعرفه المساعد؟', 'كم يستغرق التنفيذ؟']) {
    assert.ok(asked.includes(q), `ar: "${q}" is not asked`);
  }
  // The question about where he works, with the city after its preposition.
  assert.ok(asked.includes('هل تعمل فقط في الخبر والدمام والمنطقة الشرقية؟'));
  const answer = (lang, i) => d.text[lang].faq[i].a;
  const at = (q) => asked.indexOf(q);

  // The price: per project, as the automation page says, with no amount.
  for (const lang of LANGS) assert.ok(!/\d|SAR|ريال/.test(answer(lang, at('كم تكلفة شات بوت واتساب بالذكاء الاصطناعي؟'))), lang);
  assert.match(en.faq[at('كم تكلفة شات بوت واتساب بالذكاء الاصطناعي؟')].a, /^It is priced per project, after I have seen the work\./);
  // Booking: what the WhatsApp Booking Bot does, and the status the data gives it.
  const bot = db.workflows.find((w) => w.id === 'whatsapp-booking');
  for (const lang of LANGS) {
    const a = answer(lang, at('هل يحجز المواعيد ويؤكدها تلقائياً؟'));
    assert.ok(a.toLowerCase().includes(db.copy[lang].ui.status[bot.status].toLowerCase()), `${lang}: the booking answer does not say the bot is "${db.copy[lang].ui.status[bot.status]}"`);
    assert.ok(a.includes(bot.name[lang]) || (lang === 'en' && a.includes(bot.name.en)), `${lang}: the booking answer does not name the bot`);
  }
  assert.match(bot.summary.en, /taps a service, then a time slot, in WhatsApp buttons[\s\S]*Google Calendar[\s\S]*confirmed back on WhatsApp/);
  // Where he works: the cities the websites page names, and the rest remotely.
  const where = answer('ar', at('هل تعمل فقط في الخبر والدمام والمنطقة الشرقية؟'));
  for (const city of ['الخبر', 'الدمام', 'الظهران', 'عن بُعد']) assert.ok(where.includes(city) && db.copy.ar.showcase.where.includes(city), city);
  // How long: no duration, and agreed before he starts.
  assert.match(en.faq[at('كم يستغرق التنفيذ؟')].a, /We agree on it before I start\.$/);
  assert.match(answer('ar', at('كم يستغرق التنفيذ؟')), /ونتّفق عليها قبل أن أبدأ\.$/);

  // Circle's assistant is not live: the page does not name Circle at all.
  for (const lang of LANGS) assert.ok(!visibleText(html(d.page, lang)).includes('Circle') && !JSON.stringify(d.text[lang]).includes('Circle'), `${lang}: Circle on the WhatsApp page`);
});

/* A personal site is proved by the personal sites he built whose pages are
   open to search, and priced by the plans of a website. "Shows up" is said
   with what nobody can promise, in the lead and in the answer about ChatGPT. */
test('the personal website page is proved by the personal sites open to search, and promises no place in a result', () => {
  const d = services.find((x) => x.id === 'personal-website');
  const people = detailPages(db).filter((p) => p.kind === 'site' && p.entry.segment === 'people' && detailIndexable(db, p));
  assert.deepEqual(d.entry.proofs.map((p) => [p.kind, p.id]), people.map((p) => ['site', p.id]), 'the proofs are not the personal sites open to search, in the order of the data');
  assert.ok(people.length >= 3);

  const en = d.text.en;
  const ar = d.text.ar;
  // The heading says "shows up"; the lead says in the same breath what nobody can promise.
  assert.match(en.lead, /Google and AI assistants such as ChatGPT can read it[\s\S]*nobody can promise where it will appear\.$/);
  assert.match(ar.lead, /ليقرأه غوغل ومساعدات الذكاء الاصطناعي مثل ChatGPT[\s\S]*لا يستطيع أن يضمن أين سيظهر\.$/);
  const chatgpt = (t) => t.faq.find((f) => /ChatGPT/.test(f.q)).a;
  assert.match(chatgpt(en), /^Nobody can promise a place in Google's results or a recommendation from ChatGPT/);
  assert.match(chatgpt(ar), /^لا يستطيع أحد أن يضمن لموقعك مرتبة في نتائج غوغل/);
  // What makes it readable is what the second plan includes.
  const second = db.showcase.prices.items[1].includes;
  assert.ok(second.en.some((line) => line.startsWith('Google Search Console')) && chatgpt(en).includes('Google Search Console'));
  assert.ok(second.en.some((line) => line.startsWith('Files that AI assistants such as ChatGPT read')) && chatgpt(en).includes('files that AI assistants such as ChatGPT read'));
  // What it does not say: that they will be found. The page itself says nobody can promise that.
  for (const item of db.showcase.prices.items) for (const line of [...item.includes.en, ...item.includes.ar]) assert.ok(!/find you|finds you|يجدك/.test(line), line);
  // The domain, the hosting and the code are the client's.
  assert.match(en.faq.find((f) => /domain/.test(f.q)).a, /in your own name and your own accounts, and the code is yours after handover\.$/);
  assert.match(ar.faq.find((f) => /الدومين/.test(f.q)).a, /باسمك وفي حساباتك، والكود ملكك بعد التسليم\.$/);
  // What he needs is what the home card asks a person to send.
  assert.match(db.copy.en.home.offers[1].next, /your LinkedIn profile/);
  assert.match(en.faq.find((f) => /need from me/.test(f.q)).a, /^The link to your LinkedIn profile\./);
  // The price is read on the page, never typed.
  for (const lang of LANGS) assert.ok(!/\d/.test(d.text[lang].faq[0].a), lang);
});

/* The frontend page sells what the experience and the projects show, and says
   who built what as each project's page does. */
test('the frontend page is proved by his own work, credits the backend as the data does, and names only listed tools', () => {
  const d = services.find((x) => x.id === 'frontend-developer');
  assert.deepEqual(d.entry.proofs.map((p) => [p.kind, p.id]), [['project', 'dfs-dashboard'], ['project', 'smart-scanner'], ['project', 'cv-screener'], ['project', 'circle'], ['site', 'gambit-tournaments']]);
  const en = d.text.en;
  const ar = d.text.ar;

  // Who built the backend, as the projects say it.
  const role = (id) => db.projects.find((p) => p.id === id).role.en;
  assert.match(role('smart-scanner'), /Laravel backend by a teammate/);
  assert.match(role('cv-screener'), /^Full build: product, frontend, backend, and AI workflows$/);
  const backend = en.faq.find((f) => /backend/.test(f.q)).a;
  assert.match(backend, /I built CV Screener in full: product, frontend, backend and AI workflows\./);
  assert.match(backend, /In Smart Scanner I built the AI engine and the whole frontend, and a teammate built the Laravel backend\./);
  assert.match(ar.faq.find((f) => /الواجهة الخلفية/.test(f.q)).a, /وبنى زميل في الفريق الواجهة الخلفية بـ Laravel/);

  // Every tool the page names is in the skills or in a role's stack.
  const listed = [...db.skills.flatMap((s) => s.items), ...db.experience.flatMap((r) => r.stack)].join(' | ');
  const tools = ['React', 'TypeScript', 'Next.js', 'Tailwind CSS', 'TanStack Query', 'React Hook Form', 'Vitest', 'React Testing Library', 'Playwright', 'OpenAI API', 'n8n', 'Model Context Protocol', 'Laravel'];
  for (const tool of tools) assert.ok(listed.includes(tool), `${tool} is not in the skills or a stack`);
  // In Arabic every Latin name stands out: each is a listed tool, a product or the employer's short name.
  const names = Object.values(ar).flat(2).flatMap((x) => (typeof x === 'string' ? [x] : Object.values(x))).join(' ').match(/[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*(?: [A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*)*/g);
  for (const name of names) assert.ok([...tools, 'CV Screener', 'Smart Scanner', 'DFS', 'API'].includes(name), `ar: "${name}" is not a listed tool or a product`);
  for (const tool of tools) assert.equal(JSON.stringify(en).includes(tool), JSON.stringify(ar).includes(tool), `${tool} is named in one language only`);

  // Where and how he works, as the profile and the freelance role say.
  assert.ok(db.profile.availability.arrangements.en.includes('On-site') && db.profile.availability.arrangements.en.includes('Remote'));
  assert.match(db.experience.find((r) => r.selfEmployed).type.en, /Freelance · On-site and remote/);
  assert.match(en.lead, /on site in the Eastern Province or remotely\.$/);
  assert.match(ar.lead, /حضورياً في المنطقة الشرقية أو عن بُعد\.$/);
  // His title is never "engineer" in Arabic, and the page names no count of years.
  assert.ok(!/مهندس/.test(JSON.stringify(ar)) && !/\byears?\b|سنوات|سنة/i.test(JSON.stringify(d.text)));
  // Priced after a call, in his words.
  assert.deepEqual(en.pricing, ['Priced per project after a short call.']);
  // The closing block is the projects page's, for the reader who came for this work.
  for (const lang of LANGS) {
    const doc = unescape(html(d.page, lang));
    assert.ok(doc.includes(`<h2>${db.copy[lang].projects.ctaTitle}</h2>`), lang);
  }
});

/* What an owner asks before he writes, answered the same way wherever a site is sold. */
test('both pages that sell websites answer the price and who owns the domain, in the same words', () => {
  for (const lang of LANGS) {
    const faq = (id) => services.find((d) => d.id === id).text[lang].faq;
    const personal = faq('personal-website');
    const restaurant = faq('restaurant-website');
    const domain = lang === 'en' ? 'Who owns the domain and the hosting?' : 'لمن يكون الدومين والاستضافة؟';
    assert.equal(restaurant.find((f) => f.q === domain).a, personal.find((f) => f.q === domain).a, `${lang}: the domain`);
    assert.match(restaurant[0].q, lang === 'en' ? /^How much does a restaurant or shop website cost\?$/ : /^كم تكلفة موقع المطعم أو المحل؟$/);
    assert.equal(restaurant[0].a, personal[0].a, `${lang}: the price`);
    assert.ok(!/\d|SAR|ريال/.test(restaurant[0].a), `${lang}: an amount typed into the copy`);
  }
});

/* ------------------------------------------------------- the markup */

test('the questions are in the markup word for word, and the service is described as the page shows it', () => {
  for (const d of services) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const t = d.text[lang];
      const at = `${lang}/${d.page}`;
      const url = `${site}${pagePath(d.page, lang)}`;
      const nodes = ldNodes(doc);
      const text = visibleText(doc);

      // The questions as the page prints them, in order, and in the markup the same.
      const block = sectionOf(doc, 'questions');
      const shown = [...block.matchAll(/<summary><strong>([^<]*)<\/strong><\/summary>\s*<p class="card__body">([^<]*)<\/p>/g)].map((m) => ({ q: m[1], a: m[2] }));
      const asked = t.faq.map(({ q, a }) => ({ q, a }));
      assert.deepEqual(shown, asked, `${at}: the questions on the page`);
      const faq = nodes.filter((n) => n['@type'] === 'FAQPage');
      assert.equal(faq.length, 1, at);
      assert.equal(faq[0].inLanguage, lang);
      assert.deepEqual(faq[0].mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text })), asked, `${at}: the questions in the markup`);
      assert.ok(faq[0].mainEntity.every((q) => q['@type'] === 'Question' && q.acceptedAnswer['@type'] === 'Answer'));

      // One Service, the content of the page, in the shape of the home page's offers.
      const service = nodes.filter((n) => n['@type'] === 'Service');
      assert.equal(service.length, 1, at);
      const s = service[0];
      assert.equal(s['@id'], `${url}#main`);
      assert.ok(doc.includes('<main id="main">'));
      assert.equal(s.name, t.name);
      assert.equal(s.description, t.lead);
      assert.ok(text.includes(s.name) && text.includes(s.description), `${at}: words the page does not show`);
      assert.deepEqual(s.provider, { '@id': `${site}/#nour` });
      assert.deepEqual(s.areaServed, { '@type': 'Country', name: db.profile.location.country[lang] });
      // The page names the country: in Arabic by the short name the line above the heading uses.
      assert.ok(text.includes(s.areaServed.name) || (lang === 'ar' && s.areaServed.name.endsWith('السعودية') && text.includes('السعودية')), `${at}: the country it serves is not on the page`);
      assert.equal(s.url, url);
      assert.deepEqual(s.availableChannel, { '@type': 'ServiceChannel', serviceUrl: url, availableLanguage: ['ar', 'en'] });

      // The Person, the site, the trail, the service and the questions; nothing else, and no price or rating.
      assert.deepEqual(nodes.map((n) => n['@type']).sort(), ['BreadcrumbList', 'FAQPage', 'Person', 'Service', 'WebSite'], at);
      const markup = JSON.stringify(nodes);
      assert.ok(!/"(?:price|priceCurrency|priceRange|priceSpecification|offers|aggregateRating|review)"|"Offer"|LocalBusiness/.test(markup), `${at}: the markup states a price, an offer or a rating`);
      assert.deepEqual(serviceMarkupProblems(doc, url), [], at);
    }
  }
});

/* The gate validate runs on the service pages, fed a page that breaks each rule. */
test('the gate for a service page catches a question that differs, a missing node and a price', () => {
  const d = services.find((x) => x.id === 'whatsapp-ai-assistant');
  const doc = html(d.page, 'en');
  const url = `${site}${pagePath(d.page, 'en')}`;
  assert.deepEqual(serviceMarkupProblems(doc, url), []);

  const q = d.text.en.faq[0].q;
  const reworded = doc.replace(`<summary><strong>${q.replaceAll("'", '&#39;')}</strong></summary>`, '<summary><strong>Something else?</strong></summary>');
  assert.notEqual(reworded, doc);
  assert.match(serviceMarkupProblems(reworded, url).join(), /FAQPage does not ask and answer/);
  const answered = doc.replace(/("text": ")It replies/, '$1It answers');
  assert.notEqual(answered, doc);
  assert.match(serviceMarkupProblems(answered, url).join(), /FAQPage does not ask and answer/);
  assert.match(serviceMarkupProblems(doc.replace('"@type": "Service"', '"@type": "Thing"'), url).join(), /no Service node/);
  assert.match(serviceMarkupProblems(doc, `${url}-elsewhere`).join(), /no Service node/);
  assert.match(serviceMarkupProblems(doc.replace('"@type": "FAQPage"', '"@type": "WebPage"'), url).join(), /FAQPage/);
  assert.match(serviceMarkupProblems(doc.replace('"url": "', '"offers": { "@type": "Offer", "price": "1500" },\n      "url": "'), url).join(), /carries "offers"/);
  assert.match(serviceMarkupProblems(doc.replace('"@type": "BreadcrumbList"', '"@type": "ItemList"'), url).join(), /three-step breadcrumb/);
  assert.match(serviceMarkupProblems(doc.replace('"@type": "Person"', '"@type": "Person", "aggregateRating": {}'), url).join(), /Person carries "aggregateRating"/);
});

/* ------------------------------------------------------ the prices */

test('a service is priced in the words or the plans of the page that sells its kind of work, and no amount is typed into the copy', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const pricing = (id) => sectionOf(html(`services/${id}`, lang), 'pricing');

    // An automation is priced as the automation page says it is, and what a client pays
    // to others is said there too, not only in the answer to a question that is closed.
    assert.ok(pricing('whatsapp-ai-assistant').includes(`<p>${c.automation.pricing}</p>`), `${lang}: the automation sentence`);
    const fees = c.services.pages['whatsapp-ai-assistant'];
    assert.equal(fees.pricing.length, 1, lang);
    assert.ok(fees.pricing[0].includes('Meta') && fees.faq[0].a.endsWith(fees.pricing[0]), `${lang}: the fees are told in two ways`);
    assert.ok(pricing('whatsapp-ai-assistant').includes(`<p>${fees.pricing[0]}</p>`), `${lang}: the fees`);

    // A website, by the plans the websites page prints, each with what it buys:
    // a restaurant's site and a personal site alike.
    for (const id of ['restaurant-website', 'personal-website']) {
      const plans = pricing(id);
      assert.ok(plans.includes(unescape(planCards(db, lang))), `${lang}/${id}: the plans are not the websites page's`);
      for (const p of websitePrices(db, lang)) assert.ok(plans.includes(`<p class="plan__price">${p.price}</p>`) && plans.includes(`<h3 class="card__title">${p.label}</h3>`), `${lang}/${id}: ${p.label}`);
      // The id the home card links to stays on the websites page alone.
      assert.ok(!html(`services/${id}`, lang).includes(`id="${PRICES_ANCHOR}"`), `${lang}/${id}`);
    }

    // Frontend work: priced in its own sentence, after a call, with no amount and no way to the website prices.
    const frontend = pricing('frontend-developer');
    assert.deepEqual(c.services.pages['frontend-developer'].pricing.length, 1);
    for (const line of c.services.pages['frontend-developer'].pricing) assert.ok(frontend.includes(`<p>${line}</p>`), `${lang}: ${line}`);
    assert.ok(!frontend.includes(`#${PRICES_ANCHOR}`) && !/<div class="plans"/.test(frontend) && !/\d/.test(visibleText(`<body>${frontend}`)), `${lang}: the frontend page names a price`);

    // Search and AI visibility: its own sentences and nothing else. It is work on a site
    // that exists, priced after he has seen it, so it names no plan and leads to no price:
    // the owner did not want the client shown beside it tied to an amount.
    const visibility = pricing('search-and-ai-visibility');
    for (const line of c.services.pages['search-and-ai-visibility'].pricing) assert.ok(visibility.includes(`<p>${line}</p>`), `${lang}: ${line}`);
    assert.ok(!visibility.includes(`#${PRICES_ANCHOR}`) && !/\d/.test(visibleText(`<body>${visibility}`)), `${lang}: the visibility page names a price or leads to one`);
    assert.ok(html('showcase', lang).includes(` id="${PRICES_ANCHOR}"`), `${lang}: the link leads nowhere`);
    assert.ok(!/<div class="plans"/.test(visibility) && !/\d/.test(visibleText(`<body>${visibility}`)), `${lang}: an amount on the page about search`);

    // Every amount comes from data/showcase.json: the words of the service pages hold no
    // figure, no price and no delivery time. n8n is a name.
    const all = JSON.stringify(c.services).replace(/n8n/g, '');
    assert.ok(!/\d/.test(all), `${lang}: a figure in the copy of the service pages: ${all.match(/.{0,30}\d.{0,30}/)?.[0]}`);
    assert.ok(!/SAR|ريال/.test(all), `${lang}: a currency in the copy`);
  }
  // The page about search says plainly what nobody can promise, right under what it delivers.
  const note = db.copy.en.services.pages['search-and-ai-visibility'].getsNote;
  assert.match(note, /^Nobody can promise a place in Google's results or a recommendation from an AI assistant\. What I deliver is the list above\.$/);
  assert.match(db.copy.ar.services.pages['search-and-ai-visibility'].getsNote, /لا يستطيع أحد أن يضمن[\s\S]*ما أسلّمه هو القائمة أعلاه\.$/);
  for (const lang of LANGS) {
    const gets = sectionOf(html('services/search-and-ai-visibility', lang), 'what-you-get');
    const note = db.copy[lang].services.pages['search-and-ai-visibility'].getsNote;
    assert.ok(gets.indexOf('</ul>') < gets.indexOf(`<p class="card__body">${note}</p>`), `${lang}: the note is not under the list`);
  }
});

/* ------------------------------------------------- titles and descriptions */

test('a service page is titled by the phrase a buyer types, within the limits, and shares its title and description with no page', () => {
  // Signed with his name only while the whole title fits, as a detail title is.
  const named = (name) => ({ kind: 'service', text: { en: { name } } });
  const sign = ` | ${db.profile.name.en}`;
  const fits = 'x'.repeat(TITLE_ROOM - sign.length);
  assert.equal(serviceTitle(db, named(fits), 'en'), `${fits}${sign}`);
  assert.equal(serviceTitle(db, named(`${fits}x`), 'en'), `${fits}x`);

  const seen = new Map();
  for (const lang of LANGS) {
    for (const page of sitePages(db)) {
      const doc = html(page, lang);
      for (const value of [titleOf(doc), descriptionOf(doc)]) {
        assert.ok(!seen.has(value), `${lang}/${page} and ${seen.get(value)} share "${value}"`);
        seen.set(value, `${lang}/${page}`);
      }
    }
  }
  // A title of its own is printed as it is written, and the heading stays the page's name.
  const own = { ...services[0], text: { en: { name: 'A heading far too long to be a title', title: 'A title' } } };
  assert.equal(serviceTitle(db, own, 'en'), 'A title');
  assert.equal(detailName(own, 'en'), 'A heading far too long to be a title');

  for (const d of services) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const title = titleOf(doc);
      const t = d.text[lang];
      assert.equal(title, serviceTitle(db, d, lang), at);
      assert.ok(title.length <= TITLE_LIMIT, `${at}: ${title.length} characters: ${title}`);
      // Titled by its heading, or by a title of its own given in both languages.
      assert.ok(t.title ? title === t.title : title.startsWith(t.name), `${at}: ${title}`);
      assert.equal(Boolean(d.text.en.title), Boolean(d.text.ar.title), `${d.id}: a title of its own in one language only`);
      // His title is never a rank or another job.
      assert.ok(!/مهندس|\bSenior\b|Technical Lead|Full[- ]Stack/i.test(`${title} ${t.name} ${t.lead}`), `${at}: ${title}`);
      const description = descriptionOf(doc);
      assert.equal(description, serviceDescription(d, lang), at);
      assert.ok(description.length > 40 && description.length <= DESCRIPTION_ROOM, `${at}: ${description.length}`);
      assert.ok(d.text[lang].lead.startsWith(description.replace(/…$/, '')), `${at}: not the lead's own words`);
      assert.equal(unescape(doc.match(/<meta property="og:title" content="([^"]*)">/)[1]), title);
      assert.ok(!/\bagency\b|\bcompany\b|وكالة|شركة تصميم|شركة برمجة/i.test(`${title} ${description}`), `${at}: he is one person`);
    }
  }
  // The headings the briefs gave, as the pages print them.
  assert.deepEqual(services.map((d) => d.text.en.name), [
    'A personal website that shows up on Google and ChatGPT',
    'Freelance frontend developer in Saudi Arabia: React, TypeScript, Next.js, with AI features',
    'WhatsApp AI chatbot that answers your customers and books appointments, for businesses in Saudi Arabia',
    'Restaurant and Shop Websites with WhatsApp Ordering in Al Khobar',
    'Search and AI Visibility: a Website Google and ChatGPT Can Read',
  ]);
  // The Arabic headings, with the conjunction joined to a Latin name as everywhere on the site.
  assert.deepEqual(services.slice(0, 3).map((d) => d.text.ar.name), [
    'موقع شخصي احترافي يظهر في غوغل وChatGPT',
    'مطوّر واجهات أمامية مستقل في السعودية: React وTypeScript وNext.js مع مزايا ذكاء اصطناعي',
    'شات بوت واتساب بالذكاء الاصطناعي يرد على عملائك ويحجز المواعيد',
  ]);
  // The two headings too long for a title have a shorter one; the WhatsApp page has the one buyers type.
  assert.deepEqual(services.filter((d) => d.text.en.title).map((d) => d.id), ['frontend-developer', 'whatsapp-ai-assistant']);
  const whatsapp = services.find((d) => d.id === 'whatsapp-ai-assistant');
  assert.equal(serviceTitle(db, whatsapp, 'ar'), 'شات بوت واتساب بالذكاء الاصطناعي للمحلات والشركات في الخبر والدمام');
  // Signed, it would run past the limit: so his name is left out.
  assert.ok(`${serviceTitle(db, whatsapp, 'ar')} | ${db.profile.name.ar}`.length > TITLE_LIMIT);
  for (const lang of LANGS) {
    assert.match(serviceTitle(db, whatsapp, lang), lang === 'en' ? /WhatsApp AI chatbot[\s\S]*Saudi Arabia/ : /شات بوت واتساب بالذكاء الاصطناعي/);
    assert.match(whatsapp.text[lang].name, lang === 'en' ? /WhatsApp AI chatbot[\s\S]*Saudi Arabia/ : /شات بوت واتساب/);
  }
  assert.match(whatsapp.text.en.lead, /Al Khobar, Dammam/);
});

/* -------------------------------------------------- the ways to them */

test('the pages that sell the work link to each of their services by name, in the order of the data, and no other page does', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    for (const page of PAGES) {
      const doc = unescape(html(page, lang));
      const row = doc.match(/<p class="service-links" data-reveal>([\s\S]*?)<\/p>/)?.[1];
      const own = servicesOf(db, page);
      if (!own.length) {
        assert.equal(row, undefined, `${lang}/${page || 'index'}: a row of services it does not sell`);
        continue;
      }
      assert.ok(row, `${lang}/${page}: no way to its service pages`);
      assert.ok(row.startsWith(`<span>${c.services.linksLabel}</span>`), `${lang}/${page}: the label`);
      assert.deepEqual([...row.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]), own.map((d) => [pagePath(d.page, lang), d.text[lang].name]), `${lang}/${page}`);
    }
    // On the automation page under the services it automates; on the websites page under the
    // plans; on the projects page under the list of the products that prove it.
    const automation = html('automation', lang);
    assert.ok(automation.indexOf('class="service-links"') > automation.indexOf('id="services"') && automation.indexOf('class="service-links"') < automation.indexOf('class="process"'), `${lang}: the row on the automation page`);
    const showcase = html('showcase', lang);
    assert.ok(showcase.indexOf('class="service-links"') > showcase.indexOf('class="plans__where"') && showcase.indexOf('class="service-links"') < showcase.indexOf('id="sites"'), `${lang}: the row on the websites page`);
    const projects = html('projects', lang);
    assert.ok(projects.indexOf('class="service-links"') > projects.lastIndexOf('data-filter-item') && projects.indexOf('class="service-links"') < projects.indexOf('<div class="cta">'), `${lang}: the row on the projects page`);
  }
  assert.deepEqual(servicesOf(db, 'automation').map((d) => d.id), ['whatsapp-ai-assistant']);
  assert.deepEqual(servicesOf(db, 'showcase').map((d) => d.id), ['personal-website', 'restaurant-website', 'search-and-ai-visibility']);
  assert.deepEqual(servicesOf(db, 'projects').map((d) => d.id), ['frontend-developer']);

  // The row is laid out with logical properties only.
  const css = readFileSync('assets/css/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = css.slice(css.indexOf('.service-links {'), css.indexOf('.card__foot {'));
  assert.ok(rules.includes('.service-links {') && rules.includes('flex-wrap: wrap;'));
  assert.ok(!/(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m.test(rules), 'a physical property');
});

/* The home page sells three kinds of work, and each card leads to the service
   pages of its kind: the pages a buyer who searched for one service lands on. */
test('each offer card on the home page names the service pages of its kind of work, from the data', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(OFFERS).map(([id, o]) => [id, o.services])), { automation: 'automation', websites: 'showcase', frontend: 'projects' });
  // Every service page is reached from exactly one card.
  const reached = Object.values(OFFERS).flatMap((o) => servicesOf(db, o.services).map((d) => d.id));
  assert.deepEqual([...reached].sort(), services.map((d) => d.id).sort());

  for (const lang of LANGS) {
    const c = db.copy[lang];
    const home = unescape(html('', lang));
    for (const o of homeOffers(db, lang)) {
      const card = home.split(`id="offer-${o.id}"`)[1].split('</article>')[0];
      const row = card.match(/<p class="service-links service-links--card"><span>([^<]*)<\/span>([\s\S]*?)<\/p>/);
      assert.ok(row, `${lang}/${o.id}: no way to its service pages`);
      assert.equal(row[1], c.services.linksLabel);
      assert.deepEqual([...row[2].matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]), servicesOf(db, o.services).map((d) => [pagePath(d.page, lang), d.text[lang].name]), `${lang}/${o.id}`);
      // Above the button, under the lines of the card.
      assert.ok(card.indexOf('service-links--card') < card.indexOf('class="card__foot"'), `${lang}/${o.id}: the row is below the button`);
    }
  }
  // A service added to the data reaches its card with no other change.
  const more = structuredClone(loaded);
  more.services = [{ ...more.services.find((s) => s.id === 'frontend-developer'), id: 'another-frontend' }, ...more.services];
  for (const lang of LANGS) more.copy[lang].services.pages['another-frontend'] = { ...more.copy[lang].services.pages['frontend-developer'], name: `Another ${lang}` };
  assert.ok(TEMPLATES[''](more, 'en').includes(`<a href="${pagePath('services/another-frontend', 'en')}">Another en</a>`));
});

test('the llms files and the API name every service page, and llms-full.txt says what each page says', () => {
  for (const lang of LANGS) {
    const short = buildLlmsTxt(db, lang);
    const full = buildLlmsFullTxt(db, lang);
    const c = db.copy[lang];
    const section = short.slice(short.indexOf('## A page for each service'), short.indexOf('## Start here'));
    assert.ok(short.indexOf('## What he offers') < short.indexOf('## A page for each service'), `${lang}: llms.txt order`);
    assert.deepEqual(
      section.split('\n').filter((l) => l.startsWith('- [')),
      services.map((d) => `- [${d.text[lang].name}](${site}${pagePath(d.page, lang)}): ${d.text[lang].lead}`),
      `${lang}: llms.txt`,
    );

    const offers = full.slice(full.indexOf('## What he offers'), full.indexOf('## How he works'));
    let from = 0;
    for (const d of services) {
      const t = d.text[lang];
      const at = offers.indexOf(`### ${t.name}\n`);
      assert.ok(at > from, `${lang}: ${d.id} is missing from llms-full.txt, or out of order`);
      from = at;
      const part = offers.slice(at).split('\n### ')[0];
      assert.ok(part.includes(`\n${t.lead}\n`) && part.includes(`**Page.** ${site}${pagePath(d.page, lang)}\n`), `${lang}: ${d.id} lead and page`);
      for (const line of t.gets) assert.ok(part.includes(`\n- ${line}\n`), `${lang}: ${d.id}: ${line}`);
      t.steps.forEach((step, i) => assert.ok(part.includes(`\n${i + 1}. ${step}\n`), `${lang}: ${d.id}: step ${i + 1}`));
      for (const f of t.faq) assert.ok(part.includes(`\n**${f.q}**\n\n${f.a}\n`), `${lang}: ${d.id}: ${f.q}`);
      for (const p of serviceProofs(db, d)) assert.ok(part.includes(`[${detailName(p, lang)}](${site}${pagePath(p.page, lang)})`), `${lang}: ${d.id}: ${p.page}`);
      for (const p of serviceProofs(db, d).filter((x) => x.kind === 'system')) assert.ok(part.includes(`(${c.ui.status[p.entry.status]}, ${p.entry.kind[lang]})`), `${lang}: ${d.id}: the status of ${p.id}`);
      if (d.entry.pricing === 'automation') for (const line of [c.automation.pricing, ...(t.pricing ?? [])]) assert.ok(part.split('\n').includes(line), `${lang}: ${d.id}: priced`);
      if (d.entry.pricing === 'plans') for (const p of websitePrices(db, lang)) assert.ok(part.includes(`- **${p.label}: ${p.price}.** `) && p.includes.every((line) => part.includes(line)), `${lang}: ${d.id}: ${p.label}`);
      if (d.entry.pricing === 'link') assert.ok(part.includes(`${site}${pagePath('showcase', lang)}#${PRICES_ANCHOR}`), `${lang}: ${d.id}: the prices`);
    }
    assert.ok(!short.includes('undefined') && !full.includes('undefined'));
  }

  // The API lists them first, newest work first, then the offers of the home page.
  const api = buildApiProfile(db);
  for (const lang of LANGS) {
    assert.deepEqual(api.services[lang].slice(0, services.length), services.map((d) => ({ title: d.text[lang].name, page: `${site}${pagePath(d.page, lang)}` })), lang);
    assert.deepEqual(api.services[lang].slice(services.length).map((s) => s.title), homeOffers(db, lang).map((o) => o.title), lang);
  }
});

/* "Both options are further down this page", said an answer two screens above
   them, with nothing to tap. */
test('an answer that sends the reader to a part of the page takes them there', () => {
  let found = 0;
  for (const lang of LANGS) {
    for (const d of services) {
      const doc = html(d.page, lang);
      d.text[lang].faq.forEach((f, i) => {
        const row = sectionOf(doc, 'questions').split('<details').slice(1)[i];
        const link = row.match(/<p class="card__go"><a href="#([\w-]+)">([^<]+)<\/a><\/p>/);
        assert.equal(link?.[1], f.to, `${lang}/${d.page}: ${f.q}`);
        if (!f.to) return;
        found += 1;
        assert.ok(doc.includes(`<section class="section" id="${f.to}">`), `${lang}/${d.page}: no part "${f.to}"`);
        // The link carries the heading it leads to.
        assert.ok(sectionOf(doc, f.to).includes(`<h2>${link[2]}</h2>`), `${lang}/${d.page}: "${link[2]}"`);
      });
      // Where the plans are printed, the question about the price leads to them.
      if (d.entry.pricing === 'plans') assert.equal(d.text[lang].faq[0].to, 'pricing', `${lang}/${d.page}`);
    }
  }
  assert.ok(found > 0);
});

/* ----------------------------------------------------- the loader */

test('the loader refuses a service it cannot write whole', () => {
  const data = JSON.parse(readFileSync('data/services.json', 'utf8'));
  const copy = loaded.copy;
  assert.deepEqual(servicesProblems(data, copy), []);

  const one = (change) => {
    const rows = structuredClone(data);
    const words = structuredClone(copy);
    change(rows, words);
    return servicesProblems(rows, words).join('\n');
  };
  assert.match(one((r) => { r[0].id = 'WhatsApp'; }), /an id is lowercase letters/);
  assert.match(one((r) => { r[0].id = 'index'; }), /"index" is reserved by the host/);
  assert.match(one((r) => { r[1].id = r[0].id; }), /the id "personal-website" is used twice/);
  assert.match(one((r) => { r[0].parent = 'contact'; }), /"parent" must be one of automation, showcase, projects/);
  assert.match(one((r, w) => { w.ar.services.pages['frontend-developer'].title = ''; }), /"title" is empty/);
  assert.match(one((r, w) => { delete w.ar.services.pages['frontend-developer'].title; }), /frontend-developer has a "title" in one language only/);
  assert.match(one((r, w) => { delete w.en.services.pages['restaurant-website'].ctaBody; }), /restaurant-website has a "ctaBody" in one language only/);
  assert.match(one((r, w) => { w.ar.services.pages['restaurant-website'].ctaTitle = ' '; }), /"ctaTitle" is empty: leave it out/);
  assert.match(one((r, w) => { delete w.ar.services.pages['restaurant-website'].whatsappText; }), /"whatsappText" is missing or empty/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].whatsappText = 'Hello Nour, about a site:'; }), /"whatsappText" must end with one space/);
  assert.match(one((r) => { r[0].segment = 'persons'; }), /"segment" must be one of people, companies, shops/);
  assert.match(one((r) => { r[0].pricing = 'free'; }), /"pricing" must be one of/);
  assert.match(one((r) => { r[0].proofs = []; }), /"proofs" must name the work/);
  assert.match(one((r) => { r[0].proofs[0].kind = 'workflow'; }), /a proof is \{ "kind"/);
  assert.match(one((r, w) => { delete w.ar.services.pages['restaurant-website']; }), /copy\/ar\.json services\.pages\.restaurant-website: missing/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].steps.push('One more step.'); }), /restaurant-website\.steps has 4 lines in English and 3 in Arabic/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].faq[0].a = ''; }), /"faq" must list questions/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].faq[0].to = 'prices'; }), /"to" must name a part of the page/);
  assert.match(one((r, w) => { delete w.en.services.pages['search-and-ai-visibility'].pricing; delete w.ar.services.pages['search-and-ai-visibility'].pricing; }), /priced by its own words carries them/);
  assert.match(one((r) => { r.pop(); }), /services\.pages has "search-and-ai-visibility", which is not in services\.json/);
  assert.deepEqual(servicesProblems({}, copy), ['services.json: expected an array']);
});

/* ------------------------------------------------- the rules of the site */

test('the words of the service pages keep the rules of the whole site', () => {
  const strings = (node) => (typeof node === 'string' ? [node] : Array.isArray(node) ? node.flatMap(strings) : node && typeof node === 'object' ? Object.values(node).flatMap(strings) : []);
  for (const lang of LANGS) {
    for (const s of strings(db.copy[lang].services)) {
      assert.ok(!s.includes('—'), `${lang}: an em dash in "${s}"`);
      assert.ok(!/\bavailable\b|\bbest\b|\bagency\b|\bour (?:team|company)\b|متاح|الأفضل|أفضل|وكالة/i.test(s), `${lang}: "${s}"`);
    }
  }
  // Arabic writes واتساب, joins و to a Latin word, and keeps every product and tool name in Latin
  // letters; Google itself is غوغل in an Arabic sentence, and its tools keep their names.
  const ar = strings(db.copy.ar.services);
  for (const s of ar) {
    assert.ok(!/WhatsApp|Telegram/.test(s), `ar: "${s}"`);
    assert.ok(!/(?<![ء-ي])و [A-Za-z]/.test(s), `ar: a loose و in "${s}"`);
  }
  const en = strings(db.copy.en.services);
  for (const name of ['Google Search Console', 'Google Analytics', 'Bing Webmaster Tools', 'ChatGPT', 'Google', 'Meta', 'llms.txt', 'HTML']) {
    const said = en.filter((s) => s.includes(name)).length;
    assert.ok(said > 0, `${name} is not named in English, so this proves nothing for it`);
    const named = name === 'Google' ? (s) => /Google|غوغل/.test(s) : (s) => s.includes(name);
    assert.ok(ar.filter(named).length >= said, `ar: "${name}" is named in fewer Arabic lines than English ones`);
  }
  // A name of a page is one name: the link to it says what its heading says.
  for (const d of services) for (const lang of LANGS) assert.equal(detailName(d, lang), d.text[lang].name);
});
