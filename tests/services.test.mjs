/**
 * The pages as service pages.
 *
 * Search Console showed no impressions for any search about what he does,
 * because no page said it in the words people type: the headings were nav
 * labels and the phrases with real demand were nowhere in visible text. These
 * tests hold each page to what it now has to say, and hold every sentence of
 * it to the data it is built on.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadDb } from '../scripts/lib/load.mjs';
import { TEMPLATES, notFound } from '../scripts/lib/pages.mjs';
import { headMeta, monthYear, periodWords, tagsOf, homeProofFigures, quoteExcerpt } from '../scripts/lib/blocks.mjs';
import { phoneDigits, phoneDisplay, whatsappUrl, whatsappFirst } from '../scripts/lib/contact.mjs';
import { servicesLd } from '../scripts/lib/jsonld.mjs';
import { OFFERS, OFFER_PARTS, SERVICE_SYSTEMS, PRICES_ANCHOR, homeOffers, automationServices, websitePrices } from '../scripts/lib/offers.mjs';
import { PAGES, LANGS, pagePath } from '../scripts/lib/sitemap.mjs';
import { byCompany } from '../scripts/lib/experience.mjs';
import { buildSite, sitePages, pageFile } from '../scripts/lib/site.mjs';
import { projectHref, systemHref } from '../scripts/lib/details.mjs';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-11-15T00:00:00+03:00' } };

const page = (name, lang, data = db) => TEMPLATES[name](data, lang);

/** Every JSON-LD node on a page, flattened out of its @graph. */
function ldNodes(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const parsed = JSON.parse(json.replaceAll('<\\/', '</'));
    return parsed['@graph'] ?? [parsed];
  });
}

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** What a visitor can read: the body, without scripts, tags or attributes. */
function visibleText(html) {
  return unescape(
    html
      .slice(html.indexOf('<body'))
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ');
}

const h1Of = (html) => unescape(html.match(/<h1[^>]*>([^<]*)<\/h1>/)[1]);
const titleOf = (head) => unescape(head.match(/<title>([^<]*)<\/title>/)[1]);
const descriptionOf = (head) => unescape(head.match(/<meta name="description" content="([^"]*)"/)[1]);

/** The ids of the page's sections, in order; the hero has none. */
const sectionIds = (html) => [...html.matchAll(/<section class="(?:section|hero)"(?: id="([^"]*)")?/g)].map((m) => m[1] ?? null);

/* ------------------------------------------------ titles and descriptions */

/* Each phrase is one people type into Google in Saudi Arabia. A title that
   loses it goes back to ranking for nothing. */
test('titles and descriptions carry the words people search for', () => {
  const expected = {
    en: {
      '': ['n8n automation', 'WhatsApp and Telegram bots', 'Arabic invoice extraction', 'Al Khobar, Saudi Arabia'],
      about: ['AI Engineer in Al Khobar'],
      work: ['Frontend Developer', 'React', 'project manager and colleagues'],
      projects: ['AI Products', 'Web Apps', 'Free Browser Tools', 'invoice reading', 'CV screening'],
      showcase: ['Website Design in Al Khobar and Dammam', 'Independent web developer', 'restaurants', 'Dhahran'],
      automation: ['n8n Developer', 'AI Automation in Saudi Arabia', 'Google review replies', 'CV screening'],
      contact: ['Hire Nour Aldeen Tofi', 'full-time role', 'WhatsApp'],
    },
    ar: {
      '': ['أتمتة الأعمال', 'بوتات واتساب وتيليجرام', 'قراءة الفواتير العربية', 'في الخبر بالسعودية'],
      about: ['في الخبر بالسعودية'],
      work: ['مطوّر واجهات أمامية', 'مدير مشروعه وزملائه'],
      projects: ['منتجات ذكاء اصطناعي', 'تطبيقات ويب', 'أدوات مجانية', 'قراءة الفواتير', 'فرز السير الذاتية'],
      showcase: ['تصميم مواقع في الخبر والدمام', 'مطوّر مواقع مستقل', 'المطاعم', 'المنطقة الشرقية'],
      automation: ['مطوّر n8n', 'أتمتة الأعمال بالذكاء الاصطناعي', 'الرد على تقييمات غوغل', 'فرز السير الذاتية'],
      // "واعمل معه" speaks to a client and to an employer alike. The title
      // used to end in an order to employ him, which read as a plea and
      // told a business owner the page was not for him.
      contact: ['اعمل معه', 'فرص العمل بدوام كامل', 'واتساب'],
    },
  };

  for (const lang of LANGS) {
    for (const [name, phrases] of Object.entries(expected[lang])) {
      const head = headMeta(db, name, lang);
      const both = `${titleOf(head)} ${descriptionOf(head)}`;
      for (const phrase of phrases) assert.ok(both.includes(phrase), `${lang}/${name || 'index'}: "${phrase}" is missing from the title and description`);
    }
  }
});

/* Each product has a page of its own, whose title opens with its name. The
   list page describes the collection and leaves the names to those pages:
   named in its title too, it competed with them for the same search. */
test('the projects list is titled as a collection, and names no product its own page is titled by', () => {
  for (const lang of LANGS) {
    const head = headMeta(db, 'projects', lang);
    const title = titleOf(head);
    const description = descriptionOf(head);
    for (const p of db.projects) {
      assert.ok(!title.includes(p.name) && !description.includes(p.name), `${lang}: the list page names ${p.name} in its title or description`);
    }
    assert.ok(title.length <= 65, `${lang}: "${title}" is ${title.length} characters`);
    assert.ok(title.endsWith(`| ${db.profile.name[lang]}`), `${lang}: "${title}"`);
    assert.ok(description.includes(db.profile.name[lang]), `${lang}: the description does not say whose they are`);
    assert.ok(!/\d/.test(`${title} ${description}`.replace(/n8n/g, '')) && !`${title} ${description}`.includes('—'), `${lang}: a figure or an em dash`);
  }
  // The same kinds of thing, in the same order, in both languages.
  const kinds = (text, words) => words.map((w) => text.indexOf(w));
  const en = kinds(db.copy.en.meta.pages.projects.description, ['invoice reading', 'CV screening', 'web scraping', 'e-invoicing']);
  const ar = kinds(db.copy.ar.meta.pages.projects.description, ['قراءة الفواتير', 'فرز السير الذاتية', 'سحب بيانات المواقع', 'الفوترة الإلكترونية']);
  for (const order of [en, ar]) assert.ok(order.every((at, i) => at > 0 && (i === 0 || order[i - 1] < at)), `the kinds are not all there, in order: ${order}`);
});

/* A title is cut at about seventy characters, and on these two pages the
   part that went missing was his name. */
test('the English work and showcase titles fit, and end with his name', () => {
  for (const name of ['work', 'showcase']) {
    const title = titleOf(headMeta(db, name, 'en'));
    assert.ok(title.length <= 70, `en/${name}: ${title.length} characters`);
    assert.ok(title.endsWith(`| ${db.profile.name.en}`), `en/${name}: "${title}"`);
  }
});

/* The work page is the one recruiters read, and a recruiter can check this
   sentence against LinkedIn. It may say "managers" only while the data
   records more than one person who managed him. */
test('the work description claims no more managers than the recommendations show', () => {
  const managers = db.testimonials.filter((t) => /managed him directly/.test(t.relationship.en));
  assert.ok(managers.length >= 1, 'no recommendation is from a manager, but the description says one is');
  if (managers.length < 2) {
    assert.ok(!/\bmanagers\b/i.test(db.copy.en.meta.pages.work.description), 'en: "managers", with one manager in the data');
    assert.ok(!/مديرين|مديريه|مدراء/.test(db.copy.ar.meta.pages.work.description), 'ar: managers in the plural, with one manager in the data');
  }
});

/* He is one person. A page that calls him a company or an agency promises
   something a client will not find. */
test('nothing calls him a company or an agency', () => {
  const files = buildSite(db);
  for (const lang of LANGS) {
    for (const name of sitePages(db)) {
      const html = files.get(pageFile(name, lang));
      const said = `${titleOf(html)} ${descriptionOf(html)} ${h1Of(html)}`;
      assert.ok(!/\bagency\b|\bweb design company\b|وكالة|شركة تصميم|شركة برمجة/i.test(said), `${lang}/${name || 'index'}: ${said}`);
    }
  }
});

/* The bare word "الخبر" also means "the news". Written with its preposition
   and next to a place nobody mistakes, it can only be the city. Only the whole
   word is the city: «الخبراء» (experts) and «الخبرة» (experience) begin with
   the same letters and are other words. */
test('in Arabic the city is never a bare word a search engine could read as "the news"', () => {
  const c = db.copy.ar;
  const strings = [
    ...Object.values(c.meta.pages).flatMap((p) => [p.title, p.description]),
    c.work.lead,
    c.showcase.lead,
    c.showcase.where,
    c.automation.lead,
    c.home.intro,
    c.home.availability,
    // Every word of the service pages: a heading there is a page title too.
    ...JSON.stringify(c.services).match(/"(?:[^"\\]|\\.)*"/g).map((s) => JSON.parse(s)),
  ];
  assert.ok(strings.some((s) => s === c.services.pages['restaurant-website'].name), 'the service pages are not read');
  const city = /(?<![\u0621-\u064A])(?:[وب]|في )?الخبر(?![\u0621-\u064A])/;
  assert.ok(city.test('في الخبر') && city.test('بالخبر') && !city.test('للمهنيين والخبراء') && !city.test('سنوات الخبرة'));
  for (const s of strings.filter((x) => city.test(x))) {
    assert.match(s, /(في|ب)الخبر|في الخبر/, `the city has no preposition in: ${s}`);
    assert.match(s, /الدمام|المنطقة الشرقية|السعودية/, `the city stands alone in: ${s}`);
  }
});

/* ---------------------------------------------------------------- headings */

test('every page heading says what the page is, not what the nav calls it', () => {
  const h1 = {
    en: {
      about: 'About Nour Aldeen Tofi',
      work: 'Experience and recommendations',
      projects: 'AI products and web apps I have worked on',
      showcase: 'Websites I design and build',
      automation: 'n8n and AI automation for businesses',
      contact: 'Contact Nour Aldeen Tofi',
    },
    ar: {
      about: 'عن نور الدين طفي',
      work: 'الخبرة والتوصيات',
      projects: 'منتجات ذكاء اصطناعي وتطبيقات ويب من أعمالي',
      showcase: 'مواقع أصمّمها وأبرمجها',
      automation: 'أتمتة الأعمال بالذكاء الاصطناعي وn8n',
      contact: 'تواصل مع نور الدين طفي',
    },
  };

  for (const lang of LANGS) {
    for (const [name, heading] of Object.entries(h1[lang])) {
      const html = page(name, lang);
      // "I" is held to its verb by a space that does not break.
      assert.equal(h1Of(html).replace(/\u00a0/g, ' '), heading, `${lang}/${name}`);
      assert.notEqual(heading, db.copy[lang].nav[name], `${lang}/${name}: the heading is the nav label again`);
      // The nav keeps its short label: the two are separate keys on purpose.
      assert.ok(html.includes(`aria-current="page">${db.copy[lang].nav[name]}</a>`), `${lang}/${name}: the nav label changed`);
    }
  }
});

test('a page whose heading opens with its nav label does not print the label above it', () => {
  for (const lang of LANGS) {
    for (const name of PAGES.filter((p) => p !== '')) {
      const html = page(name, lang);
      const eyebrow = html.match(/<p class="hero__eyebrow">([^<]*)<\/p>/)?.[1];
      if (eyebrow) assert.ok(!h1Of(html).startsWith(unescape(eyebrow)), `${lang}/${name}: "${eyebrow}" is said twice`);
    }
  }
});

test('the service pages open with a lead that says who he is and where', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    for (const name of ['work', 'showcase', 'automation']) {
      const hero = page(name, lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
      assert.ok(unescape(hero).includes(`<p class="hero__headline hero__headline--lead">${c[name].lead}</p>`), `${lang}/${name}: the lead is not in the hero`);
      assert.ok(c[name].lead.includes(db.profile.location.city[lang]), `${lang}/${name}: the lead does not name his city`);
    }
  }
});

/* "Available immediately" is a claim about today. On the work page it is a
   line of its own, shown by the same rule as the home hero, and it is not in
   the lead or the search snippet, which would keep saying it after the data
   stopped. */
test('the work hero says he is available, only while the data says so', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const hero = page('work', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
    const note = `<p class="hero__note">${c.work.availability}</p>`;
    assert.ok(hero.includes(note), `${lang}: no availability line`);
    assert.ok(hero.indexOf('hero__headline--lead') < hero.indexOf(note), `${lang}: the line is above the lead`);

    for (const availability of [{ ...db.profile.availability, openToWork: false }]) {
      const busy = page('work', lang, { ...db, profile: { ...db.profile, availability } });
      assert.ok(!busy.includes('hero__note'), `${lang}: says available when the data does not`);
    }
  }
});

/* Copy that says "available now" outside the keys the data switches on and
   off. The home and work hero lines and the contact badge are gated; anything
   else found here has to be reworded by hand the day he is no longer free. */
const AVAILABLE_NOW = /available immediately|available now|متاح فوراً|متاح الآن|متاح للعمل فوراً/i;
const GATED_KEYS = new Set(['home.availability', 'work.availability', 'contact.availableNow']);

function ungatedAvailabilityClaims(copy) {
  const found = [];
  const walk = (node, path) => {
    if (typeof node === 'string') {
      if (AVAILABLE_NOW.test(node) && !GATED_KEYS.has(path)) found.push(path);
    } else if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(copy, '');
  return found;
}

test('no fixed sentence says he is available once the data says he is not', () => {
  const { openToWork } = db.profile.availability;
  for (const lang of LANGS) {
    const claims = ungatedAvailabilityClaims(db.copy[lang]);
    // The work lead and its search snippet are read by recruiters first, so
    // they never carry the claim, whatever the data says.
    assert.ok(!claims.some((p) => p === 'work.lead' || p.startsWith('meta.pages.work.')), `${lang}: ${claims}`);
    if (!openToWork) assert.deepEqual(claims, [], `${lang}: the data says he is not available, and these still say he is`);
  }
  // The detector does find a sentence that says it.
  assert.deepEqual(ungatedAvailabilityClaims({ a: { b: ['He is available immediately.'] }, home: { availability: 'Available now.' } }), ['a.b[0]']);
  assert.deepEqual(ungatedAvailabilityClaims({ x: 'وهو متاح للعمل فوراً.' }), ['x']);
});

/* ---------------------------------------------------------- automation page */

test('the automation page says what he automates before it lists the systems', () => {
  for (const lang of LANGS) {
    const html = page('automation', lang);
    const c = db.copy[lang].automation;
    assert.deepEqual(sectionIds(html).slice(0, 3), [null, 'services', 'systems'], `${lang}: section order`);

    const block = html.split('id="services"')[1].split('</section>')[0];
    const text = unescape(block);
    assert.ok(text.includes(`<h2>${c.servicesTitle}</h2>`));
    assert.equal(block.split('<article').length - 1, c.services.length);
    for (const s of c.services) {
      assert.ok(text.includes(`<h3 class="card__title">${s.title}</h3>`), `${lang}: ${s.id} has no heading`);
      assert.ok(text.includes(s.body), `${lang}: ${s.id} has no body`);
    }

    // The process is a list a reader can count, in the order it happens.
    assert.ok(text.includes(c.processTitle));
    const steps = block.match(/<ol class="steps steps--row">[\s\S]*?<\/ol>/)[0];
    assert.deepEqual([...steps.matchAll(/<p>([^<]*)<\/p>/g)].map((m) => unescape(m[1])), c.process);
  }
});

/* A service card is a claim in plain words. Each one names the systems that
   back it, and links each to where it is read in full: its own page, the
   page of the product it runs, or, for one that has neither, its card
   further down this page. */
test('every automation service is backed by systems that exist, and links to them', () => {
  assert.deepEqual(db.copy.en.automation.services.map((s) => s.id), db.copy.ar.automation.services.map((s) => s.id));
  assert.deepEqual(db.copy.en.automation.services.map((s) => s.id).sort(), Object.keys(SERVICE_SYSTEMS).sort());

  const known = new Set(db.workflows.map((w) => w.id));
  for (const [service, ids] of Object.entries(SERVICE_SYSTEMS)) {
    assert.ok(ids.length > 0, `${service} is backed by nothing`);
    for (const id of ids) assert.ok(known.has(id), `${service} points at "${id}", which is not in workflows.json`);
  }

  for (const lang of LANGS) {
    const html = page('automation', lang);
    for (const s of automationServices(db, lang)) {
      const card = html.split(`id="service-${s.id}"`)[1].split('</article>')[0];
      for (const w of s.systems) {
        assert.ok(unescape(card).includes(`<a href="${systemHref(db, w, lang)}">${w.name[lang]}</a>`), `${lang}: ${s.id} does not link to ${w.id}`);
        assert.ok(html.includes(` id="${w.id}"`), `${lang}: the card of ${w.id} is not on the page`);
      }
    }
    // All three kinds of address occur, so each is exercised.
    const links = automationServices(db, lang).flatMap((s) => s.systems.map((w) => systemHref(db, w, lang)));
    assert.ok(links.includes(pagePath('automation/whatsapp-booking', lang)), `${lang}: a system with a page of its own`);
    assert.ok(links.includes(`${pagePath('projects/cv-screener', lang)}#automation`), `${lang}: an engine shown on its product's page`);
    assert.ok(links.includes(`${pagePath('automation', lang)}#crm-lead-cleaner`), `${lang}: a system with only a card`);
    assert.ok(!/<ul class="card__links">[\s\S]*?href="#/.test(html.split('id="services"')[1].split('</section>')[0]), `${lang}: a service still links to a bare fragment`);
  }
});

/* What each sentence promises, checked against what the data says the
   system does. If a system changes, the sentence has to change with it. */
test('the service sentences match what the systems in the data do', () => {
  const w = Object.fromEntries(db.workflows.map((x) => [x.id, x]));
  const says = (id, pattern) => assert.match(JSON.stringify([w[id].summary.en, w[id].highlights.en, w[id].outcome.en]), pattern, `${id} no longer says ${pattern}`);

  says('smart-scanner-pipeline', /photo or a PDF/);
  says('smart-scanner-pipeline', /handwritten Arabic/);
  says('smart-scanner-pipeline', /line items/);
  says('whatsapp-booking', /WhatsApp buttons/);
  says('teacher-assistant-bot', /tools under strict business rules rather than guessing/);
  says('google-review-reply', /owner on Telegram/);
  says('unified-inbox', /every channel/);
  says('unified-inbox', /sender's own dialect/);
  says('cv-screener', /quoted evidence/);
  says('universal-web-scraper', /spreadsheet/);
  says('smart-lead-finder', /[Pp]rioritisation scoring/);
  says('crm-lead-cleaner', /reason on every rejection/);

  const scanner = db.projects.find((p) => p.id === 'cv-screener');
  assert.match(scanner.built.en, /Arabic and English/, 'CV Screener no longer says it handles both languages');
});

/* CV Screener runs on four n8n workflows. Its page printed "3 n8n AI
   workflows" above an engine card that said four, and the Arabic summary
   counted three agents. The figure is the engine's own count, and the
   summary says what the agents do without counting them. */
test('CV Screener counts its workflows one way', () => {
  const engine = db.workflows.find((w) => w.id === 'cv-screener');
  const figure = db.projects.find((p) => p.id === 'cv-screener').metrics.find((m) => m.label.en === 'n8n AI workflows');
  assert.equal(engine.workflowCount, 4);
  assert.equal(figure.value, String(engine.workflowCount));
  assert.ok(!/\bthree\b|الثالث|ثلاث/i.test(`${engine.summary.en} ${engine.summary.ar}`), 'the summary counts three again');
});

test('an unknown service or offer stops the build instead of rendering a dead card', () => {
  const withService = structuredClone(loaded);
  withService.copy.en.automation.services[0].id = 'nope';
  assert.throws(() => page('automation', 'en', withService), /unknown service "nope"/);

  const withOffer = structuredClone(loaded);
  withOffer.copy.ar.home.offers[0].id = 'nope';
  assert.throws(() => page('', 'ar', withOffer), /unknown offer "nope"/);
});

/* ------------------------------------------------------------ showcase page */

/* The offer is told as plans, one per price, so what a price buys is read
   with the price. The section is headed by what a client gets, the plans
   follow, and where he works closes it as a short block of its own. */
test('the showcase says what a client gets and where he works, above the gallery', () => {
  for (const lang of LANGS) {
    const html = page('showcase', lang);
    const c = db.copy[lang].showcase;
    assert.deepEqual(sectionIds(html).slice(0, 3), [null, 'offer', 'sites'], `${lang}: section order`);

    const block = unescape(html.split('id="offer"')[1].split('</section>')[0]);
    const at = (s) => block.indexOf(s);
    const heading = at(`<h2>${c.offerTitle}</h2>`);
    const plans = at(`<div class="plans" id="${PRICES_ANCHOR}">`);
    const where = at(`<h3 class="card__title">${c.whereTitle}</h3>`);
    assert.ok(heading > 0 && heading < plans && plans < where, `${lang}: the heading, the plans, then where he works`);
    assert.equal((block.match(/<h2[ >]/g) ?? []).length, 1, `${lang}: one heading for the section`);
    assert.ok(block.slice(where).includes(`<p class="card__body">${c.where}</p>`), `${lang}: where he works`);
    // Every line of the offer is in a plan now: no list stands outside them.
    const outside = block.slice(0, plans) + block.slice(block.indexOf('</div>', block.lastIndexOf('</article>')));
    assert.ok(!outside.includes('<li>'), `${lang}: a list outside the plans`);
    assert.ok(!('offer' in c), `${lang}: showcase.offer is back in the copy`);
  }
  for (const city of ['Al Khobar', 'Dammam', 'Dhahran']) assert.ok(db.copy.en.showcase.where.includes(city));
  for (const city of ['الخبر', 'الدمام', 'الظهران']) assert.ok(db.copy.ar.showcase.where.includes(city));
});

/* A price printed online binds the seller in Saudi Arabia, so the page
   prints what he said and nothing around it: each kind of site with its
   amount in riyals and what that amount buys, all read from
   data/showcase.json. No "from", no discount, no free preview, no delivery
   time, and no figure typed into the copy. A price used to stand alone in a
   column of its own, and nobody knew what it bought until they read the list
   on the other side; now each plan carries its own. */
test('the websites page prints each price with what it buys, from the data', () => {
  assert.deepEqual(websitePrices(db, 'en').map((p) => [p.label, p.price]), [
    ['Website', '1,500 SAR'],
    ['The same website, set up for Google and for AI assistants', '2,500 SAR'],
  ]);
  assert.deepEqual(websitePrices(db, 'ar').map((p) => [p.label, p.price]), [
    ['موقع', '1,500 ريال'],
    ['الموقع نفسه، مجهّزاً لغوغل ولمساعدات الذكاء الاصطناعي', '2,500 ريال'],
  ]);

  // What each price buys is held too: the second plan builds on the first, and says so.
  assert.deepEqual(websitePrices(db, 'en').map((p) => [p.opens, p.includes.length]), [[null, 4], ['Everything in the first option, and:', 4]]);
  assert.deepEqual(websitePrices(db, 'ar').map((p) => p.opens), [null, 'كل ما في الخيار الأول، ومعه:']);
  for (const lang of LANGS) assert.deepEqual(websitePrices(db, lang).map((p) => p.includes), db.showcase.prices.items.map((i) => i.includes[lang]));

  for (const lang of LANGS) {
    const c = db.copy[lang];
    const block = unescape(page('showcase', lang).split('id="offer"')[1].split('</section>')[0]);
    const wrapper = block.split(`<div class="plans" id="${PRICES_ANCHOR}">`)[1]?.split('<div class="plans__where"')[0];
    assert.ok(wrapper, `${lang}: no plans under the id the home card links to`);
    const plans = [...wrapper.matchAll(/<article class="card plan" data-reveal>([\s\S]*?)<\/article>/g)].map((m) => m[1]);
    const data = websitePrices(db, lang);
    assert.equal(plans.length, data.length, `${lang}: one plan per price`);
    plans.forEach((plan, i) => {
      const p = data[i];
      const at = `${lang}: plan ${i + 1}`;
      // Exactly this, in this order: the label as the heading, the price, the
      // line a plan that builds on the first opens with, and what it includes.
      const parts = [...plan.matchAll(/<(h3|p|li)\b[^>]*>([^<]*)<\/\1>/g)].map((m) => [m[1], m[2]]);
      assert.deepEqual(parts, [['h3', p.label], ['p', p.price], ...(p.opens ? [['p', p.opens]] : []), ...p.includes.map((line) => ['li', line])], at);
      assert.ok(plan.includes(`<p class="plan__price">${p.price}</p>`), `${at}: the price is not set as one`);
      // Nothing around the amount that he would have to honour too: a bare amount and the currency.
      assert.match(p.price, lang === 'en' ? /^\d[\d,]* SAR$/ : /^\d[\d,]* ريال$/, `${at}: ${p.price}`);
      // And nothing else in the plan: every word of it is one of those.
      const rest = parts.reduce((text, [, s]) => text.replace(s, ''), plan.replace(/<[^>]+>/g, ' '));
      assert.equal(rest.trim(), '', `${at}: something else in the plan: ${rest.trim()}`);
      for (const line of p.includes) assert.ok(!/\d/.test(line) && !line.includes('—'), `${at}: a figure or a dash in "${line}"`);
    });
    assert.equal(plans.filter((plan) => plan.includes('class="plan__opens"')).length, data.length - 1, `${lang}: only a plan after the first opens with the line`);
    assert.ok(!/\d/.test(c.showcase.plusFirst) && !c.showcase.plusFirst.includes('—'), `${lang}: ${c.showcase.plusFirst}`);
  }

  // Two plans side by side on a wide screen, one column on the touch range,
  // in logical properties only.
  const css = readFileSync('assets/css/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = css.slice(css.indexOf('.plans {'), css.indexOf('.card__links {'));
  assert.match(rules, /\.plans \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(rules, /@media \(max-width: 860px\) \{\s*\.plans \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.ok(!/(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m.test(rules), 'a physical property');
  assert.ok(!css.includes('.prices'), 'the old price column is still styled');
});

/* The home page leads to the prices instead of printing them a second time:
   the amounts stay beside the kinds of site they buy. The automation page
   says how it is priced, with no figure. And no markup repeats a price. */
test('the websites card leads to the prices, the automation page says how it is priced, and no markup states a price', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const websites = c.home.offers.find((o) => o.id === 'websites');
    const card = unescape(page('', lang).split('id="offer-websites"')[1].split('</article>')[0]);
    assert.ok(card.includes(`<p class="card__body offer__prices"><a href="${pagePath('showcase', lang)}#${PRICES_ANCHOR}">${websites.prices}</a></p>`), `${lang}: the card does not lead to the prices`);
    assert.ok(page('showcase', lang).includes(`id="${PRICES_ANCHOR}"`), `${lang}: the link leads nowhere`);
    // It says what stands there, and of what, in the words of a link.
    assert.equal(websites.prices, { en: 'Website prices', ar: 'أسعار المواقع' }[lang]);
    assert.deepEqual(c.home.offers.filter((o) => o.prices).map((o) => o.id), ['websites'], `${lang}: another card speaks of prices`);

    const next = unescape(page('automation', lang)).split('<div class="process__next"')[1].split('</div>')[0];
    assert.ok(next.indexOf(`<p>${c.automation.pricing}</p>`) !== -1 && next.indexOf(`<p>${c.automation.pricing}</p>`) < next.indexOf(`<p>${c.automation.processNext}</p>`), `${lang}: how automation is priced`);

    // Every amount comes from the data: the copy around them holds no figure.
    for (const s of [websites.prices, c.showcase.pricesTitle, c.automation.pricing]) assert.ok(!/\d/.test(s) && !s.includes('—'), `${lang}: "${s}"`);

    for (const name of ['', 'showcase', 'automation']) {
      const markup = JSON.stringify(ldNodes(page(name, lang)));
      assert.ok(!/"(?:price|priceCurrency|priceSpecification|offers)"|"Offer"/.test(markup), `${lang}/${name || 'home'}: the structured data states a price`);
    }
  }

  const misplaced = structuredClone(loaded);
  misplaced.copy.en.home.offers.find((o) => o.id === 'automation').prices = 'Prices are listed on the automation page.';
  assert.throws(() => page('', 'en', misplaced), /points to prices its page does not print/);
});

/* The gallery sits right under these sentences, and each card is tagged with
   the languages its site speaks. While any of them speaks one language only,
   the page cannot promise two on every site. */
test('the showcase does not promise two languages on every site while some have one', () => {
  // A language tag is a pair, written in each language; the English form is the one read here.
  const speaks = (s) => tagsOf(s.tags, 'en').find((t) => /^(Arabic|English)( \+ (Arabic|English))?$/.test(t));
  const single = db.showcase.sites.filter((s) => /^(Arabic|English)$/.test(speaks(s) ?? ''));
  const both = db.showcase.sites.filter((s) => /\+/.test(speaks(s) ?? ''));
  assert.ok(both.length > 0, 'no site in the gallery is in both languages, but the page offers both');
  if (single.length === 0) return;

  const en = db.copy.en;
  const ar = db.copy.ar;
  // What the plans include is what a client is promised.
  const includes = (lang) => db.showcase.prices.items.flatMap((i) => i.includes[lang]);
  for (const s of [en.showcase.lead, includes('en').join(' '), en.meta.pages.showcase.description, en.meta.pages.showcase.title]) {
    assert.ok(!/bilingual|from the first day/i.test(s), `en: promises both languages on every site: ${s}`);
  }
  assert.match(en.showcase.lead, /Arabic, English or both/);
  assert.ok(includes('en').some((line) => /Arabic, English or both/.test(line)));
  for (const s of [ar.showcase.lead, includes('ar').join(' ')]) {
    assert.ok(!/ثنائي|من اليوم الأول/.test(s), `ar: promises both languages on every site: ${s}`);
    assert.match(s, /بالعربية أو الإنجليزية أو باللغتين معاً/);
  }
});

/* The title of the page is the phrase people search. A title the body never
   echoes is one a search engine is more likely to rewrite, so the lead says
   it once, as a noun, the way it is typed. */
test('the showcase lead says the phrase its title is built on, once', () => {
  const phrase = { en: /website design/gi, ar: /تصميم مواقع/g };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    assert.match(titleOf(headMeta(db, 'showcase', lang)), new RegExp(phrase[lang].source, 'i'));
    assert.equal(c.showcase.lead.match(phrase[lang])?.length, 1, `${lang}: the lead`);
    const plans = websitePrices(db, lang).flatMap((p) => [p.label, p.opens ?? '', ...p.includes]);
    const body = [c.showcase.title, c.showcase.offerTitle, ...plans, c.showcase.where, c.showcase.labLead, c.showcase.ctaTitle, c.showcase.ctaBody].join(' ');
    assert.equal(body.match(phrase[lang]), null, `${lang}: the phrase is repeated outside the lead`);
  }
});

/* The line for shops promises ordering or booking through WhatsApp. That is
   only honest while a real shop site in the gallery does it. */
test('the offer to shops is true of real sites in the gallery', () => {
  // The promise, in what the first plan includes, in both languages.
  const first = db.showcase.prices.items[0].includes;
  assert.ok(first.en.some((line) => /^For shops and restaurants:.*ordering or booking through WhatsApp/.test(line)), 'en: the first plan no longer promises shops ordering through WhatsApp');
  assert.ok(first.ar.some((line) => /للمحلات والمطاعم:.*الطلب أو الحجز عبر واتساب/.test(line)), 'ar: the first plan no longer promises shops ordering through WhatsApp');
  const shops = db.showcase.sites.filter((s) => s.segment === 'shops' && s.url);
  const onWhatsApp = shops.filter((s) => s.tags.includes('WhatsApp'));
  assert.ok(onWhatsApp.some((s) => /order/i.test(JSON.stringify([s.concept.en, s.highlights.en]))), 'no shop site takes orders through WhatsApp');
  assert.ok(onWhatsApp.some((s) => /booking/i.test(JSON.stringify(s.highlights.en))), 'no shop site takes bookings through WhatsApp');
  assert.ok(shops.some((s) => /Al Khobar/.test(s.role.en)), 'no shop site is in his own city');
});

/* ---------------------------------------------------------------- home page */

/* The role he is open to is one plain sentence under the buttons. Above
   them it read as part of the invitation the buttons make to a client, and
   a client took the whole first screen for a job search.

   The sentence leads somewhere: a text link to the experience page, which
   holds the CV. Both buttons above it are ways to write to him, so an
   employer who came to check the experience had only the navigation. The
   link stands after the sentence, never inside it, and is not a button. */
test('the home hero says he is available, only while the data says so', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const hero = page('', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
    const note = `<p class="hero__note hero__note--after">${c.home.availability} <a href="${pagePath('work', lang)}">${c.home.availabilityLink}</a></p>`;
    assert.ok(hero.includes(note), `${lang}: no availability line`);
    assert.ok(hero.indexOf('hero__intro') < hero.indexOf('hero__actions') && hero.indexOf('hero__actions') < hero.indexOf(note), `${lang}: the line is out of place`);
    // The page it names has the CV on its first screen.
    const workHero = page('work', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
    assert.ok(workHero.includes(` download>${c.ui.downloadCv}</a>`), `${lang}: the link promises a CV the experience page does not open with`);
    assert.ok(c.home.availabilityLink.includes(c.nav.work), `${lang}: the link does not call the page by its name`);
    assert.ok(!/\d/.test(c.home.availabilityLink));

    for (const availability of [{ ...db.profile.availability, openToWork: false }]) {
      const busy = page('', lang, { ...db, profile: { ...db.profile, availability } });
      assert.ok(!busy.includes('hero__note'), `${lang}: says available when the data does not`);
    }
  }
});

test('the home page offers three things right under the hero, each leading to its page', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(OFFERS).map(([id, o]) => [id, o.page])), {
    automation: 'automation',
    websites: 'showcase',
    frontend: 'projects',
  });
  assert.deepEqual(db.copy.en.home.offers.map((o) => o.id), ['automation', 'websites', 'frontend']);
  assert.deepEqual(db.copy.ar.home.offers.map((o) => o.id), ['automation', 'websites', 'frontend']);

  for (const lang of LANGS) {
    const html = page('', lang);
    // Only the strip of logos stands between them: who he has worked with, then what he does.
    assert.deepEqual(sectionIds(html).slice(0, 3), [null, 'worked-with', 'offers'], `${lang}: the offers are not right after the hero`);
    const block = unescape(html.split('id="offers"')[1].split('</section>')[0]);
    assert.ok(block.includes(`<h2>${db.copy[lang].home.offersTitle}</h2>`));

    for (const o of homeOffers(db, lang)) {
      const to = pagePath(o.page, lang);
      assert.ok(block.includes(`<h3 class="card__title"><a href="${to}">${o.title}</a></h3>`), `${lang}: ${o.id} title`);
      assert.ok(block.includes(`<p class="card__body">${o.body}</p>`), `${lang}: ${o.id} body`);
      assert.ok(block.includes(`<a class="btn btn--ghost" href="${to}">${o.cta}</a>`), `${lang}: ${o.id} button`);
    }
  }
});

/* On a phone one paragraph of job, example, next step and tools ran to ten
   lines, and the card a shop owner came for began a screen and a half down.
   Each part is now a line of its own, in that order, the tools last and in
   the quiet style; no word of the card is in the markup twice. */
test('an offer card prints the job, the example, the next step and the tools on separate lines', () => {
  assert.deepEqual(OFFER_PARTS, ['body', 'example', 'next', 'tools']);
  for (const lang of LANGS) {
    const block = unescape(page('', lang).split('id="offers"')[1].split('</section>')[0]);
    for (const o of homeOffers(db, lang)) {
      const card = block.split(`id="offer-${o.id}"`)[1].split('</article>')[0];
      const lines = [...card.matchAll(/<p class="([^"]*)">([^<]*)<\/p>/g)].map((m) => [m[1], m[2]]);
      const wanted = OFFER_PARTS.filter((part) => o[part]).map((part) => [part === 'tools' ? 'card__tools' : 'card__body', o[part]]);
      assert.deepEqual(lines, wanted, `${lang}/${o.id}`);
      assert.ok(o.body && o.example && o.next, `${lang}/${o.id}: a part every offer has is missing`);
      assert.equal(o.text, wanted.map(([, text]) => text).join(' '), `${lang}/${o.id}: the joined text`);
    }
    // The same parts in both languages, offer by offer.
    assert.deepEqual(
      db.copy[lang].home.offers.map((o) => Object.keys(o)),
      db.copy.en.home.offers.map((o) => Object.keys(o)),
      `${lang}: an offer has a part its twin lacks`,
    );
  }
  // The websites card names no tools, in either language: nothing is invented to fill the line.
  for (const lang of LANGS) assert.ok(!('tools' in db.copy[lang].home.offers[1]));
  const css = readFileSync('assets/css/components.css', 'utf8');
  assert.match(css, /\.card__tools \{[^}]*font-size: 0\.85rem/);

  const broken = structuredClone(db);
  delete broken.copy.en.home.offers[0].body;
  assert.throws(() => homeOffers(broken, 'en'), /does not say what the job is/);
});

/* Of the pages in the navigation, only the home page carries a Service. A
   service page carries one for the service it offers (service-pages.test.mjs). */
test('each offer is a schema.org Service, on the home page only of the navigation, in the words on the page', () => {
  for (const lang of LANGS) {
    const html = page('', lang);
    const text = visibleText(html);
    const services = ldNodes(html).filter((n) => n['@type'] === 'Service');
    assert.deepEqual(services, servicesLd(db, lang).map(({ '@context': _ctx, ...rest }) => rest));
    assert.equal(services.length, db.copy[lang].home.offers.length);

    for (const [i, s] of services.entries()) {
      const offer = homeOffers(db, lang)[i];
      assert.equal(s.name, offer.title);
      assert.equal(s.description, offer.text);
      // The page says it a line at a time, with the label of a fold between two of them.
      const said = [s.name, ...OFFER_PARTS.map((part) => offer[part]).filter(Boolean)];
      assert.ok(said.every((line) => text.includes(line)), `${lang}: ${offer.id} is described in words the page does not show`);
      assert.equal(s['@id'], `${db.profile.site}${pagePath('', lang)}#offer-${offer.id}`);
      assert.ok(html.includes(` id="offer-${offer.id}"`), `${lang}: the Service points at a card that is not on the page`);
      assert.equal(typeof s.serviceType, 'string');
      // The category is not copy, but it is still held to the words on the page.
      assert.ok(text.includes(s.serviceType), `${lang}: ${offer.id} has a serviceType the page does not show: "${s.serviceType}"`);
      assert.deepEqual(s.provider, { '@id': `${db.profile.site}/#nour` });
      assert.deepEqual(s.areaServed, { '@type': 'Country', name: db.profile.location.country[lang] });
      assert.deepEqual(s.availableChannel.availableLanguage, ['ar', 'en']);
      assert.equal(s.url, `${db.profile.site}${pagePath(offer.page, lang)}`);
      assert.equal(s.availableChannel.serviceUrl, s.url);
      // No price and no rating: the site states neither.
      for (const key of ['offers', 'price', 'priceRange', 'aggregateRating', 'review']) assert.ok(!(key in s), `${lang}: a Service carries "${key}"`);
    }
    assert.equal(new Set(services.map((s) => s['@id'])).size, services.length, `${lang}: two services share an @id`);
  }

  // He is a person offering services, never a business listing.
  for (const lang of LANGS) {
    for (const name of PAGES) {
      const types = ldNodes(page(name, lang)).map((n) => n['@type']);
      assert.ok(!types.some((t) => /LocalBusiness|Organization|ProfessionalService/.test(String(t))), `${lang}/${name || 'index'}: ${types}`);
      if (name !== '') assert.ok(!types.includes('Service'), `${lang}/${name}: a Service off the home page`);
    }
    assert.ok(!ldNodes(notFound(db, lang)).some((n) => n['@type'] === 'Service'), `${lang}: the 404 offers services`);
  }
});

/* The home intro is what llms.txt and Person.description quote, so it was
   cut to two sentences. What it used to say still has to be said somewhere. */
test('nothing true was lost when the home intro was shortened', () => {
  const en = db.copy.en.about.body.join(' ');
  assert.match(en, /read Arabic and English documents, validate them, catch what does not belong/);
  assert.match(en, /sheets, CRMs and dashboards/);
  assert.match(en, /At DFS I built the React and TypeScript frontend/);
  assert.match(en, /gather requirements[\s\S]*break work into tasks[\s\S]*keep delivery on schedule/);

  const ar = db.copy.ar.about.body.join(' ');
  assert.match(ar, /تقرأ المستندات بالعربية والإنجليزية، وتتحقّق منها، وتلتقط ما لا ينتمي إليها/);
  assert.match(ar, /في DFS بنيت واجهة منصّة CRM/);

  for (const lang of LANGS) {
    assert.ok(db.copy[lang].home.intro.length < 260, `${lang}: the intro grew back`);
    assert.ok(!/\d/.test(db.copy[lang].home.intro.replace(/n8n/g, '')), `${lang}: a figure in the intro`);
  }
});

/* The intro is Person.description and the opening of llms.txt in each
   language, so both have to say the same thing. */
test('the home intro says the same thing in both languages', () => {
  const en = db.copy.en.home.intro;
  const ar = db.copy.ar.home.intro;
  // The first sentence stands alone: what he builds, in the words every text of his uses.
  assert.ok(en.startsWith('I build the interface people use and the AI behind it, in Arabic and English. '));
  assert.ok(ar.startsWith('أبني الواجهة التي يستخدمها الناس، والذكاء الاصطناعي الذي يعمل خلفها، بالعربية والإنجليزية. '));
  // Then one example for each half, the same two in both languages.
  assert.match(en, /Smart Scanner[\s\S]*invoice[\s\S]*shop sites[\s\S]*WhatsApp/);
  assert.match(ar, /Smart Scanner[\s\S]*الفاتورة[\s\S]*مواقع المحلات[\s\S]*واتساب/);
  for (const text of [en, ar]) assert.equal(text.split(/(?<=\.)\s+/).length, 2, `two sentences, not: ${text}`);
  // No tool leads it: the names of the tools are the last line of the hero.
  assert.ok(!/React|TypeScript|n8n|LLM/.test(en + ar));
});

/* Each example in the intro is a claim, held to the data it is taken from. */
test('the examples in the home intro are true of the product and of real shop sites', () => {
  const scanner = db.workflows.find((w) => w.id === 'smart-scanner-pipeline');
  assert.match(JSON.stringify([scanner.summary.en, scanner.highlights.en, scanner.outcome.en]), /photo or a PDF/);
  const shops = db.showcase.sites.filter((s) => s.segment === 'shops' && s.url && s.tags.includes('WhatsApp'));
  assert.ok(shops.some((s) => /booking/i.test(JSON.stringify(s.highlights.en))), 'no shop site takes bookings on WhatsApp');
  assert.ok(shops.some((s) => /orders? arrive/i.test(JSON.stringify(s.highlights.en))), 'no shop site takes orders on WhatsApp');
});

/* The line under his name is what a visitor reads first. It opens with his
   title, which is also the page title, and then says what he builds and for
   whom in words an owner uses. The names of the tools moved to the quiet last
   line of the hero, where an engineer still finds them. */
test('the line under his name says what he does and for whom, and names no tool', () => {
  const title = { en: 'Frontend & AI Engineer', ar: 'مطوّر واجهات أمامية وتطبيقات ذكاء اصطناعي' };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const hero = unescape(page('', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
    assert.ok(hero.includes(`<p class="hero__headline">${c.home.headline}</p>`), `${lang}: the line is not in the hero`);
    assert.ok(c.home.headline.startsWith(`${title[lang]}: `), `${lang}: the line does not open with his title`);
    assert.ok(titleOf(headMeta(db, '', lang)).includes(title[lang]), `${lang}: the page title lost his title`);
    assert.ok(db.profile.headline[lang].startsWith(title[lang]), `${lang}: the line and the structured data name two titles`);
    assert.ok(!/React|TypeScript|Next\.js|n8n|LLM|MCP/.test(c.home.headline), `${lang}: a tool name in the line under his name`);
    assert.ok(!/[A-Za-z]/.test(db.copy.ar.home.headline), 'Latin letters in the Arabic line: several names inside a right-to-left line break its order');
    assert.ok(c.home.headline.length <= 110 && !/\d/.test(c.home.headline) && !c.home.headline.includes('—'), `${lang}: ${c.home.headline}`);

    // The tools: one left-to-right run, last in the hero, under the role sentence.
    const stack = `<p class="hero__stack"><span dir="ltr">${c.home.stack}</span></p>`;
    assert.ok(hero.includes(stack), `${lang}: no stack line`);
    assert.ok(hero.indexOf('hero__note') < hero.indexOf(stack), `${lang}: the stack line is not last`);
    for (const tool of ['React', 'TypeScript', 'Next.js', 'n8n', 'MCP']) assert.ok(c.home.stack.includes(tool), `${lang}: ${tool}`);
    assert.ok(!/[؀-ۿ]/.test(c.home.stack), `${lang}: the stack line is names only`);
  }
  assert.equal(page('', 'en').split('<h1').length - 1, 1);
  assert.equal(h1Of(page('', 'ar')), db.profile.name.ar);
});

/* One short sentence, one family of roles, the same on the two pages an
   employer reads first. It never shares a sentence with the offer to clients:
   "roles and projects" in three fields read as someone who takes anything. */
test('the role he is open to is one sentence that names one role and no project', () => {
  /* The experience page adds to it what a company in Riyadh asks first: he is
     open to relocating. The contact page prints that among the places. */
  const moves = { en: ['in Saudi Arabia', 'anywhere in Saudi Arabia (I am open to relocating)'], ar: ['في السعودية', 'في أي مدينة بالسعودية (مستعد للانتقال)'] };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    assert.equal(c.work.availability, c.home.availability.replace(...moves[lang]), `${lang}: the two pages word it differently`);
    assert.notEqual(c.work.availability, c.home.availability, lang);
    for (const s of [c.home.availability, c.work.availability]) assert.equal(s.split(/(?<=\.)\s+/).length, 1, `${lang}: more than one sentence`);
  }
  assert.ok(JSON.stringify(db.profile.availability).includes('open to relocation'), 'the data no longer says he would move');
  const en = db.copy.en;
  const ar = db.copy.ar;
  assert.match(en.home.availability, /^Open to a full-time role as a frontend and AI engineer, in Saudi Arabia or remote\.$/);
  assert.match(ar.home.availability, /^منفتح على فرص العمل بدوام كامل في تطوير الواجهات الأمامية وتطبيقات الذكاء الاصطناعي، في السعودية أو عن بُعد\.$/);
  // The questions above the two answers are held to the same words: "What
  // roles is he looking for?" said he was searching, right over an answer
  // that was rewritten not to.
  for (const text of [en.home.availability, en.contact.availableNow, en.contact.rolesTitle, en.about.faq[4].q, en.about.faq[4].a, en.about.faq[5].q, en.about.faq[5].a, en.meta.pages.contact.description]) {
    assert.ok(!/projects?|freelance|looking for|automation roles/i.test(text.replace('He also builds websites and AI automation for businesses.', '')), `en: ${text}`);
  }
  for (const text of [ar.home.availability, ar.contact.availableNow, ar.contact.rolesTitle, ar.about.faq[4].q, ar.about.faq[4].a, ar.about.faq[5].q, ar.about.faq[5].a]) {
    assert.ok(!/مشاريع|العمل الحر|[أي]بحث/.test(text), `ar: ${text}`);
  }
  assert.equal(en.about.faq[5].q, 'What kind of role is he open to?');
  // The same verb as the heading on the contact page, in his person there and in the third here.
  assert.equal(ar.about.faq[5].q, 'ما الوظائف التي يرحّب بها؟');
  assert.match(ar.contact.rolesTitle, /أرحّب بها$/);
  assert.equal(new Set(en.about.faq.map((f) => f.q)).size, en.about.faq.length, 'two questions are the same');
  // The freelance work keeps its own answer, so nothing is lost for a client.
  assert.match(en.about.faq[7].a, /websites for professionals, companies and shops[\s\S]*WhatsApp or by email/);
  assert.match(ar.about.faq[7].a, /مواقع للأفراد والشركات والمحلات[\s\S]*واتساب أو البريد الإلكتروني/);
  // The roles listed on the contact page are one family: the title, and its frontend half.
  assert.deepEqual(db.profile.availability.roles.en, ['Frontend & AI Engineer', 'Frontend Developer (React, TypeScript, Next.js)']);
  assert.equal(db.profile.availability.roles.ar.length, db.profile.availability.roles.en.length);
  // On-site, in the word Saudi job advertisements use: "في الموقع" reads as "on the website".
  assert.ok(db.profile.availability.arrangements.ar.includes('حضوري') && !JSON.stringify(db.profile.availability).includes('في الموقع'));
});

/* The dot beside the sentence was the sign every app uses for "online now".
   No page says he is available now, so no stylesheet draws it. */
test('no live dot stands beside the role sentence', () => {
  const css = readFileSync('assets/css/layout.css', 'utf8');
  assert.ok(css.includes('.hero__note'), 'the sentence lost its style');
  assert.ok(!/\.hero__note[^{]*::before/.test(css), 'the dot is back');
});

/* -------------------------------------------------------------------- links */

/* A link to "/projects#smart-scanner" that lands on the top of the page is
   a broken promise the plain "does the file exist" check never sees. */
test('every link to an item on another page lands on that item', () => {
  // Every page with an address, the detail pages included: a card on the
  // automation page leads to a section of a project page.
  const files = buildSite(db);
  const html = Object.fromEntries(LANGS.flatMap((lang) => sitePages(db).map((name) => [pagePath(name, lang), files.get(pageFile(name, lang))])));

  for (const [from, source] of Object.entries(html)) {
    for (const [, target, fragment] of source.matchAll(/href="(\/[^"#?]*)#([^"]+)"/g)) {
      assert.ok(html[target], `${from}: links to ${target}, which is not a page`);
      assert.ok(html[target].includes(` id="${fragment}"`), `${from}: ${target}#${fragment} has nothing to land on`);
    }
    for (const [, fragment] of source.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(source.includes(` id="${fragment}"`), `${from}: #${fragment} has nothing to land on`);
    }
  }
});

test('every card title on the home page is a link to that item, named by its name', () => {
  for (const lang of LANGS) {
    const html = unescape(page('', lang));
    const block = (id) => html.split(`<section class="section" id="${id}">`)[1].split('</section>')[0];
    const featured = db.projects.find((p) => p.featured);

    // A project, a system and a client site each have a page to land on (details.mjs).
    assert.ok(block('featured').includes(`<h3 class="card__title"><a href="${projectHref(featured, lang)}">${featured.name}</a></h3>`));
    assert.equal(projectHref(featured, lang), pagePath(`projects/${featured.id}`, lang));
    for (const w of db.workflows.slice(0, 3)) {
      assert.ok(block('automation').includes(`<h3 class="card__title"><a href="${systemHref(db, w, lang)}">${w.name[lang]}</a></h3>`), `${lang}: ${w.id}`);
    }
    const projectTitles = [...block('projects').matchAll(/<h3 class="card__title">([\s\S]*?)<\/h3>/g)].map((m) => m[1]);
    assert.ok(projectTitles.length > 0);
    for (const t of projectTitles) assert.match(t, new RegExp(`^<a href="${pagePath('projects', lang)}/[a-z0-9-]+">[^<]+</a>$`), `${lang}: ${t}`);
    const siteTitles = [...block('showcase').matchAll(/<h3 class="card__title">([\s\S]*?)<\/h3>/g)].map((m) => m[1]);
    assert.ok(siteTitles.length > 0);
    for (const t of siteTitles) assert.match(t, new RegExp(`^<a href="${pagePath('showcase', lang)}/[a-z0-9-]+">[^<]+</a>$`), `${lang}: ${t}`);
  }
});

/* A reader who arrives on a deep page from a search reaches its foot with a
   next step, the same one the home page ends on. */
test('the deep pages end with the call to action', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    for (const name of ['', 'about', 'work', 'projects', 'automation', 'showcase']) {
      const html = unescape(page(name, lang));
      const last = html.slice(html.lastIndexOf('<section'), html.indexOf('</main>'));
      // A page with one reader ends in words for that reader: a site, an
      // automation, frontend and AI work on a product, or, on the page an
      // employer lands on, the CV. The rest end as the home page does, which
      // speaks of both offers.
      const own = ['showcase', 'automation', 'work', 'projects'].includes(name) ? c[name] : c.home;
      assert.ok(last.includes('<div class="cta">'), `${lang}/${name || 'index'}: does not end with the call to action`);
      assert.ok(last.includes(`<h2>${own.ctaTitle}</h2>`) && last.includes(`<p>${own.ctaBody}</p>`), `${lang}/${name || 'index'}: wrong words`);
      assert.match(last, new RegExp(`<a class="btn(?: btn--ghost)?" href="${pagePath('contact', lang)}">${c.home.ctaButton}</a>`), `${lang}/${name || 'index'}: no button to the contact page`);
      assert.equal(html.split('<div class="cta">').length - 1, 1, `${lang}/${name || 'index'}: more than one call to action`);

      // The experience page offers the CV; every other page offers WhatsApp beside the contact page.
      const wa = `href="${whatsappUrl(db.profile, c.contact.whatsappText)}"`;
      if (name === 'work') {
        assert.ok(last.includes(` download>${c.ui.downloadCv}</a>`) && !last.includes(wa), `${lang}/work: the closing block`);
        assert.ok(!/website|automat|موقعاً|أتمتة/.test(own.ctaTitle + own.ctaBody), `${lang}/work: the page an employer reads ends with an offer to clients`);
      } else {
        assert.ok(last.includes(wa), `${lang}/${name || 'index'}: no WhatsApp button`);
      }
    }
  }
});

/* -------------------------------------------------------------- WhatsApp */

/* The number is published once, in data/profile.json. Every WhatsApp address
   on the site is built from it, with the first line of the message written
   in the language of the page. */
test('the WhatsApp address is built from the one published number', () => {
  assert.equal(phoneDigits('+966 54 797-2944'), '966547972944');
  assert.equal(whatsappUrl({ phone: '+966500000000' }), 'https://wa.me/966500000000');
  assert.equal(whatsappUrl({ phone: '+966500000000' }, 'مرحباً، بخصوص '), `https://wa.me/966500000000?text=${encodeURIComponent('مرحباً، بخصوص ')}`);
  assert.throws(() => whatsappUrl({ phone: '' }), /no digits/);
  assert.equal(phoneDisplay('+966547972944'), '+966 54 797 2944');
  assert.equal(phoneDisplay('+4915112345678'), '+4915112345678', 'a number of another shape is printed as it is written');

  const digits = phoneDigits(db.profile.phone);
  const other = { ...db, profile: { ...db.profile, phone: '+966500000001' } };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const url = whatsappUrl(db.profile, c.contact.whatsappText);
    assert.ok(url.startsWith(`https://wa.me/${digits}?text=`) && !url.includes('+'), `${lang}: ${url}`);
    assert.equal(decodeURIComponent(url.split('?text=')[1]), c.contact.whatsappText);

    for (const name of PAGES) {
      const html = page(name, lang);
      const links = [...html.matchAll(/href="(https:\/\/(?:wa\.me|api\.whatsapp\.com)[^"]*)"/g)].map((m) => unescape(m[1]));
      // Every one of them is that address, and it opens the way the other links that leave the site do.
      for (const link of links) assert.equal(link, url, `${lang}/${name || 'index'}`);
      if (links.length) assert.ok(html.includes(`href="${url.replaceAll('&', '&amp;')}" target="_blank" rel="noopener noreferrer"`), `${lang}/${name || 'index'}: the link does not open as an external link`);
      // A new number in the data reaches every page that links to WhatsApp.
      if (links.length) assert.ok(page(name, lang, other).includes('https://wa.me/966500000001?text=') && !page(name, lang, other).includes(digits), `${lang}/${name || 'index'}: the number is written somewhere else too`);
    }
    for (const name of ['', 'showcase', 'automation', 'contact']) {
      const hero = page(name, lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0];
      assert.ok(unescape(hero).includes(`href="${url}"`), `${lang}/${name || 'index'}: no WhatsApp button on the first screen`);
    }
  }
});

/* WhatsApp stands beside email, never in its place: the contact page keeps
   the email button, the email row and the phone row. Arabic readers are
   shown WhatsApp first; on the English page email leads. */
test('the contact page offers WhatsApp beside email, first for Arabic readers', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const html = unescape(page('contact', lang));
    const hero = html.match(/<section class="hero">[\s\S]*?<\/section>/)[0];
    const buttons = [...hero.matchAll(/<a class="(btn(?: btn--ghost)?)" href="([^"]*)"[^>]*>([^<]*)/g)].map((m) => [m[1], m[2].split(/[:/]/)[0], m[3]]);
    const email = (cls) => [cls, 'mailto', c.ui.emailMe];
    const whatsapp = (cls) => [cls, 'https', c.ui.whatsappMe];
    assert.deepEqual(buttons.slice(0, 2), whatsappFirst(lang) ? [whatsapp('btn'), email('btn btn--ghost')] : [email('btn'), whatsapp('btn btn--ghost')], lang);
    assert.deepEqual(buttons.slice(2).map((b) => b[2]), ['LinkedIn'], `${lang}: a profile that is not a way to reach him is among the buttons`);
    assert.equal(buttons.filter((b) => b[0] === 'btn').length, 1, `${lang}: one primary button`);
    assert.notEqual(c.ui.emailMe, c.ui.whatsappMe);

    // The lead names both, and says nothing about which is faster or how soon he replies.
    assert.ok(hero.includes(`<p class="hero__headline">${c.contact.lead}</p>`));
    assert.ok(!/fastest|within|hours|أسرع|خلال|ساعة/.test(c.contact.lead), `${lang}: a promise in the lead`);
    assert.ok(html.includes(`mailto:${db.profile.email}`) && html.includes(`tel:${db.profile.phone}`), `${lang}: email or phone left the page`);
    assert.ok(visibleText(html).includes(phoneDisplay(db.profile.phone)), `${lang}: the number is not printed`);
  }
  assert.equal(whatsappFirst('ar'), true);
  assert.equal(whatsappFirst('en'), false);
  assert.match(db.copy.en.contact.lead, /email[\s\S]*WhatsApp/);
  assert.match(db.copy.ar.contact.lead, /واتساب[\s\S]*البريد الإلكتروني/);
});

/* A client who arrives with a project is told what to send before the page
   turns to roles, and the block for employers is named for them. */
test('the contact page speaks to a client first and names the block for employers', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const html = unescape(page('contact', lang));
    // The employers' block stands above the list of details and profiles:
    // the experience page sends an employer here for the role and the
    // places, and under the list it sat a block lower than on the old site.
    assert.deepEqual(sectionIds(html), [null, 'project', 'details', 'links'], lang);
    assert.ok(html.indexOf('id="details"') < html.indexOf(` download>`) && html.indexOf(` download>`) < html.indexOf('id="links"'), `${lang}: the CV is under the list`);
    const project = html.split('id="project"')[1].split('</section>')[0];
    assert.ok(project.includes(`<h2>${c.contact.projectTitle}</h2>`) && project.includes(`<p class="section__lead">${c.contact.projectBody}</p>`), lang);
    const details = html.split('id="details"')[1].split('</section>')[0];
    assert.ok(details.includes(`<h2>${c.contact.hiringTitle}</h2>`), `${lang}: the employers' block has no heading of its own`);
    // "Work preferences" used to be printed twice in a row, as the section and as its first card.
    assert.equal(html.split(`>${c.contact.availabilityTitle}<`).length - 1, 1, `${lang}: a heading printed twice`);
    assert.notEqual(c.contact.hiringTitle, c.contact.availabilityTitle);
    assert.ok(details.includes(c.contact.availableNow) && details.includes(c.contact.rolesTitle));
  }
});

/* ----------------------------------------------------------- the offers */

/* A card on the home page is read by an owner, not by an engineer: no tool
   opens it, one example from delivered work stands in it, and it says what
   happens next. Each example is held to the data it is taken from. */
test('each offer opens with the job, gives one real example, and names no tool first', () => {
  const tools = /^(?:n8n|React|TypeScript|Next\.js|LLM)/;
  for (const lang of LANGS) {
    for (const o of homeOffers(db, lang)) {
      assert.ok(!tools.test(o.body) && !/n8n|React|TypeScript/.test(o.title), `${lang}/${o.id}: a tool leads the card`);
      // The tools are named in the last line only, never in the job, the example or the next step.
      for (const part of ['body', 'example', 'next']) assert.ok(!/n8n|React|TypeScript|Next\.js/.test(o[part]), `${lang}/${o.id}: a tool in the ${part}`);
      assert.match(o.example, lang === 'en' ? /^One example: / : /^مثال: /, `${lang}/${o.id}: no example`);
      assert.ok(!/\d/.test(o.text.replace(/n8n/g, '')), `${lang}/${o.id}: a figure in the card`);
    }
  }
  const [automation, websites, frontend] = homeOffers(db, 'en').map((o) => o.text);
  const [automationAr, websitesAr, frontendAr] = homeOffers(db, 'ar').map((o) => o.text);

  // The receipt check runs for a client, a chess club in Dammam, and its outcome is quoted.
  const receipts = db.workflows.find((w) => w.id === 'receipt-verify');
  assert.equal(receipts.status, 'client');
  assert.match(receipts.summary.en, /chess club[\s\S]*bank-transfer receipt/);
  assert.match(automation, /chess club in Dammam[\s\S]*bank-transfer receipt[\s\S]*registrations are confirmed without anyone opening one by hand/);
  assert.ok(automationAr.includes(receipts.outcome.ar.replace(/\.$/, '')), 'ar: the outcome of the receipt check is reworded');
  assert.match(db.showcase.sites.find((s) => s.id === 'gambit-tournaments').role.en, /chess club in Dammam/);
  // The two steps of "How a project runs" it borrows.
  assert.match(db.copy.en.automation.process[0], /real samples/);
  assert.match(db.copy.en.automation.process[2], /a person approving anything sensitive/);

  // The restaurant is in the gallery, in his city, and its orders do arrive on WhatsApp.
  const reem = db.showcase.sites.find((s) => s.id === 'alreem-mashwi');
  // In Arabic the shop's name stands in quotation marks: without them it runs into the sentence.
  assert.ok(websites.includes(`${reem.name.en} in Al Khobar`) && websitesAr.includes(`«${reem.name.ar}» بالخبر`));
  assert.match(reem.role.en, /Al Khobar/);
  assert.ok(reem.highlights.en.includes("Orders arrive ready on the shop's WhatsApp") && websitesAr.includes('يصل الطلب جاهزاً على واتساب المحل'));
  assert.match(websites, /Arabic, English or both/);
  assert.match(websitesAr, /بالعربية أو الإنجليزية أو باللغتين معاً/);

  // What the experience data says he built at DFS, and what it replaced.
  const dfs = db.experience.find((r) => r.id === 'dfs-frontend');
  assert.match(dfs.bullets.en[0], /Built the frontend of the company's custom CRM and quotation platform[\s\S]*replacing spreadsheets and hand-made quotes in every department/);
  assert.match(dfs.company, /Safety Equipment/);
  assert.match(frontend, /at DFS, a safety-equipment company, I built the frontend of the CRM and quotation platform, and it replaced spreadsheets and hand-made quotes in every department/);
  assert.match(frontendAr, /في DFS[\s\S]*بنيت الواجهة الأمامية لمنصّة CRM وعروض الأسعار/);
  assert.match(db.copy.en.about.principles[0].title, /Agree the contract before the first line of code/);
});

/* -------------------------------------------------------- "In numbers" */

/* Six figures a reader can weigh, each read from the data: the sites
   delivered, what the invoice product reads and how fast, what the routing
   saved, the tests and the load test. A count of things made is not a result. */
test('the figures on the home page are results, each read from the data', () => {
  const figures = homeProofFigures(db);
  assert.deepEqual(figures.map((f) => f.value), [String(db.showcase.sites.length), '70+', '~10', '~75%', '494', '5,000']);
  const scanner = db.projects.find((p) => p.id === 'smart-scanner').metrics;
  const screener = db.projects.find((p) => p.id === 'cv-screener').metrics;
  const isOf = (value, metrics, name) => assert.deepEqual(figures.find((f) => f.value === value), { ...metrics.find((m) => m.value === value), of: name }, `${value} is not the project's own metric`);
  for (const value of ['70+', '~10', '494']) isOf(value, scanner, 'Smart Scanner');
  isOf('5,000', screener, 'CV Screener');
  assert.equal(db.caseStudy.figures.find((f) => f.id === 'saving').value, '75%');

  for (const lang of LANGS) {
    const strip = unescape(page('', lang).split('id="proof"')[1].split('</section>')[0]);
    const shown = [...strip.matchAll(/<span class="proof__value" data-count>([^<]*)<\/span>\s*<span class="proof__label">([^<]*)<\/span>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(shown, figures.map((f) => [f.value, f.label[lang]]), lang);
    assert.ok(!/source files|workflows built|ملف مصدري|مسار عمل/.test(strip), `${lang}: a count of things made is back`);
  }
  // The Arabic noun after the number of sites holds from eleven to ninety-nine.
  assert.ok(db.showcase.sites.length >= 11 && db.showcase.sites.length <= 99, 'rewrite the Arabic label: its noun form no longer fits the count');

  const gone = structuredClone(loaded);
  gone.projects.find((p) => p.id === 'cv-screener').metrics = [];
  assert.throws(() => homeProofFigures(gone), /"5,000" of cv-screener/);
});

/* The cards under "Automation systems" say what each system changed and
   carry the status the automation page gives it. */
test('a system card on the home page prints the outcome and the honest status', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const block = unescape(page('', lang).split('<section class="section" id="automation">')[1].split('</section>')[0]);
    for (const w of db.workflows.slice(0, 3)) {
      const card = block.split(`">${w.name[lang]}</a></h3>`)[1].split('</article>')[0];
      assert.ok(card.includes(`<p class="card__body">${w.outcome[lang]}</p>`), `${lang}/${w.id}: outcome`);
      assert.ok(!block.includes(w.summary[lang]), `${lang}/${w.id}: the technical summary is on the home page`);
      assert.ok(block.includes(`<span class="status status--${w.status}">${c.ui.status[w.status]}</span>`), `${lang}/${w.id}: status`);
    }
  }
});

/* ------------------------------------------------------------- quotes */

test('a recommendation on the home page ends where a sentence ends, on the same one in both languages', () => {
  assert.equal(quoteExcerpt({ en: 'One. Two. Three.', ar: 'واحد. اثنان. ثلاثة.' }, 'en', 100), 'One. Two. Three.');
  assert.equal(quoteExcerpt({ en: 'One. Two. Three.', ar: 'واحد. اثنان. ثلاثة.' }, 'en', 12), 'One. Two.');
  assert.equal(quoteExcerpt({ en: 'One. Two. Three.', ar: 'واحد. اثنان. ثلاثة.' }, 'ar', 12), 'واحد. اثنان.');
  // The longer language decides for both, so the two cards stop together.
  assert.equal(quoteExcerpt({ en: 'One. Two.', ar: 'جملة أولى طويلة جداً. جملة ثانية.' }, 'en', 25), 'One.');
  // A first sentence longer than the limit is still printed whole, never cut inside.
  assert.equal(quoteExcerpt({ en: 'A very long first sentence. Two.', ar: 'أ. ب.' }, 'en', 5), 'A very long first sentence.');
  assert.equal(quoteExcerpt({ en: 'Is it? Yes.', ar: 'هل هو؟ نعم. حقاً.' }, 'ar', 8), 'هل هو؟');

  for (const lang of LANGS) {
    const block = unescape(page('', lang).split('<section class="section" id="quotes">')[1].split('</section>')[0]);
    const quotes = [...block.matchAll(/<blockquote class="quote__body">([^<]*)<\/blockquote>/g)].map((m) => m[1]);
    assert.equal(quotes.length, 2);
    for (const [i, t] of db.testimonials.filter((x) => x.featured).slice(0, 2).entries()) {
      assert.ok(t.quote[lang].startsWith(quotes[i]), `${lang}: the excerpt is not the opening of the recommendation`);
      assert.match(quotes[i], /[.!?؟]$/, `${lang}: "${quotes[i].slice(-30)}" stops inside a sentence`);
      assert.ok(!quotes[i].includes('…') && quotes[i].length <= 450, `${lang}: ${quotes[i].length} characters`);
      assert.equal(quotes[i].split(/(?<=[.!?؟])\s+/).length, quoteExcerpt(t.quote, 'en').split(/(?<=[.!?؟])\s+/).length, `${lang}: the two languages stop on different sentences`);
    }
    // Every recommendation can be checked where it was written.
    assert.ok(block.includes(`href="${db.profile.recommendationsUrl}"`) && block.includes(db.copy[lang].work.testimonialsSource), `${lang}: no way to the source`);
  }
  // The sentence a client looks for is inside the first excerpt.
  assert.match(quoteExcerpt(db.testimonials.find((t) => t.featured).quote, 'en'), /He is reliable, responsive, and always open to feedback\.$/);
});

/* The chat is a set of prepared answers. A line under his name that said
   "online" told a visitor he was on the other side of it. */
test('the chat does not claim he is online', () => {
  for (const lang of LANGS) {
    assert.ok(!/online|replies in|متصل|يردّ خلال/.test(db.copy[lang].chat.status), `${lang}: ${db.copy[lang].chat.status}`);
    assert.ok(page('chat', lang).includes(`<span>${db.copy[lang].chat.status}</span>`), `${lang}: the line is not under his name`);
  }
});

/* The daily job search stays a system he built, but no page says it writes
   applications with AI, and it is not filed where an employer looks for
   hiring tools. */
test('the job-search system promises no application written by AI', () => {
  const w = db.workflows.find((x) => x.id === 'ai-job-match');
  const said = JSON.stringify([w.summary, w.highlights, w.outcome, w.headline, w.kind]);
  assert.ok(!/cover letter|applications? (?:is|are) sent|رسائل تغطية|طلب توظيف/i.test(said), 'the page speaks of applications again');
  assert.equal(w.highlights.en.length, w.highlights.ar.length);
  assert.match(w.highlights.en.join(' '), /Nothing is sent without a person's approval on Telegram/);
});

/* --------------------------------------------------------- experience */

/* The page an employer lands on: the sentence about the role, and the CV
   one tap away, at the top and again at the foot. */
test('the experience page offers the CV under the role sentence', () => {
  const cv = db.profile.cv[0].file;
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const hero = unescape(page('work', lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
    assert.ok(hero.indexOf('hero__note') < hero.indexOf('hero__actions'), `${lang}: the buttons are above the sentence`);
    assert.match(hero, new RegExp(`<a class="btn" href="/${cv.replaceAll('.', '\\.')}(?:\\?v=[a-z0-9]+)?" download>${c.ui.downloadCv}</a>`), `${lang}: no CV button`);
    assert.ok(hero.includes(`<a class="btn btn--ghost" href="${pagePath('contact', lang)}">${c.home.ctaButton}</a>`), `${lang}: no way to the contact page`);
  }
});

/* The same fact, told the same way as on the CV: the result is the
   platform's, and the job has ended, so it is in the past tense. */
test('the quotation result is the platform\'s, in the past tense', () => {
  const dfs = db.experience.find((r) => r.id === 'dfs-frontend');
  assert.equal(dfs.bullets.en[1], 'With the platform, preparing a quotation took under two minutes once the data was entered, and all fifteen employees adopted it.');
  assert.ok(!/^Cut |is entered/.test(dfs.bullets.en[1]) && !dfs.bullets.ar[1].startsWith('اختصرت'));
  const metrics = db.projects.find((p) => p.id === 'dfs-dashboard').metrics;
  assert.deepEqual(metrics.map((m) => m.value), ['<2', '15']);
  assert.match(metrics[0].label.en, /with the platform, once the data is entered/);
});

/* ------------------------------------------------------- automation page */

/* The page that sells automation opens with the work an owner knows, and
   offers a way to write to him before the sixteen systems, not after them. */
test('the automation page opens with the work it takes over, and offers the next step early', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const html = unescape(page('automation', lang));
    assert.ok(!/^(I am|أنا)/.test(c.automation.lead), `${lang}: the lead opens with him, not with the reader's work`);
    assert.ok(!/\bI am\b[^.]*\. I /.test(c.automation.lead) && !c.automation.lead.includes('أنا '), `${lang}: two sentences in a row open with "I"`);
    assert.ok(c.automation.lead.includes('n8n'), `${lang}: the lead lost the word the page is searched by`);

    const services = html.split('id="services"')[1].split('</section>')[0];
    const next = services.split('<div class="process__next"')[1];
    assert.ok(next && next.includes(`<p>${c.automation.processNext}</p>`), `${lang}: no next step under the process`);
    assert.ok(next.includes(`href="${whatsappUrl(db.profile, c.contact.whatsappText)}"`) && next.includes(`href="${pagePath('contact', lang)}"`), `${lang}: the next step has no buttons`);
    assert.ok(html.indexOf('process__next') < html.indexOf('id="systems"'), `${lang}: the next step comes after the systems`);
  }
  // The bots card says what the customer sees, in the words of the two systems behind it.
  const bots = db.copy.en.automation.services.find((s) => s.id === 'bots').body;
  const booking = db.workflows.find((w) => w.id === 'whatsapp-booking');
  const tutor = db.workflows.find((w) => w.id === 'teacher-assistant-bot');
  assert.match(booking.summary.en, /taps a service, then a time slot, in WhatsApp buttons[\s\S]*Google Calendar[\s\S]*confirmed back on WhatsApp/);
  assert.match(bots, /picks a service, then a time, from WhatsApp buttons[\s\S]*Google Calendar[\s\S]*confirmed back on WhatsApp/);
  assert.match(tutor.summary.en, /private tutor in Saudi Arabia[\s\S]*students, schedules, cancellations, and dues/);
  assert.match(bots, /private tutor in Saudi Arabia manages students, schedules and dues/);
});

/* -------------------------------------------------------------------- dates */

test('a month is written in words, in the language of the page, with Latin digits', () => {
  assert.equal(monthYear('2025-01', 'en'), 'January 2025');
  assert.equal(monthYear('2026-11', 'ar'), 'نوفمبر 2026');
  assert.equal(monthYear('2026-11-03', 'en'), 'November 2026');
  assert.equal(monthYear('2026-02-05', 'ar'), 'فبراير 2026');
  assert.equal(monthYear('2021', 'en'), '2021');

  assert.equal(periodWords('2025-01', '2026-11', 'en', db.copy.en), 'January 2025 to November 2026');
  assert.equal(periodWords('2025-01', '2026-11', 'ar', db.copy.ar), 'يناير 2025 إلى نوفمبر 2026');
  assert.equal(periodWords('2025-01', null, 'en', db.copy.en), 'January 2025 to present');
  assert.equal(periodWords('2025-01', null, 'ar', db.copy.ar), 'يناير 2025 حتى الآن');
});

test('the work page shows every date in words and keeps the month for machines', () => {
  for (const lang of LANGS) {
    const html = page('work', lang);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const text = visibleText(html);

    for (const g of byCompany(db.experience)) {
      assert.ok(text.includes(periodWords(g.start, g.end, lang, db.copy[lang])), `${lang}: ${g.company} tenure`);
      for (const r of g.roles) {
        assert.ok(text.includes(periodWords(r.start, r.end, lang, db.copy[lang])), `${lang}: ${r.id}`);
        assert.ok(main.includes(`<time datetime="${r.start}">${monthYear(r.start, lang)}</time>`), `${lang}: ${r.id} lost its datetime`);
      }
    }
    for (const cr of db.credentials) {
      assert.ok(main.includes(`datetime="${cr.issued}">${monthYear(cr.issued, lang)}</time>`), `${lang}: ${cr.id}`);
    }
    assert.ok(!/\b\d{4}-\d{2}\b/.test(text), `${lang}: a raw month is visible: ${text.match(/.{0,20}\b\d{4}-\d{2}\b.{0,20}/)?.[0]}`);
  }
});

/* ------------------------------------------------------------ Arabic polish */

/* In an Arabic sentence the two apps are written the way people in Saudi
   Arabia write them. The Latin names stay in the stack badges, which are
   lists of product names and not sentences. */
/* One word per thing. Shops are محلات on the filter chips, so they are
   محلات in every sentence too; and a conjunction joins the Latin word it
   precedes ("وn8n"), the way the rest of the Arabic copy writes it. */
test('Arabic copy uses one word for shops and joins و to a Latin word', () => {
  const hits = [];
  const walk = (node, path) => {
    if (typeof node === 'string') {
      if (/متاجر/.test(node)) hits.push(`${path}: متاجر`);
      if (/(?<![\u0621-\u064A])و [A-Za-z]/.test(node)) hits.push(`${path}: a loose و before a Latin word`);
    } else if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
  };
  walk(db.copy.ar, 'copy.ar');
  assert.deepEqual(hits, []);
  assert.equal(db.copy.ar.showcase.segments.shops, 'محلات');
});

/* Arabic that says what the English says, in the places a reviewer found it
   saying something else. */
test('the Arabic service cards say what the systems do', () => {
  const body = Object.fromEntries(db.copy.ar.automation.services.map((s) => [s.id, s.body]));
  // A reason for every rejected row, not a rejection of every row.
  assert.match(body.data, /سبب الرفض لكل صف مرفوض/);
  // The owner approves on Telegram; the review is not "from Telegram".
  assert.match(body.reviews, /يوافق صاحب العمل عبر تيليجرام/);
  assert.ok(!/سلبي من تيليجرام/.test(body.reviews));
  // The card and the system it links to name the product the same way: Google is غوغل in an Arabic sentence.
  assert.match(body.reviews, /تقييمات غوغل/);
  assert.match(db.workflows.find((w) => w.id === 'google-review-reply').name.ar, /تقييمات غوغل/);
});

/* One thing, one spelling, and one set of digits. Excel was written two ways
   in the Arabic data, and a page showed "70+" a few lines above "٧٠": the
   dates, the figures and the captions are all in Western digits. */
test('the Arabic data writes Excel in Latin letters and every number in Western digits', () => {
  const names = ['projects', 'workflows', 'case-study', 'showcase', 'services', 'experience', 'credentials', 'testimonials', 'skills', 'profile', 'copy/ar'];
  for (const name of names) {
    const raw = readFileSync(`data/${name}.json`, 'utf8');
    assert.ok(!/[إا]كسل/.test(raw), `data/${name}.json: Excel in Arabic letters`);
    const digits = raw.match(/.{0,25}[\u0660-\u0669].{0,25}/);
    assert.equal(digits, null, `data/${name}.json: Arabic-Indic digits in "${digits?.[0]}"`);
  }
  assert.ok(/ملف Excel/.test(readFileSync('data/workflows.json', 'utf8')));
});

/* The labels of a flow are printed as the numbered steps of a page, under
   prose that already names the same things. They use the words of that
   prose: Smart Scanner reads invoices, the tutor is a مدرّس, and the marks
   the sentences carry are on the labels too. */
test('the step labels of a flow use the words of the page they are printed on', () => {
  const flow = (id) => db.workflows.find((w) => w.id === id).flow.nodes.map((n) => n.label);
  for (const label of flow('smart-scanner-pipeline')) {
    assert.ok(!/receipt/i.test(label.en) && !label.ar.includes('إيصال'), `Smart Scanner speaks of invoices, not "${label.en}" / "${label.ar}"`);
  }
  assert.ok(flow('smart-scanner-pipeline').some((l) => l.en === 'Invoice upload' && l.ar === 'رفع الفاتورة'));
  assert.ok(flow('smart-scanner-pipeline').some((l) => l.en === 'Valid invoice?' && l.ar === 'هل الفاتورة صالحة؟'));
  // The check for a chess club's registrations does read receipts.
  assert.ok(flow('receipt-verify').some((l) => l.en === 'Receipt upload'));
  assert.ok(flow('teacher-assistant-bot').some((l) => l.ar === 'الوكيل الذكي للمدرّس') && db.workflows.find((w) => w.id === 'teacher-assistant-bot').summary.ar.includes('المدرّس'));

  const labels = db.workflows.filter((w) => w.flow).flatMap((w) => w.flow.nodes.map((n) => n.label.ar));
  for (const bare of [/تلقائيا(?!ً)/, /آليا(?!ً)/, /مصرح/, /الموحد(?!ّ)/, /مولد(?!ّ)/, /مخصص/, /موجه/, /كمتجاهل/]) {
    assert.deepEqual(labels.filter((l) => bare.test(l)), [], `a label without the marks the prose carries: ${bare}`);
  }
});

test('Arabic sentences write واتساب and تيليجرام, one spelling each', () => {
  const hits = [];
  const walk = (node, path, arabic) => {
    if (typeof node === 'string') {
      if (arabic && /[؀-ۿ]/.test(node) && /Telegram|WhatsApp|تيليغرام|تلغرام|تلجرام|تليجرام|واتس اب|وتساب/.test(node)) hits.push(`${path}: ${node.slice(0, 80)}`);
    } else if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${path}[${i}]`, arabic));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`, arabic || k === 'ar');
  };
  const { copy, ...data } = loaded;
  walk(copy.ar, 'copy.ar', true);
  walk(data, 'data', false);
  assert.deepEqual(hits, []);
});

/* Google, the company and its search, is «غوغل» in an Arabic sentence: one
   spelling, where the copy had "Google" in Latin letters and once «قوقل». The
   names of its tools are names, and stay in Latin letters exactly as Google
   writes them. The English copy is not touched. */
const GOOGLE_TOOLS = ['Search Console', 'Analytics', 'Tag Manager', 'Calendar', 'Sheets', 'Drive', 'Play', 'Business Profile', 'Maps', 'Fonts'];

test('Arabic sentences write Google as غوغل, and the names of its tools in Latin letters', () => {
  const tool = new RegExp(`^ (?:${GOOGLE_TOOLS.join('|')})\\b`);
  const hits = [];
  let ghoghel = 0;
  const walk = (node, path, arabic) => {
    if (typeof node === 'string') {
      if (!arabic || !/[؀-ۿ]/.test(node)) return;
      if (/قوقل|جوجل|غوغول|كوكل/.test(node)) hits.push(`${path}: another spelling of غوغل`);
      for (const m of node.matchAll(/Google/g)) if (!tool.test(node.slice(m.index + 'Google'.length))) hits.push(`${path}: "Google" in Latin letters in "${node.slice(Math.max(0, m.index - 20), m.index + 20)}"`);
      ghoghel += (node.match(/غوغل/g) ?? []).length;
    } else if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${path}[${i}]`, arabic));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`, arabic || k === 'ar');
  };
  const { copy, ...data } = loaded;
  walk(copy.ar, 'copy.ar', true);
  walk(data, 'data', false);
  assert.deepEqual(hits, []);
  assert.ok(ghoghel > 20, `only ${ghoghel} mentions were read, so this proves little`);
  // The tools keep their names, in Arabic too.
  const ar = JSON.stringify(copy.ar);
  for (const name of ['Google Search Console', 'Google Analytics', 'Google Tag Manager']) assert.ok(ar.includes(name), name);
  // The English copy writes Google as it always has.
  assert.ok(!/غوغل/.test(JSON.stringify(copy.en)));
  // The detector does find each case.
  const probe = (s) => {
    hits.length = 0;
    walk({ ar: s }, 'x', false);
    return hits.length;
  };
  assert.equal(probe('على خرائط Google'), 1);
  assert.equal(probe('الرد على تقييمات قوقل'), 1);
  assert.equal(probe('أجهّز Google Search Console وGoogle Analytics'), 0);
  assert.equal(probe('على خرائط غوغل'), 0);
});

/* ------------------------------------------------ what a client is told */

/* Four places tell a client what to send: the websites card, the closing
   block of the home page, the closing block of the websites page and the
   contact page. Each names all three readers of the headline, a person, a
   company and a shop: the home page used to leave the company out. */
test('every place that says what to send names a profile, a company site and a shop listing', () => {
  const places = (c) => [c.home.offers[1].next, c.home.ctaBody, c.showcase.ctaBody, c.contact.projectBody];
  for (const text of places(db.copy.en)) {
    assert.match(text, /your LinkedIn profile, your company's current site or your shop's Google Maps listing/, text);
  }
  for (const text of places(db.copy.ar)) {
    // One "link" governs all three, and a profile is called what LinkedIn calls it in Arabic:
    // "ملفك على LinkedIn" also reads as "your file, over LinkedIn".
    assert.ok(text.includes('أرسل لي رابط ملفك الشخصي على LinkedIn، أو موقع شركتك الحالي، أو محلك على خرائط غوغل'), text);
    assert.ok(!text.includes('ملفك على LinkedIn') && !text.includes('رابط محلك'), text);
  }
  // Both asks of the home closing block survive: the site, then the work to automate.
  assert.match(db.copy.en.home.ctaBody, /^For a website, [\s\S]*For automation, describe the work your team repeats by hand\. I will tell you what I would build\.$/);
});

/* Arabic the editor corrected, each held so that it does not slip back. */
test('the Arabic of the new copy agrees with itself', () => {
  const ar = db.copy.ar;
  const all = JSON.stringify(ar);

  // Two subjects joined by "and" take a dual; with "or" the singular is right, as on the websites card.
  assert.ok(ar.home.intro.endsWith('يصل الطلب أو الحجز جاهزاً على واتساب.'), ar.home.intro);
  assert.ok(ar.home.offers[1].body.includes('والطلب أو الحجز عبر واتساب'));

  // A team repeats work "manually"; "by his hand" stays where one person does it.
  assert.ok(!/فريقك بيده/.test(all), 'a whole team with one hand');
  for (const text of [ar.home.offers[0].body, ar.home.ctaBody, ar.contact.projectBody]) assert.ok(text.includes('يكرّره فريقك يدوياً'), text);
  assert.ok(ar.home.offers[0].example.includes('دون أن يفتح أحد إيصالاً بيده'));

  // A bare present after a full stop reads unfinished: the last sentence opens with "then".
  for (const text of [ar.home.ctaBody, ar.contact.projectBody]) {
    assert.ok(text.endsWith('. ثم أخبرك بما سأبنيه.'), text);
    assert.ok(!/\. وأخبرك/.test(text), text);
  }
  assert.ok(!/\. وأخبرك/.test(all), 'a sentence opens with a bare "and I tell you"');

  // One word per thing: a product feature is "مزيّة" on this site, and a job is "وظيفة".
  const roles = ar.about.faq[5].a;
  assert.ok(roles.includes('والمزايا القائمة على النماذج اللغوية الكبيرة') && roles.includes('وتناسبه كذلك وظيفة في الواجهات الأمامية ضمن فريق يبني مزايا ذكاء اصطناعي'), roles);
  assert.ok(!/خصائص|دور في/.test(roles), roles);

  // "A project starts with a review, and with contacting" was a second object; it is its own sentence now.
  assert.ok(ar.about.faq[7].a.endsWith('يبدأ المشروع بمراجعة العمل كما يجري اليوم. وللتواصل معه: واتساب أو البريد الإلكتروني، وكلاهما في صفحة التواصل.'), ar.about.faq[7].a);

  // Two buttons side by side are in one grammatical form: both imperatives.
  assert.equal(ar.ui.downloadCv, 'حمّل السيرة الذاتية');
  assert.match(ar.home.ctaButton, /^تواصل/);
  for (const lang of LANGS) {
    const row = page('contact', lang);
    assert.ok(row.includes(`${db.copy[lang].ui.downloadCv} · PDF`), `${lang}: the CV row`);
  }

  // The chat card names each way to reach him by the word the contact page has for it.
  const chatAr = readFileSync('assets/js/chat/script.ar.js', 'utf8').replace(/<span class="visually-hidden">[^<]*<\/span>/g, '').replace(/<\/?a\b[^>]*>/g, '');
  assert.ok(chatAr.includes(`<b>${ar.contact.whatsappLabel}</b> · <b>${ar.contact.emailLabel}</b> · <b>LinkedIn</b>`));
});

/* The labels under the figures: a counted noun takes the form its number
   asks for, and a label that cannot follow its figure is a caption. */
test('the Arabic labels of the figures are in the form their numbers ask for', () => {
  const label = (id, value) => db.projects.find((p) => p.id === id).metrics.find((m) => m.value === value).label;
  assert.equal(label('smart-scanner', '70+').ar, 'حقلاً مُستخرَجاً');
  assert.equal(label('smart-scanner', '494').ar, 'اختباراً آلياً');
  // Three to ten take a plural, eleven to ninety-nine a singular in the accusative, and a longer number follows its end.
  assert.equal(label('smart-scanner', '204').ar, 'ملفات مصدرية');
  assert.equal(label('smart-scanner', '13+').ar, 'فلتراً على الخادم');
  assert.equal(label('motion-studio', '318').ar, 'قالباً جاهزاً');
  assert.equal(label('motion-studio', '349').ar, 'انتقالاً بين المشاهد');
  assert.equal(label('motion-studio', '86').ar, 'مؤثراً صوتياً يتولّد في المتصفح');
  // The skills on the about page are counted from the data, so the word follows the count.
  const counted = [...page('about', 'ar').matchAll(/data-count>(\d+)<\/span>\s*<span class="proof__label">([^<]*أد[^<]*)</g)];
  assert.equal(counted.length, db.skills.length);
  for (const [, n, word] of counted) assert.equal(word, Number(n) > 10 ? 'أداة وممارسة' : 'أدوات وممارسات', `${n} ${word}`);
  assert.equal(label('cv-screener', '1,189').ar, 'اختباراً آلياً');
  // On the home page no project is named beside it, so "سيرة" alone did not say CV.
  assert.equal(label('cv-screener', '5,000').ar, 'سيرة ذاتية في اختبار الأداء');
  // Neither "2 دقيقة" nor "2 دقيقتين" is Arabic: the label names what is measured and its unit.
  const quote = label('dfs-dashboard', '<2');
  assert.equal(quote.ar, 'مدة إعداد عرض السعر بالدقائق عبر المنصّة، بعد إدخال البيانات');
  assert.match(quote.en, /^minutes per quotation with the platform, once the data is entered$/);
  // The change is named with a noun, not with a comparative carried over from English.
  const saving = homeProofFigures(db).find((f) => f.value.endsWith('%'));
  assert.equal(saving.label.ar, 'انخفاض في تكلفة الذكاء الاصطناعي لكل مستند');
  assert.equal(saving.label.en, 'lower AI cost per document');
  const strip = page('', 'ar');
  for (const f of homeProofFigures(db)) assert.ok(strip.includes(`<span class="proof__label">${f.label.ar}</span>`), f.label.ar);

  // "Today's advertisements" did not say job listings.
  assert.equal(db.workflows.find((w) => w.id === 'ai-job-match').outcome.ar, 'تتحوّل إعلانات الوظائف اليومية إلى قائمة قصيرة مقيّمة مسبقاً.');
});

/* The site's English is British, on every line of a page: the GoldenTag
   page had "jewellery" in its tagline and "Jewelry" in its title. The CV
   keeps its own American spelling and is not read here. */
test('the site spells jewellery one way', () => {
  for (const name of ['projects', 'experience', 'workflows', 'showcase', 'copy/en']) {
    assert.ok(!/jewelry/i.test(readFileSync(`data/${name}.json`, 'utf8')), `data/${name}.json`);
  }
  const goldentag = db.projects.find((p) => p.id === 'goldentag');
  assert.equal(goldentag.headline.en, 'Jewellery store management app in Flutter');
  assert.match(goldentag.problem.en, /^Jewellery retailers/);
  assert.match(goldentag.tagline.en, /jewellery/);
});
