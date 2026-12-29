/**
 * The logos on the home page: the companies and clients he has worked with.
 *
 * He chose who is on it. The heading claims "worked with" and no more, because
 * employers, clients and one person stand side by side, and each logo leads to
 * the page of this site that says what he did there.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadDb, workedWithProblems } from '../scripts/lib/load.mjs';
import { imageSize } from '../scripts/lib/image-size.mjs';
import { buildSite, pageFile, sitePages } from '../scripts/lib/site.mjs';
import { LANGS, pagePath } from '../scripts/lib/sitemap.mjs';
import { buildLlmsTxt } from '../scripts/lib/llms.mjs';

const loaded = loadDb('data');
const db = { ...loaded, build: { modified: '2026-12-29T00:00:00+03:00' } };
const files = buildSite(db);

const nameIn = (w, lang) => (typeof w.name === 'string' ? w.name : w.name[lang]);
const strip = (lang) => files.get(pageFile('', lang)).split('id="worked-with"')[1]?.split('</section>')[0] ?? '';
/** Each logo of the strip, by the id of its entry. */
const items = (lang) => {
  const found = [...strip(lang).matchAll(/<li class="logos__item">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  assert.equal(found.length, db.workedWith.length, `${lang}: a logo for each entry`);
  return new Map(db.workedWith.map((w, i) => [w.id, found[i]]));
};
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const pictures = (html) => [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);

test('the home page shows who he has worked with, the newest first', () => {
  // The clients of his own work, the latest first, then his employers by the month they ended.
  assert.deepEqual(db.workedWith.map((w) => w.id), ['khiot', 'alaa-tofi', 'circle', 'gambit', 'dfs', 'wais', 'nexlead', 'khwarizm', 'minicodeleader']);
  for (const lang of LANGS) {
    assert.ok(strip(lang).includes(`<h2>${db.copy[lang].home.workedWithTitle}</h2>`), `${lang}: the heading`);
    for (const [id, html] of items(lang)) {
      const name = nameIn(db.workedWith.find((w) => w.id === id), lang);
      assert.equal(text(html).trim(), name, `${lang}/${id}: the name is printed under the logo, once`);
    }
  }
});

test('every logo is drawn on the same canvas, three pixels to each it is shown at', () => {
  const named = db.workedWith.flatMap((w) => Object.values(w.images));
  for (const file of named) assert.deepEqual(imageSize(readFileSync(file)), [288, 192], file);
  // A logo that is no longer named is not left behind.
  assert.deepEqual(readdirSync('assets/img/logos').map((f) => `assets/img/logos/${f}`).sort(), [...named].sort());

  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const w = db.workedWith.find((x) => x.id === id);
      const tags = pictures(html);
      assert.deepEqual(tags.map((t) => t.match(/ src="\/([^"]+)"/)[1]), [w.images.light, w.images.dark].filter(Boolean), `${lang}/${id}`);
      const alt = db.copy[lang].ui.logoOf.replace('{name}', nameIn(w, lang));
      for (const tag of tags) assert.ok(tag.includes(` alt="${alt}" width="96" height="64" `), `${lang}/${id}: ${tag}`);
    }
  }
});

test('a logo with a drawing for each theme shows one of them at a time', () => {
  const css = readFileSync('assets/css/components.css', 'utf8');
  assert.match(css, /\n\.logos__img--dark,\n:root\[data-theme='dark'\] \.logos__img--light \{ display: none; \}/);
  assert.match(css, /\n:root\[data-theme='dark'\] \.logos__img--dark \{ display: block; \}/);

  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const [first, second] = pictures(html);
      const pair = Boolean(db.workedWith.find((w) => w.id === id).images.dark);
      assert.equal(first.includes('logos__img--light'), pair, `${lang}/${id}: a logo with one drawing is never hidden`);
      assert.equal(Boolean(second), pair, `${lang}/${id}`);
      if (pair) assert.ok(second.includes('logos__img--dark'), `${lang}/${id}: ${second}`);
    }
  }
});

test('a logo leads to the page that says what he did there, and that page names it', () => {
  const fileAt = new Map(LANGS.flatMap((lang) => sitePages(db).map((page) => [pagePath(page, lang), pageFile(page, lang)])));
  for (const lang of LANGS) {
    for (const [id, html] of items(lang)) {
      const w = db.workedWith.find((x) => x.id === id);
      const [, to] = html.match(/<a class="logos__logo" href="([^"]+)">/) ?? [];
      assert.equal(Boolean(to), Boolean(w.proof), `${lang}/${id}`);
      if (!to) continue;
      const [address, role] = to.split('#');
      assert.ok(fileAt.has(address), `${lang}/${id}: ${address} is not a page`);
      let there = files.get(fileAt.get(address));
      // An employer leads to the role itself, not to the top of a long page.
      assert.equal(Boolean(role), w.proof.kind === 'job', `${lang}/${id}`);
      if (role) there = there.split(`<li id="${role}" `)[1].split('<li id="')[0];
      assert.ok(text(there).includes(nameIn(w, lang)), `${lang}/${id}: ${to} does not name it`);
    }
  }
});

/* Nothing about this work has a page yet, and he asked for the logo alone. */
test('Khiot is a logo and a name, with nothing to open', () => {
  assert.equal(db.workedWith[0].proof, undefined);
  for (const lang of LANGS) assert.ok(!/<a |href=/.test(items(lang).get('khiot')), lang);
});

test('the loader refuses a logo it cannot print', () => {
  const problems = (change) => {
    const rows = structuredClone(loaded.workedWith);
    return workedWithProblems(change(rows) ?? rows, loaded);
  };
  assert.deepEqual(problems(() => {}), []);
  assert.match(problems(() => ({}))[0], /worked-with\.json: expected an array/);
  assert.match(problems((r) => { r[0].id = 'Khiot Co'; })[0], /an id is lowercase/);
  assert.match(problems((r) => { r[1].id = 'khiot'; })[0], /"khiot" is used twice/);
  assert.match(problems((r) => { r[0].name = { en: 'Khiot' }; })[0], /\(khiot\): "name" .*"en" and "ar"/);
  assert.match(problems((r) => { delete r[0].images.light; })[0], /\(khiot\): "images\.light"/);
  assert.match(problems((r) => { r[0].images.dark = 'assets/img/showcase/khiot.webp'; })[0], /\(khiot\): "images\.dark" .*assets\/img\/logos/);
  assert.match(problems((r) => { r[2].proof = { kind: 'project', id: 'gone' }; })[0], /\(circle\): the proof project "gone"/);
  assert.match(problems((r) => { r[2].proof = { kind: 'client', id: 'circle' }; })[0], /\(circle\): the proof client "circle"/);
});

test('llms.txt names them too, in the same order', () => {
  for (const lang of LANGS) {
    const line = `${db.copy[lang].home.workedWithTitle}: ${db.workedWith.map((w) => nameIn(w, lang)).join(', ')}.`;
    assert.ok(buildLlmsTxt(db, lang).split('\n').includes(line), line);
  }
});
