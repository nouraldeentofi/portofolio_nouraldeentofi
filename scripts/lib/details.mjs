/**
 * A page of its own for every project, every automation system and every
 * client website, and one for every service.
 *
 * The list pages describe many things at once, so none of them can answer a
 * search for one of them. Each entry that has enough to say gets an address
 * that carries its full description: `/projects/<id>`, `/automation/<id>`
 * and `/showcase/<id>`. Each service in data/services.json gets one at
 * `/services/<id>` (see "services" below).
 *
 * This module decides which entries those are, where each one lives, and
 * what its page is called in a search result. Everything that lists or links
 * (the build, the sitemap, the list pages, the llms files, the API, the
 * validator and the tests) asks here, so they cannot disagree.
 *
 * Pure: data in, plain values out.
 */

import { LANGS, pagePath } from './sitemap.mjs';
import { siteUrl } from './hosting.mjs';

/** The folders the build writes detail pages into, once per language. */
export const DETAIL_FOLDERS = ['projects', 'automation', 'showcase'];

/**
 * The folder the build writes the page of each service into, once per
 * language: `/services/<id>`. It has no list page of its own: a service page
 * belongs to the page that sells its kind of work (`parent` in
 * data/services.json), which links to it and which its breadcrumb names.
 */
export const SERVICE_FOLDER = 'services';

/**
 * Every folder the build writes pages into, and the only folders whose pages
 * it may delete when their entry leaves the data (`staleDetailFiles`).
 */
export const GENERATED_FOLDERS = [...DETAIL_FOLDERS, SERVICE_FOLDER];

/** On a project page, the section that shows the workflow behind the product. */
export const ENGINE_ANCHOR = 'automation';

/** The project a workflow is the engine of, when there is one. */
export const productOf = (db, w) => db.projects.find((p) => p.workflow === w.id);

/** The workflow a project names as its engine, when it names one. */
export const engineOf = (db, p) => (p.workflow ? db.workflows.find((w) => w.id === p.workflow) : undefined);

/**
 * Where a product stands is where its engine stands: Smart Scanner is in
 * private beta because its pipeline is. A project with no engine says it in
 * its own entry (`status`), or says nothing: one built for the inside of a
 * company is named so by its kind, and one that left the store it was on
 * makes no claim.
 */
export const productStatus = (db, p) => engineOf(db, p)?.status ?? p.status;

/**
 * Whether a workflow gets a page of its own.
 *
 * It needs both a curated flow and a canvas screenshot: without them the
 * page would only repeat its card. And a workflow that is the engine of a
 * product is shown on that product's page instead, so one thing is not
 * described at two addresses.
 */
export const hasOwnPage = (db, w) => Boolean(w.flow && w.canvas && !productOf(db, w));

/**
 * Every detail page, projects first, then the systems, then the client
 * sites, each in the order of the data.
 *
 * `page` is the key the rest of the generator knows a page by: handed to
 * `pagePath` it gives the address, and with `.html` it is the file.
 *
 * Every client site in data/showcase.json has a page: its card on the
 * websites page is a summary, and the idea and the highlights are told
 * there. A project placed on the websites page (`showcase` on the project)
 * is not a site of the list and gets no second page: its card leads to its
 * project page.
 */
export function detailPages(db) {
  return [
    ...db.projects.map((p) => ({ kind: 'project', id: p.id, parent: 'projects', page: `projects/${p.id}`, entry: p })),
    ...db.workflows
      .filter((w) => hasOwnPage(db, w))
      .map((w) => ({ kind: 'system', id: w.id, parent: 'automation', page: `automation/${w.id}`, entry: w })),
    ...db.showcase.sites.map((s) => ({ kind: 'site', id: s.id, parent: 'showcase', page: `showcase/${s.id}`, entry: s })),
  ];
}

/** Where a project is read in full. Every project has a page. */
export const projectHref = (p, lang) => pagePath(`projects/${p.id}`, lang);

/** Where a client site is read in full. Every site has a page. */
export const siteHref = (s, lang) => pagePath(`showcase/${s.id}`, lang);

/** Where a role is read: its own place on the experience page (`workTimeline` in blocks.mjs). */
export const jobHref = (x, lang) => `${pagePath('work', lang)}#${x.id}`;

/* What a logo on the home page may lead to, and where each kind is read. */
const LOGO_HREF = { project: projectHref, site: siteHref, job: jobHref };
export const LOGO_PROOFS = Object.keys(LOGO_HREF);

/**
 * Where the logo of a company or a client leads: the page of this site that
 * says what he did there. One with no `proof` in data/worked-with.json leads
 * nowhere, because there is nothing about that work to show yet.
 */
export const logoHref = (w, lang) => (w.proof ? LOGO_HREF[w.proof.kind](w.proof, lang) : null);

/**
 * The copy of a client site on this domain: the entry of data/hosting.json
 * whose address (`siteUrl`) is the site's `url`. A site hosted elsewhere, on
 * a subdomain of its own or on the client's domain, has none.
 */
export const copyOfSite = (db, s) => (s.url ? (db.hosting?.sites ?? []).find((entry) => siteUrl(entry, db.hosting) === s.url) : undefined);

/**
 * Whether a detail page is meant for search. This is the one place that
 * decides: the head of the page, the sitemap, the dates, the validator and
 * the tests all ask here.
 *
 * Every project and system page is. The page of a client site follows the
 * decision on its copy: when `index` in data/hosting.json is `false`, the
 * client has not said yes to being found on Google at this domain, and a page
 * titled with the client's name would rank for that name all the same. Such
 * a page carries `noindex, follow` and stays out of the sitemap; it keeps its
 * address, its canonical and its language links, and the links to it, so a
 * visitor and a crawler still reach it. A copy that is meant to be found
 * (`true`, `"root-only"`) leaves its page open, and so does a site with no
 * copy here, on the owner's own domain, unless its entry in
 * data/showcase.json says `"index": false`: the site itself still asks
 * search engines to stay out, and the page about it does not go ahead of it.
 */
export const detailIndexable = (db, d) => d.kind !== 'site' || (copyOfSite(db, d.entry) ?? d.entry).index !== false;

/**
 * What the websites page lists, in order: every project placed on the page
 * (`"showcase": "<segment>"` on the project) at the very start, in the order
 * of data/projects.json, then the client sites in the order of
 * data/showcase.json. The newest work is the first card a visitor sees,
 * whatever its segment; the filter still shows each card under its segment.
 * Each item is `{ kind, segment, entry }`, its kind `site` or `project`.
 *
 * A project placed here is a card on the page, and the filter counts it
 * with the others. It is work on a client's website, not one of the sites
 * he built, so nothing that counts or lists those (the figures, the
 * structured data, the llms files, the API) asks here.
 */
export function showcaseItems(db) {
  return [
    ...db.projects.filter((p) => p.showcase).map((p) => ({ kind: 'project', segment: p.showcase, entry: p })),
    ...db.showcase.sites.map((s) => ({ kind: 'site', segment: s.segment, entry: s })),
  ];
}

/**
 * A showcase tag in the language of the page.
 *
 * A technology is one string, the same in both languages: "RTL", "JSON-LD",
 * "Canvas" are what people in the field read and search for, in Arabic too.
 * A plain-language label ("Dark mode", "Arabic + English") is an
 * `{ en, ar }` pair, so the Arabic page does not print English words that
 * are not names.
 */
export const tagsOf = (tags, lang) => (tags ?? []).map((t) => (typeof t === 'string' ? t : t[lang]));

/**
 * Where a workflow is read in full: its own page, or the section of the
 * product page that shows it, or, when it has neither, its card on the list.
 */
export function systemHref(db, w, lang) {
  if (hasOwnPage(db, w)) return pagePath(`automation/${w.id}`, lang);
  const product = productOf(db, w);
  if (product) return `${projectHref(product, lang)}#${ENGINE_ANCHOR}`;
  return `${pagePath('automation', lang)}#${w.id}`;
}

/** Whether `systemHref` leads to more than the workflow's own card. */
export const hasDetail = (db, w) => hasOwnPage(db, w) || Boolean(productOf(db, w));

/* ------------------------------------------------------------- the head */

/**
 * A project's name is one string in both languages; a system's and a site's
 * are per language. A service is named by its heading, which is copy.
 */
export const detailName = (d, lang) => (d.kind === 'project' ? d.entry.name : d.kind === 'service' ? d.text[lang].name : d.entry.name[lang]);

/* What stands in for a headline the data does not give: what the card shows. */
const HEADLINE_FALLBACK = { project: 'category', system: 'kind', site: 'role' };

/**
 * The second half of the title, and the line under the heading of a project
 * or a system page.
 *
 * `headline` in the data says what the thing is in the words people search
 * for. An entry without one falls back to what its card shows: a project's
 * category, a system's kind, and for a client site its `role`, what the
 * person or business it belongs to does. A site carries a headline only
 * where "<name>: <role>" would run past seventy characters, as a shorter
 * form of that role for the title; its page prints the role in full under
 * the heading (`detailHeroLine` in blocks.mjs).
 */
export const detailHeadline = (d, lang) => d.entry.headline?.[lang] ?? d.entry[HEADLINE_FALLBACK[d.kind]][lang];

/** A search result shows about this much of a title before it cuts it. */
export const TITLE_ROOM = 65;

/**
 * The longest a detail title may be. What a search result cuts is the end
 * of a title, and the end is the headline, the part that says what the page
 * is about. So a headline leaves out what the name already says, and a test
 * holds every entry to this bound.
 */
export const TITLE_LIMIT = 80;

/**
 * "<name>: <headline>", with his name appended only while the whole title
 * still fits. A title that is cut loses its end, and the end must not be the
 * part that says what the page is about.
 */
export function detailTitle(db, d, lang) {
  const title = `${detailName(d, lang)}: ${detailHeadline(d, lang)}`;
  const signed = `${title} | ${db.profile.name[lang]}`;
  return signed.length <= TITLE_ROOM ? signed : title;
}

/** A search result shows about this much of a description. */
export const DESCRIPTION_ROOM = 160;

/**
 * Text cut to fit a description: whole sentences while they fit, and
 * otherwise a whole clause, or failing that whole words, followed by an
 * ellipsis.
 *
 * "Otherwise" is when the first sentence alone is too long, and also when
 * the sentences that fit fill less than half the room: a description that
 * stops after one short opening sentence, with the point of the entry still
 * to come, is one a search engine replaces with text of its own choosing.
 *
 * A sentence ends at a full stop or a question or exclamation mark that is
 * followed by a space or by nothing, so "GPT-4.1" is not an ending.
 *
 * A cut in the middle of a sentence is made at the last clause break (a
 * comma, a semicolon or a colon, in either script, followed by a space)
 * when there is one in the back half of the room: "...read by touch…" says
 * something whole, "...and a file for…" stops on a word that leads nowhere.
 * Only without such a break is the cut made at the last word.
 */
export function clip(text, room = DESCRIPTION_ROOM) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= room) return clean;

  let end = -1;
  for (const m of clean.matchAll(/[.!?؟](?= |$)/g)) {
    if (m.index + 1 > room) break;
    end = m.index + 1;
  }
  if (end >= room / 2) return clean.slice(0, end);

  const words = clean.slice(0, room - 1);
  const clause = [...words.matchAll(/[,;:،؛](?= )/g)].at(-1)?.index ?? -1;
  if (clause >= room / 2) return `${words.slice(0, clause)}…`;

  const cut = words.lastIndexOf(' ');
  return `${(cut > 0 ? words.slice(0, cut) : words).replace(/[\s,;:،؛]+$/, '')}…`;
}

/* The entry's own words for what it is. */
const SUMMARY = { project: 'tagline', system: 'summary', site: 'concept' };

/**
 * What a detail page says the thing is, in the entry's own words: the
 * tagline of a project, the summary of a system, the idea of a client site.
 * The description in the head is this, cut to fit, and the CreativeWork
 * node of the page carries it whole.
 */
export const detailSummary = (d, lang) => d.entry[SUMMARY[d.kind]][lang];

/** The summary, cut to fit a description. */
export const detailDescription = (d, lang) => clip(detailSummary(d, lang));

/**
 * A share card is shown wide. A picture much wider or much squarer than this
 * is cropped down the middle by the sites that show it.
 */
const SHARE_RATIO = { min: 1.5, max: 2.25 };

/**
 * A share image is a PNG or a JPEG. Some of the places a link is pasted into
 * do not unfold a WebP file, and a link with no picture is a worse preview
 * than one with the site's own card.
 */
export const isShareable = (path) => /\.(?:png|jpe?g)$/i.test(path ?? '');

/**
 * The picture a detail page is shared with: the desktop screenshot of a
 * project or a client site, or the workflow canvas when its shape suits a
 * share card.
 * Returns the file with its real size, or null, and the page then falls back
 * to the site's own share card.
 *
 * Only a file a link preview can show is a candidate (`isShareable`). The
 * screenshots and canvases are WebP today, so every detail page is shared
 * with the site's card for now; the rule that prefers a screenshot or a wide
 * canvas is kept for the day one of them exists as a PNG or a JPEG. The
 * `image` of the page's CreativeWork node is not decided here: it stays the
 * real screenshot or canvas, which the page shows.
 *
 * `db.imageSizes` is measured from the files by the loader, so the size
 * announced beside the image is the size of that image.
 */
export function detailImage(db, d) {
  const sized = (path) => {
    const size = isShareable(path) ? db.imageSizes?.[path] : null;
    return size ? { path, width: size[0], height: size[1] } : null;
  };

  const shot = d.kind === 'system' ? null : sized(d.entry.images?.desktop);
  if (shot) return shot;

  const canvas = sized(canvasOwner(db, d)?.canvas);
  if (canvas && canvas.width >= SHARE_RATIO.min * canvas.height && canvas.width <= SHARE_RATIO.max * canvas.height) return canvas;
  return null;
}

/**
 * The workflow whose canvas a detail page shows: a system's own, or the
 * engine of a project. A client site has none.
 */
export const canvasOwner = (db, d) => (d.kind === 'system' ? d.entry : d.kind === 'project' ? engineOf(db, d.entry) : undefined);

/* ----------------------------------------------------------- neighbours */

/** The other projects in the same group, for the foot of a project page. */
export const relatedProjects = (db, p) => db.projects.filter((x) => x.id !== p.id && x.group === p.group);

/**
 * The other client sites of the same segment, for the foot of a site page.
 * Only sites: a project placed on the websites page is not one he built,
 * and the heading over these says they are websites.
 */
export const relatedSites = (db, s) => db.showcase.sites.filter((x) => x.id !== s.id && x.segment === s.segment);

/**
 * The other systems built for the same audience, for the foot of a system
 * page. Only those a reader can open: a system with a page of its own, or
 * one shown on its product's page.
 *
 * An entry with `"neighbour": false` is offered beside no other system. It
 * keeps its card on the automation page and its own page, and is reached
 * from there only: the daily job search is a system he built for himself,
 * and a client reading about an inbox or a booking bot is not shown it.
 */
export const relatedSystems = (db, w) =>
  db.workflows.filter(
    (x) => x.id !== w.id && x.neighbour !== false && hasDetail(db, x) && (x.audience ?? []).some((a) => (w.audience ?? []).includes(a)),
  );

/**
 * For the foot of a project page that shows an engine: the systems built for
 * the same audience as that engine which have a page of their own. Without
 * this a system page can be reached from its list page alone.
 *
 * A system shown on another product's page is left out: it has no address
 * of its own, and a card for it here would only lead to that product's page.
 */
export function engineNeighbours(db, p) {
  const engine = engineOf(db, p);
  return engine ? relatedSystems(db, engine).filter((w) => hasOwnPage(db, w)) : [];
}

/* ------------------------------------------------------------- services */

/*
 * A page for each service, named the way a buyer asks for it: "WhatsApp AI
 * assistant for businesses in Saudi Arabia", "restaurant websites with
 * WhatsApp ordering in Al Khobar". The list pages sell a whole kind of work
 * and the detail pages show one thing he made; neither answers a search for
 * one service, and the pages an assistant cites for such a search are the
 * ones whose title and address are that service.
 *
 * What a service is (its id, the page it belongs to, the work that backs it
 * and how it is priced) is in data/services.json, in the order the pages
 * print the services; what it says is copy, under `services.pages.<id>`.
 */

/**
 * The pages a service may belong to: the two that sell work to clients, and
 * the projects page, which shows the products a frontend service is proved by.
 */
export const SERVICE_PARENTS = ['automation', 'showcase', 'projects'];

/**
 * How a service page says what it costs, under its own heading:
 * `automation` with the sentence the automation page prints, `plans` with the
 * plans of a website as the websites page prints them, `link` with the
 * page's own sentences and the way to the prices on the websites page, and
 * `words` with the page's own sentences alone.
 */
export const SERVICE_PRICING = ['automation', 'plans', 'link', 'words'];

/** The kinds of detail page a service may name as the work behind it. */
export const PROOF_KINDS = ['project', 'system', 'site'];

/**
 * Every service page, in the order of data/services.json. Shaped as a detail
 * page is (`kind`, `id`, `parent`, `page`, `entry`), so the breadcrumb, the
 * head and the build treat it as one, and `text` holds its words in each
 * language.
 */
export function servicePages(db) {
  return (db.services ?? []).map((s) => ({
    kind: 'service',
    id: s.id,
    parent: s.parent,
    page: `${SERVICE_FOLDER}/${s.id}`,
    entry: s,
    text: Object.fromEntries(LANGS.map((lang) => [lang, db.copy[lang].services.pages[s.id]])),
  }));
}

/** The service pages that belong to a page, which it links to, in the order of the data. */
export const servicesOf = (db, parent) => servicePages(db).filter((d) => d.parent === parent);

/**
 * The work a service page points at as proof: each a detail page on this
 * site, so a reader checks the claim one click away. A proof that names an
 * entry with no page of its own (a project, a system or a site that is not
 * in the data, or a system with no page) stops the build instead of
 * rendering a card that leads nowhere.
 */
export function serviceProofs(db, d) {
  const pages = detailPages(db);
  return d.entry.proofs.map((p) => {
    const found = pages.find((x) => x.kind === p.kind && x.id === p.id);
    if (!found) throw new Error(`services.json (${d.id}): the proof ${p.kind} "${p.id}" has no page of its own on this site`);
    return found;
  });
}

/**
 * The services a detail page leads to, so a reader who wants what he is
 * looking at lands on the page that sells it: each service that names the
 * entry among its proofs, and for a client site also the one that sells its
 * kind of site (`segment` in data/services.json, a segment of the websites
 * page). An entry no service stands for leads to none.
 */
export const servicesFor = (db, d) =>
  servicePages(db).filter(
    ({ entry }) => entry.proofs.some((p) => p.kind === d.kind && p.id === d.id) || (d.kind === 'site' && entry.segment === d.entry.segment),
  );

/**
 * The client site a service page shows working before anything else: the
 * first of its proofs, when that is a site. An owner who is offered a
 * website tries one on the phone in his hand, and the cards of the work are
 * most of the page further down. A service whose first proof is a project or
 * a system has none.
 */
export function serviceDemo(db, d) {
  const [first] = serviceProofs(db, d);
  return first.kind === 'site' && first.entry.url ? first.entry : undefined;
}

/**
 * The title of a service page: its heading, the phrase a buyer types, signed
 * with his name only while the whole title still fits (`TITLE_ROOM`), as a
 * detail title is. What a result cuts is the end, and the end must not be
 * the service.
 *
 * A service whose heading is too long for a title, or whose search phrase is
 * not its heading, carries its own `title` in the copy: the whole title as it
 * is printed, his name included only where it fits (`TITLE_LIMIT`). The
 * heading stays the name of the page everywhere else: the trail, the links
 * to it, the markup and the llms files.
 */
export function serviceTitle(db, d, lang) {
  const own = d.text[lang].title;
  if (own) return own;
  const name = detailName(d, lang);
  const signed = `${name} | ${db.profile.name[lang]}`;
  return signed.length <= TITLE_ROOM ? signed : name;
}

/** The description of a service page: its lead, which the hero prints whole, cut to fit. */
export const serviceDescription = (d, lang) => clip(d.text[lang].lead);

/* ------------------------------------------------------------ the files */

/**
 * Generated pages that no entry stands behind any more.
 *
 * `existing` is what is on disk and `staged` what this build wrote, both as
 * paths from the site root. Only an `.html` file directly inside one of the
 * generated folders can be stale: nothing else is ever a candidate, so the
 * build cannot delete a file it did not write.
 */
export function staleDetailFiles(existing, staged) {
  const wanted = new Set(staged);
  const generated = new RegExp(`^(?:en/)?(?:${GENERATED_FOLDERS.join('|')})/[^/]+\\.html$`);
  return existing.filter((file) => generated.test(file) && !wanted.has(file));
}
