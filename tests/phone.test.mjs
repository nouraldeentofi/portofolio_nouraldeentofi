/**
 * The phone layout, held where a photo of the page cannot hold it.
 *
 * Most visitors open the site on a phone. What is tested here are the few
 * rules of the stylesheets that make it work under a thumb, and that nobody
 * would miss until a visitor does.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadDb } from '../scripts/lib/load.mjs';
import { LANGS, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildSite, pageFile, sitePages } from '../scripts/lib/site.mjs';

const db = { ...loadDb('data'), build: { modified: '2026-12-29T00:00:00+03:00' } };
const files = buildSite(db);
/** Every page a visitor can open in both languages, the 404 among them. */
const everyPage = LANGS.flatMap((lang) => [...sitePages(db), '404'].map((page) => ({ lang, page, at: `${lang}/${page || 'index'}`, doc: files.get(pageFile(page, lang)) })));

/** A stylesheet without its comments, and with one kind of line end. */
const sheet = (name) => readFileSync(`assets/css/${name}.css`, 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const phone = sheet('phone');
/** What the phone sheet says for one selector: the first rule that is headed by it alone. */
const rule = (selector) => phone.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';

/* A laptop has to look the same whatever is done for the phone. The rules of
   the phone stand in a sheet of their own, and its link says how wide a window
   it is for, so none of them can reach a wider one. */
test('the phone has a stylesheet of its own, loaded last and for a phone only', () => {
  for (const { at, doc } of everyPage) {
    const links = [...doc.matchAll(/<link rel="stylesheet" href="([^"]+)"([^>]*)>/g)];
    const [last] = links.slice(-1);
    assert.match(last[1], /^\/assets\/css\/phone\.css\?v=[0-9a-f]{8}$/, `${at}: the last stylesheet is ${last[1]}`);
    assert.equal(last[2], ' media="(max-width: 767px)"', at);
    assert.equal(links.filter((l) => l[1].includes('phone.css')).length, 1, at);
  }
});

/* The tab bar lies over the foot of the page. A link reached with the
   keyboard is scrolled to the edge of the page, which is behind the bar
   unless the page counts it (WCAG 2.4.11). A laptop zoomed in is a phone. */
test('what has focus is never behind the tab bar', () => {
  const room = 'calc(var(--tabs) + env(safe-area-inset-bottom, 0px) + var(--consent-space, 0px))';
  assert.match(rule(':root'), /--tabs: \d+px;/);
  assert.ok(rule('html').includes(`scroll-padding-block-end: ${room};`), rule('html'));
  assert.ok(rule('body').includes(`padding-block-end: ${room};`), rule('body'));
});

/* Two lines of Arabic stood 1.85 of the type size apart on a phone, because
   base.css sets that on every Arabic element and the phone's own setting on
   the body reached none of them. It is what made the text feel big. */
test('Arabic text takes the line height of the phone, not the one of the laptop', () => {
  assert.match(rule(':lang(ar)'), /line-height: inherit;/);
  const [, line] = rule('html:lang(ar) body').match(/line-height: ([\d.]+);/) ?? [];
  assert.ok(Number(line) >= 1.6 && Number(line) <= 1.7, `the Arabic line is ${line}`);
});

/** A colour of the tokens as [r, g, b, a]. */
function colour(value) {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1);
  return value.match(/^rgba\(([^)]+)\)$/)[1].split(',').map(Number);
}
const token = (css, name) => css.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
const over = ([r, g, b, a], ground) => [r, g, b].map((v, i) => v * a + ground[i] * (1 - a));
const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('the small grey text of a phone can be read, by day and by night, on every ground of the page', () => {
  const tokens = sheet('tokens');
  const night = tokens.split(":root[data-theme='dark'] {")[1];
  for (const [theme, grounds, selector] of [['day', tokens.split(":root[data-theme='dark'] {")[0], ':root'], ['night', night, ":root[data-theme='dark']"]]) {
    for (const ground of ['bg', 'panel', 'raised']) {
      const under = colour(token(grounds, ground));
      const text = over(colour(token(rule(selector), 'faint')), under);
      assert.ok(contrast(text, under) >= 4.5, `${theme}, on ${ground}: ${contrast(text, under).toFixed(2)}`);
    }
  }
});

/* ------------------------------------------------ what folds on a phone */

/** Every fold of a page, as [its label, what it holds]. */
const foldsOf = (doc) => [...doc.matchAll(/<details class="fold" open>\s*<summary>([^<]*)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => [m[1], m[2]]);
/** The few lines after a page that close its folds on a phone. */
const closer = (doc) => doc.split('</main>')[1]?.match(/^\n<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

/* The words are in the HTML and the fold is open there: without scripts, for a
   crawler and on a laptop nothing is folded at all. */
/* A reader who sets the browser's text to twice its size (WCAG 1.4.4) saw the
   lower half of a "3": the circle around the number of a step was 32 pixels
   wide whatever the size of the number. */
test('the circle around the number of a step grows with the number', () => {
  const rule = sheet('components').split('\n.steps__num {')[1].split('}')[0];
  assert.match(rule, /inline-size: 2rem;/);
  assert.match(rule, /block-size: 2rem;/);
  assert.match(rule, /font-size: 0\.85rem;/);
});

test('what folds on a phone is open in the HTML, behind words that say what is in it', () => {
  let found = 0;
  for (const { at, doc } of everyPage) {
    const folds = foldsOf(doc);
    assert.equal((doc.match(/class="fold"/g) ?? []).length, folds.length, `${at}: a fold that is not an open <details>`);
    for (const [label, inside] of folds) {
      assert.ok(label.trim().length > 3, `${at}: a fold with no words on it`);
      assert.ok(inside.replace(/<[^>]+>/g, '').trim().length > 40, `${at}: "${label}" folds next to nothing`);
    }
    assert.equal(closer(doc).includes("'.fold'"), folds.length > 0, `${at}: ${folds.length} folds and ${closer(doc) ? 'a' : 'no'} script to close them`);
    found += folds.length;
  }
  assert.ok(found > 0, 'no page folds anything, so this proves nothing');
});

test('a phone starts with its folds closed, but for the one the address asks for', () => {
  const run = (code, { phone: isPhone, hash, folds, byId = {} }) =>
    new Function('document', 'matchMedia', 'location', code)(
      { getElementById: (id) => byId[id] ?? null, querySelectorAll: () => folds },
      (query) => ({ matches: query === '(max-width: 767px)' && isPhone }),
      { hash },
    );
  const code = closer(files.get(pageFile('work', 'en')));
  const two = () => [{ open: true, contains: () => false }, { open: true, contains: () => false }];

  const onPhone = two();
  run(code, { phone: true, hash: '', folds: onPhone });
  assert.deepEqual(onPhone.map((f) => f.open), [false, false]);

  const onLaptop = two();
  run(code, { phone: false, hash: '', folds: onLaptop });
  assert.deepEqual(onLaptop.map((f) => f.open), [true, true]);

  // The logo of an employer leads to the role: what he did there is open when it is reached.
  const asked = two();
  run(code, { phone: true, hash: '#khwarizm-frontend', folds: asked, byId: { 'khwarizm-frontend': { contains: (f) => f === asked[1] } } });
  assert.deepEqual(asked.map((f) => f.open), [false, true]);

  // An address nobody can read is no reason to leave them all open.
  const broken = two();
  run(code, { phone: true, hash: '#%E0%A4%A', folds: broken });
  assert.deepEqual(broken.map((f) => f.open), [false, false]);
});

/* An employer scrolls through the jobs first: what each was, where and when is
   always in view. The two newest are told in full, and so are the two newest
   recommendations. */
test('on the experience page only the older jobs and recommendations fold, never whose they are', () => {
  for (const lang of LANGS) {
    const doc = files.get(pageFile('work', lang));
    const jobs = doc.split('<li id="').slice(1).map((part) => part.split('\n  </li>')[0]).filter((part) => part.includes('timeline__'));
    assert.equal(jobs.length, db.experience.length, lang);
    jobs.forEach((job, i) => {
      const [fold] = foldsOf(job);
      assert.equal(Boolean(fold), i >= 2, `${lang}: ${db.experience[i].id}`);
      const outside = job.split('<details')[0];
      assert.ok(outside.includes('timeline__period') && outside.includes('timeline__role') && outside.includes('timeline__org'), `${lang}: ${db.experience[i].id} hides what it was`);
      if (fold) assert.ok(fold[1].includes('timeline__bullets') && fold[1].includes('class="badges"'), `${lang}: ${db.experience[i].id}`);
    });

    const quotes = doc.split('<figure data-reveal class="quote"').slice(1).map((part) => part.split('</figure>')[0]);
    assert.equal(quotes.length, db.testimonials.length, lang);
    quotes.forEach((quote, i) => {
      assert.equal(foldsOf(quote).length, i >= 2 ? 1 : 0, `${lang}: ${db.testimonials[i].id}`);
      // The name comes before the words, so a folded recommendation still says who wrote it, in the order the keyboard goes.
      assert.ok(quote.indexOf('class="quote__author"') < quote.indexOf('<blockquote'), `${lang}: ${db.testimonials[i].id}`);
      assert.ok(!foldsOf(quote).some(([, inside]) => inside.includes('quote__author')), `${lang}: ${db.testimonials[i].id}`);
    });
  }
});

/* A window that was a phone and is wide now (a tablet turned on its side)
   keeps the label of a fold that is closed: it is the only way to open it. */
test('a wide window shows no trace of a fold, unless the fold is closed', () => {
  const layout = sheet('layout');
  const wide = layout.split('@media (min-width: 768px) {').slice(1).map((part) => part.split('\n}')[0]).join('\n');
  assert.match(wide, /\.fold\[open\] > summary \{ display: none; \}/);
  assert.match(sheet('components'), /\.quote__author:first-child \{ order: 1; \}/);
});

/* Eleven more websites under a website were almost half of its page. A phone
   shows four and the way to the list, which has them all. */
test('a phone shows four of the other things of a kind, and then the way to the whole list', () => {
  assert.match(phone, /\n:is\(#more, #more-systems\) \.grid > \.card:nth-child\(n \+ 5\) \{ display: none; \}/);
  let long = 0;
  for (const lang of LANGS) {
    for (const [kind, label] of [['projects', 'allProjects'], ['automation', 'allSystems'], ['showcase', 'allSites']]) {
      for (const page of sitePages(db).filter((p) => p.startsWith(`${kind}/`))) {
        const doc = files.get(pageFile(page, lang));
        for (const id of ['more', 'more-systems']) {
          const part = doc.split(`<section class="section" id="${id}">`)[1]?.split('</section>')[0];
          if (!part) continue;
          const cards = part.split('<article').length - 1;
          const all = part.match(/<a class="more-all" href="([^"]+)">([^<]+)</);
          assert.equal(Boolean(all), cards > 4, `${lang}/${page} #${id}: ${cards} cards`);
          if (!all) continue;
          long += 1;
          const to = id === 'more-systems' ? ['automation', 'allSystems'] : [kind, label];
          assert.equal(all[1], pagePath(to[0], lang), `${lang}/${page} #${id}`);
          assert.equal(all[2].trim(), db.copy[lang].ui[to[1]], `${lang}/${page} #${id}`);
        }
      }
    }
  }
  assert.ok(long > 0, 'no page has more than four, so this proves nothing');
  // On a wide screen all of them are there, and the link would lead to what is already on the page.
  assert.match(sheet('layout'), /\n\.more-all \{ display: none; \}/);
});
