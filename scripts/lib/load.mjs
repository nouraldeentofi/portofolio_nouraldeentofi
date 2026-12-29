import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { imageSize } from './image-size.mjs';
import { hostingProblems } from './hosting.mjs';
import { SERVICE_PARENTS, SERVICE_PRICING, PROOF_KINDS, LOGO_PROOFS, copyOfSite } from './details.mjs';

/**
 * Every asset the pages link to by URL.
 *
 * The CDN in front of the site caches `/assets/css/*` for seven days. An
 * edited stylesheet therefore stayed invisible for a week: visitors got the
 * new HTML — which has a much shorter TTL — wearing the old styles, so the
 * header photo arrived unstyled and nothing looked the way it does locally.
 *
 * Hashing the contents into the query string gives every edit a URL the cache
 * has never seen, which turns that long TTL from a hazard into the win it was
 * meant to be. Nothing needs purging by hand again.
 *
 * CSS is covered completely — no stylesheet `@import`s another, so every file
 * is linked from the HTML and every file gets its own fingerprint.
 *
 * The CV is listed by folder: a new CV replaces the old one under the same
 * name, and the CDN keeps a PDF for a day.
 *
 * Images are not here, on purpose. A picture under `assets/img/` has one
 * address everywhere it is named: in an `<img>`, in `og:image` and in the
 * structured data. Google ties what it knows about an image to that address,
 * and a fingerprint would give a re-shot screenshot a new one, and a second
 * one beside the bare address the JSON-LD names. They stay fresh another
 * way: `_headers` has browsers revalidate `/assets/img/*` on every visit.
 */
const VERSIONED_ASSETS = [
  'assets/css/fonts.css',
  'assets/css/tokens.css',
  'assets/css/base.css',
  'assets/css/layout.css',
  'assets/css/components.css',
  'assets/css/logos.css',
  'assets/css/motion.css',
  'assets/css/gallery.css',
  'assets/css/chat.css',
  'assets/css/detail.css',
  'assets/css/responsive.css',
  'assets/css/rtl.css',
  'assets/css/phone.css',
  'assets/js/main.js',
  'assets/js/chat/boot.en.js',
  'assets/js/chat/boot.ar.js',
];

const VERSIONED_DIRS = ['assets/cv'];

/** The folders of pictures a page announces a size for: screenshots and canvases. */
const IMAGE_DIRS = ['assets/img/showcase', 'assets/img/workflows', 'assets/img/projects'];

function listDir(dir) {
  try {
    return readdirSync(dir).map((f) => `${dir}/${f}`);
  } catch {
    return [];
  }
}

function fingerprintAssets() {
  const out = {};
  for (const file of [...VERSIONED_ASSETS, ...VERSIONED_DIRS.flatMap(listDir)]) {
    try {
      out[file] = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
    } catch {
      // A missing asset is the build's business to notice, not the loader's.
      // Leaving it unversioned keeps the URL working rather than inventing one.
      out[file] = null;
    }
  }
  return out;
}

/**
 * The real pixel size of every picture a page announces a size for: the
 * screenshots, the workflow canvases and the share card. Measured from the
 * files, so `og:image:width` can never disagree with the image it names.
 * A file that is missing or in an unknown format is simply left out.
 */
function measureImages(extra = []) {
  const out = {};
  for (const file of [...IMAGE_DIRS.flatMap(listDir), ...extra]) {
    try {
      const size = imageSize(readFileSync(file));
      if (size) out[file] = size;
    } catch {
      // A missing image is reported where it is used, not here.
    }
  }
  return out;
}

function readJson(dir, name) {
  const path = join(dir, name);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`${name}: could not read or parse — ${err.message}`);
  }
}

/**
 * Whether a string is a day that exists, written as YYYY-MM-DD.
 *
 * Parsing alone is not enough: an impossible day such as 2026-02-30 is
 * rolled forward into March instead of being refused. So the day is parsed
 * and written back, and it must come out as it went in.
 */
export function isCalendarDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

/** File names the host treats specially, so no page of an entry may take them. */
export const RESERVED_IDS = ['index', '404'];

/**
 * What the `status` of a workflow may claim, from the most proven to the
 * least: running for a real client, live for anyone, running in a private
 * beta for the people let in only, and built and tested. The automation
 * page lists them in this order.
 */
export const STATUSES = ['client', 'live', 'beta', 'built'];

/**
 * What the `status` of a project may claim. One with an engine stands where
 * the engine stands and says nothing itself; the others may also be a proof
 * of concept, which no system on the automation page is.
 */
export const PROJECT_STATUSES = [...STATUSES, 'concept'];

/* A sentence of copy: a string with something in it. */
const sentence = (x) => typeof x === 'string' && x.trim().length > 0;
/* A list of copy: sentences, at least one. */
const sentences = (x) => Array.isArray(x) && x.length > 0 && x.every(sentence);

/**
 * What is wrong with data/services.json and the words of its pages, as a
 * list; empty when every service page can be written whole.
 *
 * An entry names its page (`id`, an address and a file name), the page it
 * belongs to (`parent`), the work on this site that backs it (`proofs`, each
 * a kind of detail page and an id) and how it is priced (`pricing`). One that
 * sells a kind of client site names it as `segment`, a segment of the
 * websites page, and the page of every such site leads to it. Its
 * words are copy, `services.pages.<id>`, in both languages, list for list:
 * a name, a lead, what a client gets, the steps, the line over the work, the
 * questions with their answers and the first line of the WhatsApp message a
 * reader of the page sends. A page priced by its own sentences (`link`,
 * `words`) carries them. Three things are its own only when it needs them,
 * in both languages or in neither: a `title`, when its heading is not the
 * title it is searched by (`serviceTitle` in details.mjs), and the `ctaTitle`
 * and `ctaBody` it closes with, in place of its parent page's. Copy for a
 * service the data does not hold is a leftover.
 */
export function servicesProblems(services, copy) {
  if (!Array.isArray(services)) return ['services.json: expected an array'];
  const segments = Object.keys(copy.en.showcase?.segments ?? {});
  const problems = [];
  const seen = new Set();
  for (const s of services) {
    const at = `services.json (${s?.id ?? 'no id'})`;
    if (typeof s?.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) {
      problems.push(`${at}: an id is lowercase letters, digits and hyphens`);
      continue;
    }
    if (RESERVED_IDS.includes(s.id)) problems.push(`${at}: "${s.id}" is reserved by the host and cannot be an id`);
    if (seen.has(s.id)) problems.push(`services.json: the id "${s.id}" is used twice`);
    seen.add(s.id);
    if (!SERVICE_PARENTS.includes(s.parent)) problems.push(`${at}: "parent" must be one of ${SERVICE_PARENTS.join(', ')}, the page that sells this kind of work`);
    if (!SERVICE_PRICING.includes(s.pricing)) problems.push(`${at}: "pricing" must be one of ${SERVICE_PRICING.join(', ')}`);
    if (s.segment !== undefined && !segments.includes(s.segment)) problems.push(`${at}: "segment" must be one of ${segments.join(', ')}, the kind of client site the service sells`);
    if (!Array.isArray(s.proofs) || s.proofs.length === 0) problems.push(`${at}: "proofs" must name the work on this site that backs it`);
    for (const p of Array.isArray(s.proofs) ? s.proofs : []) {
      if (!PROOF_KINDS.includes(p?.kind) || !sentence(p?.id)) problems.push(`${at}: a proof is { "kind": ${PROOF_KINDS.map((k) => `"${k}"`).join(' | ')}, "id": "<id>" }`);
    }

    const text = { en: copy.en.services?.pages?.[s.id], ar: copy.ar.services?.pages?.[s.id] };
    for (const [lang, t] of Object.entries(text)) {
      const where = `copy/${lang}.json services.pages.${s.id}`;
      if (!t) {
        problems.push(`${where}: missing, so the page has no words`);
        continue;
      }
      for (const key of ['name', 'lead', 'workLead', 'whatsappText']) if (!sentence(t[key])) problems.push(`${where}: "${key}" is missing or empty`);
      for (const key of ['gets', 'steps']) if (!sentences(t[key])) problems.push(`${where}: "${key}" must list at least one line`);
      if (!Array.isArray(t.faq) || t.faq.length === 0 || !t.faq.every((f) => sentence(f?.q) && sentence(f?.a))) problems.push(`${where}: "faq" must list questions, each with "q" and "a"`);
      for (const f of Array.isArray(t.faq) ? t.faq : []) if (f?.to !== undefined && !sentence(copy[lang].services[`${f.to}Title`])) problems.push(`${where}: "to" must name a part of the page, where the answer leads ("${f.to}" is none)`);
      if (['link', 'words'].includes(s.pricing) && !sentences(t.pricing)) problems.push(`${where}: a service priced by its own words carries them in "pricing"`);
      if (t.title !== undefined && !sentence(t.title)) problems.push(`${where}: "title" is empty: leave it out to title the page by its heading`);
      for (const key of ['ctaTitle', 'ctaBody']) if (t[key] !== undefined && !sentence(t[key])) problems.push(`${where}: "${key}" is empty: leave it out to close the page as its parent page does`);
      // The reader goes on typing where the first line stops.
      if (sentence(t.whatsappText) && !/\S $/.test(t.whatsappText)) problems.push(`${where}: "whatsappText" must end with one space, where the reader goes on typing`);
      if (t.getsNote !== undefined && !sentence(t.getsNote)) problems.push(`${where}: "getsNote" is empty`);
      if (t.example !== undefined && !(sentence(t.example?.title) && sentence(t.example?.body))) problems.push(`${where}: "example" needs a "title" and a "body"`);
    }
    if (text.en && text.ar) {
      for (const key of ['gets', 'steps', 'faq', 'pricing']) {
        if ((text.en[key]?.length ?? 0) !== (text.ar[key]?.length ?? 0)) problems.push(`copy: services.pages.${s.id}.${key} has ${text.en[key]?.length ?? 0} lines in English and ${text.ar[key]?.length ?? 0} in Arabic`);
      }
      // What is its own is given in both languages or in neither.
      for (const key of ['title', 'ctaTitle', 'ctaBody']) {
        if ((key in text.en) !== (key in text.ar)) problems.push(`copy: services.pages.${s.id} has a "${key}" in one language only`);
      }
    }
  }
  for (const lang of ['en', 'ar']) {
    for (const id of Object.keys(copy[lang].services?.pages ?? {})) {
      if (!seen.has(id)) problems.push(`copy/${lang}.json: services.pages has "${id}", which is not in services.json`);
    }
  }
  return problems;
}

/**
 * What is wrong with data/worked-with.json, as a list; empty when every logo
 * on the home page can be printed.
 *
 * An entry is a company or a client he has worked with: its name, one string
 * or a pair, and its logo, `images.light`, with `images.dark` beside it when
 * the logo needs another drawing on the dark theme. `proof` names what the
 * logo leads to (`logoHref` in details.mjs): a project, a client site or a
 * role in data/experience.json. An entry without one leads nowhere.
 */
export function workedWithProblems(rows, { projects, showcase, experience }) {
  if (!Array.isArray(rows)) return ['worked-with.json: expected an array'];
  const known = { project: projects, site: showcase.sites, job: experience };
  const problems = [];
  const seen = new Set();
  for (const w of rows) {
    const at = `worked-with.json (${w?.id ?? 'no id'})`;
    if (typeof w?.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(w.id)) {
      problems.push(`${at}: an id is lowercase letters, digits and hyphens`);
      continue;
    }
    if (seen.has(w.id)) problems.push(`worked-with.json: the id "${w.id}" is used twice`);
    seen.add(w.id);
    if (!sentence(w.name) && !(sentence(w.name?.en) && sentence(w.name?.ar))) problems.push(`${at}: "name" is one string for both languages, or needs both "en" and "ar"`);
    for (const theme of ['light', 'dark']) {
      const file = w.images?.[theme];
      if (theme === 'dark' && file === undefined) continue;
      if (!/^assets\/img\/logos\/[a-z0-9-]+\.webp$/.test(file ?? '')) problems.push(`${at}: "images.${theme}" must name a WebP file in assets/img/logos`);
    }
    if (w.proof !== undefined && !(LOGO_PROOFS.includes(w.proof?.kind) && known[w.proof.kind].some((x) => x.id === w.proof.id))) {
      problems.push(`${at}: the proof ${w.proof?.kind} "${w.proof?.id}" is not a ${LOGO_PROOFS.join(', a ')} in the data`);
    }
  }
  return problems;
}

function requireKeys(obj, keys, file) {
  for (const key of keys) {
    const value = key.split('.').reduce((acc, part) => acc?.[part], obj);
    if (value === undefined) throw new Error(`${file}: missing required key "${key}"`);
  }
}

export function loadDb(dir = 'data') {
  const profile = readJson(dir, 'profile.json');
  requireKeys(
    profile,
    ['name.en', 'headline.en', 'email', 'phone', 'site', 'location.countryCode', 'location.city.en', 'sameAs'],
    'profile.json',
  );

  // The day his identity facts last changed, set by hand. It becomes the
  // ProfilePage's dateModified, which has to be a real calendar day.
  if (!isCalendarDay(profile.updated)) {
    throw new Error('profile.json: "updated" must be a real day written as YYYY-MM-DD');
  }
  // The day the privacy page last changed what it says, set by hand. The
  // page prints it under its heading.
  if (!isCalendarDay(profile.privacyUpdated)) {
    throw new Error('profile.json: "privacyUpdated" must be a real day written as YYYY-MM-DD');
  }

  // The Google tag ID travels on the cookie bar of every page, and the
  // browser builds the address of a Google script from it once the visitor
  // accepts (assets/js/consent.js), so it has to be exactly an ID.
  const tag = profile.analytics?.tag;
  if (tag != null && !/^(G|GTM)-[A-Z0-9]{4,}$/.test(tag)) {
    throw new Error(`profile.json: analytics.tag "${tag}" is not a Google tag ID (GTM-XXXXXXX or G-XXXXXXXXXX)`);
  }

  // The IndexNow key becomes a file name at the site root.
  const indexNowKey = profile.indexNow?.key;
  if (indexNowKey != null && !/^[a-f0-9]{8,128}$/.test(indexNowKey)) {
    throw new Error('profile.json: indexNow.key must be 8 to 128 lowercase hex characters');
  }

  const experience = readJson(dir, 'experience.json');
  const projects = readJson(dir, 'projects.json');
  const workflows = readJson(dir, 'workflows.json');

  for (const [file, rows, keys] of [
    ['experience.json', experience, ['id', 'role.en', 'role.ar', 'company', 'start', 'bullets.en', 'bullets.ar']],
    ['projects.json', projects, ['id', 'name', 'tagline.en', 'tagline.ar', 'stack']],
    ['workflows.json', workflows, ['id', 'name.en', 'name.ar', 'summary.en', 'summary.ar', 'services', 'tier', 'status', 'audience', 'flow']],
  ]) {
    if (!Array.isArray(rows)) throw new Error(`${file}: expected an array`);
    rows.forEach((row, i) => requireKeys(row, keys, `${file}[${i}] (${row.id ?? 'no id'})`));
  }

  // An id is an address (/projects/<id>) and a file name, in both languages.
  for (const [file, rows] of [['projects.json', projects], ['workflows.json', workflows]]) {
    for (const row of rows) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.id)) throw new Error(`${file} (${row.id}): an id is lowercase letters, digits and hyphens`);
      // The host gives these two file names a meaning of their own: a
      // `404.html` in a folder answers every missing address under it, and
      // an `index.html` is served at the folder's address, a second one
      // beside the list page.
      if (RESERVED_IDS.includes(row.id)) throw new Error(`${file} (${row.id}): "${row.id}" is reserved by the host and cannot be an id`);
    }
    const ids = rows.map((r) => r.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice) throw new Error(`${file}: the id "${twice}" is used twice`);
  }

  // A project's group is a filter on the projects page, so it must be one the
  // bar has a label for.
  for (const p of projects) {
    if (!['ai', 'tools', 'apps'].includes(p.group)) throw new Error(`projects.json (${p.id}): unknown group "${p.group}"`);
  }

  // A search headline is optional, but half of one would print "undefined"
  // under a heading in the other language.
  for (const [file, rows] of [['projects.json', projects], ['workflows.json', workflows]]) {
    for (const row of rows) {
      if (row.headline !== undefined && (typeof row.headline?.en !== 'string' || typeof row.headline?.ar !== 'string')) {
        throw new Error(`${file} (${row.id}): headline needs both "en" and "ar"`);
      }
    }
  }

  // A project may name the workflow that is its engine. That workflow is then
  // shown on the project's page and gets none of its own, so the name has to
  // be a real one, and one workflow cannot be the engine of two products.
  const engines = new Map();
  for (const p of projects) {
    if (p.workflow === undefined) continue;
    if (!workflows.some((w) => w.id === p.workflow)) throw new Error(`projects.json (${p.id}): workflow "${p.workflow}" is not in workflows.json`);
    if (engines.has(p.workflow)) throw new Error(`projects.json (${p.id}): workflow "${p.workflow}" already belongs to ${engines.get(p.workflow)}`);
    engines.set(p.workflow, p.id);
  }

  // Where a project stands: said by its engine, or by its own entry.
  for (const p of projects) {
    if (p.status === undefined) continue;
    if (!PROJECT_STATUSES.includes(p.status)) throw new Error(`projects.json (${p.id}): unknown status "${p.status}"`);
    if (p.workflow) throw new Error(`projects.json (${p.id}): its status is the one of its workflow "${p.workflow}", so it carries none`);
  }

  // A status is a claim about a real system. Only the ones the page can
  // explain are allowed, and a flow, when present, must be drawable.
  for (const w of workflows) {
    if (!STATUSES.includes(w.status)) throw new Error(`workflows.json (${w.id}): unknown status "${w.status}"`);
    if (!['system', 'build'].includes(w.tier)) throw new Error(`workflows.json (${w.id}): unknown tier "${w.tier}"`);
    if (w.flow !== null && (!Array.isArray(w.flow.nodes) || !Array.isArray(w.flow.edges))) {
      throw new Error(`workflows.json (${w.id}): flow must be null or {nodes, edges}`);
    }
  }

  const credentials = readJson(dir, 'credentials.json');
  const testimonials = readJson(dir, 'testimonials.json');
  const skills = readJson(dir, 'skills.json');

  for (const [file, rows, keys] of [
    ['credentials.json', credentials, ['id', 'kind', 'name.en', 'name.ar', 'issuer', 'issued']],
    ['testimonials.json', testimonials, ['id', 'author', 'title.en', 'title.ar', 'quote.en', 'quote.ar']],
    ['skills.json', skills, ['id', 'category.en', 'category.ar', 'items']],
  ]) {
    if (!Array.isArray(rows)) throw new Error(`${file}: expected an array`);
    rows.forEach((row, i) => requireKeys(row, keys, `${file}[${i}] (${row.id ?? 'no id'})`));
  }

  const showcase = readJson(dir, 'showcase.json');
  if (!Array.isArray(showcase.sites)) throw new Error('showcase.json: expected "sites" to be an array');
  showcase.sites.forEach((row, i) => {
    const at = `showcase.json sites[${i}] (${row.id ?? 'no id'})`;
    requireKeys(row, ['id', 'name.en', 'name.ar', 'segment', 'role.en', 'role.ar', 'concept.en', 'concept.ar', 'highlights.en', 'highlights.ar', 'images.desktop', 'images.phone'], at);
    if (row.url === null && typeof row.todo !== 'string') throw new Error(`${at}: a null url needs a todo`);
    // A site has a page of its own, /showcase/<id>, so its id is an address
    // and a file name as a project's is, and a title headline, when it has
    // one, is written in both languages.
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.id)) throw new Error(`${at}: an id is lowercase letters, digits and hyphens`);
    if (RESERVED_IDS.includes(row.id)) throw new Error(`${at}: "${row.id}" is reserved by the host and cannot be an id`);
    if (row.headline !== undefined && (typeof row.headline?.en !== 'string' || typeof row.headline?.ar !== 'string')) {
      throw new Error(`${at}: headline needs both "en" and "ar"`);
    }
  });
  const siteIds = showcase.sites.map((s) => s.id);
  const siteTwice = siteIds.find((id, i) => siteIds.indexOf(id) !== i);
  if (siteTwice) throw new Error(`showcase.json: the id "${siteTwice}" is used twice`);
  requireKeys(showcase.lab ?? {}, ['id', 'name.en', 'name.ar', 'count', 'tagline.en', 'tagline.ar', 'url', 'images.desktop'], 'showcase.json lab');

  // A price printed online binds the seller, so each one is printed exactly
  // as the data has it: a kind of site in both languages and a whole amount
  // in one currency. Half of one would print "undefined" beside a price.
  requireKeys(showcase.prices ?? {}, ['currency.en', 'currency.ar', 'items'], 'showcase.json prices');
  if (!Array.isArray(showcase.prices.items) || showcase.prices.items.length === 0) throw new Error('showcase.json prices: expected "items" to be a list of prices');
  showcase.prices.items.forEach((row, i) => {
    const at = `showcase.json prices.items[${i}] (${row.id ?? 'no id'})`;
    requireKeys(row, ['id', 'label.en', 'label.ar', 'amount'], at);
    if (!Number.isInteger(row.amount) || row.amount <= 0) throw new Error(`${at}: an amount is a whole number above zero`);
    // What a price buys is printed beside it, and binds him as the amount
    // does: a list in each language, line for line, with no empty line.
    const lines = (lang) => row.includes?.[lang];
    for (const lang of ['en', 'ar']) {
      if (!Array.isArray(lines(lang)) || lines(lang).length === 0) throw new Error(`${at}: "includes.${lang}" must list what the price buys`);
      if (lines(lang).some((line) => typeof line !== 'string' || !line.trim())) throw new Error(`${at}: "includes.${lang}" holds an empty line`);
    }
    if (lines('en').length !== lines('ar').length) throw new Error(`${at}: "includes" lists ${lines('en').length} lines in English and ${lines('ar').length} in Arabic`);
  });

  // A tag is the name of a technology, one string for both languages, or a
  // plain-language label written in each. Half a pair would print
  // "undefined" on a badge in the other language.
  for (const row of [...showcase.sites, showcase.lab]) {
    for (const tag of row.tags ?? []) {
      const pair = tag && typeof tag === 'object' && typeof tag.en === 'string' && typeof tag.ar === 'string';
      if (typeof tag !== 'string' && !pair) throw new Error(`showcase.json (${row.id}): a tag is a string or needs both "en" and "ar"`);
    }
  }

  // The logos on the home page. Each names what it leads to, so this is read
  // once the projects, the sites and the roles are known.
  const workedWith = readJson(dir, 'worked-with.json');
  const [unprintable] = workedWithProblems(workedWith, { projects, showcase, experience });
  if (unprintable) throw new Error(unprintable);

  const caseStudy = readJson(dir, 'case-study.json');
  requireKeys(caseStudy, ['figures', 'flow.trigger', 'flow.decision', 'flow.branches', 'scale'], 'case-study.json');

  const links = readJson(dir, 'links.json');
  for (const group of ['people', 'organizations']) {
    if (!links[group]) throw new Error(`links.json: missing "${group}"`);
    for (const [name, entry] of Object.entries(links[group])) {
      if (entry.url === null && typeof entry.todo !== 'string') {
        throw new Error(`links.json: ${group}."${name}" has a null url and no todo`);
      }
    }
  }

  // Every copy of another site on the domain says whether search engines
  // may list it. There is no default: an entry without a decision stops the
  // build, the tests and the sync alike, and so does one whose path is not
  // a folder of its own, which the sync would replace all the same.
  const hosting = readJson(dir, 'hosting.json');
  const [unsound] = hostingProblems(hosting);
  if (unsound) throw new Error(unsound);

  // A client site on its owner's domain that is itself kept out of search
  // says so in its own entry, and its page here waits for it. A site that has
  // a copy here has its decision in hosting.json already, and one is enough.
  for (const s of showcase.sites) {
    if (s.index === undefined) continue;
    if (s.index !== false) throw new Error(`showcase.json (${s.id}): "index" is false or left out`);
    if (copyOfSite({ hosting }, s)) throw new Error(`showcase.json (${s.id}): its copy in hosting.json decides whether it is indexed, not "index" here`);
  }

  const copy = {
    en: readJson(join(dir, 'copy'), 'en.json'),
    ar: readJson(join(dir, 'copy'), 'ar.json'),
  };

  // A site is filed under a segment of the websites page, and a project may
  // be placed on that page too (`showcase` on the project), first in its
  // segment. Either one names a segment the filter bar has a label for, and
  // a project placed there brings the screenshots its card shows.
  const segments = Object.keys(copy.en.showcase?.segments ?? {});
  for (const s of showcase.sites) {
    if (!segments.includes(s.segment)) throw new Error(`showcase.json (${s.id}): unknown segment "${s.segment}"`);
  }
  for (const p of projects) {
    if (p.showcase === undefined) continue;
    if (!segments.includes(p.showcase)) throw new Error(`projects.json (${p.id}): showcase names an unknown segment "${p.showcase}"`);
    if (!p.images?.desktop) throw new Error(`projects.json (${p.id}): a project on the websites page needs images.desktop for its card`);
  }

  // A service has a page of its own, written from its entry and its words in
  // the copy: one that cannot be written whole stops the build.
  const services = readJson(dir, 'services.json');
  const [unwritable] = servicesProblems(services, copy);
  if (unwritable) throw new Error(unwritable);

  // Every status is printed by its label, so each one has a label in both
  // languages, and a label for a status the data cannot carry is a leftover.
  for (const lang of ['en', 'ar']) {
    const labels = Object.keys(copy[lang].ui?.status ?? {});
    if (labels.join() !== PROJECT_STATUSES.join()) {
      throw new Error(`copy/${lang}.json: ui.status must label ${PROJECT_STATUSES.join(', ')} in that order, not ${labels.join(', ')}`);
    }
  }

  return {
    profile,
    experience,
    projects,
    workflows,
    credentials,
    testimonials,
    skills,
    showcase,
    workedWith,
    caseStudy,
    links,
    hosting,
    services,
    copy,
    assetVersions: fingerprintAssets(),
    imageSizes: measureImages([profile.ogImage].filter(Boolean)),
  };
}
