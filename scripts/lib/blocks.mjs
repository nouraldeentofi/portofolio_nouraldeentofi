/**
 * HTML for every `@gen` marker.
 *
 * This is the single place that turns data into markup. Pages own their
 * prose and layout; this module owns every repeating list and every figure.
 */

import { escapeHtml, extAttrs, newTabHint, linkifyPeople } from './render.mjs';
import * as ld from './jsonld.mjs';
import { flowDiagram, flowGlyph, flowOrder } from './diagram.mjs';
import { icon } from './icons.mjs';
import { PAGES, pagePath, X_DEFAULT } from './sitemap.mjs';
import { byCompany, companyName } from './experience.mjs';
import { homeOffers as offersOf, automationServices as servicesOf, websitePrices, PRICES_ANCHOR } from './offers.mjs';
import { phoneDisplay, whatsappUrl, whatsappFirst } from './contact.mjs';
import { STATUSES } from './load.mjs';
import {
  detailName,
  detailHeadline,
  engineOf,
  canvasOwner,
  productStatus,
  productOf,
  hasDetail,
  projectHref,
  systemHref,
  siteHref,
  logoHref,
  showcaseItems,
  tagsOf,
  relatedProjects,
  relatedSystems,
  relatedSites,
  engineNeighbours,
  servicesOf as servicePagesOf,
  servicesFor,
  serviceProofs,
} from './details.mjs';

const e = escapeHtml;
const base = (db) => db.profile.site.replace(/\/$/, '');
const href = pagePath;

/**
 * A year is usually one string shared by both languages ("2026"). It becomes
 * `{en, ar}` the moment the wording differs — "2025 — present" must not show
 * the English word "present" on the Arabic page.
 */
export const yearOf = (y, lang) => (y && typeof y === 'object' ? y[lang] : y);

const PAGE_KEY = { '': 'home', about: 'about', work: 'work', projects: 'projects', showcase: 'showcase', automation: 'automation', chat: 'chat', contact: 'contact', privacy: 'privacy' };

/* Words, not a dash: "2025-01 to 2026-11", and "حتى الآن" with no "إلى" in front of it. */
export function period(start, end, c) {
  return end ? `${start} ${c.ui.to} ${end}` : `${start} ${c.ui.toPresent}`;
}

/* "November 2026" / "نوفمبر 2026", with Latin digits like every other date on the site.
   Takes a day ("2026-11-03") or a month ("2026-11"); a bare year is already words. */
export const monthYear = (iso, lang) =>
  /^\d{4}$/.test(iso)
    ? iso
    : new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(`${iso.length === 7 ? `${iso}-01` : iso}T00:00:00Z`),
      );

/**
 * A period the way a visitor reads it: "January 2025 to November 2026",
 * "يناير 2025 إلى نوفمبر 2026". A recruiter skimming the page should not have
 * to decode "2025-01". `period` above stays as it is for the llms files,
 * where the bare month is exactly what a model wants.
 */
export function periodWords(start, end, lang, c) {
  return end ? `${monthYear(start, lang)} ${c.ui.to} ${monthYear(end, lang)}` : `${monthYear(start, lang)} ${c.ui.toPresent}`;
}

/* One date on a page: the words for the reader, the month itself kept in `datetime` for a machine. */
const dateHtml = (iso, lang, cls = '') =>
  `<time${cls ? ` class="${cls}"` : ''} datetime="${e(iso)}">${e(monthYear(iso, lang))}</time>`;

/* `periodWords`, as markup. */
function periodHtml(start, end, lang, c) {
  return end
    ? `${dateHtml(start, lang)} ${e(c.ui.to)} ${dateHtml(end, lang)}`
    : `${dateHtml(start, lang)} ${e(c.ui.toPresent)}`;
}

const list = (items, cls = '') => `<ul class="${cls}">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

/**
 * Renders a person's or organisation's name, linked to their own page when
 * `data/links.json` knows one. An unknown entity renders as plain text —
 * a wrong link to a real person is far worse than no link.
 */
function entity(db, group, name, lang) {
  const url = db.links?.[group]?.[name]?.url ?? null;
  const label = e(name);
  if (!url) return label;
  return `<a class="entity" href="${e(url)}"${extAttrs(url)}>${label}${newTabHint(db.copy[lang].ui.opensInNewTab)}</a>`;
}

/** Prose that may name a person — escaped, with any known name linked. */
const prose = (db, text, lang) => linkifyPeople(db, text, lang);

export function aboutPersonal(db, lang) {
  const c = db.copy[lang];
  return `<div class="card card--row" data-reveal>
  <div class="card__main">
    <p class="card__body">${prose(db, c.about.personal, lang)}</p>
  </div>
  <aside class="card__aside">
    <ul class="badges badges--interests">
${(c.about.interests ?? []).map((i) => `      <li class="badge badge--interest">${e(i)}</li>`).join('\n')}
    </ul>
  </aside>
</div>`;
}

const org = (db, name, lang) => entity(db, 'organizations', name, lang);
const person = (db, name, lang) => entity(db, 'people', name, lang);

/**
 * A part that folds on a phone. It is an open `<details>` in the HTML, so a
 * reader without scripts, a crawler and a laptop have the whole text; a few
 * lines after the page close it on a phone (`closeFolds` in pages.mjs). Only
 * what is secondary goes in one: never what a thing is, its status, a price
 * or a way to write to him.
 *
 * On a wide screen neither the box nor its label is in the layout (`.fold` in
 * layout.css), so what it holds stands where it would without it.
 *
 * `name` is what the fold belongs to, for a reader who hears a list of three
 * folds with one label; `cls` is for a fold a phone lays out in its own way.
 */
export const fold = (label, body, { name = '', cls = '' } = {}) => `<details class="fold${cls && ` ${cls}`}" open>
<summary><span>${e(label)}</span>${name ? `<span class="visually-hidden">: ${e(name)}</span>` : ''}</summary>
${body}
</details>`;

const badges = (items) =>
  `<ul class="badges">${items.map((s) => `<li class="badge">${e(s)}</li>`).join('')}</ul>`;

/**
 * The control right after a long list. A phone shows the first rows of the
 * list, and the rest once this is open (`.more-rows` in phone.css). The whole
 * list is in the HTML, in one piece, and there is nothing in here: a wide
 * screen, and a browser that does not know the rule, show every row and no
 * control. `count` is how many rows the whole list has.
 */
const moreRows = (label, count) => `<details class="more-rows only-phone"><summary><span>${e(label)} (${count})</span></summary></details>`;

/* A showcase tag in the language of the page: see `tagsOf` in details.mjs,
   where the page of a site and its structured data read it too. */
export { tagsOf };

/* ------------------------------------------------------------------ head */

/*
 * Google Analytics is not in the head. No page names a Google script: the
 * id of the tag rides on the cookie bar (`consentBar`), and
 * assets/js/consent.js loads it only once the visitor has accepted.
 */

/**
 * What a page that may be shown in search allows Google to show of it: a
 * large image preview instead of a thumbnail, and a text or video snippet of
 * any length. Without the first rule Google keeps to a default-sized image.
 */
export const ROBOTS_INDEXABLE = 'max-image-preview:large, max-snippet:-1, max-video-preview:-1';

/** A page that must stay out of search. `follow`, so the links out of it still count. */
export const ROBOTS_NOINDEX = 'noindex, follow';

/**
 * `meta` is for a page that is not in the navigation and so has no entry in
 * the copy: a detail page hands in its own title and description, and the
 * picture it is shared with (`{ path, width, height, alt }`), built from the
 * data of the entry it is about.
 *
 * `listed: false` is a page that has an address and is kept out of search:
 * the page of a client site whose copy is (`detailIndexable` in
 * details.mjs). It carries `noindex, follow` as its one robots meta and
 * keeps everything else, its canonical, its language links and og:url,
 * because it is a page of its own, in both languages, that a visitor reaches.
 *
 * `noindex` is the 404. It is served at whatever address was not found, so
 * it has no address of its own to name: no canonical, no hreflang set and no
 * og:url. A page that says "do not index me" and "my real address is the
 * home page" in one breath asks two things of a search engine at once. Its
 * title and description are its own (`meta.notFound` in the copy), not the
 * home page's.
 */
export function headMeta(db, page, lang, { noindex = false, listed = true, meta = null } = {}) {
  const c = db.copy[lang];
  const other = lang === 'en' ? 'ar' : 'en';
  // Each page names what it is about and what people search for, rather than
  // one sitewide description that search engines treat as boilerplate.
  const own = meta ?? (noindex ? c.meta.notFound : c.meta.pages?.[PAGE_KEY[page]]);
  const title =
    own?.title ??
    (page === ''
      ? `${db.profile.name[lang]} | ${db.profile.headline[lang]}`
      : `${c.nav[PAGE_KEY[page]]} | ${db.profile.name[lang]}`);
  const description = own?.description ?? c.meta.description;
  const url = `${base(db)}${href(page, lang)}`;
  // The page's own picture when it has one; otherwise the generated share
  // card, not the portrait: profile.image stays reserved for a real photo and
  // its own structured-data treatment. Either way the size announced is the
  // size of that file, measured by the loader.
  // The alt text of the card says what is on the card, his name and what he
  // does, on whichever page it is shared from: a product page shared with the
  // card must not describe a product the picture does not show.
  const cardSize = db.imageSizes?.[db.profile.ogImage];
  const card = db.profile.ogImage
    ? {
        path: db.profile.ogImage,
        width: cardSize?.[0],
        height: cardSize?.[1],
        alt: `${db.profile.name[lang]} | ${db.profile.headline[lang]}`,
      }
    : null;
  const picture = meta?.image ?? card;
  const ogImage = picture ? `${base(db)}/${picture.path}` : null;

  return [
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(description)}">`,
    // Exactly one robots meta on every page, so there is one place to look.
    `<meta name="robots" content="${noindex || !listed ? ROBOTS_NOINDEX : ROBOTS_INDEXABLE}">`,
    ...(noindex
      ? []
      : [
          `<link rel="canonical" href="${url}">`,
          `<link rel="alternate" hreflang="${lang}" href="${url}">`,
          `<link rel="alternate" hreflang="${other}" href="${base(db)}${href(page, other)}">`,
          // What a browser set to neither language is offered: see X_DEFAULT in
          // sitemap.mjs, which the sitemap reads too, so the two cannot disagree.
          `<link rel="alternate" hreflang="x-default" href="${base(db)}${href(page, X_DEFAULT)}">`,
        ]),
    // The pages of the navigation are about him. A detail page is about a
    // thing he made, and the privacy page about the site itself.
    `<meta property="og:type" content="${meta || !PAGES.includes(page) ? 'website' : 'profile'}">`,
    // One site name on every page in both languages, the same one the WebSite
    // node gives: Google reads it from here and will not choose between two.
    `<meta property="og:site_name" content="${e(db.profile.name.en)}">`,
    `<meta property="og:title" content="${e(title)}">`,
    `<meta property="og:description" content="${e(description)}">`,
    ...(noindex ? [] : [`<meta property="og:url" content="${url}">`]),
    `<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ar_SA'}">`,
    `<meta property="og:locale:alternate" content="${lang === 'en' ? 'ar_SA' : 'en_US'}">`,
    ...(ogImage
      ? [
          `<meta property="og:image" content="${ogImage}">`,
          ...(picture.width && picture.height
            ? [
                `<meta property="og:image:width" content="${picture.width}">`,
                `<meta property="og:image:height" content="${picture.height}">`,
              ]
            : []),
          `<meta property="og:image:alt" content="${e(picture.alt ?? title)}">`,
          `<meta name="twitter:card" content="summary_large_image">`,
          `<meta name="twitter:image" content="${ogImage}">`,
        ]
      : [`<meta name="twitter:card" content="summary">`]),
    `<meta name="author" content="${e(db.profile.name[lang])}">`,
  ].join('\n');
}

/**
 * `pageLd: false` is for a page that is laid out as another page is, which is
 * the 404: it carries the site-wide nodes, but it is not the home page, so it
 * must not announce itself as his ProfilePage, and its Person node is the
 * slim one, not the home page's.
 *
 * The ProfilePage date is `updated` in data/profile.json, set by hand when
 * his identity facts change (`ld.profileModified`). It is not the day of the
 * build: nothing in here reads the clock, and the profile does not change
 * because the site was rebuilt.
 *
 * `nodes` is for a page outside the navigation: a detail page hands in its
 * own breadcrumb and the node for the thing it is about.
 */
export function headLd(db, page, lang, { pageLd = true, nodes = null } = {}) {
  // The Person node carries what this page shows about him and no more.
  const site = [ld.personLd(db, lang, pageLd && !nodes ? page : null), ld.websiteLd(db)];
  if (!pageLd) return ld.toScriptTag(...site);
  if (nodes) return ld.toScriptTag(...site, ...nodes);

  const extra = {
    '': [ld.profilePageLd(db, lang, ld.profileModified(db)), ...ld.servicesLd(db, lang)],
    about: [ld.faqLd(db, lang)],
    work: [ld.experienceLd(db, lang), ...ld.recommendationsLd(db, lang)],
    projects: [ld.projectsLd(db, lang)],
    showcase: [ld.showcaseLd(db, lang)],
    automation: [ld.workflowsLd(db, lang)],
    contact: [ld.contactPageLd(db, lang)],
    chat: [],
    // The privacy page: the slim Person node and the trail, nothing more.
    privacy: [],
  }[page] ?? [];

  return ld.toScriptTag(...site, ld.breadcrumbLd(page, lang, db), ...extra);
}

/* ------------------------------------------------------------------ home */

/* A sentence with a name in it: "n8n canvas: {name}", "{name} on desktop and phone". */
const named = (pattern, name) => pattern.replace('{name}', name);

/**
 * The short link from a card to the page of the thing it shows. The visible
 * word is the same on every card, so the name follows it for anyone who
 * hears the link read out on its own.
 */
const namedLink = (label, to, name) =>
  `<a class="btn btn--ghost" href="${to}">${e(label)}<span class="visually-hidden">: ${e(name)}</span></a>`;

const detailsLink = (c, to, name) => namedLink(c.ui.details, to, name);

/**
 * What the button to a project's public address says. A listing on Google
 * Play is not a site to visit, so it is named as what it is. A product whose
 * engine is in private beta (`status`, from `productStatus`) is not called
 * live; every other address is the live product.
 */
export const liveLabel = (c, url, status) =>
  /^https?:\/\/play\.google\.com\//.test(url) ? c.ui.visitPlay : status === 'beta' ? c.ui.visitBeta : c.ui.visitLive;

/** That button, in the weight the card asks for. `name` is whose it is, for a reader who hears it on its own. */
export const liveLink = (c, url, name, cls = 'btn', status) =>
  `<a class="${cls}" href="${e(url)}"${extAttrs(url)}>${e(liveLabel(c, url, status))}<span class="visually-hidden">: ${e(name)}</span>${newTabHint(c.ui.opensInNewTab)}</a>`;


/**
 * What he offers, right under the hero: one card per offer, each leading to
 * the page that covers it. The title is the link, so the page it points at
 * is named in the words people search for; the button repeats it for a thumb.
 *
 * Each part of the offer is a line of its own (`OFFER_PARTS` in offers.mjs):
 * the job, the example, the next step, and the tools last and quiet. The
 * websites card adds one line after the next step that leads to the prices
 * on its page; the amounts stay there, beside the kinds of site they buy.
 *
 * Above the button, each card names the service pages of its kind of work
 * (`services` in `OFFERS`, read against `parent` in data/services.json), in
 * the row the pages that sell the work use, so a reader who came for one
 * service reaches its page from the first screen.
 *
 * A phone folds the example and the first step (and the tools, where they
 * follow at once): the job, the prices and every way on stay in the open.
 */
export function homeOffers(db, lang) {
  const c = db.copy[lang];
  const line = (cls, text) => (text ? `\n  <p class="${cls}">${e(text)}</p>` : '');
  return offersOf(db, lang)
    .map((o) => {
      const to = href(o.page, lang);
      const prices = o.prices ? `\n  <p class="card__body offer__prices"><a href="${to}#${PRICES_ANCHOR}">${e(o.prices)}</a></p>` : '';
      const tools = line('card__tools', o.tools);
      const start = `${line('card__body', o.example)}${line('card__body', o.next)}${prices ? '' : tools}`.trim();
      return `<article data-reveal class="card offer" id="offer-${e(o.id)}">
  <h3 class="card__title"><a href="${to}">${e(o.title)}</a></h3>
  <span class="offer__icon">${icon(PAGE_KEY[o.page])}</span>${line('card__body', o.body)}
  ${fold(c.ui.offerFold, start, { name: o.title })}${prices}${prices ? tools : ''}${offerServiceLinks(db, o, lang)}
  <div class="card__foot"><a class="btn btn--ghost" href="${to}">${e(o.cta)}</a></div>
</article>`;
    })
    .join('\n');
}

/* Service pages as links, each by its name, in the order of the data. */
const serviceAnchors = (pages, lang) => pages.map((d) => ` <a href="${href(d.page, lang)}">${e(detailName(d, lang))}</a>`).join('');

/* The service pages of an offer's kind of work, as a row inside its card; nothing when it has none. */
function offerServiceLinks(db, o, lang) {
  const pages = servicePagesOf(db, o.services);
  if (!pages.length) return '';
  return `\n  <p class="service-links service-links--card"><span>${e(db.copy[lang].services.linksLabel)}</span>${serviceAnchors(pages, lang)}</p>`;
}

/**
 * The figures of the "In numbers" strip, each read from the data.
 *
 * A figure earns its place here when a reader who is not an engineer can
 * weigh it, or when an engineer would ask for it first: the sites delivered,
 * what the invoice product reads and how fast, what the routing saved, the
 * tests and the load test. Counts of things made (workflows, source files)
 * stay on the project and system pages, where the reader who wants them
 * looks.
 *
 * A product figure is named by its project and its value, and keeps the
 * label the project page prints, so the two cannot disagree. One that has
 * left the data stops the build instead of leaving a gap in the strip. A
 * phone prints the name of the product under it (`of`): "494 automated
 * tests" says nothing until it says of what.
 *
 * The Arabic noun after the number of sites is the form for eleven to
 * ninety-nine. Outside that range the label has to be rewritten.
 */
const HOME_PROOF = [
  ['smart-scanner', '70+'],
  ['smart-scanner', '~10'],
  ['smart-scanner', '494'],
  ['cv-screener', '5,000'],
];

export function homeProofFigures(db) {
  const metric = ([id, value]) => {
    const project = db.projects.find((p) => p.id === id);
    const found = project?.metrics?.find((m) => m.value === value);
    if (!found) throw new Error(`blocks.mjs: the home page shows "${value}" of ${id}, which is not in projects.json`);
    return { ...found, of: project.name };
  };
  const saving = db.caseStudy?.figures?.find((f) => f.id === 'saving');
  if (!saving) throw new Error('blocks.mjs: the home page shows the saving of the cost case study, which is not in case-study.json');
  const [fields, seconds, tests, cvs] = HOME_PROOF.map(metric);

  return [
    { value: String(db.showcase.sites.length), label: { en: 'websites for professionals, companies and shops', ar: 'موقعاً للأفراد والشركات والمحلات' } },
    fields,
    seconds,
    // "About", as every other text of his says it: the saving is a measured average.
    { value: `~${saving.value}`, label: { en: 'lower AI cost per document', ar: 'انخفاض في تكلفة الذكاء الاصطناعي لكل مستند' } },
    tests,
    cvs,
  ];
}

/**
 * What a picture in a link carries where the name stands beside it: the link
 * is read out once, by its words. The alt text stays in the page, for whoever
 * searches pictures.
 */
const heard = (yes) => (yes ? '' : ' aria-hidden="true"');

/** The size a logo is shown at. Every file is drawn on one canvas, three pixels to each of these. */
const LOGO_BOX = 'width="96" height="64"';

/**
 * The logos of the companies and clients he has worked with, in the order of
 * data/worked-with.json: the newest first. One strip under the hero of the
 * home page, each logo over its name in words, and a quieter one at the head
 * of the footer of every page (`names: false`), where the alt text names it.
 *
 * The page holds one plain list, which is all a crawler, a reader without
 * scripts or a visitor who asked for less motion ever gets. The stylesheet
 * lets the same list pass by (assets/css/logos.css): each logo starts from
 * its own place in the row (`--i` of `--n`), so nothing is copied to close
 * the loop. assets/js/logos.js starts it on screen, and the button beside
 * the words above it (`logosPause`) stops it.
 *
 * A logo whose colours would be lost on the dark theme has a second drawing.
 * Both are in the page, described alike, and the stylesheet shows the one of
 * the theme: the other is out of sight and is not read out.
 */
export function logoStrip(db, lang, { names = true } = {}) {
  const c = db.copy[lang];
  const picture = (file, name, theme = '') =>
    `<img class="logos__img${theme && ` logos__img--${theme}`}" src="${img(db, file)}" alt="${e(c.ui.logoOf.replace('{name}', name))}"${heard(!names)} ${LOGO_BOX} loading="lazy" decoding="async">`;

  return `<div class="logos${names ? '' : ' logos--quiet'}" data-logos>
<ul class="logos__row" style="--n:${db.workedWith.length}">
${db.workedWith
  .map((w, i) => {
    const name = companyName(w.name, lang);
    const drawings = w.images.dark
      ? [picture(w.images.light, name, 'light'), picture(w.images.dark, name, 'dark')]
      : [picture(w.images.light, name)];
    const to = logoHref(w, lang);
    const tag = to ? 'a' : 'span';
    return `  <li class="logos__item" style="--i:${i}"><${tag} class="logos__logo"${to ? ` href="${e(to)}"` : ''}>
    ${drawings.join('\n    ')}${names ? `\n    <span class="logos__name">${e(name)}</span>` : ''}
  </${tag}></li>`;
  })
  .join('\n')}
</ul>
</div>`;
}

/** The button that stops the logos. It ships hidden: without the script nothing moves, and it would do nothing. */
export const logosPause = (db, lang) =>
  `<button class="logos__pause" type="button" data-logos-pause aria-pressed="false" aria-label="${e(db.copy[lang].ui.pauseLogos)}" hidden></button>`;

export function homeProof(db, lang) {
  const picks = homeProofFigures(db);

  return `<ul class="proof">
${picks
  .map(
    (m) => `  <li class="proof__item">
    <span class="proof__value" data-count>${e(m.value)}</span>
    <span class="proof__label">${e(m.label[lang])}</span>${m.of ? `
    <span class="proof__of only-phone">${e(m.of)}</span>` : ''}
  </li>`,
  )
  .join('\n')}
</ul>`;
}

/* The shape of a flow, its real nodes and lines (`flowGlyph`), large: the
   picture a phone shows of a thing that runs and has no screen of its own. */
const cover = (flow) => (flow ? `<div class="cover" aria-hidden="true">${flowGlyph(flow)}</div>` : '');

/** A product with no screenshot opens with the shape of its engine; nothing for one with neither. */
const flowCover = (db, p) => (p.images ? '' : cover(engineOf(db, p)?.flow));

export function homeFeatured(db, lang) {
  const p = db.projects.find((x) => x.featured);
  const c = db.copy[lang];

  return `<article data-reveal class="card card--featured">
  ${flowCover(db, p)}
  <p class="card__meta"><span>${e(p.category[lang])}</span><span>${e(yearOf(p.year, lang))}</span></p>
  <h3 class="card__title"><a href="${projectHref(p, lang)}">${e(p.name)}</a></h3>
  <p class="card__body">${e(p.tagline[lang])}</p>
  <dl class="card__body">
    <dt>${e(c.ui.problem)}</dt><dd>${prose(db, p.problem[lang], lang)}</dd>
    <dt>${e(c.ui.built)}</dt><dd>${prose(db, p.built[lang], lang)}</dd>
    <dt>${e(c.ui.role)}</dt><dd>${prose(db, p.role[lang], lang)}</dd>
  </dl>
  ${badges(p.stack)}
  <div class="card__foot">
    ${p.url ? liveLink(c, p.url, p.name, 'btn', productStatus(db, p)) : ''}
    ${namedLink(c.ui.viewProject, projectHref(p, lang), p.name)}
  </div>
</article>`;
}

/**
 * The button of a system card on the home page says what it opens: the
 * details of a system that has a page of its own, or the project whose page
 * shows it, named by that project.
 */
function systemButton(db, w, lang) {
  const c = db.copy[lang];
  const product = productOf(db, w);
  return product ? namedLink(c.ui.viewProject, systemHref(db, w, lang), product.name) : detailsLink(c, systemHref(db, w, lang), w.name[lang]);
}

/** How many systems the home page shows. */
const HOME_SYSTEMS = 3;

/**
 * Three systems on the home page, each told by what it changed.
 *
 * The section above them promises work taken over from people, so a card
 * prints the outcome of its system and the honest status the automation page
 * gives it. How the system is built, the summary an engineer reads, stays on
 * its own page and on the automation page.
 */
export function homeAutomation(db, lang) {
  const c = db.copy[lang];
  return db.workflows
    .slice(0, HOME_SYSTEMS)
    .map(
      (w) => `<article data-reveal class="card">
  <p class="card__meta"><span class="status status--${e(w.status)}">${e(c.ui.status[w.status])}</span><span>${e(w.kind[lang])}</span><span>${e(yearOf(w.year, lang))}</span>${w.flow ? flowGlyph(w.flow) : ''}</p>
  <h3 class="card__title"><a href="${systemHref(db, w, lang)}">${e(w.name[lang])}</a></h3>
  <p class="card__body">${prose(db, w.outcome[lang], lang)}</p>
  ${badges(w.services.slice(0, 4))}
  <div class="card__foot">${systemButton(db, w, lang)}</div>
</article>`,
    )
    .join('\n');
}

/** The home page shows a handful; the projects page has every one. */
const HOME_PROJECTS = 6;

/**
 * The cards are a shelf on a phone, and open with the project's screenshots
 * there. A product whose engine is one of the systems in the section above
 * (`is-told`) leads to the page that system already leads to, so a phone
 * shows it once.
 */
export function homeProjects(db, lang) {
  const c = db.copy[lang];
  const told = db.workflows.slice(0, HOME_SYSTEMS).map((w) => w.id);
  return db.projects
    .filter((p) => !p.featured)
    .slice(0, HOME_PROJECTS)
    .map(
      (p) => `<article data-reveal class="card${told.includes(p.workflow) ? ' is-told' : ''}">
  ${p.images ? `<div class="card__media only-phone">${deviceStage(db, p, lang)}</div>` : ''}
  <p class="card__meta"><span>${e(p.category[lang])}</span><span>${e(yearOf(p.year, lang))}</span></p>
  <h3 class="card__title"><a href="${projectHref(p, lang)}">${e(p.name)}</a></h3>
  <p class="card__body">${e(p.tagline[lang])}</p>${p.images ? '' : inlineMetrics(p.metrics, lang, ' only-phone')}
  ${badges(p.stack.slice(0, 4))}
  <div class="card__foot">${p.url ? liveLink(c, p.url, p.name, 'btn btn--ghost', productStatus(db, p)) : ''}</div>
</article>`,
    )
    .join('\n');
}

/** The sentences of a text, each with the mark that ends it. */
const sentencesOf = (text) => String(text).trim().split(/(?<=[.!?؟])\s+/);

/* The most a quote may run to on the home page, in either language. */
const QUOTE_LIMIT = 450;

/**
 * The opening of a recommendation, cut where a sentence ends.
 *
 * The home page used to cut each quote at a fixed number of characters, which
 * stopped it inside a word, with an ellipsis, on a page that sells care. Now
 * a quote is shown whole when it fits, and otherwise as its first sentences:
 * as many as fit in every language at once, so the Arabic and the English
 * card end on the same sentence. The words are the recommender's own; only
 * the place where the excerpt stops is chosen here.
 *
 * `quote` is `{ en, ar }`. A translation that splits into a different number
 * of sentences is cut on its own, by the same rule.
 */
export function quoteExcerpt(quote, lang, limit = QUOTE_LIMIT) {
  const parts = Object.fromEntries(Object.entries(quote).map(([l, text]) => [l, sentencesOf(text)]));
  const fits = (sentences, n) => sentences.slice(0, n).join(' ').length <= limit;
  const inStep = new Set(Object.values(parts).map((x) => x.length)).size === 1;
  const group = inStep ? Object.values(parts) : [parts[lang]];

  let n = parts[lang].length;
  while (n > 1 && !group.every((sentences) => fits(sentences, n))) n -= 1;
  return parts[lang].slice(0, n).join(' ');
}

/**
 * What a recommender does, each part of it apart from the others: in an
 * Arabic line two Latin names on either side of the dot would change places.
 */
const personTitle = (title) =>
  title
    .split(' · ')
    .map((part) => `<bdi>${e(part)}</bdi>`)
    .join(' · ');

export function homeQuote(db, lang) {
  return db.testimonials
    .filter((t) => t.featured)
    .slice(0, 2)
    .map(
      (t) => `<figure data-reveal class="quote">
  <blockquote class="quote__body">${e(quoteExcerpt(t.quote, lang))}</blockquote>
  <figcaption class="quote__author">${person(db, t.author, lang)}<span class="quote__role">${personTitle(t.title[lang])}</span></figcaption>
</figure>`,
    )
    .join('\n');
}

/* ----------------------------------------------------------------- about */

/**
 * His portrait, beside the story about him.
 *
 * Until now the photo was only the small avatar in the header and the
 * full-size view behind it, which is closed until someone opens it. Google
 * reads the words around an image to decide what it shows, and most searches
 * that reach this site are for his name, so the picture stands where the
 * text about him is, with an alt that describes it and a caption that names
 * him. The address is the bare one, the same the Person node gives.
 *
 * Not lazy: on a phone it is the first thing under the heading. Nothing is
 * rendered while the data has no portrait.
 */
export function aboutPortrait(db, lang) {
  if (!db.profile.image) return '';
  const c = db.copy[lang].about;
  return `<figure class="about-portrait" data-reveal>
  <img src="/${e(db.profile.image)}" alt="${e(c.portraitAlt)}" width="720" height="720" decoding="async">
  <figcaption>${e(c.portraitCaption)}</figcaption>
</figure>`;
}

export function aboutBody(db, lang) {
  // The story is told as a pipeline: each paragraph is a node on a line,
  // the same motif the background and the page spine use. A phone opens with
  // the first one, and the rest of the story is a tap away.
  const c = db.copy[lang].about;
  const [first, ...rest] = c.body.map(
    (p, i) => `  <p class="narrative__step${i === 0 ? ' narrative__step--lead' : ''}" data-reveal>${prose(db, p, lang)}</p>`,
  );
  return `<div class="narrative">
${first}
${fold(c.storyMore, rest.join('\n'))}
</div>`;
}

/** What he works by. On a phone each is its title, and its words open under it. */
export function aboutPrinciples(db, lang) {
  const c = db.copy[lang];
  return c.about.principles
    .map(
      (p, i) => `<article data-reveal class="card card--row">
  <div class="card__main">
    <h3 class="card__title">${e(p.title)}</h3>
    ${fold(c.ui.details, `<p class="card__body">${prose(db, p.body, lang)}</p>`, { name: p.title, cls: 'fold--title' })}
  </div>
  <aside class="card__aside card__aside--index">
    <span class="card__index" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
  </aside>
</article>`,
    )
    .join('\n');
}

export function aboutSkills(db, lang) {
  const c = db.copy[lang];
  return db.skills
    .map(
      (g) => `<article data-reveal class="card card--row">
  <div class="card__main">
    <h3 class="card__title">${e(g.category[lang])}</h3>
    ${badges(g.items)}
  </div>
  <aside class="card__aside">
    <ul class="proof proof--inline">
      <li class="proof__item">
        <span class="proof__value" data-count>${g.items.length}</span>
        <span class="proof__label">${e(g.items.length > 10 ? c.about.skillsCountLabel : c.about.skillsCountLabelFew)}</span>
      </li>
    </ul>
  </aside>
</article>`,
    )
    .join('\n');
}

/**
 * Questions with their answers, `[{ q, a }]`, each a row that opens: the
 * about page's, and a service page's. The answer is in the HTML whether or
 * not the row is opened, and the FAQPage node of the page repeats the same
 * words (`faqPageLd` in jsonld.mjs).
 *
 * An answer that sends the reader to a part of a service page (`to`, the id
 * of that part) is followed by a link there, named by its heading (`parts`).
 */
export function faqCards(db, items, lang, parts = {}) {
  return items
    .map(
      (f) => `<details data-reveal class="card card--faq">
  <summary><strong>${e(f.q)}</strong></summary>
  <p class="card__body">${prose(db, f.a, lang)}</p>${f.to ? `
  <p class="card__go"><a href="#${e(f.to)}">${e(parts[f.to])}</a></p>` : ''}
</details>`,
    )
    .join('\n');
}

export const aboutFaq = (db, lang) => faqCards(db, db.copy[lang].about.faq, lang);

/* ------------------------------------------------------------------ work */

/** How many of the newest jobs a phone opens with a few lines, and how many of
    the newest recommendations it shows in full. */
const TOLD_IN_FULL = 2;
/** How many lines of such a job. Every other one has its first line. */
const FIRST_LINES = 2;

/* The line under the title of a job: the employer, where and how. A word the
   title or the place has already said is left out ("freelance", "remote").
   The dot belongs to the part it stands in front of, so that a phone can hide
   it where that part starts a row. */
function jobLine(role, facts, html) {
  const said = [role, ...facts].map((f) => f.toLowerCase());
  // Said before it, or as a part of something longer that comes after it.
  const repeats = (fact, at) => said.some((other, n) => n !== at && other.includes(fact) && (n < at || other !== fact));
  const shown = facts.flatMap((fact, i) => (repeats(said[i + 1], i + 1) ? [] : [html[i] ?? e(fact)]));
  return `<p class="timeline__org">${shown.map((fact, i) => `<span class="timeline__fact">${i ? '<span class="timeline__dot"> · </span>' : ''}${fact}</span>`).join('')}</p>`;
}

export function workTimeline(db, lang) {
  const c = db.copy[lang];
  const current = (end) => (end === null ? ' timeline__item--current' : '');
  // What he did in a job. On a phone it folds under its first line, or its
  // first two in the newest jobs: a title over a closed fold said nothing. A
  // job with no more lines than that has no rest to fold.
  const told = (x, i, name) => {
    const lines = x.bullets[lang].map((b) => prose(db, b, lang));
    const first = lines.splice(0, i < TOLD_IN_FULL ? FIRST_LINES : 1);
    const bullets = (items) => `${list(items, 'timeline__bullets')}\n    `;
    const rest = lines.length ? fold(c.work.jobRest, `    ${bullets(lines)}${badges(x.stack)}`, { name }) : badges(x.stack);
    return `${bullets(first)}${rest}`;
  };

  // Each role has an id: the logo of an employer on the home page leads to it.
  const single = (x, i) => `  <li id="${x.id}" data-reveal class="timeline__item${current(x.end)}">
    <p class="timeline__period">${periodHtml(x.start, x.end, lang, c)}</p>
    <h3 class="timeline__role">${e(x.role[lang])}</h3>
    ${jobLine(x.role[lang], [companyName(x.company, lang), x.location[lang], ...x.type[lang].split(' · ')], [org(db, companyName(x.company, lang), lang)])}
    ${told(x, i, companyName(x.company, lang))}
  </li>`;

  // Several roles at one employer: the company and the whole tenure first,
  // then each role with its own dates, newest first.
  const group = (g, i) => {
    const latest = g.roles[0];
    return `  <li data-reveal class="timeline__item timeline__item--group${current(g.end)}">
    <p class="timeline__period">${periodHtml(g.start, g.end, lang, c)}</p>
    <h3 class="timeline__role">${org(db, companyName(g.company, lang), lang)}</h3>
    ${jobLine('', [latest.location[lang], ...latest.type[lang].split(' · ')], [])}
    <ol class="timeline__steps">
${g.roles
  .map(
    (x) => `      <li id="${x.id}" class="timeline__step">
        <h4 class="timeline__step-role">${e(x.role[lang])}</h4>
        <p class="timeline__period">${periodHtml(x.start, x.end, lang, c)}</p>
        ${told(x, i, `${x.role[lang]}, ${companyName(g.company, lang)}`)}
      </li>`,
  )
  .join('\n')}
    </ol>
  </li>`;
  };

  return `<ol class="timeline">
${byCompany(db.experience)
  .map((g, i) => (g.roles.length === 1 ? single(g.roles[0], i) : group(g, i)))
  .join('\n')}
</ol>`;
}

/*
 * Recommendations, newest first as they are in the data. Each one says who
 * wrote it, how they knew Nour and when, and whether this is a translation:
 * a quote shown in the other language from the one its author wrote in is
 * marked as such, so nobody reads a translation as the author's own words.
 * The name stands before the words in the HTML and after them on a laptop
 * (components.css): on a phone the older quotes fold under their name.
 */
export function workTestimonials(db, lang) {
  const c = db.copy[lang];
  return db.testimonials
    .map(
      (t, i) => {
        const words = `<blockquote class="quote__body">${e(t.quote[lang])}</blockquote>`;
        return `<figure data-reveal class="quote" lang="${lang}">
  <figcaption class="quote__author">${person(db, t.author, lang)}<span class="quote__role">${personTitle(t.title[lang])}</span><span class="quote__meta">${e(t.relationship[lang])} · ${dateHtml(t.date, lang)}${
          t.lang !== lang ? ` · ${e(c.work.quoteTranslated)}` : ''
        }</span></figcaption>
  ${i < TOLD_IN_FULL ? words : fold(c.work.quoteMore, words, { name: t.author })}
</figure>`;
      },
    )
    .join('\n');
}

/**
 * The certificates, newest first. The number of one leads to the public page
 * of Coursera that says whose it is, where the data has its address: a number
 * nobody can check proves little. On a phone the whole row is that link.
 */
export function workCredentials(db, lang) {
  const c = db.copy[lang];
  const number = (x) => {
    if (!x.credentialId) return '';
    const id = `<span class="cred__id"><span class="visually-hidden">${e(c.ui.credentialId)}: </span>${e(x.credentialId)}</span>`;
    return x.url ? `<a class="cred__check" href="${e(x.url)}"${extAttrs(x.url)}>${id}${newTabHint(c.ui.opensInNewTab)}</a>` : id;
  };
  const taken = db.credentials.filter((x) => x.kind === 'certification');
  return `<ul class="creds creds--grid">
${taken
  .map(
    (x) => `  <li class="cred" data-reveal>
    <span class="cred__issuer">${org(db, x.issuer, lang)}</span>
    <span class="cred__name">${e(x.name[lang])}</span>
    <span class="cred__foot">
      ${dateHtml(x.issued, lang, 'cred__date')}
      ${number(x)}
    </span>
  </li>`,
  )
  .join('\n')}
</ul>
${moreRows(c.work.allCertificates, taken.length)}`;
}

export function workEducation(db, lang) {
  const c = db.copy[lang];
  return `<ul class="creds creds--feature">
${db.credentials
  .filter((x) => x.kind !== 'certification')
  .map(
    (x) => `  <li class="cred cred--feature" data-reveal>
    <span class="cred__kind">${e(x.kind === 'award' ? '★' : '✦')}</span>
    <span class="cred__body">
      <span class="cred__name">${e(x.name[lang])}</span>
      <span class="cred__issuer">${org(db, x.issuer, lang)} · ${x.start ? periodHtml(x.start, x.issued, lang, c) : dateHtml(x.issued, lang)}</span>
      ${x.note ? `<span class="cred__note">${e(x.note[lang])}</span>` : ''}
    </span>
  </li>`,
  )
  .join('\n')}
</ul>`;
}

/* -------------------------------------------------------------- projects */

/**
 * The two figures a phone sets large at the head of a card that has no
 * picture, by their value in projects.json: the ones that prove the most. A
 * small tool has none worth that size, and is not here.
 */
const BEST_FIGURES = {
  'smart-scanner': ['494', '~10'],
  'cv-screener': ['1,189', '5,000'],
  'universal-web-scraper': ['1', '7'],
  'dfs-dashboard': ['<2', '15'],
  goldentag: ['4', '3'],
};

function bestFigures(p) {
  const best = p.images ? [] : (BEST_FIGURES[p.id] ?? []);
  for (const value of best) {
    if (!p.metrics?.some((m) => m.value === value)) throw new Error(`blocks.mjs: the card of ${p.id} shows "${value}", which is not in projects.json`);
  }
  return best;
}

/** What his part in a project was, for the hero of its page on a phone. */
export const projectRole = (db, lang, p) =>
  `<p class="hero__role only-phone"><b>${e(db.copy[lang].ui.role)}:</b> ${prose(db, p.role[lang], lang)}</p>`;

/** Where a project stands, for a phone: on a laptop the button of the card says it. */
const statusMark = (c, status, cls = '') => (status ? `<span class="status status--${e(status)}${cls}">${e(c.ui.status[status])}</span>` : '');

/**
 * The list of projects. A card is a summary: what the thing is, his role,
 * the figures, the stack and the way to its page. The problem, what he built
 * and the context are told once, on `/projects/<id>` (`projectBody`), so the
 * list does not compete with its own detail pages for the same sentences.
 */
export function projectsList(db, lang) {
  const c = db.copy[lang];
  const counts = {};
  for (const p of db.projects) counts[p.group] = (counts[p.group] ?? 0) + 1;
  const cards = db.projects
    .map((p) => {
      const best = bestFigures(p);
      return `<article data-reveal data-filter-item data-group="${e(p.group)}" class="card card--row card--summary${p.featured ? ' card--featured' : ''}${
        p.images ? ' has-media' : ''
      }" id="${e(p.id)}">${p.images ? `
  <div class="card__media">${deviceStage(db, p, lang)}</div>` : ''}
  <div class="card__main">
    <p class="card__meta">${statusMark(c, productStatus(db, p), ' only-phone')}<span>${e(p.category[lang])}</span><span>${e(yearOf(p.year, lang))}</span></p>
    <h2 class="card__title"><a href="${projectHref(p, lang)}">${e(p.name)}</a></h2>
    <p class="card__body">${e(p.tagline[lang])}</p>
    <dl class="card__body">
      <dt>${e(c.ui.role)}</dt><dd>${prose(db, p.role[lang], lang)}</dd>
    </dl>
  </div>
  <aside class="card__aside">
    ${
      p.metrics?.length
        ? `<ul class="proof proof--inline">${p.metrics
            .map(
              (m) =>
                `<li class="proof__item${best.includes(m.value) ? ' is-best' : ''}"><span class="proof__value" data-count>${e(m.value)}</span><span class="proof__label">${e(m.label[lang])}</span></li>`,
            )
            .join('')}</ul>`
        : ''
    }
    <dl class="card__body"><dt>${e(c.ui.stack)}</dt><dd>${badges(p.stack)}</dd></dl>
    <div class="card__foot">${p.url ? liveLink(c, p.url, p.name, 'btn', productStatus(db, p)) : ''}${detailsLink(c, projectHref(p, lang), p.name)}</div>
  </aside>
</article>`;
    })
    .join('\n');
  return `${filterBar(c, Object.entries(c.projects.groups), counts, db.projects.length)}
<div class="stack" data-filter-list>
${cards}
</div>`;
}

/* -------------------------------------------------------------- showcase */

/**
 * The address of an asset, from the site root, fingerprinted when the loader
 * fingerprints it.
 *
 * From the root, so the same markup works at any depth: `/`, `/en/`,
 * `/en/projects/<id>`, and the 404 page, which is served at whatever address
 * was not found. A stylesheet, a script and the CV carry a hash, because each
 * keeps its file name and a browser that saw the old one would keep showing
 * it. A picture never does: it has one address wherever it is named (see
 * `VERSIONED_ASSETS` in load.mjs).
 */
export const assetUrl = (db, path) => {
  const v = db.assetVersions?.[path];
  return v ? `/${path}?v=${v}` : `/${path}`;
};

const img = assetUrl;

/**
 * The filter bar for a gallery. Shipped `hidden`: without JavaScript it would
 * be buttons that do nothing, and every card is already on the page anyway.
 */
function filterBar(c, groups, counts, total) {
  return `<div class="filters" data-filter-bar hidden>
  <span class="filters__label" aria-hidden="true">${e(c.ui.filterLabel)}</span>
  <button class="filter" type="button" data-filter="all" aria-pressed="true">${e(c.ui.filterAll)} <span class="filter__count">${total}</span></button>
${groups
  .filter(([key]) => counts[key])
  .map(
    ([key, label]) =>
      `  <button class="filter" type="button" data-filter="${e(key)}" aria-pressed="false">${e(label)} <span class="filter__count">${counts[key]}</span></button>`,
  )
  .join('\n')}
</div>`;
}

/**
 * The alt text of a screenshot says what the picture shows, and whose it is:
 * "Screenshot of the website of Aya Rady, Personal branding strategist for
 * experts and consultants, desktop view".
 *
 * It does not name Nour. These are pictures of other people's sites, and an
 * image search for his name should find his portrait, not thirty-nine
 * screenshots that each repeat it.
 *
 * `s` is a client site, which belongs to a `segment` of the showcase and is
 * called a website, with what its owner does; or a project or the design
 * lab, which is named as it is: a project is an app, and its `role` is what
 * Nour did on it, not what it is. `view` is `shotDesktop` or `shotPhone`.
 */
export function shotAlt(db, s, view, lang) {
  const ui = db.copy[lang].ui;
  // A project's name is one string; a site's is per language.
  const name = typeof s.name === 'string' ? s.name : s.name[lang];
  const site = Boolean(s.segment && s.role);
  return (site ? ui.shotOfSite : ui.shotOf)
    .replace('{name}', name)
    .replace('{role}', site ? s.role[lang] : '')
    .replace('{view}', ui[view]);
}

/**
 * A browser window holding the desktop shot, with the phone leaning on it.
 *
 * With a `caption` the stage sits inside a figure of its own, under which
 * the caption names what is shown. That is how a detail page shows it: an
 * image with words beside it that say what it is. The caption cannot go
 * inside the stage itself, where the phone hangs over the bottom edge.
 */
function deviceStage(db, s, lang, { phone = true, caption = null } = {}) {
  // A project's name is one string; a site's is per language.
  const name = typeof s.name === 'string' ? s.name : s.name[lang];
  const host = s.url ? s.url.replace(/^https?:\/\//, '').replace(/\/$/, '') : name;
  const tag = caption ? 'div' : 'figure';
  const stage = `<${tag} class="show__media">
    <span class="browser">
      <span class="browser__bar" aria-hidden="true"><i></i><i></i><i></i><span class="browser__url">${e(host)}</span></span>
      <img src="${img(db, s.images.desktop)}" alt="${e(shotAlt(db, s, 'shotDesktop', lang))}" width="1200" height="750" loading="lazy" decoding="async">
    </span>${
      phone && s.images.phone
        ? `
    <span class="phone"><img src="${img(db, s.images.phone)}" alt="${e(shotAlt(db, s, 'shotPhone', lang))}" width="390" height="844" loading="lazy" decoding="async"></span>`
        : ''
    }
  </${tag}>`;
  return caption
    ? `<figure class="shots" data-reveal>
  ${stage}
  <figcaption class="shots__caption">${e(caption)}</figcaption>
</figure>`
    : stage;
}

/* The name of a site as a link to it, when it has a public address: the
   words of the link are then the name of the site, not "visit the site". */
const siteTitle = (c, name, url) =>
  url ? `<a href="${e(url)}"${extAttrs(url)}>${e(name)}${newTabHint(c.ui.opensInNewTab)}</a>` : e(name);

/**
 * The button to a client site's public address, or, for a site that has
 * none, the line that says it is a private build shown with permission.
 * `name` is whose site it is, for a reader who hears a page of such buttons.
 */
export const visitSite = (c, url, name, cls = 'btn') =>
  url
    ? `<a class="${cls}" href="${e(url)}"${extAttrs(url)}>${e(c.ui.visitSite)}<span class="visually-hidden">: ${e(name)}</span>${newTabHint(c.ui.opensInNewTab)}</a>`
    : `<span class="note-private">${e(c.ui.privateSite)}</span>`;

/**
 * A client site on the websites page. The card is a summary: the
 * screenshots, the name linked to the site's own page, what its owner does,
 * the tags, and the two ways on, to that page and to the live site. The
 * idea and the highlights are told on `/showcase/<id>` only (`siteBody`), so
 * the list stays short and does not compete with its own detail pages.
 */
function siteCard(db, s, lang) {
  const c = db.copy[lang];
  const to = siteHref(s, lang);
  return `<li class="show" data-filter-item data-group="${e(s.segment)}" id="${e(s.id)}" data-reveal>
  ${deviceStage(db, s, lang)}
  <div class="show__body">
    <p class="card__meta"><span>${e(c.showcase.segments[s.segment])}</span><span>${e(yearOf(s.year, lang))}</span></p>
    <h3 class="card__title"><a href="${to}">${e(s.name[lang])}</a></h3>
    <p class="show__role">${e(s.role[lang])}</p>
    ${badges(tagsOf(s.tags, lang))}
    <div class="card__foot">${visitSite(c, s.url, s.name[lang])}${detailsLink(c, to, s.name[lang])}</div>
  </div>
</li>`;
}

/**
 * A project placed on the websites page (`showcase` on the project): work on
 * a client's website that he did not build. Its card has the shape of a
 * site's, and says what he did in the project's own words, its role and its
 * tagline, and nothing more. It leads to the project's page, where the work
 * is told in full, so one thing is not described at two addresses.
 */
function placedProjectCard(db, p, segment, lang) {
  const c = db.copy[lang];
  const to = projectHref(p, lang);
  return `<li class="show" data-filter-item data-group="${e(segment)}" id="${e(p.id)}" data-reveal>
  ${deviceStage(db, p, lang)}
  <div class="show__body">
    <p class="card__meta"><span>${e(c.showcase.segments[segment])}</span><span>${e(yearOf(p.year, lang))}</span></p>
    <h3 class="card__title"><a href="${to}">${e(p.name)}</a></h3>
    <p class="show__role">${e(p.role[lang])}</p>
    <p class="card__body">${e(p.tagline[lang])}</p>
    <div class="card__foot">${p.url ? visitSite(c, p.url, p.name) : ''}${detailsLink(c, to, p.name)}</div>
  </div>
</li>`;
}

/**
 * The gallery of the websites page, in the order of `showcaseItems`: the
 * client sites, with every project placed on the page before them.
 *
 * The filter counts the cards it shows, a placed project among them: a
 * button that said five over six cards would read as a fault. The count of
 * the sites he built is `db.showcase.sites`, and the figures read that.
 */
export function showcaseList(db, lang) {
  const c = db.copy[lang];
  const items = showcaseItems(db);
  const counts = {};
  for (const item of items) counts[item.segment] = (counts[item.segment] ?? 0) + 1;

  const cards = items.map((item) =>
    item.kind === 'site' ? siteCard(db, item.entry, lang) : placedProjectCard(db, item.entry, item.segment, lang),
  );
  return `${filterBar(c, Object.entries(c.showcase.segments), counts, items.length)}
<ul class="shows" data-filter-list>
${cards.join('\n')}
</ul>`;
}

export function showcaseLab(db, lang) {
  const c = db.copy[lang];
  const l = db.showcase.lab;
  return `<article class="lab" id="${e(l.id)}" data-reveal>
  ${deviceStage(db, l, lang, { phone: false })}
  <div class="show__body">
    <p class="lab__count"><b data-count>${e(l.count)}</b><span>${e(l.countLabel[lang])}</span></p>
    <h3 class="card__title">${siteTitle(c, l.name[lang], l.url)}</h3>
    <p class="card__body">${e(l.tagline[lang])}</p>
    ${badges(tagsOf(l.tags, lang))}
    <div class="card__foot"><a class="btn" href="${e(l.url)}"${extAttrs(l.url)}>${e(c.showcase.labButton)}${newTabHint(c.ui.opensInNewTab)}</a></div>
  </div>
</article>`;
}

/**
 * What a client gets, what it costs and where he works, above the gallery,
 * under the heading of the section (`showcase.offerTitle`).
 *
 * One card per price, side by side, each a plan: the kind of site as its
 * heading, the amount under it, and what that price buys (`websitePrices` in
 * offers.mjs). A price that stood alone in a column of its own was read
 * before anyone knew what it bought, so each one carries its list. A plan
 * that builds on the first opens its list with the line that says so. The
 * wrapper of the plans carries the id the websites card on the home page
 * links to, and where he works follows as a short block of its own.
 */
/**
 * The plans of a website, one card each: the kind of site, its price, and
 * what that price buys. The websites page prints them under its offer, and
 * a service page that sells a website prints the same cards, so a price is
 * read with what it buys wherever it stands.
 */
export function planCards(db, lang) {
  return websitePrices(db, lang)
    .map(
      (p) => `        <article class="card plan" data-reveal>
          <h3 class="card__title">${e(p.label)}</h3>
          <p class="plan__price">${e(p.price)}</p>${p.opens ? `
          <p class="plan__opens">${e(p.opens)}</p>` : ''}
          ${list(p.includes.map(e), 'card__list plan__list')}
        </article>`,
    )
    .join('\n');
}

export function showcaseOffer(db, lang) {
  const c = db.copy[lang].showcase;
  return `      <div class="plans" id="${PRICES_ANCHOR}">
${planCards(db, lang)}
      </div>
      <div class="plans__where" data-reveal>
        <h3 class="card__title">${e(c.whereTitle)}</h3>
        <p class="card__body">${e(c.where)}</p>
      </div>`;
}

/* The newest site of each kind asked for, in that order, none of them twice. */
function sitesOfKinds(db, kinds) {
  const picks = [];
  for (const kind of kinds) {
    const s = db.showcase.sites.find((x) => x.segment === kind && x.url && !picks.includes(x));
    if (s) picks.push(s);
  }
  return picks;
}

/* The four sites a phone opens with: the newest of each kind and one more
   shop, always in the order of the data, so the latest one stands first. Only
   sites he built: a project placed on the websites page is not among them. */
const openingSites = (db) => {
  const picks = sitesOfKinds(db, ['people', 'companies', 'shops', 'shops']);
  return db.showcase.sites.filter((s) => picks.includes(s));
};

/**
 * The shelf of websites on a phone, right under the buttons of the home page:
 * each a tall picture of the site on a phone, with its name and what its owner
 * does. A shop owner knows a picture of a website at once, and the section
 * that shows them on a laptop (`homeShowcase`) came fifteen screens down.
 * Only one of the two is ever shown.
 */
export function homeShelf(db, lang) {
  const c = db.copy[lang];
  const to = href('showcase', lang);
  return `      <div class="only-phone hero__shelf">
        <div class="section__titlebar">
          <h2><a class="section__titlelink" href="${to}">${e(c.home.showcaseLabel)}</a></h2>
          <a class="section__more" href="${to}">${e(c.ui.allSites)}<span class="section__more-arrow" aria-hidden="true">→</span></a>
        </div>
        <ul class="shelf">
${openingSites(db)
  .map(
    (s) => `          <li><a class="shot" href="${siteHref(s, lang)}">
            <img src="${img(db, s.images.phone)}" alt="${e(shotAlt(db, s, 'shotPhone', lang))}"${heard(false)} width="390" height="844" loading="lazy" decoding="async">
            <span class="shot__name">${e(s.name[lang])}</span>
            <span class="shot__role">${e(s.role[lang])}</span>
          </a></li>`,
  )
  .join('\n')}
        </ul>
      </div>`;
}

/**
 * On a phone, under the buttons of the websites page: four of the sites it
 * lists, each a picture that leads to its page, and the way down to all of
 * them. As one link to the list they sent whoever tapped the restaurant to
 * another client, five swipes above it.
 */
export function sitesPreview(db, lang) {
  return `      <ul class="only-phone jump__shots">
${openingSites(db)
  .map(
    (s) => `        <li><a href="${siteHref(s, lang)}"><img src="${img(db, s.images.phone)}" alt="${e(shotAlt(db, s, 'shotPhone', lang))}" width="390" height="844" loading="lazy" decoding="async"></a></li>`,
  )
  .join('\n')}
      </ul>
      <a class="only-phone jump" href="#sites"><span class="jump__label">${e(db.copy[lang].ui.allSites)}</span></a>`;
}

/** The same way down on the automation page, to the list of systems. */
export const systemsJump = (db, lang) =>
  `      <a class="only-phone jump" href="#systems"><span class="jump__label">${e(db.copy[lang].ui.allSystems)}</span></a>`;

/**
 * Three sites on the home page, one of each kind where possible. Each title
 * leads to the site's own page, where it is told in full.
 */
export function homeShowcase(db, lang) {
  const c = db.copy[lang];
  const picks = sitesOfKinds(db, ['people', 'shops', 'companies']);
  return picks
    .map(
      (s) => `<article data-reveal class="show">
  ${deviceStage(db, s, lang)}
  <div class="show__body">
    <p class="card__meta"><span>${e(c.showcase.segments[s.segment])}</span><span>${e(yearOf(s.year, lang))}</span></p>
    <h3 class="card__title"><a href="${siteHref(s, lang)}">${e(s.name[lang])}</a></h3>
    <p class="show__role">${e(s.role[lang])}</p>
  </div>
</article>`,
    )
    .join('\n');
}

/* ------------------------------------------------------------ automation */

/** Every workflow across every system — the honest count. */
export const workflowTotal = (db) => db.workflows.reduce((s, w) => s + (w.workflowCount ?? 1), 0);

/* "5 workflows · 74 nodes", or nothing for a system that states no count.
   Arabic takes the label first ("العقد: 7"): a bare number before a noun
   would need a different noun form for every number. English needs only the
   singular, for a system that is a single workflow. */
function systemCount(w, lang, c) {
  if (!w.workflowCount) return '';
  const unit = (n, label) => (lang === 'ar' ? `${e(label)}: <b>${e(n)}</b>` : `<b>${e(n)}</b> ${e(label)}`);
  return `<span class="system__count">${unit(w.workflowCount, w.workflowCount === 1 ? c.ui.workflowUnit : c.ui.workflowsUnit)}${
    w.nodeCount ? ` · ${unit(w.nodeCount, c.ui.nodesUnit)}` : ''
  }</span>`;
}

const canvasDialogId = (w) => `canvas-${w.id}`;

/* "<name>: The real canvas in n8n", the caption under the screenshot and the name of its viewer. */
const canvasCaption = (w, lang, c) => `${w.name[lang]}: ${c.ui.canvasCaption}`;

/* The alt text of that screenshot says what the picture shows: the nodes of
   the system and how they connect. The caption beside it already names it. */
const canvasAlt = (w, lang, c) => named(c.ui.canvasAlt, w.name[lang]);

/* The link that opens the full-size canvas. It says which system the canvas
   belongs to: fifteen links that all read "see the canvas" tell a reader, or
   a search engine, nothing about where each one goes. */
function canvasLink(db, w, lang) {
  if (!w.canvas) return '';
  const c = db.copy[lang];
  return `<a class="canvas-open" href="${img(db, w.canvas)}" data-dialog-open="${canvasDialogId(w)}" target="_blank" rel="noopener">${e(named(c.ui.canvasOf, w.name[lang]))}${newTabHint(c.ui.opensInNewTab)}</a>`;
}

/* The viewer: the canvas at its real size in a dialog, which main.js opens
   from the link above. The image is in the HTML whether or not it opens. */
function canvasDialog(db, w, lang) {
  if (!w.canvas) return '';
  const c = db.copy[lang];
  const name = w.name[lang];
  return `
  <dialog class="lightbox" id="${canvasDialogId(w)}" aria-label="${e(canvasCaption(w, lang, c))}">
    <div class="lightbox__head">
      <span>${e(name)} · ${e(c.ui.canvasCaption)}${
        (w.canvasSize?.[0] ?? 0) > 1280 ? ` <span class="lightbox__hint">${e(c.ui.panHint)}</span>` : ''
      }</span>
      <form method="dialog"><button class="lightbox__close" aria-label="${e(c.ui.closeCanvas)}">&times;</button></form>
    </div>
    <div class="lightbox__body"><img src="${img(db, w.canvas)}" alt="${e(canvasAlt(w, lang, c))}"${
      w.canvasSize ? ` width="${w.canvasSize[0]}" height="${w.canvasSize[1]}"` : ''
    } loading="lazy" decoding="async"></div>
  </dialog>`;
}

/* The curated diagram, captioned with the size of the system and the way to
   the real canvas. A system with no flow keeps only the caption. */
function systemDiagram(db, w, lang) {
  const count = systemCount(w, lang, db.copy[lang]);
  const link = canvasLink(db, w, lang);
  if (!w.flow) return count || link ? `<p class="system__caption">${count}${link}</p>` : '';
  return `<figure class="system__diagram">
    <div class="wf-frame">
      ${flowDiagram(w.flow, lang, { id: w.id, title: w.name[lang] })}
    </div>
    <figcaption class="system__caption">${count}${link}</figcaption>
  </figure>`;
}

/* On a phone the card is a row: the status, the name and one line, what the
   system changed (`outcome`), with the shape of its flow beside the status.
   All the rest is on the page the row leads to. A system with no page has
   the rest in the row itself, folded: open it was as tall as four rows. */
function systemCard(db, w, lang, { compact = false } = {}) {
  const c = db.copy[lang];
  const name = w.name[lang];
  // The title leads to where the system is read in full. One with neither a
  // page nor a product page has only this card, so its title stays plain.
  const to = hasDetail(db, w) ? systemHref(db, w, lang) : null;
  const rest = `<p class="card__body">${prose(db, w.summary[lang], lang)}</p>
  ${systemDiagram(db, w, lang)}
  <div class="system__detail">
    ${list(w.highlights[lang].slice(0, compact ? 3 : undefined).map((h) => prose(db, h, lang)), 'card__list')}
    <dl class="card__body">
      <dt>${e(c.ui.trigger)}</dt><dd>${e(w.trigger[lang])}</dd>
      <dt>${e(c.ui.services)}</dt><dd>${badges(w.services)}</dd>
      ${compact ? '' : `<dt>${e(c.ui.outcome)}</dt><dd>${prose(db, w.outcome[lang], lang)}</dd>`}
    </dl>
  </div>`;

  return `<article data-reveal data-filter-item data-group="${e((w.audience ?? []).join(' '))}" class="card system${w.featured ? ' card--featured' : ''}" id="${e(w.id)}">
  <p class="card__meta">${statusMark(c, w.status)}<span>${e(w.kind[lang])}</span><span>${e(yearOf(w.year, lang))}</span>${w.flow ? flowGlyph(w.flow) : ''}</p>
  <h3 class="card__title">${to ? `<a href="${to}">${e(name)}</a>` : e(name)}</h3>
  <p class="system__line">${prose(db, w.outcome[lang], lang)}</p>
  ${to ? rest : fold(c.detail.how, rest, { name })}${to ? `
  <div class="card__foot">${detailsLink(c, to, name)}</div>` : ''}${canvasDialog(db, w, lang)}
</article>`;
}

/**
 * What he automates, in the words a business owner would use, before the
 * list of systems that only an engineer would search for by name.
 *
 * Each card ends with the systems that back it: the sentence is the claim,
 * the link is the proof. A system is linked where it is read in full
 * (`systemHref`): its own page, the page of the product it runs, or, for one
 * that has neither, its card further down this page.
 */
export function automationServices(db, lang) {
  return servicesOf(db, lang)
    .map(
      (s) => `<article data-reveal class="card" id="service-${e(s.id)}">
  <h3 class="card__title">${e(s.title)}</h3>
  ${fold(
    db.copy[lang].ui.details,
    `<p class="card__body">${e(s.body)}</p>
  <ul class="card__links">
${s.systems.map((w) => `    <li><a href="${systemHref(db, w, lang)}">${e(w.name[lang])}</a></li>`).join('\n')}
  </ul>`,
    { name: s.title, cls: 'fold--title' },
  )}
</article>`,
    )
    .join('\n');
}

/** How a project runs, as numbered steps: the same component the cost case study uses. */
export function automationProcess(db, lang) {
  return `<ol class="steps steps--row">
${db.copy[lang].automation.process
  .map(
    (step, i) => `  <li class="steps__item" data-reveal>
    <span class="steps__num" aria-hidden="true">${i + 1}</span>
    <p>${e(step)}</p>
  </li>`,
  )
  .join('\n')}
</ol>`;
}

export function automationSystems(db, lang, tier) {
  const c = db.copy[lang];
  const rows = db.workflows.filter((w) => w.tier === tier);
  return rows.map((w) => systemCard(db, w, lang, { compact: tier !== 'system' })).join('\n');
}

/** One filter bar drives both tiers — they share the `data-filter-list` scope of the page. */
export function automationFilters(db, lang) {
  const c = db.copy[lang];
  const counts = {};
  for (const w of db.workflows) for (const a of w.audience ?? []) counts[a] = (counts[a] ?? 0) + 1;
  return filterBar(c, Object.entries(c.automation.audiences), counts, db.workflows.length);
}

export function automationLegend(db, lang) {
  const c = db.copy[lang];
  return `<ul class="legend">
${STATUSES
  .map((s) => `  <li><span class="status status--${s}">${e(c.ui.status[s])}</span></li>`)
  .join('\n')}
  <li>${e(c.automation.diagramNote)}</li>
</ul>`;
}

export function automationCase(db, lang) {
  const cs = db.caseStudy;
  const f = cs.flow;

  const figures = cs.figures
    .map(
      (x) => `      <li class="figure figure--${e(x.tone)}">
        <span class="figure__value">${e(x.value)}</span>
        <span class="figure__label">${e(x.label[lang])}</span>
      </li>`,
    )
    .join('\n');

  const branches = f.branches
    .map(
      (b) => `        <li class="flow__branch flow__branch--${e(b.tone)}">
          <span class="flow__answer">${e(b.answer[lang])}</span>
          <span class="flow__node">
            <span class="flow__node-label">${e(b.node[lang])}</span>
            <span class="flow__cost">${e(b.cost)}</span>
          </span>
        </li>`,
    )
    .join('\n');

  // The prose becomes numbered steps: mistake, reason, fix, caveat.
  const steps = db.copy[lang].automation.caseBody
    .map(
      (para, i) => `      <li class="steps__item" data-reveal>
        <span class="steps__num" aria-hidden="true">${i + 1}</span>
        <p>${prose(db, para, lang)}</p>
      </li>`,
    )
    .join('\n');

  return `<div class="case">
  <ul class="case__figures">
${figures}
  </ul>

  ${fold(
    db.copy[lang].ui.details,
    `<figure class="flow" data-reveal>
    <span class="flow__node flow__node--trigger">${e(f.trigger[lang])}</span>
    <span class="flow__stem" aria-hidden="true"></span>
    <span class="flow__node flow__node--decision">${e(f.decision[lang])}</span>
    <ul class="flow__branches">
${branches}
    </ul>
    <figcaption class="flow__fallback">${e(f.fallback[lang])}</figcaption>
  </figure>

  <p class="case__scale">
    <span class="case__basis">${e(cs.scale.basis[lang])}</span>
    <span class="case__delta">
      <s>${e(cs.scale.before)}</s>
      <span aria-hidden="true">→</span>
      <strong>${e(cs.scale.after)}</strong>
    </span>
  </p>

  <ol class="steps">
${steps}
  </ol>`,
    { name: db.copy[lang].automation.caseTitle, cls: 'fold--case' },
  )}
</div>`;
}

/* ---------------------------------------------------------- detail pages */

/*
 * A page of its own for one project or one automation system. Everything on
 * it comes from the entry in data/: these blocks only lay it out, with the
 * same components the list pages use.
 */

/**
 * The trail above the heading: home, the list page, this page. The names are
 * the ones the BreadcrumbList in the head gives (`ld.pageTitle`).
 */
export function detailCrumbs(db, lang, d) {
  const c = db.copy[lang];
  return `<nav class="crumbs" aria-label="${e(c.ui.breadcrumb)}">
        <ol>
          <li><a href="${href('', lang)}">${e(ld.pageTitle(db, '', lang))}</a></li>
          <li><a href="${href(d.parent, lang)}">${e(ld.pageTitle(db, d.parent, lang))}</a></li>
          <li aria-current="page">${e(detailName(d, lang))}</li>
        </ol>
      </nav>`;
}

/**
 * The quiet line under the headline: for a project or a system its honest
 * status, for a system who it is for as well, for a client site the segment
 * of the websites page it is filed under, then what kind of thing this is and
 * the year.
 *
 * The category or kind is left out when the entry has no search headline,
 * because the line above it is then already the category. A site's line
 * above is always its role (`detailHeroLine`), so nothing stands in for it here.
 */
export function detailFacts(db, lang, d) {
  const c = db.copy[lang];
  const x = d.entry;
  const parts = [];
  if (d.kind === 'project') parts.push(statusMark(c, productStatus(db, x)));
  if (d.kind === 'system') {
    parts.push(statusMark(c, x.status));
    for (const a of x.audience ?? []) parts.push(`<span>${e(c.automation.audiences[a])}</span>`);
  }
  if (d.kind === 'site') parts.push(`<span>${e(c.showcase.segments[x.segment])}</span>`);
  else if (x.headline) parts.push(`<span>${e((d.kind === 'project' ? x.category : x.kind)[lang])}</span>`);
  parts.push(`<span>${e(yearOf(x.year, lang))}</span>`);
  return `<p class="card__meta detail__meta">${parts.join('')}</p>`;
}

/**
 * The line under the heading of a detail page: the search headline of a
 * project or a system (`detailHeadline`), and for a client site its role in
 * full, what its owner does, in the words of its card. A site's `headline`
 * is only the shorter form of that role its title needs; under the heading
 * the two would say one thing twice.
 */
export const detailHeroLine = (d, lang) => (d.kind === 'site' ? d.entry.role[lang] : detailHeadline(d, lang));

/**
 * The lead under that line: a project's tagline, a system's summary. A
 * client site has none in the hero: its idea is told in the body, under the
 * label its card used to give it.
 */
export const detailIntro = (d, lang) => (d.kind === 'project' ? d.entry.tagline[lang] : d.kind === 'system' ? d.entry.summary[lang] : null);

/**
 * What the head of a detail page says: the title and description from
 * details.mjs, and the picture the page is shared with, described by the
 * same words as the image in the page.
 */
export function detailHead(db, lang, d, { title, description, image }) {
  if (!image) return { title, description, image: null };
  const alt =
    d.kind !== 'system' && image.path === d.entry.images?.desktop
      ? shotAlt(db, d.entry, 'shotDesktop', lang)
      : canvasAlt(canvasOwner(db, d), lang, db.copy[lang]);
  return { title, description, image: { ...image, alt } };
}

/* A heading for one part of a detail page. On a system page the parts are
   the page's own sections; inside "the automation behind it" on a project
   page they sit one level down. */
const partHead = (level, title, lead = null) =>
  level === 2
    ? `<div class="section__head" data-reveal>
      <div class="section__titlebar"><h2>${e(title)}</h2></div>${lead ? `
      <p class="section__lead">${e(lead)}</p>` : ''}
    </div>`
    : `<h3 class="detail__title detail__title--part" data-reveal>${e(title)}</h3>${lead ? `
    <p class="detail__lead">${e(lead)}</p>` : ''}`;

/* A canvas wider than this, at the height the page shows it, does not fit a
   desktop column either, so the hint to scroll is shown at every width. */
const CANVAS_SHOWN = { height: 380, fits: 1000 };

/**
 * The real n8n canvas, shown in the page.
 *
 * The curated diagram says how the system works; this is the evidence that
 * it exists. It is an `<img>` in a `<figure>` with a caption naming the
 * system, which is what an image search reads, and an alt that describes
 * the picture. A canvas is far wider than a page, so it scrolls inside its
 * own frame, starting from the trigger in either language, and the page
 * itself never scrolls sideways. The frame can take focus, so the keyboard
 * can scroll it too; it is named by the caption, not by a sentence of its
 * own that a screen reader would hear a second time.
 */
function canvasFigure(db, w, lang) {
  const c = db.copy[lang];
  const [width, height] = db.imageSizes?.[w.canvas] ?? w.canvasSize ?? [];
  const captionId = `canvas-caption-${w.id}`;
  const shownWidth = width && height ? width * Math.min(1, CANVAS_SHOWN.height / height) : 0;
  return `<figure class="canvas-shot${shownWidth > CANVAS_SHOWN.fits ? ' canvas-shot--wide' : ''}" data-reveal>
      <div class="canvas-shot__scroll" role="group" aria-labelledby="${captionId}" tabindex="0"${height ? ` style="--canvas-h:${height}px"` : ''}>
        <img src="${img(db, w.canvas)}" alt="${e(canvasAlt(w, lang, c))}"${width && height ? ` width="${width}" height="${height}"` : ''} loading="lazy" decoding="async">
      </div>
      <figcaption class="canvas-shot__caption"><span id="${captionId}">${e(canvasCaption(w, lang, c))}</span><span class="canvas-shot__hint">${e(c.ui.panHint)}</span></figcaption>
    </figure>`;
}

/**
 * Everything a system has to say after its summary: what it handles, how it
 * works as numbered steps and as a diagram, the real canvas, and the outcome.
 *
 * The steps are the curated flow in the order it runs (`flowOrder`), written
 * as text in the page: the diagram draws the same labels, but a list is what
 * a reader on a phone, a screen reader and a search engine can follow.
 *
 * A graph that branches is flattened by that list, so the alternatives after
 * a fork read as one step after another. The note above the list says so
 * (`detail.howNote`), on a phone beside the diagram it speaks of, and the
 * note about where the diagram comes from sits with the diagram, in the
 * singular: this page has one.
 *
 * On a phone the outcome follows what the system handles (phone.css), before
 * how it is built, and the two drawings, each wider than the screen, fold.
 */
export function systemBody(db, lang, w, { level = 2 } = {}) {
  const c = db.copy[lang];

  const handles = `<div class="detail__part">
    ${partHead(level, c.detail.handles)}
    <div class="card card--row" data-reveal>
      <div class="card__main">
        ${list(w.highlights[lang].map((h) => prose(db, h, lang)), 'card__list')}
      </div>
      <aside class="card__aside">
        <dl class="card__body">
          <dt>${e(c.ui.trigger)}</dt><dd>${e(w.trigger[lang])}</dd>
          <dt>${e(c.ui.services)}</dt><dd>${badges(w.services)}</dd>
        </dl>
      </aside>
    </div>
  </div>`;

  const how = w.flow
    ? `
  <div class="detail__part">
    ${partHead(level, c.detail.how, c.detail.howNote)}
    <ol class="steps steps--row detail__steps">
${flowOrder(w.flow)
  .map(
    (n, i) => `      <li class="steps__item" data-reveal>
        <span class="steps__num" aria-hidden="true">${i + 1}</span>
        <p>${e(n.label[lang])}${n.service ? ` <span class="steps__service">${e(n.service)}</span>` : ''}</p>
      </li>`,
  )
  .join('\n')}
    </ol>
    ${fold(c.detail.seeDiagram, `<p class="detail__note only-phone">${e(c.detail.howNote)}</p>
    <p class="detail__note" data-reveal>${e(c.detail.diagramNote)}</p>
    ${systemDiagram(db, w, lang)}`)}
  </div>`
    : '';

  const canvas = w.canvas
    ? `
  <div class="detail__part">
    ${partHead(level, c.ui.canvasCaption)}
    ${fold(c.ui.details, canvasFigure(db, w, lang), { name: c.ui.canvasCaption, cls: 'fold--title' })}
  </div>`
    : '';

  return `<div class="detail">
  ${handles}${how}${canvas}
  <div class="detail__part">
    ${partHead(level, c.ui.outcome)}
    <p class="detail__outcome" data-reveal>${prose(db, w.outcome[lang], lang)}</p>
  </div>${canvasDialog(db, w, lang)}
</div>`;
}

/**
 * The body of a project page: the screenshots when there are any, then the
 * problem, what he built and his role as headed text, with the figures and
 * the stack beside it. The context of an entry, when it has one, is why the
 * problem matters now, so it follows the problem.
 *
 * The heading over the figures says "In numbers", so it is printed only when
 * every one of them is a number: "Live" and "MCP" are facts worth showing,
 * but not under that heading. On a phone his role stands in the hero, where
 * it is asked (`hero__role`), and not a second time down here.
 */
export function projectBody(db, lang, p) {
  const c = db.copy[lang];
  const shots = p.images ? `${deviceStage(db, p, lang, { caption: named(c.detail.shots, p.name) })}\n  ` : '';
  const numeric = (p.metrics ?? []).every((m) => /\d/.test(m.value));
  const metrics = p.metrics?.length
    ? `${numeric ? `<h2 class="detail__title">${e(c.detail.numbers)}</h2>\n      ` : ''}<ul class="proof proof--inline">${p.metrics
        .map(
          (m) =>
            `<li class="proof__item"><span class="proof__value" data-count>${e(m.value)}</span><span class="proof__label">${e(m.label[lang])}</span></li>`,
        )
        .join('')}</ul>
      `
    : '';

  return `<div class="detail">
  ${shots}<div class="card card--row" data-reveal>
    <div class="card__main">
      <h2 class="detail__title">${e(c.ui.problem)}</h2>
      <p class="detail__text">${prose(db, p.problem[lang], lang)}</p>${p.context ? `
      <p class="detail__text"><em>${prose(db, p.context[lang], lang)}</em></p>` : ''}
      <h2 class="detail__title">${e(p.credit === 'contributor' ? c.ui.did : c.ui.built)}</h2>
      <p class="detail__text">${prose(db, p.built[lang], lang)}</p>
      <h2 class="detail__title detail__role">${e(c.ui.role)}</h2>
      <p class="detail__text detail__role">${prose(db, p.role[lang], lang)}</p>
    </div>
    <aside class="card__aside">
      ${metrics}<h2 class="detail__title">${e(c.ui.stack)}</h2>
      ${badges(p.stack)}
    </aside>
  </div>
</div>`;
}

/**
 * The body of a client site's page: the screenshots, then the idea, under
 * the label the old card gave it, and the highlights as headed text, with
 * the tags beside them. Everything the card on the websites page no longer
 * says is said here.
 *
 * The caption names the site as a website ("The website of Aya Rady on
 * desktop and phone"): the name alone is a person's or a business's, and the
 * picture is of their site.
 */
export function siteBody(db, lang, s) {
  const c = db.copy[lang];
  const name = s.name[lang];
  return `<div class="detail">
  ${deviceStage(db, s, lang, { caption: named(c.detail.siteShots, name) })}
  <div class="card card--row" data-reveal>
    <div class="card__main">
      <h2 class="detail__title">${e(c.ui.idea)}</h2>
      <p class="detail__text">${e(s.concept[lang])}</p>
      <h2 class="detail__title">${e(c.detail.highlights)}</h2>
      ${list(s.highlights[lang].map(e), 'card__list')}
    </div>
    <aside class="card__aside">
      <h2 class="detail__title">${e(c.detail.siteTags)}</h2>
      ${badges(tagsOf(s.tags, lang))}
    </aside>
  </div>
</div>`;
}

/**
 * "The automation behind it": the workflow a product names as its engine,
 * shown in full on the product's page. That workflow has no page of its own,
 * so this is where its card on the automation page leads.
 */
export function projectEngine(db, lang, p) {
  const w = engineOf(db, p);
  if (!w) return '';
  const c = db.copy[lang];
  return `      <div class="section__head" data-reveal>
        <div class="section__titlebar"><h2>${e(c.detail.engineTitle)}</h2></div>
        <p class="card__meta detail__meta"><span class="status status--${e(w.status)}">${e(c.ui.status[w.status])}</span><span>${e(w.name[lang])}</span><span>${e(w.kind[lang])}</span></p>
        <p class="section__lead">${prose(db, w.summary[lang], lang)}</p>
      </div>
${systemBody(db, lang, w, { level: 3 })}`;
}

/** How many related cards a phone shows (phone.css hides the rest). */
const MORE_ON_A_PHONE = 4;

/**
 * The foot of a detail page, as groups of cards, each `{ id, title, cards }`:
 * the other projects of the same group, the other systems built for the
 * same audience, or the other client sites of the same segment. A project
 * that shows an engine adds the systems built for
 * the audience of that engine (`engineNeighbours`), so a system page is
 * reached from more than its list page. A group with nothing in it is left
 * out, and the list is empty when there are none.
 *
 * A phone shows the first four of a group. One that has more carries `all`,
 * the way to the page that lists every one of them, for a phone only.
 */
export function detailRelated(db, lang, d) {
  const c = db.copy[lang];
  const projectCard = (p) => `<article data-reveal class="card">
  <p class="card__meta"><span>${e(p.category[lang])}</span><span>${e(yearOf(p.year, lang))}</span></p>
  <h3 class="card__title"><a href="${projectHref(p, lang)}">${e(p.name)}</a></h3>
  <p class="card__body">${e(p.headline?.[lang] ?? p.tagline[lang])}</p>
</article>`;
  const systemCardShort = (w) => `<article data-reveal class="card">
  <p class="card__meta"><span class="status status--${e(w.status)}">${e(c.ui.status[w.status])}</span><span>${e(yearOf(w.year, lang))}</span></p>
  <h3 class="card__title"><a href="${systemHref(db, w, lang)}">${e(w.name[lang])}</a></h3>
  <p class="card__body">${e(w.headline?.[lang] ?? w.kind[lang])}</p>
</article>`;
  const siteCardShort = (s) => `<article data-reveal class="card">
  <p class="card__meta"><span>${e(c.showcase.segments[s.segment])}</span><span>${e(yearOf(s.year, lang))}</span></p>
  <h3 class="card__title"><a href="${siteHref(s, lang)}">${e(s.name[lang])}</a></h3>
  <p class="card__body">${e(s.role[lang])}</p>
</article>`;

  const groups =
    d.kind === 'project'
      ? [
          { id: 'more', title: c.detail.moreProjects, cards: relatedProjects(db, d.entry).map(projectCard), all: ['projects', c.ui.allProjects] },
          { id: 'more-systems', title: c.detail.moreSystems, cards: engineNeighbours(db, d.entry).map(systemCardShort), all: ['automation', c.ui.allSystems] },
        ]
      : d.kind === 'system'
        ? [{ id: 'more', title: c.detail.moreSystems, cards: relatedSystems(db, d.entry).map(systemCardShort), all: ['automation', c.ui.allSystems] }]
        : [{ id: 'more', title: c.detail.moreSites, cards: relatedSites(db, d.entry).map(siteCardShort), all: ['showcase', c.ui.allSites] }];

  return groups
    .filter((g) => g.cards.length)
    .map((g) => ({
      ...g,
      cards: g.cards.join('\n'),
      all: g.cards.length > MORE_ON_A_PHONE ? `<a class="more-all" href="${href(g.all[0], lang)}">${e(g.all[1])}</a>` : '',
    }));
}

/* --------------------------------------------------------- service pages */

/*
 * The page of one service (`servicePages` in details.mjs): what a client
 * gets, how it goes, the work on this site behind it, the questions, and
 * how it is priced. The words are the service's own copy; everything that
 * proves a claim (a status, a role, a figure, a price) is read from the
 * entry it belongs to, as the page of that entry prints it.
 */

/**
 * What a client gets, as one list, with the line some services set right
 * under it (`getsNote`): on the page about search, that nobody can promise a
 * place in a result, and that the list is what is delivered.
 */
export function serviceGets(db, lang, d) {
  const t = d.text[lang];
  return `      <div class="detail">
        <div class="card" data-reveal>
          ${list(t.gets.map(e), 'card__list')}${t.getsNote ? `
          <p class="card__body">${e(t.getsNote)}</p>` : ''}
        </div>
      </div>`;
}

/** How it goes, as numbered steps: the component the automation page's process uses. */
export function serviceSteps(db, lang, d) {
  return `      <ol class="steps steps--row">
${d.text[lang].steps
  .map(
    (step, i) => `        <li class="steps__item" data-reveal>
          <span class="steps__num" aria-hidden="true">${i + 1}</span>
          <p>${e(step)}</p>
        </li>`,
  )
  .join('\n')}
      </ol>`;
}

/* A project's figures in the row the project page prints them in. */
const inlineMetrics = (metrics, lang, cls = '') =>
  metrics?.length
    ? `\n  <ul class="proof proof--inline${cls}">${metrics
        .map((m) => `<li class="proof__item"><span class="proof__value" data-count>${e(m.value)}</span><span class="proof__label">${e(m.label[lang])}</span></li>`)
        .join('')}</ul>`
    : '';

/** The picture of a site on a phone, for a phone: a wide screen has the site itself one click away. */
export const phoneShot = (db, s, lang, { named = false } = {}) =>
  `<img class="only-phone" src="${img(db, s.images.phone)}" alt="${e(shotAlt(db, s, 'shotPhone', lang))}"${heard(!named)} width="390" height="844" loading="lazy" decoding="async">`;

/** What the part of a service page about money is called: the prices, where they are fixed, and how one is set, where they are not. */
export const pricingTitle = (db, lang, d) => db.copy[lang].services[d.entry.pricing === 'plans' ? 'plansTitle' : 'pricingTitle'];

/**
 * One piece of work behind a service, as a card that leads to its page on
 * this site. It says nothing the entry does not: its name, and for a system
 * the status the automation page gives it, what kind of system it is and
 * what starts it, so a booking bot that is built and tested never reads as
 * one running for a client, and a bot on Telegram never reads as one on
 * WhatsApp; for a client site its segment and what its owner does, with the
 * button to the live site, and on a phone, where the card is a row, the
 * picture of the site; for a project the role he had and its figures.
 */
export function proofCard(db, lang, d) {
  const c = db.copy[lang];
  const x = d.entry;
  const to = href(d.page, lang);
  const name = detailName(d, lang);
  const title = `<h3 class="card__title"><a href="${to}">${e(name)}</a></h3>`;
  if (d.kind === 'system') {
    return `<article data-reveal class="card">
  <p class="card__meta"><span class="status status--${e(x.status)}">${e(c.ui.status[x.status])}</span><span>${e(x.kind[lang])}</span><span>${e(yearOf(x.year, lang))}</span></p>
  ${title}
  <p class="card__body">${e(detailHeadline(d, lang))}</p>
  <dl class="card__body"><dt>${e(c.ui.trigger)}</dt><dd>${e(x.trigger[lang])}</dd></dl>
</article>`;
  }
  if (d.kind === 'site') {
    return `<article data-reveal class="card">
  ${phoneShot(db, x, lang)}
  <p class="card__meta"><span>${e(c.showcase.segments[x.segment])}</span><span>${e(yearOf(x.year, lang))}</span></p>
  ${title}
  <p class="card__body">${e(x.role[lang])}</p>
  <div class="card__foot">${visitSite(c, x.url, name, 'btn btn--ghost')}</div>
</article>`;
  }
  return `<article data-reveal class="card">
  <p class="card__meta"><span>${e(x.category[lang])}</span><span>${e(yearOf(x.year, lang))}</span></p>
  ${title}
  <p class="card__body">${e(x.role[lang])}</p>${inlineMetrics(x.metrics, lang)}${x.url ? `
  <div class="card__foot">${liveLink(c, x.url, name, 'btn btn--ghost', productStatus(db, x))}</div>` : ''}
</article>`;
}

/**
 * The work behind a service: a card for each proof, in the order the data
 * names them, and last, when the copy gives one, an example that is not a
 * page of its own (on the page about search, this site itself).
 */
export function serviceWork(db, lang, d) {
  const example = d.text[lang].example;
  return [
    ...serviceProofs(db, d).map((proof) => proofCard(db, lang, proof)),
    ...(example
      ? [`<article data-reveal class="card">
  <h3 class="card__title">${e(example.title)}</h3>
  <p class="card__body">${e(example.body)}</p>
</article>`]
      : []),
  ].join('\n');
}

/** The questions of a service, in the rows the about page uses. */
export const serviceFaq = (db, lang, d) => faqCards(db, d.text[lang].faq, lang, { pricing: pricingTitle(db, lang, d) });

/**
 * How a service is priced (`pricing` in data/services.json). An automation
 * is priced as the automation page says it is, and a service may add what a
 * client pays to others beside it. A website is priced by the
 * plans, printed here as the websites page prints them, each with what it
 * buys. A service priced by its own sentences prints them, then the way to
 * the prices on the websites page, in the words the home page uses for it.
 * No amount is written here: every one comes from data/showcase.json.
 */
export function servicePricing(db, lang, d) {
  const c = db.copy[lang];
  if (d.entry.pricing === 'plans') {
    return `      <div class="plans">
${planCards(db, lang)}
      </div>`;
  }
  const lines = [...(d.entry.pricing === 'automation' ? [c.automation.pricing] : []), ...(d.text[lang].pricing ?? [])];
  let link = [];
  if (d.entry.pricing === 'link') {
    // The words of the websites card on the home page, which leads to the same place.
    const words = offersOf(db, lang).find((o) => o.page === 'showcase' && o.prices)?.prices;
    if (!words) throw new Error(`copy/${lang}.json: no offer says where the prices are, so the page of ${d.id} cannot link to them`);
    link = [`<a href="${href('showcase', lang)}#${PRICES_ANCHOR}">${e(words)}</a>`];
  }
  return `      <div class="prose" data-reveal>
${[...lines.map(e), ...link].map((line) => `        <p>${line}</p>`).join('\n')}
      </div>`;
}

/**
 * The way from a page that sells a kind of work to the page of each service
 * it covers (`servicesOf` in details.mjs): a short label and the services by
 * their names, in the order of the data. Nothing when the page has none.
 */
export function serviceLinks(db, parent, lang) {
  const pages = servicePagesOf(db, parent);
  if (!pages.length) return '';
  return `      <p class="service-links" data-reveal><span>${e(db.copy[lang].services.linksLabel)}</span>${serviceAnchors(pages, lang)}</p>`;
}

/**
 * The same row the other way round: from the page of a project, a system or
 * a client site to the service that offers work like it (`servicesFor` in
 * details.mjs), under the question a reader who likes it asks. Nothing when
 * no service stands for the entry.
 */
export function detailServices(db, lang, d) {
  const pages = servicesFor(db, d);
  if (!pages.length) return '';
  return `      <p class="service-links" data-reveal><span>${e(db.copy[lang].detail.wantOne)}</span>${serviceAnchors(pages, lang)}</p>`;
}

/* --------------------------------------------------------------- contact */

/**
 * The address of a WhatsApp chat with him, with the first line of the
 * message written in the language of the page (see contact.mjs). A service
 * page passes a first line of its own, which names the service, so the
 * message a buyer sends says what it is about.
 */
export const whatsappHref = (db, lang, text = db.copy[lang].contact.whatsappText) => whatsappUrl(db.profile, text);

/**
 * The button that opens that chat. `cls` is the weight the place asks for:
 * the primary button where WhatsApp comes first, a quiet one beside email.
 */
export function whatsappButton(db, lang, cls = 'btn', text = undefined) {
  const c = db.copy[lang];
  const url = whatsappHref(db, lang, text);
  return `<a class="${cls}" href="${e(url)}"${extAttrs(url)}>${e(c.ui.whatsappMe)}${newTabHint(c.ui.opensInNewTab)}</a>`;
}

/** The same chat as an icon in the header, on a phone only: one tap away on every page. */
export function whatsappIcon(db, lang) {
  const c = db.copy[lang];
  const url = whatsappHref(db, lang);
  return `<a class="header__chat" href="${e(url)}"${extAttrs(url)} aria-label="${e(c.ui.whatsappMe)} (${e(c.ui.opensInNewTab)})">${icon('whatsapp')}</a>`;
}

export function contactLinks(db, lang) {
  const { profile } = db;
  const c = db.copy[lang];
  const phone = phoneDisplay(profile.phone);
  // `direct` reaches him himself: a phone never puts one behind a tap.
  const email = { platform: c.contact.emailLabel, url: `mailto:${profile.email}`, value: profile.email, direct: true };
  const whatsapp = { platform: c.contact.whatsappLabel, url: whatsappHref(db, lang), value: phone, direct: true };
  // Unresolved links are skipped entirely — never rendered as dead anchors.
  // `contactChannel: false` marks a link that belongs in the identity graph
  // but is not a way to reach him (a product page, say).
  const profiles = profile.sameAs.filter((s) => s.url && s.contactChannel !== false);
  const rowsOf = (list) => list.map((s) => ({ platform: s.label?.[lang] ?? s.platform, url: s.url, value: s.url.replace(/^https?:\/\//, '') }));
  const rows = [
    // The three that are words, in the language of the page: the direct ways
    // to reach him, with WhatsApp first where its readers write there first
    // and beside email everywhere. The rest are the names of the places his
    // profiles are on, the same in both languages.
    ...(whatsappFirst(lang) ? [whatsapp, email] : [email, whatsapp]),
    { platform: c.contact.phoneLabel, url: `tel:${profile.phone}`, value: phone, direct: true },
    ...rowsOf(profiles.filter((s) => !s.group)),
  ];

  // The marketplaces come last, under a heading of their own: a buyer who
  // already has an account on one of them can order there.
  return `${linkGrid(rows, c, c.contact.allProfiles)}
<h3 class="card__title linklist__title">${e(c.contact.freelanceTitle)}</h3>
${linkGrid(rowsOf(profiles.filter((s) => s.group === 'freelance')), c, c.contact.allPlatforms)}`;
}

function linkGrid(rows, c, more) {
  return `<ul class="linklist linklist--grid">
${rows
  .map(
    (r) => `  <li${r.direct ? ' class="linklist__direct"' : ''}><a href="${e(r.url)}"${extAttrs(r.url)}>
    <span class="linklist__mark" aria-hidden="true"></span>
    <span class="linklist__text">
      <span class="platform">${e(r.platform)}</span>
      <span class="value">${e(r.value)}</span>
    </span>${extAttrs(r.url) ? newTabHint(c.ui.opensInNewTab) : ''}
  </a></li>`,
  )
  .join('\n')}
</ul>
${moreRows(more, rows.filter((r) => !r.direct).length)}`;
}

export function contactCv(db, lang) {
  const c = db.copy[lang];
  return `<ul class="linklist">
${db.profile.cv
  .map(
    (cv) => `  <li><a href="${e(img(db, cv.file))}" download>
    <span class="linklist__mark linklist__mark--download" aria-hidden="true"></span>
    <span class="linklist__text">
      <span class="platform">${e(cv.label[lang])}</span>
      <span class="value value--label">${e(c.ui.downloadCv)} · PDF</span>
    </span>
  </a></li>`,
  )
  .join('\n')}
</ul>`;
}

export function contactAvailability(db, lang) {
  const a = db.profile.availability;
  const c = db.copy[lang];
  return `<h3 class="card__title">${e(c.contact.availabilityTitle)}</h3>
<p class="card__body">${e(db.profile.location.city[lang])}${lang === 'ar' ? '،' : ','} ${e(db.profile.location.country[lang])}${a.openToWork ? ` · ${e(c.contact.availableNow)}` : ''}</p>
${badges(a.arrangements[lang])}${
    a.roles
      ? `
<h4 class="card__title card__title--sub">${e(c.contact.rolesTitle)}</h4>
${badges(a.roles[lang])}
<h4 class="card__title card__title--sub">${e(c.contact.areasTitle)}</h4>
${badges(a.areas[lang])}`
      : ''
  }`;
}

export function contactMcp(db, lang) {
  const b = base(db);
  const snippet = JSON.stringify(
    { mcpServers: { 'nour-profile': { command: 'node', args: ['/path/to/portfolio/mcp/server.js'] } } },
    null,
    2,
  );

  const hint = newTabHint(db.copy[lang].ui.opensInNewTab);
  const row = (path, name, note) =>
    `  <li><a href="${b}${path}" target="_blank" rel="noopener"><span class="platform">${e(name)}</span><span class="value">${e(note)}</span>${hint}</a></li>`;

  return `<ul class="linklist">
${row('/llms.txt', 'llms.txt', 'site index for language models')}
${row('/llms-full.txt', 'llms-full.txt', 'complete profile, one document')}
${row('/api/profile.json', 'profile.json', 'identity and links')}
${row('/api/resume.json', 'resume.json', 'JSON Resume standard')}
</ul>
<pre><code>${e(snippet)}</code></pre>`;
}

/* ---------------------------------------------------------- cookie choice */

/**
 * The cookie bar, written into every page of the main site with `hidden`.
 *
 * No JavaScript renders a word of it: its sentence, the link to the privacy
 * page and both buttons are in the HTML, and assets/js/consent.js only
 * removes `hidden` while no choice is stored, keeps the choice, and loads the
 * Google tag for "accepted". The id of the tag travels here as data
 * (`data-tag`), so the page itself names no Google script. With scripts off
 * the bar stays hidden and nothing is loaded, which is the right outcome.
 *
 * The two buttons are of one weight, and neither is the default: nothing is
 * chosen until the visitor chooses. The bar is a labelled region, not a
 * dialog: it holds no focus, and `tabindex="-1"` only lets the footer's
 * control move focus to it when it reopens it.
 *
 * Without a tag in the data there is nothing to ask about, so there is no bar.
 */
export function consentBar(db, lang) {
  const tag = db.profile.analytics?.tag;
  if (!tag) return '';
  const c = db.copy[lang];
  return `<div class="consent" id="consent" role="region" aria-label="${e(c.consent.label)}" tabindex="-1" data-tag="${e(tag)}" hidden>
  <div class="consent__inner">
    <p class="consent__text">${e(c.consent.text)} <a href="${href('privacy', lang)}">${e(c.nav.privacy)}</a></p>
    <div class="consent__actions">
      <button class="consent__button" type="button" data-consent-choice="accepted">${e(c.consent.accept)}</button>
      <button class="consent__button" type="button" data-consent-choice="declined">${e(c.consent.decline)}</button>
    </div>
  </div>
</div>`;
}

/**
 * The control in the footer that reopens the bar, so a choice can be changed
 * on any page. It ships `hidden` as the bar does: without the script it
 * would be a button that does nothing. Nothing when there is no bar.
 */
export function consentSettings(db, lang) {
  if (!db.profile.analytics?.tag) return '';
  return `<li data-consent-settings hidden><button class="footer__button" type="button" data-consent-open aria-controls="consent">${e(db.copy[lang].consent.settings)}</button></li>`;
}

/* ---------------------------------------------------------------- privacy */

/**
 * The parts of the privacy page, in their order. The words of each are
 * `privacy.sections.<id>` in the copy, in both languages: a heading and its
 * paragraphs. The id is the anchor of the part on the page.
 */
export const PRIVACY_SECTIONS = ['who', 'analytics', 'without', 'device', 'hosting', 'contact', 'copies', 'choices'];

/**
 * A paragraph of the privacy page, with the facts it names put in from the
 * data: `{name}`, `{city}` and `{country}` from the profile, `{email}` as a
 * link to the address in the profile, and `{settings}` as the label of the
 * footer's control. The copy says where each one goes and never types one.
 * A placeholder this does not know is left as it is, for a test to find.
 */
function privacyParagraph(db, lang, text) {
  const p = db.profile;
  const facts = {
    name: e(p.name[lang]),
    city: e(p.location.city[lang]),
    country: e(p.location.country[lang]),
    email: `<a href="mailto:${e(p.email)}" dir="ltr">${e(p.email)}</a>`,
    settings: e(db.copy[lang].consent.settings),
  };
  return e(text).replace(/\{(\w+)\}/g, (all, key) => facts[key] ?? all);
}

/** The body of the privacy page: one short part per heading. */
export function privacyBody(db, lang) {
  const parts = db.copy[lang].privacy.sections;
  return `      <div class="policy">
${PRIVACY_SECTIONS.map(
  (id) => `        <section class="policy__part" id="${id}" data-reveal>
          <h2>${e(parts[id].title)}</h2>
${parts[id].body.map((text) => `          <p>${privacyParagraph(db, lang, text)}</p>`).join('\n')}
        </section>`,
).join('\n')}
      </div>`;
}

/**
 * The day the privacy page last changed, under its heading, as every date on
 * the site is shown (`monthYear`), with the day itself kept in `datetime`.
 * It is `privacyUpdated` in data/profile.json, set by hand.
 */
export const privacyUpdated = (db, lang) =>
  `<p class="hero__intro hero__updated">${e(db.copy[lang].privacy.updated)} ${dateHtml(db.profile.privacyUpdated, lang)}</p>`;
