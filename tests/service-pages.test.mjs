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
  servicePages,
  servicesOf,
  serviceProofs,
  serviceTitle,
  serviceDescription,
} from '../scripts/lib/details.mjs';
import { websitePrices, homeOffers, PRICES_ANCHOR } from '../scripts/lib/offers.mjs';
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
      .slice(doc.indexOf('<body>'))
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

test('the three services are in the data, in its order, each belonging to a page that sells its kind of work', () => {
  assert.deepEqual(
    services.map((d) => [d.id, d.parent, d.entry.pricing]),
    [
      ['whatsapp-ai-assistant', 'automation', 'automation'],
      ['restaurant-website', 'showcase', 'plans'],
      ['search-and-ai-visibility', 'showcase', 'words'],
    ],
  );
  assert.deepEqual(SERVICE_PARENTS, ['automation', 'showcase']);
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

      // The same two buttons as the other pages, WhatsApp first in Arabic.
      const buttons = [...hero.matchAll(/<a class="(btn(?: btn--ghost)?)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]);
      const contact = pagePath('contact', lang);
      const wa = whatsappUrl(db.profile, c.contact.whatsappText);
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
      assert.ok(t.faq.length >= 3 && t.faq.length <= 4, `${at}: ${t.faq.length} questions`);
      assert.ok(sectionOf(doc, 'pricing').includes(`<h2>${c.services.pricingTitle}</h2>`), at);

      // It ends as the page it belongs to does, with the same two buttons.
      const last = unescape(doc.slice(doc.lastIndexOf('<section'), doc.indexOf('</main>')));
      assert.ok(last.includes('<div class="cta">') && last.includes(`<h2>${c[d.parent].ctaTitle}</h2>`) && last.includes(`<p>${c[d.parent].ctaBody}</p>`), `${at}: the closing block`);
      assert.ok(last.includes(`href="${pagePath('contact', lang)}"`) && last.includes(`href="${whatsappUrl(db.profile, c.contact.whatsappText)}"`), `${at}: its buttons`);
    }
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
          c.showcase.segments[x.segment], x.role?.[lang], c.ui.visitSite, x.category?.[lang], ...(x.metrics ?? []).flatMap((m) => [m.value, m.label[lang]]), c.ui.visitLive];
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
      assert.deepEqual(shown, t.faq, `${at}: the questions on the page`);
      const faq = nodes.filter((n) => n['@type'] === 'FAQPage');
      assert.equal(faq.length, 1, at);
      assert.equal(faq[0].inLanguage, lang);
      assert.deepEqual(faq[0].mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text })), t.faq, `${at}: the questions in the markup`);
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
  const d = services[0];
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

    // An automation is priced as the automation page says it is.
    assert.ok(pricing('whatsapp-ai-assistant').includes(`<p>${c.automation.pricing}</p>`), `${lang}: the automation sentence`);

    // A website, by the plans the websites page prints, each with what it buys.
    const plans = pricing('restaurant-website');
    assert.ok(plans.includes(unescape(planCards(db, lang))), `${lang}: the plans are not the websites page's`);
    for (const p of websitePrices(db, lang)) assert.ok(plans.includes(`<p class="plan__price">${p.price}</p>`) && plans.includes(`<h3 class="card__title">${p.label}</h3>`), `${lang}: ${p.label}`);
    // The id the home card links to stays on the websites page alone.
    assert.ok(!html('services/restaurant-website', lang).includes(`id="${PRICES_ANCHOR}"`));

    // Search and AI visibility: its own sentences and nothing else. It is work on a site
    // that exists, priced after he has seen it, so it names no plan and leads to no price:
    // the owner did not want the client shown beside it tied to an amount.
    const visibility = pricing('search-and-ai-visibility');
    for (const line of c.services.pages['search-and-ai-visibility'].pricing) assert.ok(visibility.includes(`<p>${line}</p>`), `${lang}: ${line}`);
    assert.ok(!visibility.includes(`#${PRICES_ANCHOR}`) && !/\d/.test(visibleText(`<body>${visibility}`)), `${lang}: the visibility page names a price or leads to one`);
    assert.ok(html('showcase', lang).includes(` id="${PRICES_ANCHOR}"`), `${lang}: the link leads nowhere`);
    assert.ok(!/<div class="plans"/.test(visibility) && !/\d/.test(visibleText(`<body>${visibility}`)), `${lang}: an amount on the page about search`);

    // Every amount comes from data/showcase.json: the words of the service pages hold no figure.
    const all = JSON.stringify(c.services);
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
  for (const d of services) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const title = titleOf(doc);
      assert.equal(title, serviceTitle(db, d, lang), at);
      assert.ok(title.startsWith(d.text[lang].name) && title.length <= TITLE_LIMIT, `${at}: ${title.length} characters: ${title}`);
      const description = descriptionOf(doc);
      assert.equal(description, serviceDescription(d, lang), at);
      assert.ok(description.length > 40 && description.length <= DESCRIPTION_ROOM, `${at}: ${description.length}`);
      assert.ok(d.text[lang].lead.startsWith(description.replace(/…$/, '')), `${at}: not the lead's own words`);
      assert.equal(unescape(doc.match(/<meta property="og:title" content="([^"]*)">/)[1]), title);
      assert.ok(!/\bagency\b|\bcompany\b|وكالة|شركة تصميم|شركة برمجة/i.test(`${title} ${description}`), `${at}: he is one person`);
    }
  }
  // The headings the brief gave, as the pages print them.
  assert.deepEqual(services.map((d) => d.text.en.name), [
    'WhatsApp AI Assistant for Businesses in Saudi Arabia',
    'Restaurant and Shop Websites with WhatsApp Ordering in Al Khobar',
    'Search and AI Visibility: a Website Google and ChatGPT Can Read',
  ]);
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
    // On the automation page under the services it automates; on the websites page under the plans.
    const automation = html('automation', lang);
    assert.ok(automation.indexOf('class="service-links"') > automation.indexOf('id="services"') && automation.indexOf('class="service-links"') < automation.indexOf('class="process"'), `${lang}: the row on the automation page`);
    const showcase = html('showcase', lang);
    assert.ok(showcase.indexOf('class="service-links"') > showcase.indexOf('class="plans__where"') && showcase.indexOf('class="service-links"') < showcase.indexOf('id="sites"'), `${lang}: the row on the websites page`);
  }
  assert.deepEqual(servicesOf(db, 'automation').map((d) => d.id), ['whatsapp-ai-assistant']);
  assert.deepEqual(servicesOf(db, 'showcase').map((d) => d.id), ['restaurant-website', 'search-and-ai-visibility']);

  // The row is laid out with logical properties only.
  const css = readFileSync('assets/css/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = css.slice(css.indexOf('.service-links {'), css.indexOf('.card__foot {'));
  assert.ok(rules.includes('.service-links {') && rules.includes('flex-wrap: wrap;'));
  assert.ok(!/(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m.test(rules), 'a physical property');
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
      if (d.entry.pricing === 'automation') assert.ok(part.includes(`\n${c.automation.pricing}\n`), `${lang}: ${d.id}: priced`);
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
  assert.match(one((r) => { r[1].id = r[0].id; }), /the id "whatsapp-ai-assistant" is used twice/);
  assert.match(one((r) => { r[0].parent = 'contact'; }), /"parent" must be one of automation, showcase/);
  assert.match(one((r) => { r[0].pricing = 'free'; }), /"pricing" must be one of/);
  assert.match(one((r) => { r[0].proofs = []; }), /"proofs" must name the work/);
  assert.match(one((r) => { r[0].proofs[0].kind = 'workflow'; }), /a proof is \{ "kind"/);
  assert.match(one((r, w) => { delete w.ar.services.pages['restaurant-website']; }), /copy\/ar\.json services\.pages\.restaurant-website: missing/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].steps.push('One more step.'); }), /restaurant-website\.steps has 4 lines in English and 3 in Arabic/);
  assert.match(one((r, w) => { w.en.services.pages['restaurant-website'].faq[0].a = ''; }), /"faq" must list questions/);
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
  // Arabic writes واتساب, joins و to a Latin word, and keeps every product and tool name in Latin letters.
  const ar = strings(db.copy.ar.services);
  for (const s of ar) {
    assert.ok(!/WhatsApp|Telegram/.test(s), `ar: "${s}"`);
    assert.ok(!/(?<![ء-ي])و [A-Za-z]/.test(s), `ar: a loose و in "${s}"`);
  }
  const en = strings(db.copy.en.services);
  for (const name of ['Google Search Console', 'Google Analytics', 'Bing Webmaster Tools', 'ChatGPT', 'Google', 'Meta', 'llms.txt', 'HTML']) {
    const said = en.filter((s) => s.includes(name)).length;
    assert.ok(said > 0, `${name} is not named in English, so this proves nothing for it`);
    assert.ok(ar.filter((s) => s.includes(name)).length >= said, `ar: "${name}" is named in fewer Arabic lines than English ones`);
  }
  // A name of a page is one name: the link to it says what its heading says.
  for (const d of services) for (const lang of LANGS) assert.equal(detailName(d, lang), d.text[lang].name);
});
