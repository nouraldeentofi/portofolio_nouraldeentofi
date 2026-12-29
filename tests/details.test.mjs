/**
 * A page of its own for every project, every automation system and every
 * client website.
 *
 * The list pages describe many things at once, so none of them can answer a
 * search for one of them. These tests hold the detail pages to what makes
 * them worth an address: the right set of entries, one clean address each in
 * both languages, a title and a description no other page shares, a head
 * that agrees with the sitemap, and a body that says everything the data
 * holds and nothing it does not.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, cpSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { loadDb } from '../scripts/lib/load.mjs';
import { PAGES, FOOTER_PAGES, LANGS, pagePath, X_DEFAULT } from '../scripts/lib/sitemap.mjs';
import { buildSite, sitePages, listedPages, pageFile } from '../scripts/lib/site.mjs';
import {
  DETAIL_FOLDERS,
  GENERATED_FOLDERS,
  ENGINE_ANCHOR,
  TITLE_ROOM,
  TITLE_LIMIT,
  DESCRIPTION_ROOM,
  detailPages,
  detailName,
  detailHeadline,
  detailTitle,
  detailDescription,
  detailSummary,
  detailImage,
  detailIndexable,
  copyOfSite,
  isShareable,
  clip,
  engineOf,
  canvasOwner,
  productOf,
  productStatus,
  hasOwnPage,
  projectHref,
  systemHref,
  siteHref,
  showcaseItems,
  tagsOf,
  relatedProjects,
  relatedSystems,
  relatedSites,
  engineNeighbours,
  staleDetailFiles,
  servicePages,
  serviceProofs,
} from '../scripts/lib/details.mjs';
import { imageSize } from '../scripts/lib/image-size.mjs';
import { TEMPLATES } from '../scripts/lib/pages.mjs';
import { hostedEntries } from '../scripts/lib/hosting.mjs';
import { flowOrder } from '../scripts/lib/diagram.mjs';
import { alessaProblems, checkRedirects } from '../scripts/lib/gates.mjs';
import { buildLlmsTxt, buildLlmsFullTxt } from '../scripts/lib/llms.mjs';
import { buildApiProjects } from '../scripts/lib/api.mjs';
import { whatsappUrl } from '../scripts/lib/contact.mjs';
import { yearOf, liveLabel, homeProofFigures, ROBOTS_INDEXABLE, ROBOTS_NOINDEX } from '../scripts/lib/blocks.mjs';
import { STATUSES } from '../scripts/lib/load.mjs';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-11-15T00:00:00+03:00' } };
const site = db.profile.site;

/** Every file the build writes, by its path from the site root. */
const files = buildSite(db);
const details = detailPages(db);
/** The page of each service, which every count of the pages includes. */
const services = servicePages(db);
const html =(page, lang) => files.get(pageFile(page, lang));

/** Every page that has an address, as `{ lang, page, address, html }`. */
const everyPage = LANGS.flatMap((lang) =>
  sitePages(db).map((page) => ({ lang, page, address: `${site}${pagePath(page, lang)}`, html: html(page, lang) })),
);

/** The pages that carry noindex: a site whose copy is kept out of search. */
const unlisted = new Set(details.filter((d) => !detailIndexable(db, d)).map((d) => d.page));

/** Every JSON-LD node on a page, flattened out of its @graph. */
function ldNodes(doc) {
  return [...doc.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, json]) => {
    const parsed = JSON.parse(json.replaceAll('<\\/', '</'));
    return parsed['@graph'] ?? [parsed];
  });
}

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/**
 * What a visitor can read: the body, without scripts, tags or attributes,
 * and without the notes that are there for a screen reader only.
 */
function visibleText(doc) {
  return unescape(
    doc
      .slice(doc.indexOf('<body'))
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')
      // A link inside a sentence adds no space around the name it wraps.
      .replace(/<\/?(?:a|em|b|strong)\b[^>]*>/g, '')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ');
}

const squash = (s) => s.replace(/\s+/g, ' ').trim();
const titleOf = (doc) => unescape(doc.match(/<title>([^<]*)<\/title>/)[1]);
const descriptionOf = (doc) => unescape(doc.match(/<meta name="description" content="([^"]*)"/)[1]);
const metaOf = (doc, property) => doc.match(new RegExp(`<meta property="${property}" content="([^"]*)">`))?.[1];
const mainOf = (doc) => doc.slice(doc.indexOf('<main'), doc.indexOf('</main>'));

/** The hreflang set of a page's head, as `{ ar, en, 'x-default' }`. */
const alternatesOf = (doc) =>
  Object.fromEntries([...doc.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));

const SYSTEM_PAGES = [
  'teacher-assistant-bot',
  'telegram-publisher',
  'unified-inbox',
  'google-review-reply',
  'ai-job-match',
  'receipt-verify',
  'whatsapp-booking',
  'whatsapp-group',
  'social-auto-publisher',
  'smart-lead-finder',
  'lesson-quality-evaluator',
  'ai-email-campaign',
];

/* ------------------------------------------------------ which entries */

/* Every project has a page. A workflow has one when it has both a curated
   flow and a canvas, unless it is the engine of a product: then it is shown
   on that product's page, so one thing is not described at two addresses. */
test('the detail pages are every project, and every system with a flow and a canvas that is not a product engine', () => {
  assert.deepEqual(details.filter((d) => d.kind === 'project').map((d) => d.id), db.projects.map((p) => p.id));
  assert.deepEqual(details.filter((d) => d.kind === 'system').map((d) => d.id), SYSTEM_PAGES);

  const engines = Object.fromEntries(db.projects.filter((p) => p.workflow).map((p) => [p.id, p.workflow]));
  assert.deepEqual(engines, {
    'smart-scanner': 'smart-scanner-pipeline',
    'cv-screener': 'cv-screener',
    'universal-web-scraper': 'universal-web-scraper',
  });

  for (const w of db.workflows) {
    const product = productOf(db, w);
    assert.equal(hasOwnPage(db, w), Boolean(w.flow && w.canvas && !product), w.id);
    if (product) assert.equal(engineOf(db, product), w, `${w.id}: the pairing does not read back`);
  }
  // No flow and no canvas: nothing to show that its card does not show.
  const cleaner = db.workflows.find((w) => w.id === 'crm-lead-cleaner');
  assert.ok(!cleaner.flow && !cleaner.canvas && !hasOwnPage(db, cleaner));

  for (const d of details) {
    assert.equal(d.page, `${d.parent}/${d.id}`);
    assert.ok(DETAIL_FOLDERS.includes(d.parent));
    assert.match(d.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${d.id}: an id is an address`);
  }
  assert.equal(new Set(details.map((d) => d.page)).size, details.length);
});

/* The pairing and the headline are typed by hand in data/. A wrong one must
   stop the build, not print "undefined" or write two pages to one address. */
test('the loader refuses a pairing or a headline it cannot use', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portfolio-data-'));
  try {
    const load = (change) => {
      cpSync('data', dir, { recursive: true });
      const projects = JSON.parse(readFileSync('data/projects.json', 'utf8'));
      const workflows = JSON.parse(readFileSync('data/workflows.json', 'utf8'));
      change(projects, workflows);
      writeFileSync(join(dir, 'projects.json'), JSON.stringify(projects));
      writeFileSync(join(dir, 'workflows.json'), JSON.stringify(workflows));
      return loadDb(dir);
    };

    // By name, not by position: a new entry is added at the top of the list.
    const at = (p, id) => p.find((x) => x.id === id);
    const scanner = (p) => at(p, 'smart-scanner');
    assert.doesNotThrow(() => load(() => {}));
    assert.throws(() => load((p) => { scanner(p).workflow = 'no-such-workflow'; }), /workflow "no-such-workflow" is not in workflows\.json/);
    assert.throws(() => load((p) => { at(p, 'motion-studio').workflow = scanner(p).workflow; }), /already belongs to smart-scanner/);
    assert.throws(() => load((p) => { delete scanner(p).headline.ar; }), /headline needs both "en" and "ar"/);
    assert.throws(() => load((p, w) => { delete w[2].headline.en; }), /headline needs both "en" and "ar"/);
    assert.throws(() => load((p) => { scanner(p).id = 'Smart Scanner'; }), /an id is lowercase letters, digits and hyphens/);
    assert.throws(() => load((p, w) => { w[1].id = w[0].id; }), /is used twice/);
    // The host gives these two file names a meaning of their own: projects/404.html
    // would answer every missing address under /projects/, and projects/index.html
    // would be a second address for the list page.
    assert.throws(() => load((p) => { scanner(p).id = 'index'; }), /"index" is reserved by the host/);
    assert.throws(() => load((p, w) => { w[2].id = '404'; }), /"404" is reserved by the host/);
    assert.doesNotThrow(() => load((p) => { scanner(p).id = 'index-page'; }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* Every client site has a page of its own, and the websites page shows a
   summary of it. A project placed on that page (Circle) is work on a client's
   website he did not build: it has its card there and its project page, and
   no second page under /showcase/. */
test('every client site has a page, and a project placed on the websites page keeps its one page', () => {
  assert.deepEqual(details.filter((d) => d.kind === 'site').map((d) => d.id), db.showcase.sites.map((s) => s.id));
  for (const d of details.filter((x) => x.kind === 'site')) {
    assert.equal(d.parent, 'showcase');
    assert.equal(d.page, `showcase/${d.id}`);
    for (const lang of LANGS) assert.equal(pagePath(d.page, lang), siteHref(d.entry, lang));
  }

  const placed = db.projects.filter((p) => p.showcase);
  assert.deepEqual(placed.map((p) => [p.id, p.showcase]), [['circle', 'companies']]);
  for (const p of placed) {
    assert.ok(!db.showcase.sites.some((s) => s.id === p.id), `${p.id} is one of the sites as well`);
    assert.ok(!details.some((d) => d.page === `showcase/${p.id}`), `${p.id}: a second page under /showcase/`);
    for (const lang of LANGS) assert.ok(!files.has(pageFile(`showcase/${p.id}`, lang)), `${lang}: showcase/${p.id} was written`);
    assert.ok(details.some((d) => d.page === `projects/${p.id}`), `${p.id}: no project page to lead to`);
  }
  // He built nineteen websites, and placing a project on the page adds none.
  assert.equal(db.showcase.sites.length, 19);
  // The experience page says that number in words: a site added to the list is added there too.
  const { bullets } = db.experience.find((r) => r.id === 'freelance-ai');
  assert.match(bullets.en.join(' '), /built nineteen websites/);
  assert.match(bullets.ar.join(' '), /وبنيت تسعة عشر موقعاً/);
});

/* The site entries and the field that places a project on the websites page
   are typed by hand. A wrong one stops the build, the way a wrong project does. */
test('the loader refuses a site or a placement it cannot use', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portfolio-data-'));
  try {
    const load = (change) => {
      cpSync('data', dir, { recursive: true });
      const showcase = JSON.parse(readFileSync('data/showcase.json', 'utf8'));
      const projects = JSON.parse(readFileSync('data/projects.json', 'utf8'));
      change(showcase.sites, projects);
      writeFileSync(join(dir, 'showcase.json'), JSON.stringify(showcase));
      writeFileSync(join(dir, 'projects.json'), JSON.stringify(projects));
      return loadDb(dir);
    };
    const at = (rows, id) => rows.find((x) => x.id === id);
    assert.doesNotThrow(() => load(() => {}));
    assert.throws(() => load((s) => { at(s, 'aya-rady').id = 'Aya Rady'; }), /an id is lowercase letters, digits and hyphens/);
    assert.throws(() => load((s) => { at(s, 'aya-rady').id = 'index'; }), /"index" is reserved by the host/);
    assert.throws(() => load((s) => { at(s, 'karam').id = 'aya-rady'; }), /showcase\.json: the id "aya-rady" is used twice/);
    // A site on its owner's domain may say it is kept out of search, and nothing else; the copy decides for a site that has one here.
    assert.throws(() => load((s) => { at(s, 'gambit-tournaments').index = true; }), /\(gambit-tournaments\): "index" is false or left out/);
    assert.throws(() => load((s) => { at(s, 'aya-rady').index = false; }), /\(aya-rady\): its copy in hosting\.json decides/);
    assert.equal(at(load((s) => { at(s, 'gambit-tournaments').index = false; }).showcase.sites, 'gambit-tournaments').index, false);
    assert.throws(() => load((s) => { delete at(s, 'karam').headline.ar; }), /headline needs both "en" and "ar"/);
    assert.throws(() => load((s) => { at(s, 'karam').segment = 'friends'; }), /unknown segment "friends"/);
    assert.throws(() => load((s, p) => { at(p, 'circle').showcase = 'clubs'; }), /showcase names an unknown segment "clubs"/);
    assert.throws(() => load((s, p) => { at(p, 'khatm').showcase = 'companies'; delete at(p, 'khatm').images; }), /needs images\.desktop/);
    assert.doesNotThrow(() => load((s, p) => { delete at(p, 'circle').showcase; }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------------------------------------------------------- the files */

/* `projects/<id>.html` is served at /projects/<id>. `projects/<id>/index.html`
   would be served at an address ending in a slash, a second address for one
   page, and every link on the site names the first. */
test('every detail page is written once per language, as <id>.html and never <id>/index.html', () => {
  for (const d of details) {
    assert.equal(pageFile(d.page, 'ar'), `${d.parent}/${d.id}.html`);
    assert.equal(pageFile(d.page, 'en'), `en/${d.parent}/${d.id}.html`);
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      assert.ok(doc, `${lang}/${d.page}: not written`);
      assert.ok(doc.includes(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`), `${lang}/${d.page}: wrong language`);
    }
  }

  const generated = [...files.keys()].filter((f) => new RegExp(`^(en/)?(${DETAIL_FOLDERS.join('|')})/`).test(f));
  assert.equal(generated.length, details.length * LANGS.length);
  for (const f of generated) assert.match(f, /^(en\/)?(projects|automation|showcase)\/[a-z0-9-]+\.html$/, `${f}: not <id>.html`);
  assert.deepEqual(DETAIL_FOLDERS, ['projects', 'automation', 'showcase']);
  // The service pages are generated beside them, in a folder that has no list page of its own.
  assert.deepEqual(GENERATED_FOLDERS, [...DETAIL_FOLDERS, 'services']);
  assert.ok(!files.has(pageFile('services', 'en')) && !files.has(pageFile('services', 'ar')));

  // The list pages still sit beside the folders that share their name.
  for (const parent of DETAIL_FOLDERS) for (const lang of LANGS) assert.ok(files.has(pageFile(parent, lang)));
});

/* An entry that leaves the data leaves a page behind, still served and still
   in the index. The build removes it, and must never remove anything else. */
test('a stale detail or service page is removed, and only inside the eight generated folders', () => {
  const staged = ['projects/khatm.html', 'en/projects/khatm.html', 'automation/unified-inbox.html', 'showcase/aya-rady.html', 'services/restaurant-website.html', 'index.html', 'showcase.html'];
  const onDisk = [
    ...staged,
    'projects/gone.html',
    'en/projects/gone.html',
    'automation/gone.html',
    'en/automation/gone.html',
    'showcase/gone.html',
    'en/showcase/gone.html',
    'services/gone.html',
    'en/services/gone.html',
    // Not pages of ours to delete, wherever they are.
    'services/gone/index.html',
    'sites/services/gone.html',
    'projects/notes.txt',
    'projects/gone/index.html',
    'en/gone.html',
    'about.html',
    'sites/projects/gone.html',
    'sites/showcase/gone.html',
    'motion-studio/projects/gone.html',
    'assets/projects/gone.html',
    'assets/img/showcase/gone.html',
  ];
  assert.deepEqual(staleDetailFiles(onDisk, staged), [
    'projects/gone.html',
    'en/projects/gone.html',
    'automation/gone.html',
    'en/automation/gone.html',
    'showcase/gone.html',
    'en/showcase/gone.html',
    'services/gone.html',
    'en/services/gone.html',
  ]);
  assert.deepEqual(staleDetailFiles(staged, staged), []);
  assert.deepEqual(staleDetailFiles([], staged), []);
});

/* An address a page names relative to itself works from / and breaks one
   level down, and on the 404 page, which is served wherever it was asked for. */
test('no generated page names an asset or a page relative to itself', () => {
  const pages = [...files].filter(([path]) => path.endsWith('.html'));
  assert.ok(pages.length > details.length * LANGS.length);
  for (const [path, doc] of pages) {
    const relative = [...doc.matchAll(/\s(href|src|srcset|poster|action)="(?!https?:|mailto:|tel:|#|data:|\/)([^"]*)"/g)].map((m) => `${m[1]}="${m[2]}"`);
    assert.deepEqual(relative, [], `${path}: relative to the page`);
    assert.ok(!/url\((?!['"]?(?:#|\/|data:|https?:))/.test(doc), `${path}: a relative url() in a style`);
  }
  // The stylesheets, the script and the icons, from the root, at every depth.
  // A stylesheet and a script carry a fingerprint; a picture has one address.
  for (const lang of LANGS) {
    for (const page of ['', 'projects', 'projects/smart-scanner', 'automation/unified-inbox', 'showcase/aya-rady', '404']) {
      const doc = files.get(pageFile(page, lang));
      for (const asset of ['/assets/css/base.css?v=', '/assets/js/main.js?v=', '/assets/img/icon-32.png"', '/assets/img/icon-180.png"', '/assets/img/nour-96.png"']) {
        assert.ok(doc.includes(`="${asset}`), `${lang}/${page}: ${asset}`);
      }
    }
    assert.ok(files.get(pageFile('chat', lang)).includes(`src="/assets/js/chat/boot.${lang}.js?v=`), `${lang}: the chat script`);
  }
});

/* ------------------------------------------------------------ the head */

test('the title is "<name>: <headline>", signed with his name only while it all fits', () => {
  const entry = (name, headline) => ({ kind: 'project', entry: { name, headline: { en: headline, ar: headline } } });
  const sign = ` | ${db.profile.name.en}`;

  assert.equal(detailTitle(db, entry('Khatm', 'Open-source invoicing'), 'en'), `Khatm: Open-source invoicing${sign}`);
  // Exactly at the limit it still fits; one character more and the name goes.
  const fits = 'x'.repeat(TITLE_ROOM - 'Khatm: '.length - sign.length);
  assert.equal(detailTitle(db, entry('Khatm', fits), 'en').length, TITLE_ROOM);
  assert.ok(detailTitle(db, entry('Khatm', fits), 'en').endsWith(sign));
  assert.equal(detailTitle(db, entry('Khatm', `${fits}x`), 'en'), `Khatm: ${fits}x`);
  // Without a search headline the category or the kind stands in.
  assert.equal(detailHeadline({ kind: 'project', entry: { category: { en: 'AI tooling' } } }, 'en'), 'AI tooling');
  assert.equal(detailHeadline({ kind: 'system', entry: { kind: { ar: 'بوت حجز' } } }, 'ar'), 'بوت حجز');

  for (const d of details) {
    for (const lang of LANGS) {
      const title = titleOf(html(d.page, lang));
      const plain = `${detailName(d, lang)}: ${detailHeadline(d, lang)}`;
      assert.equal(title, detailTitle(db, d, lang), `${lang}/${d.page}`);
      assert.ok(title === plain || (title === `${plain} | ${db.profile.name[lang]}` && title.length <= TITLE_ROOM), `${lang}/${d.page}: ${title}`);
      assert.equal(metaOf(html(d.page, lang), 'og:title'), html(d.page, lang).match(/<title>([^<]*)<\/title>/)[1]);
    }
  }
});

/* A search result cuts the end of a long title, and the end is the headline:
   the search phrase. So no title passes the limit, and only a name that is
   long by itself may take one past seventy characters. */
test('no detail title is longer than a search result shows, and a headline does not repeat its name', () => {
  assert.equal(TITLE_LIMIT, 80);
  const long = [];
  for (const d of details) {
    for (const lang of LANGS) {
      const title = titleOf(html(d.page, lang));
      const name = detailName(d, lang);
      assert.ok(title.length <= TITLE_LIMIT, `${lang}/${d.page}: ${title.length} characters: ${title}`);
      if (title.length > 70) {
        long.push(`${lang}/${d.page}`);
        assert.ok(name.length >= 30, `${lang}/${d.page}: ${title.length} characters, and the name is not what makes it long: ${title}`);
      }
      // The headline adds to the name; it does not open by saying it again.
      assert.ok(!detailHeadline(d, lang).startsWith(name), `${lang}/${d.page}: the headline opens with the name`);
    }
  }
  assert.ok(long.length <= 4, `more titles than before run past seventy characters: ${long}`);

  // A client site is titled "<name>: <role>". Where that would run past
  // seventy characters, a headline in the data says the role in fewer words,
  // and only there: a headline that is not needed is a second wording of a
  // fact that has one already.
  for (const d of details.filter((x) => x.kind === 'site')) {
    const s = d.entry;
    const long = LANGS.some((lang) => `${s.name[lang]}: ${s.role[lang]}`.length > 70);
    assert.equal(Boolean(s.headline), long, `${d.page}: ${s.headline ? 'a headline it does not need' : 'a title past seventy characters'}`);
    if (!s.headline) continue;
    for (const lang of LANGS) {
      assert.ok(s.headline[lang].length < s.role[lang].length, `${lang}/${d.page}: the headline is not shorter than the role`);
      assert.ok(!/\d/.test(s.headline[lang]) && !s.headline[lang].includes('—'), `${lang}/${d.page}: ${s.headline[lang]}`);
    }
  }
  assert.deepEqual(
    db.showcase.sites.filter((s) => s.headline).map((s) => s.id),
    ['mohammed-alhabbarah', 'hamad-al-thiapi', 'karam', 'saudi-brothers-hajj', 'alhemaya-alkamela'],
  );
});

/* A product keeps its name in both languages: Smart Scanner is Smart Scanner
   on the Arabic page too, in the heading, the title and the markup. */
test('a product name is never translated or changed', () => {
  for (const d of details.filter((x) => x.kind === 'project')) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      assert.equal(detailName(d, lang), d.entry.name);
      assert.ok(titleOf(doc).startsWith(`${d.entry.name}: `), `${lang}/${d.page}: ${titleOf(doc)}`);
      assert.equal(unescape(doc.match(/<h1[^>]*>([^<]*)<\/h1>/)[1]), d.entry.name);
    }
  }
  assert.ok(db.projects.some((p) => p.name === 'Smart Scanner'));
});

test('a description is cut at a sentence end, or at a word with an ellipsis, and never runs over', () => {
  const a = 'One two three four five six seven eight nine ten eleven twelve thirteen.'; // 72
  const b = 'Fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one.'; // 71
  const c = 'This third sentence would take the whole text past the room there is.';

  // It all fits: nothing is cut.
  assert.equal(clip(`${a} ${b}`), `${a} ${b}`);
  // Whole sentences while they fit.
  assert.equal(clip(`${a} ${b} ${c}`), `${a} ${b}`);
  // The first sentence alone is too long: whole words, then an ellipsis.
  const long = `${'word '.repeat(40)}end.`;
  const cut = clip(long);
  assert.ok(cut.endsWith('word…') && cut.length <= DESCRIPTION_ROOM && cut.length > DESCRIPTION_ROOM - 6, cut);
  // One short opening sentence would leave most of the room empty: it goes on.
  const short = clip(`Short opener. ${long}`);
  assert.ok(short.startsWith('Short opener. word word') && short.endsWith('word…') && short.length <= DESCRIPTION_ROOM, short);
  // Half the room is enough: from there on a whole sentence is kept whole.
  assert.equal(clip(`${'x'.repeat(79)}. ${long}`), `${'x'.repeat(79)}.`);
  // A full stop inside a name is not the end of a sentence.
  assert.equal(clip('Parsed with GPT-4.1 Vision and saved. Next.', 40), 'Parsed with GPT-4.1 Vision and saved.');
  // Arabic ends a question with its own mark, and a clause with its own comma.
  assert.equal(clip('هل تعمل؟ نعم تعمل دائماً.', 12), 'هل تعمل؟');
  assert.equal(clip('كلمة أولى، كلمة ثانية وثالثة', 12), 'كلمة أولى…');
  assert.equal(clip('  spaced \n out  '), 'spaced out');
  // In the middle of a sentence the cut is made at the last clause break,
  // when there is one in the back half of the room: what is left is whole.
  assert.equal(clip('alpha beta gamma delta epsilon, zeta eta theta iota kappa lambda', 50), 'alpha beta gamma delta epsilon…');
  assert.equal(clip('alpha beta gamma delta; epsilon zeta: eta theta iota kappa lambda mu', 50), 'alpha beta gamma delta; epsilon zeta…');
  // A break only in the front half would throw most of the room away: the last word it is.
  assert.equal(clip('alpha, beta gamma delta epsilon zeta eta theta iota kappa lambda', 50), 'alpha, beta gamma delta epsilon zeta eta theta…');
  // A comma inside a number or a word is not a clause break.
  assert.equal(clip('alpha beta gamma delta epsilon 5,000 zeta eta theta iota kappa', 50), 'alpha beta gamma delta epsilon 5,000 zeta eta…');

  for (const d of details) {
    for (const lang of LANGS) {
      const source = detailSummary(d, lang);
      const description = descriptionOf(html(d.page, lang));
      assert.equal(description, detailDescription(d, lang), `${lang}/${d.page}`);
      assert.ok(description.length > 40 && description.length <= DESCRIPTION_ROOM, `${lang}/${d.page}: ${description.length}`);
      assert.ok(description.endsWith('…') ? source.startsWith(description.slice(0, -1)) : source.startsWith(description), `${lang}/${d.page}: not the entry's own words`);
      assert.equal(unescape(metaOf(html(d.page, lang), 'og:description')), description);
    }
  }
  // Two that used to stop on a word that leads nowhere ("and a file for…", "written in the…").
  assert.ok(descriptionOf(html('projects/braille-certificate', 'en')).endsWith('a blind trainee can read by touch…'));
  assert.ok(descriptionOf(html('automation/unified-inbox', 'en')).endsWith('priority and a summary…'));
});

/* Several pages under one title is the boilerplate Google warns about: it
   cannot tell them apart in a result, and neither can a reader. The 404
   pages are left out: they carry noindex and are in no result. The page of a
   site kept out of search is held to it all the same: the day its copy is
   opened, it is in a result. */
test('no two pages share a title or a description', () => {
  const seen = { title: new Map(), description: new Map() };
  for (const { lang, page, html: doc } of everyPage) {
    assert.equal(/<meta name="robots" content="[^"]*noindex/.test(doc), unlisted.has(page), `${lang}/${page}: noindex where its copy's decision does not ask for it, or none where it does`);
    for (const [kind, value] of [['title', titleOf(doc)], ['description', descriptionOf(doc)]]) {
      const at = `${lang}/${page || 'index'}`;
      assert.ok(value.trim().length > 0, `${at}: empty ${kind}`);
      assert.ok(!seen[kind].has(value), `${at} and ${seen[kind].get(value)} share the ${kind} "${value}"`);
      seen[kind].set(value, at);
    }
  }
  assert.equal(seen.title.size, (PAGES.length + FOOTER_PAGES.length + details.length + services.length) * LANGS.length);
});

/* One address per page, everywhere a crawler looks, and each language
   version pointing at the other. Google ignores an hreflang pair that does
   not point both ways, and trusts a sitemap less when it contradicts the page. */
test('every page lists itself, the other language and x-default, the counterpart lists it back, and the sitemap agrees', () => {
  const written = new Map(everyPage.map((p) => [p.address, p]));
  assert.equal(written.size, everyPage.length);
  assert.equal(X_DEFAULT, 'en');

  const sitemap = files.get('sitemap.xml');
  // The copies of other sites follow the pages, by address only: they are
  // not pages the build writes and have no other language here
  // (hosting.test.mjs holds them to that).
  const copies = new Set(hostedEntries(db.hosting));
  const inSitemap = new Map(
    [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)]
      .map(([, block]) => [
        block.match(/<loc>([^<]*)<\/loc>/)[1],
        Object.fromEntries([...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)].map((m) => [m[1], m[2]])),
      ])
      .filter(([address]) => !copies.has(address)),
  );
  // Every page written, but those that carry noindex with the copy of their site.
  const listed = everyPage.filter((p) => !unlisted.has(p.page)).map((p) => p.address);
  assert.deepEqual([...inSitemap.keys()].sort(), listed.sort(), 'the sitemap and the pages meant for search are not the same set');
  assert.equal(listed.length, listedPages(db).length * LANGS.length);

  for (const { lang, page, address, html: doc } of everyPage) {
    const at = `${lang}/${page || 'index'}`;
    const other = lang === 'ar' ? 'en' : 'ar';
    const set = alternatesOf(doc);

    assert.deepEqual(Object.keys(set).sort(), ['ar', 'en', 'x-default'], at);
    assert.equal(set[lang], address, `${at}: does not list itself`);
    assert.equal(set[other], `${site}${pagePath(page, other)}`, `${at}: the other language`);
    assert.equal(set['x-default'], `${site}${pagePath(page, 'en')}`, `${at}: x-default is not the English version`);
    for (const target of Object.values(set)) {
      assert.ok(written.has(target), `${at}: lists ${target}, which the build did not write`);
      assert.ok(!target.includes('.html'), `${at}: ${target}`);
    }
    assert.deepEqual(alternatesOf(written.get(set[other]).html), set, `${at}: the counterpart does not list the same set back`);
    if (unlisted.has(page)) assert.ok(!inSitemap.has(address), `${at}: carries noindex and is in the sitemap`);
    else assert.deepEqual(inSitemap.get(address), set, `${at}: the sitemap gives a different set`);

    assert.deepEqual([...doc.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]), [address], `${at}: canonical`);
    assert.equal(metaOf(doc, 'og:url'), address, `${at}: og:url`);
  }
});

/* The switch in the header goes to the same page in the other language, and
   a visitor whose saved language differs from the link they followed is
   moved to that same page too, one level down, with its query and fragment. */
test('the language switch and the stored-language redirect work one level deeper', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const other = lang === 'ar' ? 'en' : 'ar';
      assert.ok(
        html(d.page, lang).includes(`<a class="lang-switch" href="${pagePath(d.page, other)}" lang="${other}" hreflang="${other}">`),
        `${lang}/${d.page}: the switch does not lead to the same page`,
      );
    }
  }

  // The script itself, run against an address and a saved choice.
  const script = html('projects/smart-scanner', 'en').match(/<script>\s*(\/\* Set before first paint[\s\S]*?)<\/script>/)[1];
  const land = (saved, pathname, search = '', hash = '') => {
    let moved = null;
    vm.runInNewContext(script, {
      document: { documentElement: { classList: { add() {} }, dataset: {} } },
      localStorage: { getItem: (key) => (key === 'nt-lang' ? saved : null) },
      location: { pathname, search, hash, replace: (to) => { moved = to; } },
    });
    return moved;
  };

  assert.equal(land('en', '/projects/smart-scanner'), '/en/projects/smart-scanner');
  assert.equal(land('ar', '/en/projects/smart-scanner'), '/projects/smart-scanner');
  assert.equal(land('en', '/automation/unified-inbox', '?from=card', '#overview'), '/en/automation/unified-inbox?from=card#overview');
  assert.equal(land('ar', '/en/projects/cv-screener', '', `#${ENGINE_ANCHOR}`), `/projects/cv-screener#${ENGINE_ANCHOR}`);
  // Already in the saved language, or no choice saved: nobody is moved.
  assert.equal(land('en', '/en/automation/unified-inbox'), null);
  assert.equal(land('ar', '/projects/khatm'), null);
  assert.equal(land(null, '/en/projects/khatm'), null);
  // The pages that existed before still behave as they did.
  assert.equal(land('en', '/'), '/en/');
  assert.equal(land('ar', '/en/'), '/');
  assert.equal(land('ar', '/en'), '/');
  assert.equal(land('en', '/about', '', '#faq'), '/en/about#faq');

  // The class that lets CSS hide content for a reveal is set only where module
  // scripts run, and taken back when main.js cannot load or one of the site's
  // own scripts fails as it is read or run.
  const page = (scope = {}) => {
    const held = new Set();
    const listeners = [];
    vm.runInNewContext(script, {
      document: { documentElement: { classList: { add: (name) => held.add(name), remove: (name) => held.delete(name) }, dataset: {} } },
      localStorage: { getItem: () => null },
      location: { pathname: '/en/', search: '', hash: '', replace() {} },
      addEventListener: (type, fn) => listeners.push([type, fn]),
      ...scope,
    });
    return { classes: () => [...held], fail: (filename) => listeners.filter(([type]) => type === 'error').forEach(([, fn]) => fn({ filename })) };
  };
  class Modern {}
  Modern.prototype.noModule = false;
  assert.deepEqual(page({ HTMLScriptElement: Modern }).classes(), ['js']);
  assert.deepEqual(page({ HTMLScriptElement: class Old {} }).classes(), [], 'a browser without module scripts would hide content for good');
  assert.deepEqual(page().classes(), []);
  // A failure in one of the site's scripts shows the content; one anywhere else changes nothing.
  for (const [filename, kept] of [
    ['https://nouraldeentofi.com/assets/js/motion.js?v=1a2b3c4d', []],
    ['https://nouraldeentofi.com/assets/js/chat/boot.en.js', []],
    ['https://www.googletagmanager.com/gtag/js?id=G-X', ['js']],
    ['https://nouraldeentofi.com/en/', ['js']],
    [undefined, ['js']],
  ]) {
    const loaded = page({ HTMLScriptElement: Modern });
    loaded.fail(filename);
    assert.deepEqual(loaded.classes(), kept, String(filename));
  }
  // Without addEventListener the script still runs to its end.
  assert.deepEqual(page({ HTMLScriptElement: Modern, addEventListener: undefined }).classes(), ['js']);
  for (const lang of LANGS) {
    for (const page of ['', 'projects', 'projects/smart-scanner', 'chat']) {
      assert.match(html(page, lang), /<script src="\/assets\/js\/main\.js\?v=[0-9a-f]{8}" type="module" onerror="document\.documentElement\.classList\.remove\('js'\)"><\/script>/, `${lang}/${page}: main.js does not take the class back when it fails`);
    }
  }
});

/* --------------------------------------------------- the share picture */

/* A page is shared with a picture of the thing it is about when one suits a
   wide card and a link preview can show it. Some previews do not unfold a
   WebP file, so only a PNG or a JPEG is ever named; without one the page is
   shared with the site's own card. */
test('og:image is a PNG or a JPEG: a screenshot or a wide canvas when there is one, otherwise the share card', () => {
  for (const path of ['a/shot.png', 'a/shot.PNG', 'a/photo.jpg', 'a/photo.jpeg']) assert.ok(isShareable(path), path);
  for (const path of ['a/shot.webp', 'a/shot.avif', 'a/shot.png.webp', 'a/png', '', undefined, null]) assert.ok(!isShareable(path), String(path));

  // The rule, on pictures of every kind: the screenshot first, then a canvas
  // of the right shape, and neither when it is a file a preview may not show.
  const sizes = { 'shot.png': [1200, 750], 'shot.webp': [1200, 750], 'wide.jpg': [1600, 800], 'wide.webp': [1600, 800], 'long.png': [4000, 600], 'tall.png': [800, 800] };
  const world = (canvas) => ({ imageSizes: sizes, workflows: [{ id: 'engine', canvas }] });
  const project = (desktop, workflow) => ({ kind: 'project', entry: { images: desktop ? { desktop } : undefined, workflow } });
  const system = (canvas) => ({ kind: 'system', entry: { canvas } });

  assert.deepEqual(detailImage(world(), project('shot.png')), { path: 'shot.png', width: 1200, height: 750 });
  assert.equal(detailImage(world(), project('shot.webp')), null, 'a WebP screenshot');
  assert.deepEqual(detailImage(world('wide.jpg'), project('shot.webp', 'engine')), { path: 'wide.jpg', width: 1600, height: 800 }, 'the canvas of the engine stands in');
  assert.deepEqual(detailImage(world('wide.jpg'), project('shot.png', 'engine')).path, 'shot.png', 'the screenshot comes first');
  assert.deepEqual(detailImage(world(), system('wide.jpg')), { path: 'wide.jpg', width: 1600, height: 800 });
  assert.equal(detailImage(world(), system('wide.webp')), null, 'a WebP canvas');
  assert.equal(detailImage(world(), system('long.png')), null, 'a canvas too wide for a card');
  assert.equal(detailImage(world(), system('tall.png')), null, 'a canvas too square for a card');
  assert.equal(detailImage(world(), system(undefined)), null);
  assert.equal(detailImage({ workflows: [] }, project('shot.png')), null, 'a file nobody measured');

  // Today every screenshot and canvas is a WebP file, so every detail page is
  // shared with the card. The CreativeWork node keeps the real picture
  // (see 'the main node of a detail page ...').
  for (const d of details) {
    const candidates = [d.entry.images?.desktop, (d.kind === 'project' ? engineOf(db, d.entry) : d.entry)?.canvas].filter(Boolean);
    const expected = detailImage(db, d)?.path ?? db.profile.ogImage;
    if (candidates.every((path) => !isShareable(path))) assert.equal(expected, db.profile.ogImage, d.page);
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      assert.equal(metaOf(doc, 'og:image'), `${site}/${expected}`, `${lang}/${d.page}`);
      assert.ok(metaOf(doc, 'og:image:alt').length > 0);
      // The card shows his name and what he does, so its alt text says that,
      // not the title of a product the picture does not show.
      if (expected === db.profile.ogImage) {
        assert.equal(unescape(metaOf(doc, 'og:image:alt')), `${db.profile.name[lang]} | ${db.profile.headline[lang]}`, `${lang}/${d.page}: the alt text of the card`);
      }
    }
  }
  assert.ok(details.some((d) => d.entry.images?.desktop?.endsWith('.webp')) && details.some((d) => d.entry.canvas?.endsWith('.webp')));

  // Every page, old and new: a file a preview can show, named the same for
  // both kinds of card, and the size in the head is the size of that file.
  for (const { lang, page, html: doc } of everyPage) {
    const at = `${lang}/${page || 'index'}`;
    const address = metaOf(doc, 'og:image');
    const file = address.replace(`${site}/`, '');
    assert.ok(!/\.webp(?:[?#]|$)/i.test(address) && isShareable(file), `${at}: og:image is ${address}`);
    assert.deepEqual([...doc.matchAll(/<meta name="twitter:image" content="([^"]*)">/g)].map((m) => m[1]), [address], `${at}: twitter:image`);
    assert.ok(existsSync(file), `${at}: ${file} is missing`);
    assert.deepEqual([Number(metaOf(doc, 'og:image:width')), Number(metaOf(doc, 'og:image:height'))], imageSize(readFileSync(file)), `${at}: ${file}`);
  }
});

test('an image is measured from its own bytes', () => {
  const png = Buffer.alloc(32);
  png.set([0x89, 0x50, 0x4e, 0x47], 0);
  png.writeUInt32BE(1200, 16);
  png.writeUInt32BE(630, 20);
  assert.deepEqual(imageSize(png), [1200, 630]);

  const webp = (chunk) => {
    const b = Buffer.alloc(32);
    b.write('RIFF', 0, 'latin1');
    b.write('WEBP', 8, 'latin1');
    b.write(chunk, 12, 'latin1');
    return b;
  };
  const extended = webp('VP8X');
  extended.writeUIntLE(1558, 24, 3);
  extended.writeUIntLE(740, 27, 3);
  assert.deepEqual(imageSize(extended), [1559, 741]);

  const lossy = webp('VP8 ');
  lossy.writeUInt16LE(1200, 26);
  lossy.writeUInt16LE(750, 28);
  assert.deepEqual(imageSize(lossy), [1200, 750]);

  const lossless = webp('VP8L');
  lossless.writeUInt32LE((389) | (843 << 14), 21);
  assert.deepEqual(imageSize(lossless), [390, 844]);

  assert.equal(imageSize(Buffer.from('not an image, whatever its name says')), null);
  assert.equal(imageSize(Buffer.alloc(4)), null);

  // The sizes typed into the data are the sizes of the files.
  for (const w of db.workflows.filter((x) => x.canvas)) {
    assert.deepEqual(w.canvasSize, imageSize(readFileSync(w.canvas)), `${w.id}: canvasSize is not the size of ${w.canvas}`);
    assert.deepEqual(db.imageSizes[w.canvas], w.canvasSize);
  }
});

/* ------------------------------------------------------ structured data */

test('each detail page carries a three-step breadcrumb, in the head and above the heading, saying the same', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const crumbs = ldNodes(doc).filter((n) => n['@type'] === 'BreadcrumbList');
      assert.equal(crumbs.length, 1, at);
      const steps = crumbs[0].itemListElement;
      assert.deepEqual(steps.map((s) => s.position), [1, 2, 3], at);
      assert.deepEqual(steps.map((s) => s.item), [`${site}${pagePath('', lang)}`, `${site}${pagePath(d.parent, lang)}`, `${site}${pagePath(d.page, lang)}`], at);
      assert.equal(steps[2].name, detailName(d, lang));

      const nav = doc.match(/<nav class="crumbs" aria-label="([^"]*)">([\s\S]*?)<\/nav>/);
      assert.ok(nav, `${at}: no visible breadcrumb`);
      assert.equal(unescape(nav[1]), db.copy[lang].ui.breadcrumb);
      const items = [...nav[2].matchAll(/<li(?: aria-current="page")?>(?:<a href="([^"]*)">)?([^<]*)(?:<\/a>)?<\/li>/g)];
      assert.deepEqual(items.map((m) => unescape(m[2])), steps.map((s) => s.name), `${at}: the trail on the page and the trail in the head differ`);
      assert.deepEqual(items.map((m) => m[1]), [pagePath('', lang), pagePath(d.parent, lang), undefined], `${at}: the last step is the page itself, not a link`);
      assert.ok(nav[2].includes(`<li aria-current="page">${doc.match(/<h1[^>]*>([^<]*)<\/h1>/)[1]}</li>`), at);
      // The trail comes before the heading it leads to.
      assert.ok(doc.indexOf('<nav class="crumbs"') < doc.indexOf('<h1'), at);
    }
  }
});

/* One node says what the page is about, in values the page shows. It is a
   CreativeWork: Google requires an offer and a rating before it accepts any
   of the application types, and the site states neither. */
test('the main node of a detail page is a CreativeWork made of what the page shows', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const url = `${site}${pagePath(d.page, lang)}`;
      const nodes = ldNodes(doc);
      const text = visibleText(doc);
      const main = nodes.filter((n) => n['@type'] === 'CreativeWork');
      assert.equal(main.length, 1, `${at}: expected one CreativeWork`);
      const node = main[0];
      const x = d.entry;

      assert.equal(node['@id'], `${url}#main`);
      assert.ok(doc.includes('<main id="main">'), `${at}: the node points at content that is not there`);
      assert.equal(node.url, url);
      assert.equal(node.name, detailName(d, lang));
      assert.equal(node.description, detailSummary(d, lang));
      // He is the author of what he built, and a contributor to a product he
      // coordinated: the key follows the role the page prints, never both.
      const credit = x.credit === 'contributor' ? 'contributor' : 'author';
      assert.deepEqual(node[credit], { '@id': `${site}/#nour` }, `${at}: ${credit}`);
      assert.ok(!((credit === 'author' ? 'contributor' : 'author') in node), `${at}: the node names him twice`);
      assert.equal(node.inLanguage, lang);
      assert.match(node.dateCreated, /^\d{4}$/);
      assert.equal(node.keywords, (d.kind === 'project' ? x.stack : d.kind === 'system' ? x.services : tagsOf(x.tags, lang)).join(', '));

      // Nothing in the markup that a visitor cannot read on the page.
      assert.ok(text.includes(node.name), `${at}: name`);
      assert.ok(text.includes(squash(node.description)), `${at}: description`);
      assert.ok(text.includes(node.dateCreated) && yearOf(x.year, lang).startsWith(node.dateCreated), `${at}: the year`);
      for (const word of node.keywords.split(', ')) assert.ok(text.includes(word), `${at}: keyword "${word}" is not on the page`);

      const picture = d.kind === 'system' ? x.canvas : x.images?.desktop;
      assert.equal(node.image, picture ? `${site}/${picture}` : undefined, `${at}: image`);
      if (picture) assert.ok(mainOf(doc).includes(`<img src="/${picture}`), `${at}: the image in the markup is not shown in the page`);

      // No type Google wants a price and a rating for, and neither invented.
      const types = nodes.map((n) => String(n['@type']));
      assert.deepEqual(types.sort(), ['BreadcrumbList', 'CreativeWork', 'Person', 'WebSite'], at);
      const all = JSON.stringify(nodes);
      for (const banned of ['SoftwareApplication', 'WebApplication', 'MobileApplication', 'FAQPage', '"offers"', '"price"', '"aggregateRating"', '"review"', 'LocalBusiness']) {
        assert.ok(!all.includes(banned), `${at}: ${banned}`);
      }
    }
  }
});

test('the list page names each entry by the address of its own page', () => {
  for (const lang of LANGS) {
    for (const parent of DETAIL_FOLDERS) {
      const list = ldNodes(html(parent, lang)).find((n) => n['@type'] === 'ItemList');
      for (const el of list.itemListElement) assert.deepEqual(Object.keys(el), ['@type', 'position', 'name', 'url'], `${lang}/${parent}`);

      for (const d of details.filter((x) => x.parent === parent)) {
        const node = ldNodes(html(d.page, lang)).find((n) => n['@type'] === 'CreativeWork');
        const item = list.itemListElement.find((el) => el.url === node.url);
        assert.ok(item, `${lang}/${d.page}: the list page does not point at this page`);
        assert.equal(item.name, node.name);
      }
    }
  }
});

/* ------------------------------------------------------------ the body */

test('a detail page has one heading, the name, with the search headline and the lead under it', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const x = d.entry;
      assert.equal((doc.match(/<h1[ >]/g) ?? []).length, 1, at);

      const hero = unescape(doc.match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
      assert.ok(hero.includes(`<h1>${detailName(d, lang)}</h1>`), at);
      assert.ok(hero.includes(`<span>${yearOf(x.year, lang)}</span>`), `${at}: year`);

      if (d.kind === 'site') {
        // A site's line under its heading is what its owner does, in full, as
        // its card says it. A headline in the data is the shorter form its
        // title needs, and is not printed beside the role it shortens.
        assert.ok(hero.includes(`<p class="hero__headline">${x.role[lang]}</p>`), `${at}: the role`);
        assert.ok(hero.indexOf('<h1>') < hero.indexOf('hero__headline'), `${at}: order`);
        if (x.headline) assert.ok(!hero.replaceAll(x.role[lang], '').includes(x.headline[lang]), `${at}: the role said twice`);
        else assert.equal(detailHeadline(d, lang), x.role[lang], at);
        assert.ok(hero.includes(`<span>${db.copy[lang].showcase.segments[x.segment]}</span>`), `${at}: segment`);
        assert.ok(!hero.includes('hero__intro') && !hero.includes(x.concept[lang]), `${at}: the idea is told in the body, under its label`);
        continue;
      }
      assert.ok(hero.includes(`<p class="hero__headline">${detailHeadline(d, lang)}</p>`), `${at}: headline`);
      assert.ok(hero.indexOf('<h1>') < hero.indexOf('hero__headline'), `${at}: order`);
      assert.ok(hero.includes(`<p class="hero__intro">${detailSummary(d, lang)}</p>`), `${at}: lead`);
      assert.ok(hero.indexOf('hero__headline') < hero.indexOf('hero__intro'), `${at}: order`);
      // What kind of thing it is, and the year, stay on the page beside the headline.
      assert.ok(hero.includes(`<span>${(d.kind === 'project' ? x.category : x.kind)[lang]}</span>`), `${at}: category`);
      // The headline is for this page: the card on the list keeps its category.
      assert.ok(!html(d.parent, lang).includes(doc.match(/<p class="hero__headline">([^<]*)<\/p>/)[1]), `${at}: the headline leaked onto the list`);
    }
  }
  // Every project and system has a headline in both languages, a site may
  // stand on its role, and none of them holds a figure.
  for (const d of details) {
    if (d.kind !== 'site') for (const lang of LANGS) assert.ok(d.entry.headline?.[lang], `${d.page}: headline (${lang})`);
    for (const lang of LANGS) assert.ok(!/\d/.test(detailHeadline(d, lang).replace(/n8n|B2B/g, '')), `${d.page}: headline (${lang})`);
  }
});

/* The headline is a claim in a search result. Each one is held to a phrase
   in the entry's own data, so it cannot say more than the entry does. */
test('the search headlines say no more than the data', () => {
  const says = (text, pattern, what) => assert.match(JSON.stringify(text), pattern, what);
  const p = Object.fromEntries(db.projects.map((x) => [x.id, x]));
  const w = Object.fromEntries(db.workflows.map((x) => [x.id, x]));

  says([engineOf(db, p['smart-scanner']).summary.en], /reads Arabic, English, and mixed documents/, 'Smart Scanner reads both languages');
  says([p['cv-screener'].built.en], /Arabic and English/, 'CV Screener handles both languages');
  says([p['universal-web-scraper'].tagline.en], /whole site out[\s\S]*Excel file/, 'the scraper fills an Excel file from a whole site');
  says([p['motion-studio'].tagline.en], /for free, in the browser/, 'Motion Studio is free and in the browser');
  says([p['braille-certificate'].tagline.en], /training certificate[\s\S]*Arabic Braille/, 'Braille certificates');
  says([p.khatm.tagline.en], /open-source e-invoicing program for businesses in Saudi Arabia/, 'Khatm');
  says([p['umrah-guide'].tagline.en, p['umrah-guide'].built.en], /offline/, 'the Umrah guide works offline');
  says([p['dfs-dashboard'].category.en, p['dfs-dashboard'].tagline.en], /Internal platform[\s\S]*CRM and quotation platform/, 'DFS is an internal CRM and quotation platform');
  assert.ok(!/custom/i.test(p['dfs-dashboard'].headline.en), 'the data calls the DFS platform internal, not custom');
  says([p.goldentag.tagline.en], /jewellery store management app shipped to the Google Play Store/, 'GoldenTag');
  says([p['business-card-extractor'].built.en], /saves straight to the phone/, 'the card lands in the contacts');
  says([p['mcp-search-server'].tagline.en], /lets an AI model query real data/, 'the MCP server');

  says([w['teacher-assistant-bot'].summary.en, w['teacher-assistant-bot'].services], /private tutor[\s\S]*Telegram/, 'tutor on Telegram');
  says([w['telegram-publisher'].summary.en], /publish posts to LinkedIn, Instagram and Reddit from a Telegram chat/, 'publishing from Telegram');
  says([w['unified-inbox'].summary.en], /every channel land in one inbox[\s\S]*draft reply/, 'one inbox with drafted replies');
  says([w['google-review-reply'].summary.en, w['google-review-reply'].highlights.en], /Google reviews[\s\S]*posted automatically/, 'review replies are automatic');
  says([w['ai-job-match'].summary.en, w['ai-job-match'].highlights.en], /daily search[\s\S]*Telegram[\s\S]*approval/, 'daily search with approval');
  says([w['receipt-verify'].summary.en], /bank-transfer receipt is read by a vision model/, 'receipts are read by vision');
  says([w['whatsapp-booking'].summary.en, w['whatsapp-booking'].kind.en], /WhatsApp buttons[\s\S]*Booking bot for shops/, 'bookings through buttons, for shops');
  says([w['whatsapp-group'].summary.en], /Excel or CSV of contacts[\s\S]*group is created, everyone is added/, 'a list becomes a group');
  says([w['social-auto-publisher'].summary.en], /captions for each platform and a branded image/, 'captions and branded images');
  says([w['smart-lead-finder'].summary.en], /B2B lead generation across the Saudi and Jordanian markets/, 'leads in two markets');
  says([w['lesson-quality-evaluator'].summary.en], /lesson videos[\s\S]*scoring teacher quality/, 'lessons are scored');
  says([w['ai-email-campaign'].summary.en], /Each contact gets an email written for them/, 'an email per contact');

  // The scraper is described by what it does, never by a site it was built against.
  for (const lang of LANGS) {
    const doc = html('projects/universal-web-scraper', lang);
    assert.ok(!/manhom/i.test(doc));
    assert.ok(!/\b[a-z0-9-]+\.(?:com|net|org|sa|io)\b/i.test(visibleText(doc).replace(/nouraldeentofi\.com/g, '')), `${lang}: the scraper page names a site`);
  }
});

test('a project page shows the problem, what he built, his role, the figures and the stack', () => {
  for (const d of details.filter((x) => x.kind === 'project')) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const main = unescape(mainOf(doc));
      const text = visibleText(doc);
      const c = db.copy[lang];
      const p = d.entry;
      const at = `${lang}/${d.page}`;

      // "What I built" stands over what he built; over the work he did on a product of others it says what he did.
      const told = p.credit === 'contributor' ? c.ui.did : c.ui.built;
      const order = [`"detail__title">${c.ui.problem}`, `"detail__title">${told}`, `"detail__title detail__role">${c.ui.role}`].map((title) => main.indexOf(`<h2 class=${title}</h2>`));
      assert.ok(!main.includes(`<h2 class="detail__title">${told === c.ui.did ? c.ui.built : c.ui.did}</h2>`), `${at}: the other heading`);
      assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], `${at}: the three headings`);
      for (const part of [p.problem, p.built, p.role]) assert.ok(text.includes(squash(part[lang])), `${at}: a part of the text is missing`);
      if (p.context) assert.ok(text.includes(squash(p.context[lang])), `${at}: context`);

      for (const m of p.metrics ?? []) {
        assert.ok(main.includes(`<span class="proof__value" data-count>${m.value}</span><span class="proof__label">${m.label[lang]}</span>`), `${at}: ${m.value}`);
      }
      for (const tech of p.stack) assert.ok(main.includes(`<li class="badge">${tech}</li>`), `${at}: ${tech}`);

      // "In numbers" stands over figures only: a value such as "Live" keeps its place in the list, without that heading.
      const numeric = (p.metrics ?? []).every((m) => /\d/.test(m.value));
      assert.equal(main.includes(`<h2 class="detail__title">${c.detail.numbers}</h2>`), Boolean(p.metrics?.length) && numeric, `${at}: the heading over the figures`);

      const button = `<a class="btn" href="${p.url}" target="_blank" rel="noopener noreferrer">${liveLabel(c, p.url ?? '', productStatus(db, p))}<`;
      assert.equal(doc.match(/<section class="hero">[\s\S]*?<\/section>/)[0].includes(button), Boolean(p.url), `${at}: the button to the live product`);
      assert.ok(!main.includes('href="null"') && !text.includes('undefined'), at);
    }
  }
  // Both cases occur: this one carries a fact that is not a number.
  assert.deepEqual(db.projects.filter((p) => p.metrics?.some((m) => !/\d/.test(m.value))).map((p) => p.id), ['mcp-search-server']);

  // The button names what it opens: a listing on Google Play is not a site to visit. No product
  // has one today, so the name is asked for an address of that kind.
  const listing = 'https://play.google.com/store/apps/details?id=com.example.app';
  const listed = { ...db, projects: db.projects.map((p) => (p.id === 'goldentag' ? { ...p, url: listing } : p)) };
  for (const lang of LANGS) {
    const c = db.copy[lang];
    assert.equal(liveLabel(c, listing), c.ui.visitPlay);
    assert.equal(liveLabel(c, 'https://khatm.nouraldeentofi.com/'), c.ui.visitLive);
    assert.equal(liveLabel(c, 'https://khatm.nouraldeentofi.com/', 'live'), c.ui.visitLive);
    assert.equal(liveLabel(c, 'https://khatm.nouraldeentofi.com/', 'beta'), c.ui.visitBeta);
    assert.notEqual(c.ui.visitPlay, c.ui.visitLive);
    assert.notEqual(c.ui.visitBeta, c.ui.visitLive);
    assert.ok(unescape(TEMPLATES.projects(listed, lang)).includes(`href="${listing}" target="_blank" rel="noopener noreferrer">${c.ui.visitPlay}<`), `${lang}: the Play listing is called a live site`);
  }
  assert.deepEqual([db.copy.en.ui.visitPlay, db.copy.ar.ui.visitPlay], ['View on Google Play', 'عرض على Google Play']);
});

/* The listing of GoldenTag on Google Play went away while the page kept its
   button, its "Live on Google Play" and a title that sent people there. What
   happened stays true and stays told: it was shipped, and shops took it. */
test('no page sends a visitor to the store for an app that is not there', () => {
  const p = db.projects.find((x) => x.id === 'goldentag');
  assert.equal(p.url, null);
  assert.match(p.todo, /404/);
  assert.match(p.tagline.en, /shipped to the Google Play Store\.$/);
  assert.match(p.tagline.ar, /نُشر على متجر Google Play\.$/);
  for (const lang of LANGS) {
    for (const page of sitePages(db)) assert.ok(!html(page, lang).includes('play.google.com'), `${lang}/${page || 'index'}: a link to the store`);
    // Neither the title, the kind, nor a figure says it can be found there now.
    for (const text of [p.headline[lang], p.category[lang], ...p.metrics.map((m) => m.label[lang])]) assert.ok(!/Google Play/.test(text), `${lang}: "${text}"`);
    assert.ok(!/Play/.test(db.copy[lang].projects.lead), `${lang}: the lead of the projects page`);
  }
});

/* The list page describes many things at once; a detail page is where one of
   them is told in full. A card that carried the whole account made the page
   behind its "Details" link a copy of what the visitor had just read, and
   set the list against its own detail pages for the same sentences. */
test('a card on the projects list is a summary: the problem and what he built are told on the project page only', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const list = html('projects', lang);
    const listText = visibleText(list);
    for (const p of db.projects) {
      const at = `${lang}/${p.id}`;
      const pageText = visibleText(html(`projects/${p.id}`, lang));
      for (const part of [p.problem, p.built, ...(p.context ? [p.context] : [])]) {
        const said = squash(part[lang]);
        assert.ok(pageText.includes(said), `${at}: missing from its own page: ${said.slice(0, 60)}`);
        assert.ok(!listText.includes(said), `${at}: told on the list page as well: ${said.slice(0, 60)}`);
      }

      // What a summary keeps: what it is, his role, the figures, the stack, both ways on.
      const card = unescape(list.split(` id="${p.id}">`)[1].split('</article>')[0]);
      assert.ok(card.includes(`<p class="card__body">${p.tagline[lang]}</p>`), `${at}: tagline`);
      assert.ok(card.includes(`<dt>${c.ui.role}</dt><dd>`) && visibleText(`<body>${card}`).includes(squash(p.role[lang])), `${at}: role`);
      assert.ok(!card.includes(`<dt>${c.ui.problem}</dt>`) && !card.includes(`<dt>${c.ui.built}</dt>`), `${at}: a heading for a part that moved`);
      for (const m of p.metrics ?? []) assert.ok(card.includes(`<span class="proof__value" data-count>${m.value}</span><span class="proof__label">${m.label[lang]}</span>`), `${at}: ${m.value}`);
      for (const tech of p.stack) assert.ok(card.includes(`<li class="badge">${tech}</li>`), `${at}: ${tech}`);
      assert.equal(card.includes('class="card__media"'), Boolean(p.images), `${at}: screenshots`);
      // Every id and data attribute the page's script and links rely on is as it was.
      assert.match(list, new RegExp(`<article data-reveal data-filter-item data-group="${p.group}" class="card card--row card--summary[^"]*" id="${p.id}">`), `${at}: the card's own tag`);
    }
    assert.ok(db.projects.some((p) => p.context), 'no entry has a context, so that part of the rule is not exercised');

    // Decided with it: the featured card on the home page and the cards of the
    // automation page keep their full text. A system page adds the steps, the
    // canvas and the outcome to what its card says, and the home card is a showcase.
    const featured = db.projects.find((p) => p.featured);
    assert.ok(visibleText(html('', lang)).includes(squash(featured.problem[lang])), `${lang}: the home card lost the problem`);
    const system = db.workflows.find((w) => w.tier === 'system');
    for (const h of system.highlights[lang]) assert.ok(visibleText(html('automation', lang)).includes(squash(h)), `${lang}: the automation card lost a highlight`);
  }

  // With so little text beside them, the figures, the stack and the buttons
  // run across the foot of the card on a wide screen. Logical properties
  // only, and nothing below the width at which every row card stacks.
  const css = readFileSync('assets/css/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = css.slice(css.indexOf('@media (min-width: 861px) {\n  .card--summary'), css.indexOf('.proof--inline {'));
  assert.ok(rules.includes('.card--summary .card__aside {') && rules.includes('grid-template-areas: "main media" "aside aside";'));
  assert.ok(!/(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m.test(rules), 'a physical property');
  assert.equal(css.split('.card--summary').length - 1, rules.split('.card--summary').length - 1, 'a rule for the summary card outside the wide-screen block');
});

/* The page of a client site tells what its card on the websites page no
   longer does: the idea, under the label the card used to give it, the
   highlights and the tags, under the screenshots. */
test('a site page shows the screenshots, the idea, the highlights and the tags', () => {
  for (const d of details.filter((x) => x.kind === 'site')) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const main = unescape(mainOf(doc));
      const text = visibleText(doc);
      const c = db.copy[lang];
      const s = d.entry;
      const at = `${lang}/${d.page}`;

      const order = [c.ui.idea, c.detail.highlights, c.detail.siteTags].map((label) => main.indexOf(`<h2 class="detail__title">${label}</h2>`));
      assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], `${at}: the three headings`);
      assert.ok(main.indexOf('<figure class="shots"') < order[0], `${at}: the screenshots come first`);
      assert.ok(text.includes(squash(s.concept[lang])), `${at}: the idea`);
      for (const h of s.highlights[lang]) assert.ok(main.includes(`<li>${h}</li>`), `${at}: ${h}`);
      for (const tag of tagsOf(s.tags, lang)) assert.ok(main.includes(`<li class="badge">${tag}</li>`), `${at}: ${tag}`);
      // The alt text is the one the list gives the same picture: it names the site, not him.
      for (const view of ['shotDesktop', 'shotPhone']) {
        const alt = c.ui.shotOfSite.replace('{name}', s.name[lang]).replace('{role}', s.role[lang]).replace('{view}', c.ui[view]);
        assert.ok(main.includes(` alt="${alt}"`), `${at}: ${view}`);
        assert.ok(!alt.includes(db.profile.name[lang]), `${at}: ${alt}`);
      }
      assert.ok(!main.includes('href="null"') && !text.includes('undefined'), at);
    }
  }
  for (const lang of LANGS) {
    const c = db.copy[lang];
    for (const label of [c.detail.siteShots, c.detail.highlights, c.detail.siteTags, c.detail.moreSites]) {
      assert.ok(label && !/\d/.test(label) && !label.includes('—'), `${lang}: "${label}"`);
    }
    assert.match(c.detail.siteShots, /\{name\}/);
  }
});

/* The websites page ran to some nine hundred lines: every card told the idea
   of its site and listed its highlights. A card is now a summary, and the
   rest is told once, on the page of the site, so the list does not compete
   with its own detail pages for the same sentences. The home page cards
   keep to the same rule. */
test('a card on the websites page is a summary: the idea and the highlights are told on the site page only', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const list = html('showcase', lang);
    const listText = visibleText(list);
    const homeText = visibleText(html('', lang));
    for (const s of db.showcase.sites) {
      const at = `${lang}/${s.id}`;
      const pageText = visibleText(html(`showcase/${s.id}`, lang));
      for (const said of [squash(s.concept[lang]), ...s.highlights[lang].map(squash)]) {
        assert.ok(pageText.includes(said), `${at}: missing from its own page: ${said.slice(0, 60)}`);
        assert.ok(!listText.includes(said), `${at}: told on the websites page as well: ${said.slice(0, 60)}`);
        assert.ok(!homeText.includes(said), `${at}: told on the home page as well: ${said.slice(0, 60)}`);
      }

      // What a summary keeps: the screenshots, the name, what its owner does, the tags, both ways on.
      const card = unescape(list.split(` id="${s.id}" data-reveal>`)[1].split('\n</li>')[0]);
      assert.ok(!card.includes(`<dt>${c.ui.idea}</dt>`) && !card.includes('card__list'), `${at}: a part that moved`);
      assert.ok(card.includes(`<p class="show__role">${s.role[lang]}</p>`), `${at}: role`);
      for (const tag of tagsOf(s.tags, lang)) assert.ok(card.includes(`<li class="badge">${tag}</li>`), `${at}: ${tag}`);
      assert.ok(card.includes(`<img src="/${s.images.desktop}"`) && card.includes(`<img src="/${s.images.phone}"`), `${at}: screenshots`);
      // Every id and data attribute the page's script and links rely on is as it was.
      assert.ok(list.includes(`<li class="show" data-filter-item data-group="${s.segment}" id="${s.id}" data-reveal>`), `${at}: the card's own tag`);
    }
  }
});

/* Circle is work on a client's website: search and AI visibility, not a site
   he built. The owner asked for it on the websites page too, as the very first
   card: whatever is added last is shown first, whatever its segment. Its card has the shape of a site's, says what
   he did in the project's own words and no more, and leads to the one page
   that tells it. It is shown, not counted: the number of the sites stays what it was in
   every count and every list that says he built them. */
test('a project placed on the websites page is the first card, leads to its page and is not counted', () => {
  const circle = db.projects.find((p) => p.id === 'circle');
  const items = showcaseItems(db);
  assert.equal(items.length, db.showcase.sites.length + 1);
  assert.deepEqual(items.filter((i) => i.kind === 'site').map((i) => i.entry), db.showcase.sites, 'the sites keep their order');
  assert.deepEqual(items[0], { kind: 'project', segment: 'companies', entry: circle }, 'the newest work is the first card');
  // Placed projects lead the list in the order of the data, newest first, and the sites follow.
  const two = showcaseItems({ ...db, projects: db.projects.map((p) => (p.id === 'khatm' ? { ...p, showcase: 'shops' } : p)) });
  assert.deepEqual(two.slice(0, 3).map((i) => i.entry.id), ['circle', 'khatm', db.showcase.sites[0].id]);

  for (const lang of LANGS) {
    const c = db.copy[lang];
    const list = unescape(html('showcase', lang));
    assert.ok(list.indexOf(' id="circle"') > 0 && list.indexOf(' id="circle"') < list.indexOf(` id="${db.showcase.sites[0].id}"`), `${lang}: Circle is not the first card`);
    const card = list.split('<li class="show" data-filter-item data-group="companies" id="circle" data-reveal>')[1]?.split('\n</li>')[0];
    assert.ok(card, `${lang}: no card for Circle in the companies segment`);
    const to = projectHref(circle, lang);
    assert.ok(card.includes(`<h3 class="card__title"><a href="${to}">${circle.name}</a></h3>`), `${lang}: the title`);
    assert.ok(card.includes(`<a class="btn btn--ghost" href="${to}">${c.ui.details}<span class="visually-hidden">: ${circle.name}</span></a>`), `${lang}: the way to its page`);
    assert.ok(card.includes(`<a class="btn" href="${circle.url}" target="_blank" rel="noopener noreferrer">${c.ui.visitSite}<`), `${lang}: the live site`);
    for (const view of [circle.images.desktop, circle.images.phone]) assert.ok(card.includes(`<img src="/${view}"`), `${lang}: ${view}`);
    // What he did, in the project's own words, and nothing that says he built or designed the site.
    // Compared without spaces: the two buttons sit side by side with none between their words.
    const said = visibleText(`<body>${card.split('<div class="show__body">')[1]}`).replace(/\s+/g, '');
    const own = [c.showcase.segments.companies, yearOf(circle.year, lang), circle.name, circle.role[lang], circle.tagline[lang], c.ui.visitSite, c.ui.details].join('');
    assert.equal(said, own.replace(/\s+/g, ''), `${lang}: the card says more than the project's own words`);
    assert.ok(!card.includes('class="badges"'), `${lang}: the stack of the club's site is not a list of what he built`);

    // The filter counts the cards it shows, Circle among them; the figures
    // and every list of the sites he built count the sites alone.
    const bar = list.match(/<div class="filters"[\s\S]*?<\/div>/)[0];
    assert.ok(bar.includes(`data-filter="all" aria-pressed="true">${c.ui.filterAll} <span class="filter__count">${items.length}</span>`), `${lang}: the count of all cards`);
    for (const seg of Object.keys(c.showcase.segments)) {
      const shown = (list.match(new RegExp(`<li class="show" data-filter-item data-group="${seg}" `, 'g')) ?? []).length;
      assert.ok(bar.includes(`data-filter="${seg}" aria-pressed="false">${c.showcase.segments[seg]} <span class="filter__count">${shown}</span>`), `${lang}: the count of ${seg} is not the number of its cards`);
    }
    assert.equal((list.match(/<li class="show" data-filter-item /g) ?? []).length, items.length, `${lang}: the cards`);
    const listLd = ldNodes(html('showcase', lang)).find((n) => n['@type'] === 'ItemList');
    assert.equal(listLd.itemListElement.length, db.showcase.sites.length + 1, `${lang}: the sites and the lab`);
    assert.ok(!JSON.stringify(listLd).includes(circle.name) && !JSON.stringify(listLd).includes('/circle'), `${lang}: Circle in a list of websites he builds`);
  }
  // The figure on the home page is the sites he built.
  assert.equal(homeProofFigures(db)[0].value, String(db.showcase.sites.length));
  const api = buildApiProjects(db);
  assert.equal(api.showcase.length, db.showcase.sites.length);
  assert.ok(!api.showcase.some((x) => x.id === 'circle'));
  for (const text of [buildLlmsTxt(db), buildLlmsFullTxt(db)]) {
    const built = text.split('## Websites he designed and built')[1].split('\n## ')[0];
    assert.ok(!built.includes(circle.name), 'llms: Circle among the websites he designed and built');
  }
});

/* The picture is in the page, in a figure, beside words that say what it
   is: that is what Google Images reads. A canvas is far wider than a page,
   so it scrolls inside its own frame and the page does not. */
test('screenshots and canvases are shown in the page, captioned, with their real size', () => {
  const sizeOf = (path) => imageSize(readFileSync(path));
  const imgTag = (doc, path) => doc.match(new RegExp(`<img src="/${path.replaceAll('.', '\\.')}[^"]*"[^>]*>`, 'g')) ?? [];

  for (const d of details) {
    for (const lang of LANGS) {
      const doc = mainOf(html(d.page, lang));
      const c = db.copy[lang];
      const at = `${lang}/${d.page}`;

      const shots = d.kind === 'system' ? null : d.entry.images;
      assert.equal(doc.includes('<figure class="shots"'), Boolean(shots), `${at}: screenshots figure`);
      if (shots) {
        const figure = unescape(doc.match(/<figure class="shots"[\s\S]*?<\/figure>/)[0]);
        // A site is named as a website: the name alone is a person's or a business's.
        const caption = d.kind === 'site' ? c.detail.siteShots : c.detail.shots;
        assert.ok(figure.includes(`<figcaption class="shots__caption">${caption.replace('{name}', detailName(d, lang))}</figcaption>`), `${at}: caption`);
        for (const path of [shots.desktop, shots.phone]) {
          const [w, h] = sizeOf(path);
          const tag = imgTag(figure, path);
          assert.equal(tag.length, 1, `${at}: ${path}`);
          assert.ok(tag[0].includes(` width="${w}" height="${h}"`), `${at}: ${path} is announced at a size it does not have`);
          assert.match(tag[0], / alt="[^"]{10,}"/);
        }
        // Before the text it illustrates.
        assert.ok(doc.indexOf('<figure class="shots"') < doc.indexOf('class="detail__title"'), `${at}: order`);
      }

      const w = canvasOwner(db, d);
      assert.equal(doc.includes('<figure class="canvas-shot'), Boolean(w?.canvas), `${at}: canvas figure`);
      if (!w?.canvas) continue;

      const name = w.name[lang];
      const caption = `${name}: ${c.ui.canvasCaption}`;
      // The alt says what the picture shows; the caption beside it names it.
      const alt = c.ui.canvasAlt.replace('{name}', name);
      assert.ok(alt.includes(name) && alt !== caption && !/[{}]/.test(alt), `${at}: ${alt}`);
      const figure = unescape(doc.match(/<figure class="canvas-shot[\s\S]*?<\/figure>/)[0]);
      const [width, height] = sizeOf(w.canvas);
      const tag = imgTag(figure, w.canvas);
      assert.equal(tag.length, 1, at);
      assert.ok(tag[0].includes(` alt="${alt}" width="${width}" height="${height}"`), `${at}: ${tag[0]}`);
      assert.ok(figure.includes(`<figcaption class="canvas-shot__caption"><span id="canvas-caption-${w.id}">${caption}</span>`), `${at}: the caption does not name the system`);
      // The image sits in the frame that scrolls, which the keyboard can reach.
      // The frame is named by that caption: the sentence is not said again as a label.
      assert.match(figure, new RegExp(`<div class="canvas-shot__scroll" role="group" aria-labelledby="canvas-caption-${w.id}" tabindex="0" style="--canvas-h:\\d+px">\\s*<img `), at);
      assert.ok(!figure.includes('aria-label='), `${at}: the frame repeats its caption as a label`);
      assert.equal(doc.split(`id="canvas-caption-${w.id}"`).length - 1, 1, `${at}: the caption id is not unique`);
      // The same picture in the full-size viewer carries the same description.
      const viewer = unescape(doc.split(`<dialog class="lightbox" id="canvas-${w.id}"`)[1].split('</dialog>')[0]);
      assert.ok(viewer.includes(` alt="${alt}"`), `${at}: the viewer describes the picture differently`);

      // The curated diagram is still there, and so is the full-size viewer.
      assert.ok(doc.includes(`<svg class="wf"`), `${at}: no diagram`);
      assert.ok(doc.includes(`<dialog class="lightbox" id="canvas-${w.id}"`), `${at}: the viewer is gone`);
      assert.ok(doc.includes(`data-dialog-open="canvas-${w.id}"`), `${at}: nothing opens the viewer`);
    }
  }

  // The frame scrolls sideways inside itself, in either direction of text.
  const css = readFileSync('assets/css/detail.css', 'utf8');
  const frame = css.match(/\.canvas-shot__scroll \{[^}]*\}/)[0];
  assert.match(frame, /overflow-x: auto;/);
  assert.match(frame, /direction: ltr;/);
  assert.match(css.match(/\.canvas-shot__scroll img \{[^}]*\}/)[0], /max-inline-size: none;/);
});

test('the stylesheet of the detail pages uses logical properties only, and only they load it', () => {
  const css = readFileSync('assets/css/detail.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m.test(css), 'a physical property');
  assert.ok(!/text-align:\s*(left|right)/.test(css) && !/float:/.test(css));
  assert.ok(!css.includes('—'));

  for (const lang of LANGS) {
    for (const page of sitePages(db)) {
      const doc = html(page, lang);
      const isDetail = page.includes('/');
      assert.equal(doc.includes('/assets/css/detail.css?v='), isDetail, `${lang}/${page}: detail.css`);
      if (isDetail) {
        assert.ok(doc.includes('/assets/css/gallery.css?v='), `${lang}/${page}: the components it reuses`);
        assert.ok(doc.indexOf('/assets/css/detail.css') < doc.indexOf('/assets/css/responsive.css'), `${lang}/${page}: the touch layout must load last`);
      }
    }
  }
});

test('a system page shows its status, who it is for, what it handles, how it works and the outcome', () => {
  for (const d of details.filter((x) => x.kind === 'system')) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const main = unescape(mainOf(doc));
      const text = visibleText(doc);
      const c = db.copy[lang];
      const w = d.entry;
      const at = `${lang}/${d.page}`;

      const hero = unescape(doc.match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
      // The same honest status the list gives it, and the audience it was built for.
      assert.ok(hero.includes(`<span class="status status--${w.status}">${c.ui.status[w.status]}</span>`), `${at}: status`);
      assert.ok(html('automation', lang).includes(`<span class="status status--${w.status}">${unescape(c.ui.status[w.status])}</span>`));
      for (const a of w.audience) assert.ok(hero.includes(`<span>${c.automation.audiences[a]}</span>`), `${at}: audience ${a}`);

      const heads = [c.detail.handles, c.detail.how, c.ui.canvasCaption, c.ui.outcome].map((t) => main.indexOf(`<h2>${t}</h2>`));
      assert.ok(heads.every((i) => i > 0) && heads.every((i, n) => n === 0 || heads[n - 1] < i), `${at}: the parts, in order: ${heads}`);

      for (const h of w.highlights[lang]) assert.ok(text.includes(squash(h)), `${at}: a highlight is missing`);
      assert.ok(main.includes(`<dt>${c.ui.trigger}</dt><dd>${w.trigger[lang]}</dd>`), `${at}: trigger`);
      for (const s of w.services) assert.ok(main.includes(`<li class="badge">${s}</li>`), `${at}: ${s}`);
      assert.ok(text.includes(squash(w.outcome[lang])), `${at}: outcome`);

      // The flow, as text in the page: every step, numbered, in the order it runs.
      const list = main.match(/<ol class="steps steps--row detail__steps">[\s\S]*?<\/ol>/)[0];
      const steps = [...list.matchAll(/<span class="steps__num" aria-hidden="true">(\d+)<\/span>\s*<p>([^<]*?)(?: <span class="steps__service">([^<]*)<\/span>)?<\/p>/g)];
      const ordered = flowOrder(w.flow);
      assert.deepEqual(steps.map((m) => Number(m[1])), ordered.map((_, i) => i + 1), at);
      assert.deepEqual(steps.map((m) => m[2]), ordered.map((n) => n.label[lang]), `${at}: step labels`);
      assert.deepEqual(steps.map((m) => m[3]), ordered.map((n) => n.service), `${at}: step services`);
      assert.ok(main.indexOf('<ol class="steps') < main.indexOf('<svg class="wf"'), `${at}: the list comes before the diagram`);

      // A list flattens a graph that branches, so a note above it says how to
      // read it; the note on where the diagram comes from sits with the
      // diagram, and speaks of one diagram, which is what this page has.
      const how = main.slice(main.indexOf(`<h2>${c.detail.how}</h2>`), main.indexOf(`<h2>${c.ui.canvasCaption}</h2>`));
      const lead = how.indexOf(`<p class="section__lead">${c.detail.howNote}</p>`);
      const note = how.indexOf(`<p class="detail__note" data-reveal>${c.detail.diagramNote}</p>`);
      assert.ok(lead > 0 && lead < how.indexOf('<ol class="steps'), `${at}: the note on reading the steps is not above them`);
      assert.ok(note > how.indexOf('</ol>') && note < how.indexOf('<svg class="wf"'), `${at}: the note on the diagram is not with the diagram`);
      assert.ok(!main.includes(c.automation.diagramNote), `${at}: "every diagram", on a page that has one`);

      // How big it is, with the units, from the data.
      const count = main.match(/<span class="system__count">([\s\S]*?)<\/span>/)[1].replace(/<[^>]+>/g, '');
      assert.ok(count.includes(String(w.workflowCount)) && count.includes(String(w.nodeCount)), `${at}: ${count}`);
      assert.ok(count.includes(c.ui.nodesUnit) && count.includes(w.workflowCount === 1 ? c.ui.workflowUnit : c.ui.workflowsUnit), `${at}: ${count}`);
      assert.ok(!/\b1 workflows\b/.test(count), `${at}: "${count}"`);
    }
  }
});

/* The note above the steps says a step that ends in a question mark is a
   fork. That has to be true of the data in both languages, and the list page,
   which shows many diagrams, keeps the note that speaks of every one. */
test('the notes about steps and diagrams are true of the pages they are on', () => {
  const asks = (label) => /[?؟]$/.test(label.trim());
  let forks = 0;
  for (const w of db.workflows.filter((x) => x.flow)) {
    for (const n of w.flow.nodes) {
      assert.equal(asks(n.label.ar), asks(n.label.en), `${w.id}: "${n.label.en}" asks a question in one language only`);
      if (asks(n.label.en)) {
        forks += 1;
        assert.ok(w.flow.edges.some(([from]) => from === n.id), `${w.id}: "${n.label.en}" leads nowhere, so it is not a fork`);
        assert.equal(n.kind, 'logic', `${w.id}: "${n.label.en}" is a question that decides nothing`);
      }
    }
  }
  assert.ok(forks > 10);

  for (const lang of LANGS) {
    const c = db.copy[lang];
    assert.notEqual(c.detail.diagramNote, c.automation.diagramNote);
    for (const note of [c.detail.howNote, c.detail.diagramNote]) assert.ok(note.length > 40 && !/\d/.test(note) && !note.includes('—'), `${lang}: ${note}`);
    const list = unescape(html('automation', lang));
    assert.ok(list.includes(`<li>${c.automation.diagramNote}</li>`), `${lang}: the list page lost its note`);
    assert.ok(!list.includes(c.detail.diagramNote) && !list.includes(c.detail.howNote), `${lang}: a detail-page note on the list page`);
  }
  assert.match(db.copy.en.detail.howNote, /question mark/);
  assert.match(db.copy.ar.detail.howNote, /علامة استفهام/);
  assert.match(db.copy.en.detail.diagramNote, /^The diagram is /);
});

test('the steps of a flow are listed after the steps that lead to them, otherwise as curated', () => {
  const node = (id) => ({ id });
  const ids = (flow) => flowOrder(flow).map((n) => n.id);

  // Already in order: left as it is.
  assert.deepEqual(ids({ nodes: ['a', 'b', 'c'].map(node), edges: [['a', 'b'], ['b', 'c']] }), ['a', 'b', 'c']);
  // A step written before the one that leads to it moves after it.
  assert.deepEqual(ids({ nodes: ['a', 'd', 'b', 'c'].map(node), edges: [['a', 'b'], ['b', 'c'], ['c', 'd']] }), ['a', 'b', 'c', 'd']);
  // Two triggers and a merge: each branch in the order it was curated.
  assert.deepEqual(ids({ nodes: ['a', 'b', 'x', 'm'].map(node), edges: [['a', 'b'], ['b', 'm'], ['x', 'm']] }), ['a', 'b', 'x', 'm']);
  assert.throws(() => flowOrder({ nodes: ['a', 'b'].map(node), edges: [['a', 'b'], ['b', 'a']] }), /cycle/);
  assert.throws(() => flowOrder({ nodes: ['a'].map(node), edges: [['a', 'z']] }), /unknown node/);

  for (const w of db.workflows.filter((x) => x.flow)) {
    const order = flowOrder(w.flow).map((n) => n.id);
    assert.deepEqual([...order].sort(), w.flow.nodes.map((n) => n.id).sort(), `${w.id}: a step was lost or repeated`);
    for (const [a, b] of w.flow.edges) assert.ok(order.indexOf(a) < order.indexOf(b), `${w.id}: ${b} is listed before ${a}`);
  }
});

/* The three workflows that are the engine of a product have no page of
   their own. Everything they have to say is on the product's page. */
test('a product page shows the automation behind it, and only a product with an engine has that section', () => {
  for (const d of details.filter((x) => x.kind === 'project')) {
    const w = engineOf(db, d.entry);
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const c = db.copy[lang];
      const at = `${lang}/${d.page}`;
      assert.equal(doc.includes(`<section class="section" id="${ENGINE_ANCHOR}">`), Boolean(w), at);
      assert.equal(visibleText(doc).includes(c.detail.engineTitle), Boolean(w), at);
      if (!w) continue;

      const block = unescape(doc.split(`<section class="section" id="${ENGINE_ANCHOR}">`)[1].split('</section>')[0]);
      const text = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      assert.ok(block.includes(`<h2>${c.detail.engineTitle}</h2>`), at);
      assert.ok(block.includes(`<span class="status status--${w.status}">${c.ui.status[w.status]}</span><span>${w.name[lang]}</span>`), `${at}: status and name`);
      assert.ok(text.includes(squash(w.summary[lang])), `${at}: summary`);
      for (const h of w.highlights[lang]) assert.ok(text.includes(squash(h)), `${at}: a highlight`);
      for (const n of flowOrder(w.flow)) assert.ok(text.includes(n.label[lang]), `${at}: step "${n.label[lang]}"`);
      assert.ok(text.includes(squash(w.outcome[lang])), `${at}: outcome`);
      // One level under the section's own heading.
      for (const part of [c.detail.handles, c.detail.how, c.ui.canvasCaption, c.ui.outcome]) {
        assert.ok(block.includes(`<h3 class="detail__title detail__title--part" data-reveal>${part}</h3>`), `${at}: ${part}`);
      }
      // The same two notes as on a system page: how to read the steps, and where the diagram comes from.
      assert.ok(block.includes(`<p class="detail__lead">${c.detail.howNote}</p>`), `${at}: the note above the steps`);
      assert.ok(block.includes(`<p class="detail__note" data-reveal>${c.detail.diagramNote}</p>`), `${at}: the note with the diagram`);
      assert.ok(!block.includes(c.automation.diagramNote), `${at}: "every diagram"`);
      assert.ok(doc.indexOf('id="overview"') < doc.indexOf(`id="${ENGINE_ANCHOR}"`), `${at}: after the product itself`);
    }
  }
});

test('a detail page ends with its neighbours and the call to action', () => {
  const NEIGHBOURS = { project: relatedProjects, system: relatedSystems, site: relatedSites };
  for (const d of details) {
    const neighbours = NEIGHBOURS[d.kind](db, d.entry);
    for (const lang of LANGS) {
      const doc = unescape(html(d.page, lang));
      const c = db.copy[lang];
      const at = `${lang}/${d.page}`;

      assert.equal(doc.includes('<section class="section" id="more">'), neighbours.length > 0, `${at}: the neighbours section`);
      if (neighbours.length) {
        const block = doc.split('<section class="section" id="more">')[1].split('</section>')[0];
        const heading = { project: c.detail.moreProjects, system: c.detail.moreSystems, site: c.detail.moreSites }[d.kind];
        assert.ok(block.includes(`<h2>${heading}</h2>`), at);
        const links = [...block.matchAll(/<h3 class="card__title"><a href="([^"]*)">([^<]*)<\/a><\/h3>/g)].map((m) => [m[1], m[2]]);
        const linkOf = {
          project: (x) => [projectHref(x, lang), x.name],
          system: (x) => [systemHref(db, x, lang), x.name[lang]],
          site: (x) => [siteHref(x, lang), x.name[lang]],
        }[d.kind];
        assert.deepEqual(links, neighbours.map(linkOf), at);
        assert.ok(!links.some(([to]) => to === pagePath(d.page, lang)), `${at}: links to itself`);
      }

      // A project that shows an engine also leads to the systems built for the
      // audience of that engine, each of which has a page of its own.
      const systems = d.kind === 'project' ? engineNeighbours(db, d.entry) : [];
      assert.equal(doc.includes('<section class="section" id="more-systems">'), systems.length > 0, `${at}: the systems beside its engine`);
      if (systems.length) {
        const block = doc.split('<section class="section" id="more-systems">')[1].split('</section>')[0];
        assert.ok(block.includes(`<h2>${c.detail.moreSystems}</h2>`), at);
        const links = [...block.matchAll(/<h3 class="card__title"><a href="([^"]*)">([^<]*)<\/a><\/h3>/g)].map((m) => [m[1], m[2]]);
        assert.deepEqual(links, systems.map((w) => [pagePath(`automation/${w.id}`, lang), w.name[lang]]), at);
        assert.ok(doc.indexOf('id="more"') < doc.indexOf('id="more-systems"') && doc.indexOf('id="more-systems"') < doc.indexOf('<div class="cta">'), `${at}: order`);
      }

      // A system is an automation offer and ends as the automation page does,
      // a client site as the websites page does; a project ends with the
      // words of the home page, for both offers.
      const last = doc.slice(doc.lastIndexOf('<section'), doc.indexOf('</main>'));
      const closing = { project: c.home, system: c.automation, site: c.showcase }[d.kind];
      assert.ok(last.includes('<div class="cta">') && last.includes(`<h2>${closing.ctaTitle}</h2>`) && last.includes(`<p>${closing.ctaBody}</p>`), `${at}: does not end with the call to action`);
      assert.match(last, new RegExp(`<a class="btn(?: btn--ghost)?" href="${pagePath('contact', lang)}">${c.home.ctaButton}</a>`), `${at}: no button to the contact page`);
      assert.ok(last.includes(`href="${whatsappUrl(db.profile, c.contact.whatsappText)}"`), `${at}: no WhatsApp button`);
      assert.equal(doc.split('<div class="cta">').length - 1, 1, at);
    }
  }

  // Same segment, never itself, and only the sites he built: a project placed
  // on the websites page is not offered under "More websites".
  for (const s of db.showcase.sites) {
    const others = relatedSites(db, s);
    assert.ok(others.length > 0, `${s.id}: alone in its segment`);
    assert.ok(others.every((x) => x.segment === s.segment && x.id !== s.id && db.showcase.sites.includes(x)), s.id);
  }
  // Same group, never itself; same audience, and only what a reader can open.
  const scanner = db.projects.find((p) => p.id === 'smart-scanner');
  assert.ok(relatedProjects(db, scanner).length > 0 && relatedProjects(db, scanner).every((p) => p.group === 'ai' && p.id !== 'smart-scanner'));
  for (const w of db.workflows) {
    for (const other of relatedSystems(db, w)) {
      assert.ok(other.id !== w.id && other.audience.some((a) => w.audience.includes(a)));
      assert.notEqual(systemHref(db, other, 'en'), `/en/automation#${other.id}`, `${w.id}: offers ${other.id}, which has only a card`);
    }
  }
  assert.ok(!relatedSystems(db, db.workflows.find((w) => w.id === 'smart-lead-finder')).some((w) => w.id === 'crm-lead-cleaner'));

  // Beside an engine: same audience, a page of its own, never the engine of another product.
  const byId = (id) => db.projects.find((p) => p.id === id);
  assert.deepEqual(engineNeighbours(db, byId('universal-web-scraper')).map((w) => w.id), ['smart-lead-finder']);
  // Nothing else is built for people who hire. The two systems that work for
  // an applicant are not filed under hiring, so they are not listed beside
  // the product an employer came to see.
  assert.deepEqual(engineNeighbours(db, byId('cv-screener')), []);
  for (const id of ['ai-job-match', 'ai-email-campaign']) assert.ok(!db.workflows.find((w) => w.id === id).audience.includes('hr'), `${id} is filed under hiring`);
  // The daily job search is a system he built for himself. It is filed with
  // the pipelines that collect and score data, and `"neighbour": false` keeps
  // its card off every other page: moved out of hiring without it, the card
  // spread to the foot of four client-facing system pages.
  const jobSearch = db.workflows.find((w) => w.id === 'ai-job-match');
  assert.deepEqual(jobSearch.audience, ['data']);
  assert.equal(jobSearch.neighbour, false);
  assert.deepEqual(db.workflows.filter((w) => w.neighbour === false).map((w) => w.id), ['ai-job-match'], 'another system is kept out of the neighbour lists');
  for (const w of db.workflows) assert.ok(!relatedSystems(db, w).some((x) => x.id === 'ai-job-match'), `${w.id}: offers the job search`);
  for (const p of db.projects) assert.ok(!engineNeighbours(db, p).some((x) => x.id === 'ai-job-match'), `${p.id}: offers the job search`);
  // The flag hides it from others, not others from it: its own page still ends with its neighbours.
  assert.ok(relatedSystems(db, jobSearch).length > 0);
  assert.deepEqual(engineNeighbours(db, byId('khatm')), [], 'a project without an engine has none');
  for (const p of db.projects) {
    for (const w of engineNeighbours(db, p)) {
      assert.ok(hasOwnPage(db, w) && !productOf(db, w), `${p.id}: offers ${w.id}, which has no page of its own`);
      assert.ok(w.audience.some((a) => engineOf(db, p).audience.includes(a)), `${p.id}: ${w.id} is for another audience`);
    }
  }
});

/* A page that only its list page links to is one edit away from being an
   orphan, and a crawler that meets it once has little reason to think it
   matters. Smart Lead Finder was such a page in both languages.

   One page is reached from its list page alone, on purpose: the system with
   `"neighbour": false`. No page written for a client or an employer shows a
   card for the daily job search, so nothing but the automation page may link
   to it. */
test('every detail page is linked from a page other than its list page', () => {
  for (const lang of LANGS) {
    const others = everyPage.filter((p) => p.lang === lang);
    for (const d of details) {
      const address = pagePath(d.page, lang);
      const link = new RegExp(`<a [^>]*href="${address}(?:#[^"]*)?"`);
      const from = others.filter((p) => p.page !== d.page && p.page !== d.parent && link.test(p.html)).map((p) => p.page || 'index');
      if (d.entry.neighbour === false) {
        assert.deepEqual(from, [], `${lang}/${d.page}: a page other than the automation page links to it`);
        assert.ok(link.test(others.find((p) => p.page === d.parent).html), `${lang}/${d.page}: its list page does not link to it`);
        continue;
      }
      assert.ok(from.length > 0, `${lang}/${d.page}: only its list page links to it`);
    }
  }
  // The one that had none: now reached from the products whose engines share its audience.
  for (const lang of LANGS) {
    const to = `href="${pagePath('automation/smart-lead-finder', lang)}"`;
    assert.ok(html('projects/universal-web-scraper', lang).includes(to) && html('projects/smart-scanner', lang).includes(to), lang);
  }
});

test('on a detail page the navigation marks the list page it belongs to, not a page it is not', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const c = db.copy[lang];
      for (const nav of [doc.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0], doc.match(/<nav class="mobile-tabs"[\s\S]*?<\/nav>/)[0]]) {
        assert.ok(!nav.includes('aria-current="page"'), `${lang}/${d.page}: a nav link claims to be this page`);
        // Every link that is marked leads to the list page: one in the header, and in the bar its tab and its place in the sheet.
        const marked = [...nav.matchAll(/<a [^>]*href="([^"]+)"[^>]*aria-current="true"/g)].map((m) => m[1]);
        assert.deepEqual(marked, Array(nav.includes('mobile-tabs') ? 2 : 1).fill(pagePath(d.parent, lang)), `${lang}/${d.page}: ${d.parent} is not marked`);
      }
      assert.ok(doc.includes(`aria-current="true">${c.nav[d.parent]}</a>`));
    }
  }
  // The highlight follows the attribute, whichever value it holds.
  const css = ['layout.css', 'responsive.css', 'rtl.css', 'phone.css'].map((f) => readFileSync(`assets/css/${f}`, 'utf8')).join('\n');
  assert.ok(!css.includes("[aria-current='page']"), 'a style still asks for aria-current="page" only');
  assert.match(css, /\.site-nav a\[aria-current\]/);
  // The tab of the page or of its section, and "More" for the pages it holds.
  assert.match(css, /\.mobile-tabs \.tab:is\(\[aria-current\], \.is-here\)/);
  assert.match(css, /\.sheet__pages a\[aria-current\]/);
  // The bar has one description: the seven links it once had are gone from the older sheets.
  for (const f of ['layout.css', 'responsive.css', 'rtl.css']) assert.ok(!/\.mobile-tabs a\b/.test(readFileSync(`assets/css/${f}`, 'utf8')), `${f} still lays out the old tab bar`);
});

/* "المُشغّل" is the company that runs a phone network to a Saudi reader, and
   "Webhook" says nothing to the owner of a shop. The label and what follows
   it read as one sentence, and a word of the trade never comes first. */
test('what starts a system is said in words its reader has', () => {
  assert.equal(db.copy.ar.ui.trigger, 'يبدأ عند');
  for (const w of db.workflows) {
    assert.ok(!/^Webhook/.test(w.trigger.ar), `${w.id}: "${w.trigger.ar}"`);
    if (w.audience.includes('shops')) for (const lang of LANGS) assert.ok(!/webhook/i.test(w.trigger[lang]), `${w.id}: "${w.trigger[lang]}"`);
  }
  const shown = servicePages(db).filter((d) => d.parent === 'automation').flatMap((d) => serviceProofs(db, d)).filter((p) => p.kind === 'system');
  assert.ok(shown.length > 0);
  for (const p of shown) for (const lang of LANGS) assert.ok(!/webhook/i.test(p.entry.trigger[lang]), `${p.id}, on a page for shop owners: "${p.entry.trigger[lang]}"`);
});

/* Arabic letters have no italic: a browser slants them, and they read as a
   fault of the page. */
test('no Arabic is slanted', () => {
  assert.match(readFileSync('assets/css/base.css', 'utf8').replace(/\r\n/g, '\n'), /\n:lang\(ar\) :is\(em, i, cite\) \{ font-style: normal; \}/);
});

/* Five links called "Visit the site" on one page, and a code that a screen
   reader spells with no word of what it is. */
test('a link and a code say what they belong to when they are heard on their own', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const work = unescape(html('work', lang));
    for (const x of db.credentials.filter((k) => k.credentialId)) assert.ok(work.includes(`<span class="cred__id"><span class="visually-hidden">${c.ui.credentialId}: </span>${x.credentialId}</span>`), `${lang}: ${x.credentialId}`);
    for (const d of [...detailPages(db), ...servicePages(db)]) {
      const names = [...unescape(html(d.page, lang)).matchAll(new RegExp(`<a class="btn[^>]*>${c.ui.visitSite}([^<]*(?:<span[^>]*>[^<]*</span>)*)</a>`, 'g'))].map((m) => m[1]);
      assert.equal(new Set(names).size, names.length, `${lang}/${d.page}: ${names.length} links with one name`);
    }
  }
});

/* A part of a page is an item of a grid, and a grid column grows to the
   longest thing in it that does not wrap. The address in the bar of a
   screenshot is such a line, and three sites have an address long enough to
   push the whole page sideways on a small phone. */
test('no part of a detail page can set the width of the page', () => {
  const css = readFileSync('assets/css/detail.css', 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const parts = new Set();
  for (const lang of LANGS) {
    for (const d of detailPages(db)) {
      const body = html(d.page, lang).split('<div class="detail">')[1];
      for (const [, cls] of (body ?? '').split('</section>')[0].matchAll(/<(?:figure|section|div) class="(shots|canvas-shot|detail__part)\b/g)) parts.add(cls);
    }
  }
  assert.ok(parts.has('shots') && parts.has('detail__part'), [...parts].join(', '));
  for (const cls of parts) assert.match(css.split(`\n.${cls} {`)[1]?.split('}')[0] ?? '', /min-inline-size: 0;/, `.${cls}`);
});

/* ------------------------------------------------ everything that links */

test('every card on the list pages leads to its detail page, by its name and by a short link', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const projects = unescape(html('projects', lang));
    for (const p of db.projects) {
      const card = projects.split(` id="${p.id}">`)[1]?.split('</article>')[0];
      assert.ok(card, `${lang}: the card of ${p.id} lost its id`);
      const to = pagePath(`projects/${p.id}`, lang);
      // An h2: the list has no other heading between the page's h1 and its cards.
      assert.ok(card.includes(`<h2 class="card__title"><a href="${to}">${p.name}</a></h2>`), `${lang}: ${p.id} title`);
      assert.ok(card.includes(`<a class="btn btn--ghost" href="${to}">${c.ui.details}<span class="visually-hidden">: ${p.name}</span></a>`), `${lang}: ${p.id} details link`);
    }

    const automation = unescape(html('automation', lang));
    for (const w of db.workflows) {
      const card = automation.split(`class="card system${w.featured ? ' card--featured' : ''}" id="${w.id}">`)[1]?.split('</article>')[0];
      assert.ok(card, `${lang}: the card of ${w.id} lost its id`);
      const product = productOf(db, w);
      const to = hasOwnPage(db, w) ? pagePath(`automation/${w.id}`, lang) : product ? `${pagePath(`projects/${product.id}`, lang)}#${ENGINE_ANCHOR}` : null;
      if (to) {
        assert.equal(systemHref(db, w, lang), to);
        assert.ok(card.includes(`<h3 class="card__title"><a href="${to}">${w.name[lang]}</a></h3>`), `${lang}: ${w.id} title`);
        assert.ok(card.includes(`<a class="btn btn--ghost" href="${to}">${c.ui.details}<span class="visually-hidden">: ${w.name[lang]}</span></a>`), `${lang}: ${w.id} details link`);
      } else {
        // Nothing more to read than this card: no link that leads back to it.
        assert.ok(card.includes(`<h3 class="card__title">${w.name[lang]}</h3>`), `${lang}: ${w.id}`);
        assert.ok(!card.includes(c.ui.details), `${lang}: ${w.id} offers details it does not have`);
        assert.equal(systemHref(db, w, lang), `${pagePath('automation', lang)}#${w.id}`);
      }
    }

    const showcase = unescape(html('showcase', lang));
    for (const s of db.showcase.sites) {
      const card = showcase.split(` id="${s.id}" data-reveal>`)[1]?.split('\n</li>')[0];
      assert.ok(card, `${lang}: the card of ${s.id} lost its id`);
      const to = pagePath(`showcase/${s.id}`, lang);
      assert.equal(siteHref(s, lang), to);
      assert.ok(card.includes(`<h3 class="card__title"><a href="${to}">${s.name[lang]}</a></h3>`), `${lang}: ${s.id} title`);
      assert.ok(card.includes(`<a class="btn btn--ghost" href="${to}">${c.ui.details}<span class="visually-hidden">: ${s.name[lang]}</span></a>`), `${lang}: ${s.id} details link`);
    }
  }
});

test('the sitemap, the llms files and the API all name every detail page', () => {
  const sitemap = files.get('sitemap.xml');
  const short = buildLlmsTxt(db);
  const full = buildLlmsFullTxt(db);
  const api = buildApiProjects(db);

  // Every page meant for search in both languages, then the copies of other sites that are meant to be found.
  assert.equal((sitemap.match(/<url>/g) ?? []).length, (PAGES.length + FOOTER_PAGES.length + details.length + services.length - unlisted.size) * LANGS.length + hostedEntries(db.hosting).length);
  assert.ok(!sitemap.includes('.html'));

  const section = short.slice(short.indexOf('## A page for each project, system and website'), short.indexOf('## Projects'));
  assert.ok(short.indexOf('## Start here') < short.indexOf('## A page for each project, system and website'));
  assert.equal(section.split('\n').filter((l) => l.startsWith('- [')).length, details.length);

  for (const d of details) {
    for (const lang of LANGS) {
      const address = `${site}${pagePath(d.page, lang)}`;
      assert.equal(sitemap.split(`<loc>${address}</loc>`).length - 1, unlisted.has(d.page) ? 0 : 1, `sitemap: ${address}`);
    }
    // The file agents are sent to names the English address, the name and what it is.
    const en = `${site}${pagePath(d.page, 'en')}`;
    assert.ok(section.includes(`- [${detailName(d, 'en')}](${en}): ${detailHeadline(d, 'en')}\n`), `llms.txt: ${d.page}`);
    assert.ok(full.includes(`**Page.** ${en}\n`), `llms-full.txt: ${d.page}`);

    const row = { project: api.projects, system: api.workflows, site: api.showcase }[d.kind].find((x) => x.id === d.id);
    assert.deepEqual(row.page, { en, ar: `${site}${pagePath(d.page, 'ar')}` }, `api: ${d.page}`);
  }
  // A site's page is its own, on this domain, whatever its copy asked of AI
  // crawlers: the files hand out the page, and the address of a closed copy stays out.
  const closed = db.showcase.sites.filter((s) => api.showcase.find((x) => x.id === s.id).url === null);
  assert.ok(closed.length > 0, 'no copy is closed to AI crawlers, so that part is not exercised');
  for (const s of closed) {
    assert.ok(full.includes(`**Page.** ${site}${pagePath(`showcase/${s.id}`, 'en')}\n`), s.id);
    assert.ok(!full.includes(s.url) && !short.includes(s.url), `${s.id}: the address of a closed copy is handed out`);
  }
  // No priority: Google ignores it. A detail page is dated like any other.
  assert.ok(!sitemap.includes('<priority>'));
  assert.match(sitemap, /<loc>[^<]*\/projects\/khatm<\/loc>(?:(?!<\/url>)[\s\S])*<lastmod>2026-11-15<\/lastmod>/);

  // A workflow shown on its product's page names that page; one with only a card, the card.
  const row = (id) => api.workflows.find((x) => x.id === id).page.en;
  assert.equal(row('cv-screener'), `${site}/en/projects/cv-screener#${ENGINE_ANCHOR}`);
  assert.equal(row('crm-lead-cleaner'), `${site}/en/automation#crm-lead-cleaner`);
  assert.ok(full.includes(`**Page.** ${site}/en/projects/universal-web-scraper#${ENGINE_ANCHOR}\n`));
  assert.ok(!full.includes('/en/automation#crm-lead-cleaner'), 'a card is not a page to send a reader to');
  assert.ok(!short.includes('undefined') && !full.includes('undefined'));
});

/* ---------------------------------------------- nothing gets in the way */

/* Three ways a detail page can be taken out of search without anyone
   meaning to: a redirect rule that answers before the file, a noindex, and a
   canonical that hands the page's place to the list. */
test('no redirect, noindex or borrowed canonical stands between a detail page and a search', () => {
  const redirects = readFileSync('_redirects', 'utf8');
  assert.deepEqual(checkRedirects(redirects), []);
  const rules = [
    '/projects/*  /projects  302',
    '/automation/*  /automation  301',
    '/en/projects/*  /en/projects  301',
    '/en/automation/unified-inbox  /en/automation  302',
    // The language written as a placeholder or as a splat answers for the same pages.
    '/:lang/projects/*  /:lang/projects  301',
    '/:lang/automation/:id  /:lang/automation  302',
    '/*/automation/*  /automation  301',
    '/*/projects/khatm  /projects  301',
    '/showcase/*  /showcase  301',
    '/en/showcase/aya-rady  /en/showcase  302',
    '/:lang/showcase/:id  /:lang/showcase  302',
  ];
  for (const rule of rules) {
    const problems = checkRedirects(`${rule}\n${redirects}`);
    assert.ok(problems.some((p) => p.includes(rule.split(/\s+/)[0])), `"${rule}" went unnoticed`);
  }
  // The list pages themselves, and the old /ar/ tree, are not under a generated folder.
  assert.deepEqual(checkRedirects(`${redirects}\n/projects  /en/projects  302\n/showcase  /en/showcase  302\n`), []);
  assert.deepEqual(checkRedirects(`${redirects}\n/assets/img/showcase/*  /  301\n`), []);
  assert.deepEqual(checkRedirects(`${redirects}\n/:lang/projects  /projects  302\n/sites/x/projects/*  /sites/x  301\n`), []);

  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      // Only the page of a site whose copy is kept out of search carries noindex (see below).
      assert.equal(/noindex/.test(doc), unlisted.has(d.page), `${lang}/${d.page}: noindex`);
      const canonical = doc.match(/<link rel="canonical" href="([^"]*)">/)[1];
      assert.equal(canonical, `${site}${pagePath(d.page, lang)}`);
      assert.notEqual(canonical, `${site}${pagePath(d.parent, lang)}`, `${lang}/${d.page}: the canonical is the list page`);
      assert.ok(!doc.includes('http-equiv="refresh"'), `${lang}/${d.page}: redirects away`);
    }
  }
});

/* A copy kept out of search (`index: false` in data/hosting.json) is a client
   who has not said yes to being found on Google at this domain. The page
   about that site, titled with the client's name, would rank for the name
   all the same, so it follows the copy: noindex, follow, and no sitemap
   entry. It stays a page of its own, reached from the list. Both ways are
   held: a copy meant to be found, or no copy here at all, leaves the page open.
   A site on its owner's domain that still asks search engines to stay out says
   so in its own entry (`index: false`), and its page waits for it. */
test('a site page follows the indexing decision of its site, in both directions', () => {
  const sitemap = files.get('sitemap.xml');
  for (const d of details.filter((x) => x.kind === 'site')) {
    const copy = copyOfSite(db, d.entry);
    const open = copy ? copy.index !== false : d.entry.index !== false;
    assert.equal(detailIndexable(db, d), open, d.page);
    if (copy) assert.equal(`${db.hosting.domain.replace(/\/$/, '')}/${copy.path}/`, d.entry.url, `${d.page}: matched to the wrong copy`);
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const address = `${site}${pagePath(d.page, lang)}`;
      const robots = [...doc.matchAll(/<meta name="robots" content="([^"]*)">/g)].map((m) => m[1]);
      assert.deepEqual(robots, [open ? ROBOTS_INDEXABLE : ROBOTS_NOINDEX], `${at}: copy ${copy ? `index ${copy.index}` : 'none'}`);
      assert.equal(sitemap.includes(`<loc>${address}</loc>`), open, `${at}: the sitemap`);
      // Everything else stays: its address, its language links, og:url, and the way to it from the list.
      assert.deepEqual([...doc.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]), [address], `${at}: canonical`);
      assert.deepEqual(Object.keys(alternatesOf(doc)).sort(), ['ar', 'en', 'x-default'], `${at}: hreflang`);
      assert.equal(metaOf(doc, 'og:url'), address, `${at}: og:url`);
      assert.ok(html('showcase', lang).includes(`href="${pagePath(d.page, lang)}"`), `${at}: the list no longer links to it`);
    }
  }
  assert.deepEqual([...unlisted].sort(), [
    'showcase/alhemaya-alkamela',
    'showcase/arabian-access',
    'showcase/ayman-alawwad',
    'showcase/hamad-al-thiapi',
    'showcase/karam',
    'showcase/mazen-alobaidi',
    'showcase/othman-almashaqba',
    'showcase/prestige-vip-tailor',
    'showcase/salam-aksimi',
    'showcase/saudi-brothers-hajj',
    'showcase/tawheed-malkat',
  ]);
  // A site with no copy here (its own domain or subdomain) is open, and so is a copy whose decision is still to be confirmed.
  for (const id of ['alaa-tofi', 'gambit-tournaments']) {
    const own = details.find((d) => d.id === id);
    assert.equal(copyOfSite(db, own.entry), undefined, id);
    assert.ok(detailIndexable(db, own), id);
    // While such a site is itself closed to search, the line in its entry keeps its page closed too.
    assert.equal(detailIndexable(db, { ...own, entry: { ...own.entry, index: false } }), false, id);
  }
  assert.ok(details.some((d) => d.kind === 'site' && copyOfSite(db, d.entry)?.todo && detailIndexable(db, d)), 'a pending copy that is meant to be found');

  // The rule on every value of the decision, and on a project or a system, which no copy decides.
  const aya = details.find((d) => d.id === 'aya-rady');
  const decided = (index) => ({ ...db, hosting: { ...db.hosting, sites: db.hosting.sites.map((s) => (s.path === 'sites/aya-rady' ? { ...s, index } : s)) } });
  assert.equal(detailIndexable(decided(false), aya), false);
  assert.equal(detailIndexable(decided(true), aya), true);
  assert.equal(detailIndexable(decided('root-only'), aya), true);
  assert.equal(detailIndexable({ ...db, hosting: { ...db.hosting, sites: [] } }, aya), true);
  for (const d of details.filter((x) => x.kind !== 'site')) assert.ok(detailIndexable(decided(false), d), d.page);
  // Opening a copy opens its page, closing one closes it: the head and the sitemap follow one answer.
  const closed = buildSite({ ...decided(false), build: db.build });
  assert.ok(closed.get(pageFile('showcase/aya-rady', 'en')).includes(`<meta name="robots" content="${ROBOTS_NOINDEX}">`));
  assert.ok(!closed.get('sitemap.xml').includes(`<loc>${site}${pagePath('showcase/aya-rady', 'en')}</loc>`));
  assert.ok(!(pagePath('showcase/aya-rady', 'en') in JSON.parse(closed.get('scripts/lastmod.json'))), 'a page out of search is dated');
});

test('a detail page keeps the content rules of the whole site', () => {
  for (const d of details) {
    for (const lang of LANGS) {
      const doc = html(d.page, lang);
      const at = `${lang}/${d.page}`;
      const readable = doc.replace(/<script(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
      assert.ok(!readable.includes('—'), `${at}: an em dash`);
      assert.ok(!/ZATCA|Receipt Scanner|github\.io/i.test(doc), `${at}: something that is kept off the site`);
      assert.deepEqual(alessaProblems(doc), [], at);
      assert.ok(!/\bTODO\b|>undefined<|href="(null|undefined|)"/.test(doc), `${at}: a placeholder`);
      assert.ok(!/\bagency\b|وكالة|شركة تصميم/i.test(`${titleOf(doc)} ${descriptionOf(doc)}`), `${at}: he is one person`);
      // External links open in a new tab, safely.
      for (const [tag] of doc.matchAll(/<a\s[^>]*href="https?:\/\/[^"]+"[^>]*>/g)) assert.match(tag, /target="_blank" rel="[^"]*noopener/, at);
    }
  }
  // The new labels are words, never figures: a number comes from the data.
  for (const lang of LANGS) {
    const c = db.copy[lang];
    for (const s of [...Object.values(c.detail), c.ui.details, c.ui.breadcrumb, c.ui.canvasOf, c.ui.canvasAlt, c.ui.visitPlay, c.ui.navMain, c.ui.navTabs, c.ui.allProjects, c.ui.allSystems, c.ui.allSites, c.ui.workflowUnit]) {
      assert.ok(!/\d/.test(s.replace(/n8n/g, '')) && !s.includes('—'), `${lang}: "${s}"`);
    }
  }
});

/* ----------------------------------------------------------- link text */

/* Read out of context, a link should still say where it goes. */
test('link text names the thing it leads to', () => {
  for (const lang of LANGS) {
    const c = db.copy[lang];

    // A client site is linked by its name to its own page, and its live
    // address by the button, whose new-tab hint stays for a screen reader.
    const showcase = unescape(html('showcase', lang));
    for (const s of db.showcase.sites) {
      const card = showcase.split(` id="${s.id}" data-reveal>`)[1].split('\n</li>')[0];
      const title = card.match(/<h3 class="card__title">([\s\S]*?)<\/h3>/)[1];
      assert.equal(title, `<a href="${siteHref(s, lang)}">${s.name[lang]}</a>`, `${lang}: ${s.id}`);
      const visit = `<a class="btn" href="${s.url}" target="_blank" rel="noopener noreferrer">${c.ui.visitSite}<span class="visually-hidden">: ${s.name[lang]}</span><span class="visually-hidden"> (${c.ui.opensInNewTab})</span></a>`;
      if (s.url) {
        assert.ok(card.includes(visit), `${lang}: ${s.id}: the button to the site on its card`);
        const hero = unescape(html(`showcase/${s.id}`, lang).match(/<section class="hero">[\s\S]*?<\/section>/)[0]);
        assert.ok(hero.includes(visit), `${lang}: ${s.id}: the button to the site on its page`);
      }
      else assert.ok(card.includes(`<span class="note-private">${c.ui.privateSite}</span>`), `${lang}: ${s.id} has no public address to link`);
    }
    const lab = db.showcase.lab;
    assert.ok(showcase.includes(`<h3 class="card__title"><a href="${lab.url}" target="_blank" rel="noopener noreferrer">${lab.name[lang]}<span class="visually-hidden">`), `${lang}: the lab`);

    // The link to a canvas says whose canvas it is.
    assert.match(c.ui.canvasOf, /\{name\}/);
    const pages = [html('automation', lang), ...details.map((d) => html(d.page, lang))].map(unescape);
    const links = pages.flatMap((doc) => [...doc.matchAll(/<a class="canvas-open"[^>]*data-dialog-open="canvas-([^"]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]));
    assert.ok(links.length >= db.workflows.filter((w) => w.canvas).length * 2);
    for (const [id, text] of links) {
      const w = db.workflows.find((x) => x.id === id);
      assert.equal(text, c.ui.canvasOf.replace('{name}', w.name[lang]), `${lang}: the canvas link of ${id}`);
    }

    // The links beside the home page headings say what is behind them.
    const home = unescape(html('', lang));
    const more = (id) => home.split(`<section class="section" id="${id}">`)[1].split('</section>')[0].match(/<a class="section__more" href="([^"]*)">([^<]*)</).slice(1);
    assert.deepEqual(more('featured'), [pagePath('projects', lang), c.ui.allProjects]);
    assert.deepEqual(more('projects'), [pagePath('projects', lang), c.ui.allProjects]);
    assert.deepEqual(more('automation'), [pagePath('automation', lang), c.ui.allSystems]);
    assert.deepEqual(more('showcase'), [pagePath('showcase', lang), c.ui.allSites]);

    // A button on a home card says what it opens, and the name follows for
    // anyone who hears it out of context: the project page, or the details
    // of a system that has a page of its own.
    const named = (label, to, name) => `<a class="btn btn--ghost" href="${to}">${label}<span class="visually-hidden">: ${name}</span></a>`;
    const featured = db.projects.find((p) => p.featured);
    assert.ok(home.includes(named(c.ui.viewProject, projectHref(featured, lang), featured.name)), `${lang}: the featured card`);
    const kinds = new Set();
    for (const w of db.workflows.slice(0, 3)) {
      const product = productOf(db, w);
      kinds.add(product ? 'project' : 'system');
      const button = product ? named(c.ui.viewProject, systemHref(db, w, lang), product.name) : named(c.ui.details, systemHref(db, w, lang), w.name[lang]);
      assert.ok(home.includes(button), `${lang}: the button of ${w.id} does not say what it opens`);
    }
    assert.deepEqual([...kinds].sort(), ['project', 'system'], 'both kinds of button are on the home page');
    assert.ok(!home.includes(`>${c.ui.viewProject}</a>`) && !home.includes(`>${c.ui.details}</a>`), `${lang}: a button that names nothing`);

    // The automation page is called by one name. The home section that leads
    // to it names what is in it, beside the link "All systems".
    const heading = home.split('<section class="section" id="automation">')[1].match(/<a class="section__titlelink" href="([^"]*)">([^<]*)</).slice(1);
    assert.deepEqual(heading, [pagePath('automation', lang), c.home.automationLabel]);
  }
  assert.deepEqual([db.copy.en.home.automationLabel, db.copy.ar.home.automationLabel], ['Automation systems', 'أنظمة الأتمتة']);
  for (const [path, doc] of files) if (path.endsWith('.html')) assert.ok(!/Automation Lab|مختبر الأتمتة/.test(doc), `${path}: the old name of the automation page`);
  assert.deepEqual([db.copy.en.ui.allProjects, db.copy.en.ui.allSystems, db.copy.en.ui.allSites], ['All projects', 'All systems', 'All websites']);
  assert.ok(!('seeAll' in db.copy.en.ui) && !('seeAll' in db.copy.ar.ui), 'a link that only says "see all" is back');
  for (const [, doc] of files) if (typeof doc === 'string') assert.ok(!/>See all<|>عرض الكل</.test(doc));
});

/* The line under "Automation systems" on the home page said "not demos" of
   a collection in which most systems are built and tested, not running. It
   now speaks of what runs today, and the cards under it are held to that:
   they are the first entries of data/workflows.json, so a system that is
   only built must not be moved to the top without the sentence changing. */
test('the home page says "in production" only above systems that are running', () => {
  const running = ['live', 'client'];
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const section = unescape(html('', lang)).split('<section class="section" id="automation">')[1].split('</section>')[0];
    assert.ok(section.includes(c.home.automationLead), `${lang}: the lead is not in the section`);
    const shown = db.workflows.filter((w) => section.includes(`<h3 class="card__title"><a href="${systemHref(db, w, lang)}">${w.name[lang]}</a></h3>`));
    assert.equal(shown.length, (section.match(/<article /g) ?? []).length, `${lang}: a card that is not a system of the data`);
    assert.ok(shown.length > 0, `${lang}: no card under the lead`);
    for (const w of shown) assert.ok(running.includes(w.status), `${lang}: ${w.id} is "${w.status}", and the line above it says it runs in production`);
    assert.ok(!/not demos|replaced work|لا عروضاً|حلّ محلّ/.test(c.home.automationLead), `${lang}: the lead speaks of the whole collection again`);
  }
  assert.match(db.copy.en.home.automationLead, /run in production today/);
  assert.match(db.copy.ar.home.automationLead, /تعمل فعلاً اليوم/);
  // Why the old sentence could not stay: not everything "All systems" leads to is running.
  assert.ok(db.workflows.some((w) => !running.includes(w.status)));
});

/* Smart Scanner is in private beta, and his CV says so. The site called its
   pipeline "Live" and "the production pipeline", and a hiring reader set the
   two side by side. Where the product stands is one claim, the status of its
   engine, and every place that speaks of it reads that claim: the chip on the
   automation page and on the product's page, the button to its address, the
   llms files and the API. Mark the pipeline live again only when the product
   leaves its private beta, and the CV with it. */
test('Smart Scanner reads as private beta everywhere, as his CV says', () => {
  const p = db.projects.find((x) => x.id === 'smart-scanner');
  const w = engineOf(db, p);
  assert.equal(w.id, 'smart-scanner-pipeline');
  assert.equal(w.status, 'beta', 'Smart Scanner is in private beta; its pipeline is not live');
  assert.equal(productStatus(db, p), 'beta');
  assert.deepEqual([db.copy.en.ui.status.beta, db.copy.ar.ui.status.beta], ['Private beta', 'نسخة تجريبية خاصة']);
  // Nothing written about it calls it live or in production in either language.
  const about = JSON.stringify([w.kind, w.summary, w.highlights, w.outcome, p.tagline, p.built, p.role, p.context]);
  assert.ok(!/production|\blive\b|launched|إنتاج|يعمل الآن|أُطلق/i.test(about), 'Smart Scanner is called live or in production');

  for (const lang of LANGS) {
    const c = db.copy[lang];
    const chip = `<span class="status status--beta">${c.ui.status.beta}</span>`;
    const card = unescape(html('automation', lang)).split(`id="${w.id}">`)[1].split('</article>')[0];
    assert.ok(card.includes(chip), `${lang}: the card on the automation page`);
    const page = unescape(html(`projects/${p.id}`, lang));
    const engine = page.split(`<section class="section" id="${ENGINE_ANCHOR}">`)[1].split('</section>')[0];
    assert.ok(engine.includes(chip) && !engine.includes('status--live'), `${lang}: the automation behind it`);
    // The button to its address says what is there, on its page, its card and the home page.
    const button = `href="${p.url}" target="_blank" rel="noopener noreferrer">${c.ui.visitBeta}<`;
    assert.ok(page.match(/<section class="hero">[\s\S]*?<\/section>/)[0].includes(button), `${lang}: the button on its page`);
    for (const where of ['', 'projects']) {
      const doc = unescape(html(where, lang));
      assert.ok(doc.includes(button), `${lang}/${where}: the button`);
      assert.ok(!doc.includes(`href="${p.url}" target="_blank" rel="noopener noreferrer">${c.ui.visitLive}<`), `${lang}/${where}: called a live site`);
    }
  }

  const full = buildLlmsFullTxt(db);
  const section = full.split(`### ${p.name} (`)[1].split('\n### ')[0];
  assert.ok(section.includes(`**${db.copy.en.ui.status.beta}.** ${p.url}`) && !section.includes('**Live.**'), 'llms-full.txt: the product');
  const system = full.split(`### ${w.name.en} (`)[1].split('\n### ')[0];
  assert.ok(system.includes(` · ${db.copy.en.ui.status.beta} · `), 'llms-full.txt: the pipeline');
  assert.ok(buildLlmsTxt(db).includes(`- ${w.name.en} (${w.year}, ${db.copy.en.ui.status.beta}): `), 'llms.txt');
  assert.equal(buildApiProjects(db).workflows.find((x) => x.id === w.id).status, 'beta', 'api/projects.json');
});

/* Every status a system may carry is drawn as a chip of its own and named
   in the legend of the automation page, from the most proven to the least. */
test('every status has a chip style and a place in the legend, in order', () => {
  const css = readFileSync('assets/css/gallery.css', 'utf8');
  for (const s of STATUSES) assert.match(css, new RegExp(`\\.status--${s} \\{`), `no chip style for "${s}"`);
  for (const lang of LANGS) {
    const c = db.copy[lang];
    const legend = unescape(html('automation', lang)).match(/<ul class="legend">[\s\S]*?<\/ul>/)[0];
    const at = STATUSES.map((s) => legend.indexOf(`<span class="status status--${s}">${c.ui.status[s]}</span>`));
    assert.ok(at.every((i, k) => i > 0 && (k === 0 || i > at[k - 1])), `${lang}: the legend names ${STATUSES.join(', ')} in that order`);
  }
});

/* GoldenTag is a product he coordinated while others wrote the code, and
   Circle is a client's website he made readable to search engines and AI
   assistants without building it. Each page prints that role, so its node says
   "contributor"; every other entry is his own build. Another entry of the
   kind is a decision, made here. */
test('only work on something he did not build names him as a contributor', () => {
  assert.deepEqual(db.projects.filter((p) => p.credit).map((p) => [p.id, p.credit]), [['circle', 'contributor'], ['goldentag', 'contributor']]);
  // The file an assistant reads makes the same difference as the page.
  for (const p of db.projects) {
    const part = buildLlmsFullTxt(db, 'en').split(`\n### ${p.name} (`)[1].split('\n### ')[0];
    assert.equal(part.includes('**What he did.** '), p.credit === 'contributor', p.id);
    assert.equal(part.includes('**What he built.** '), p.credit !== 'contributor', p.id);
  }
  assert.equal(db.projects.find((p) => p.id === 'goldentag').role.en, 'Project coordinator');
  // The page of a site he did not build says what he did, and never says
  // he built or designed the site.
  const circle = db.projects.find((p) => p.id === 'circle');
  const said = [circle.headline, circle.tagline, circle.role, circle.built, circle.problem];
  for (const x of said) assert.ok(!/\bI (?:built|designed|made|created) (?:the|its|this|their) (?:web)?site\b/i.test(x.en), `en: ${x.en}`);
  for (const x of said) assert.ok(!/(?:بنيت|صمّمت|أنشأت) (?:الموقع|موقع النادي|موقعهم)/.test(x.ar), `ar: ${x.ar}`);
  assert.ok(db.workflows.every((w) => !w.credit), 'a system is his own build');
});

/* The rule reaches the copy, not only the headings. The engines of CV
   Screener and Universal Web Scraper carried Arabic names of their own, so
   the Arabic page of a product called it by a second name. Wherever the
   English of a pair names a product, the Arabic names it by the same letters. */
test('wherever the English names a product, the Arabic keeps the same name', () => {
  const names = db.projects.map((p) => p.name);
  const pairs = [];
  const pair = (at, en, ar) => {
    if (Array.isArray(en) && Array.isArray(ar) && en.length === ar.length) en.forEach((x, i) => pair(`${at}[${i}]`, x, ar[i]));
    else if (typeof en === 'string' && typeof ar === 'string') pairs.push({ at, en, ar });
  };
  // The data: every { en, ar } object, wherever it sits.
  const walk = (node, at) => {
    if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${at}[${x?.id ?? i}]`));
    else if (node && typeof node === 'object') {
      if ('en' in node && 'ar' in node) pair(at, node.en, node.ar);
      else for (const [key, value] of Object.entries(node)) walk(value, `${at}.${key}`);
    }
  };
  for (const part of ['profile', 'experience', 'projects', 'workflows', 'showcase', 'credentials', 'testimonials', 'skills', 'caseStudy']) walk(db[part], part);
  // The copy: two trees with the same keys.
  const twin = (en, ar, at) => {
    if (en && typeof en === 'object' && !Array.isArray(en)) for (const key of Object.keys(en)) twin(en[key], ar?.[key], `${at}.${key}`);
    else pair(at, en, ar);
  };
  twin(db.copy.en, db.copy.ar, 'copy');

  assert.ok(pairs.length > 500, `only ${pairs.length} pairs were read, so this proves little`);
  const dropped = pairs.flatMap(({ at, en, ar }) => names.filter((name) => en.includes(name) && !ar.includes(name)).map((name) => `${at}: "${name}"`));
  assert.deepEqual(dropped, []);
  // The three engines a product names are among the pairs read.
  for (const p of db.projects.filter((x) => x.workflow)) {
    const engine = db.workflows.find((w) => w.id === p.workflow);
    assert.ok(engine.name.en.includes(p.name) && engine.name.ar.includes(p.name), `${engine.id}: the engine of ${p.name} does not carry its name in both languages`);
  }
});
