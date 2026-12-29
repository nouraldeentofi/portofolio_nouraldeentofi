/**
 * The phone layout, held where a photo of the page cannot hold it.
 *
 * Most visitors open the site on a phone. What is tested here are the few
 * rules of the stylesheets that make it work under a thumb, and that nobody
 * would miss until a visitor does.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** A stylesheet without its comments, and with one kind of line end. */
const sheet = (name) => readFileSync(`assets/css/${name}.css`, 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** What a stylesheet says inside its phone blocks, all of them together. */
const onPhone = (name) => sheet(name).split('@media (max-width: 767px) {').slice(1).map((s) => s.split('\n}\n')[0]).join('\n');

/* The tab bar lies over the foot of the page. A link reached with the
   keyboard is scrolled to the edge of the page, which is behind the bar
   unless the page counts it (WCAG 2.4.11). A laptop zoomed in is a phone. */
test('what has focus is never behind the tab bar', () => {
  const room = /calc\(61px \+ env\(safe-area-inset-bottom, 0px\) \+ var\(--consent-space, 0px\)\)/;
  assert.match(onPhone('layout'), new RegExp(`html \\{ scroll-padding-block-end: ${room.source}; \\}`));
  assert.match(onPhone('layout'), new RegExp(`body \\{ padding-block-end: ${room.source}; \\}`));
});
