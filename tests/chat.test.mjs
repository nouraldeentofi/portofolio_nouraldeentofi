import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCRIPT as EN } from '../assets/js/chat/script.en.js';
import { SCRIPT as AR } from '../assets/js/chat/script.ar.js';
import { buildTranscript, textOf } from '../scripts/lib/transcript.mjs';
import { loadDb } from '../scripts/lib/load.mjs';
import { PAGES, pagePath } from '../scripts/lib/sitemap.mjs';
import { detailPages, servicePages } from '../scripts/lib/details.mjs';
import { whatsappUrl } from '../scripts/lib/contact.mjs';

for (const [name, SCRIPT] of [['en', EN], ['ar', AR]]) {
  test(`[${name}] every option points at a node that exists`, () => {
    for (const [id, node] of Object.entries(SCRIPT)) {
      for (const [, target] of node.opts ?? []) {
        assert.ok(SCRIPT[target], `${id} → "${target}" does not exist`);
      }
    }
  });

  test(`[${name}] every node is reachable from start`, () => {
    const seen = new Set();
    const queue = ['start'];
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      for (const [, next] of SCRIPT[id].opts ?? []) queue.push(next);
    }
    const orphans = Object.keys(SCRIPT).filter((id) => !seen.has(id));
    assert.deepEqual(orphans, [], `unreachable nodes: ${orphans.join(', ')}`);
  });
}

test('both chat scripts expose identical node ids', () => {
  assert.deepEqual(Object.keys(EN).sort(), Object.keys(AR).sort());
});

test('the script leads with automation and states Al Khobar', () => {
  const blob = JSON.stringify(EN);
  assert.match(JSON.stringify(EN.start), /automation/i);
  assert.ok(blob.includes('Al Khobar'));
  assert.ok(!/based in Riyadh/i.test(blob));
  assert.ok(!blob.includes('Alessa'));
  assert.ok(!blob.includes('Receipt Scanner'));
});

/* The automation answer used to say six systems were in production and that
   none was a demo, and then listed three the data marks "built", one of
   them a proof of concept. A status is a claim, in the chat as on the page. */
test('the automation answer claims no more than the status of each system it lists', () => {
  const db = loadDb('data');
  for (const [name, SCRIPT] of [['en', EN], ['ar', AR]]) {
    const answer = JSON.stringify(SCRIPT.automation);
    assert.ok(!/in production|None of these are demos|replaced work|في الإنتاج|عرض تجريبي|حلّ محلّ/.test(answer), `${name}: the automation answer overstates`);
    // The words it uses for a status are the ones the automation page uses.
    const said = [...SCRIPT.automation.msgs, ...SCRIPT.automation.msgs2].join(' ');
    const status = db.copy[name].ui.status;
    assert.ok(said.toLowerCase().includes(status.live.toLowerCase()), `${name}: "${status.live}"`);
    assert.ok(said.toLowerCase().includes(status.beta.toLowerCase()), `${name}: "${status.beta}"`);
    assert.ok(said.toLowerCase().includes(status.built.toLowerCase()), `${name}: "${status.built}"`);
    assert.ok(said.includes(db.copy[name].nav.automation), `${name}: it does not say where the statuses are`);
    assert.ok(!/\d|[\u0660-\u0669]/.test(said), `${name}: a count that will drift`);
    // The card is headed by the name of the page it describes.
    assert.ok(SCRIPT.automation.card.includes(`<div class="chat__card-head">🤖 ${db.copy[name].nav.automation}</div>`), `${name}: the card head`);
    assert.ok(!/Automation Lab|مختبر الأتمتة/.test(JSON.stringify(SCRIPT)), `${name}: the old name of the automation page`);
  }
  // Why the old sentence was wrong: the card lists systems that are built, not running.
  const listed = ['smart-lead-finder', 'lesson-quality-evaluator', 'crm-lead-cleaner'].map((id) => db.workflows.find((w) => w.id === id));
  assert.ok(EN.automation.card.includes('Smart Lead Finder') && EN.automation.card.includes('CRM Lead Cleaner'));
  assert.deepEqual(listed.map((w) => w.status), ['built', 'built', 'built']);
  // The one system it says is in private beta is the one the data marks so.
  assert.ok(EN.automation.msgs.join(' ').includes('Smart Scanner is in private beta') && AR.automation.msgs.join(' ').includes('ومنتج Smart Scanner في نسخة تجريبية خاصة'));
  assert.equal(db.workflows.find((w) => w.id === 'smart-scanner-pipeline').status, 'beta');
  assert.deepEqual(db.workflows.filter((w) => w.status === 'beta').map((w) => w.id), ['smart-scanner-pipeline']);
  for (const lang of ['en', 'ar']) assert.ok(!/in production|None of these are demos|في الإنتاج|عرض تجريبي/.test(buildTranscript(lang)), `${lang}: the transcript`);
});

/* The page of the daily job search no longer says it writes cover letters,
   and the chat said so a line after the page stopped. The two agree. */
test('the chat says no more of the job search than its page does', () => {
  for (const [name, SCRIPT] of [['en', EN], ['ar', AR]]) {
    const said = JSON.stringify(SCRIPT);
    assert.ok(!/cover letter|رسالة التغطية|رسائل تغطية/i.test(said), `${name}: the chat writes cover letters again`);
    assert.ok(!/cover letter|رسالة التغطية|رسائل تغطية/i.test(buildTranscript(name)), `${name}: the transcript`);
  }
  assert.ok(EN.automation.card.includes('<b>AI Job-Match</b>: scores jobs 1–10 daily and delivers only the good ones.<br>'));
  assert.ok(AR.automation.card.includes('<b>مطابقة الوظائف</b>: يقيّم الوظائف يومياً من 1 إلى 10، ولا يسلّم إلا الجيّد.<br>'));
});

/* What he sells first was missing from the answer to "what can I hire you
   for", the certificates were counted by hand and one behind, and the card
   promised a fast reply, which no page of the site does. */
test('the chat offers what the site sells, leads to it, and promises no reply time', () => {
  const db = loadDb('data');
  for (const [lang, SCRIPT] of [['en', EN], ['ar', AR]]) {
    // Websites and the WhatsApp assistant open the answer, each leading to its page.
    const offer = SCRIPT.hire.card.split('<br>');
    assert.ok(offer[0].includes(`<b><a href="${pagePath('showcase', lang)}">`), `${lang}: websites`);
    assert.ok(offer[1].includes(`<b><a href="${pagePath('services/whatsapp-ai-assistant', lang)}">`), `${lang}: the WhatsApp assistant`);
    assert.ok(SCRIPT.contact.card.includes(`<a href="${pagePath('contact', lang)}">`), `${lang}: the contact page is named and not linked`);
    // Every address in the chat is a page of this site, in the language of the chat, or one of his own in the data.
    const pages = new Set([...PAGES, ...servicePages(db).map((d) => d.page), ...detailPages(db).map((d) => d.page)].map((p) => pagePath(p, lang)));
    for (const [, to] of JSON.stringify(SCRIPT).matchAll(/<a href=\\"([^"\\]*)\\"/g)) assert.ok(pages.has(to) || his(db, lang).includes(to), `${lang}: ${to}`);

    assert.ok(!/repl(?:y|ies) fast|faster if|see you in the inbox|أردّ بسرعة|وأسرع/i.test(JSON.stringify(SCRIPT)), `${lang}: a reply time`);
    // The certificates: no count to fall behind, and the newest one is on the card, first.
    assert.ok(!/\b(?:Twelve|Thirteen|Fourteen)\b|عشرة شهادة/.test(JSON.stringify(SCRIPT)), `${lang}: a count of certificates`);
    const newest = db.credentials.filter((c) => c.kind === 'certification').sort((a, b) => b.issued.localeCompare(a.issued))[0];
    assert.ok(SCRIPT.skills.card.split('<br>')[0].includes(newest.name[lang]), `${lang}: "${newest.name[lang]}" is not first`);
    assert.ok(db.credentials.filter((c) => c.kind === 'certification').every((c) => c.credentialId), 'a certificate with no ID, and the chat says every one has it');
  }
});

/* The addresses of the chat are typed into a script, so the data holds them. */
const his = (db, lang) => [
  `mailto:${db.profile.email}`,
  whatsappUrl(db.profile, db.copy[lang].contact.whatsappText),
  db.profile.sameAs.find((s) => s.platform === 'LinkedIn').url,
  `/${db.profile.cv[0].file}`,
];

/* "What can I hire you for?" answered an employer with websites for shops,
   the chat never named the CV, and the ways to reach him were words to look
   up on another page. */
test('the chat tells an employer he is open to a role, and every way to reach him is a link', () => {
  const db = loadDb('data');
  for (const [lang, SCRIPT] of [['en', EN], ['ar', AR]]) {
    const [first] = SCRIPT.hire.msgs;
    // The sentence of the home page, while the data says it is true.
    assert.equal(first.includes(db.copy[lang].home.availability), db.profile.availability.openToWork, `${lang}: "${first}"`);
    const [mail, whatsapp, linkedin, cv] = his(db, lang);
    for (const to of [cv, pagePath('work', lang)]) assert.ok(first.includes(`<a href="${to}"`), `${lang}: ${to}`);
    for (const to of [mail, whatsapp, linkedin]) assert.ok(SCRIPT.contact.card.includes(`<a href="${to}"`), `${lang}: ${to}`);
    assert.ok(SCRIPT.start.opts.slice(0, 3).some(([, to]) => to === 'hire'), `${lang}: he is not asked about it first`);
  }
});

/* The cards hold the answers: what he offers, how to reach him, where he
   worked. Each was squeezed to a line as soon as the thread was longer than
   its box, from the first day of the chat, and no test looked at the sizes. */
test('nothing in the thread can be squeezed away when the conversation grows', () => {
  const css = readFileSync('assets/css/chat.css', 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector) => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? '';
  // What makes the squeeze possible: a scrolling flex column, and a card that hides its overflow.
  assert.match(rule('.chat__thread'), /flex-direction: column;/);
  assert.match(rule('.chat__card'), /overflow: hidden;/);
  assert.match(rule('.chat__thread > *'), /flex-shrink: 0;/);
  assert.ok(!/flex(?:-shrink)?:/.test(rule('.chat__card') + rule('.chat__msg')), 'a rule of its own lets it shrink again');
});

/* The chat in a thread 300 pixels high, 180 of them once the questions to tap
   stand under it: a card is 500, a message 60, or 400 where its words say it
   is long. */
async function openChat(script, talk) {
  const element = () => ({
    children: [],
    listeners: {},
    style: {},
    classList: { add() {}, remove() {} },
    set innerHTML(html) { this.html = html; if (html === '') this.children = []; },
    appendChild(el) { el.parent = this; this.children.push(el); },
    addEventListener(name, fn) { this.listeners[name] = fn; },
    contains(el) { return this.children.includes(el); },
    focus() { globalThis.document.activeElement = this; },
    get height() { return this.className === 'chat__card' ? 500 : this.html?.startsWith('a long message') ? 400 : 60; },
    getBoundingClientRect() {
      const above = this.parent.children.slice(0, this.parent.children.indexOf(this)).reduce((sum, el) => sum + el.height, 0);
      return { top: 200 + above - this.parent.scrollTop };
    },
  });
  const saved = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  globalThis.document = { documentElement: { lang: 'en' }, createElement: element };
  try {
    const { createChat } = await import('../assets/js/chat/engine.js');
    const thread = Object.assign(element(), { scrollTop: 0, getBoundingClientRect: () => ({ top: 200 }) });
    const replies = element();
    Object.defineProperty(thread, 'scrollHeight', { get: () => thread.children.reduce((sum, el) => sum + el.height, 0) });
    Object.defineProperty(thread, 'clientHeight', { get: () => (replies.children.length ? 180 : 300) });
    await createChat({ script, thread, typing: element(), replies }).start('menu');
    const ask = async (label) => {
      replies.children.find((b) => b.html === label).listeners.click();
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    await talk({ thread, replies, ask, end: () => thread.scrollHeight - thread.clientHeight });
  } finally {
    Object.assign(globalThis, saved);
  }
}

/* With the cards at their full height an answer is taller than the box. The
   thread stops with the question at its top, so the answer is read from its
   first line; a short one still ends at the bottom. */
test('an answer taller than the box is shown from its question, a short one to its end', async () => {
  const script = {
    menu: { msgs: ['one', 'two', 'three'], opts: [['Long', 'long'], ['Short', 'short']] },
    long: { msgs: ['here'], card: 'a card', msgs2: ['and more'], opts: [['Short', 'short']] },
    short: { msgs: ['yes'], opts: [['Long', 'long']] },
  };
  await openChat(script, async ({ thread, ask, end }) => {
    await ask('Long');
    const question = thread.children.filter((el) => el.className === 'chat__msg chat__msg--user').pop();
    assert.equal(question.getBoundingClientRect().top - 200, 12, 'the question is not at the top of the box');
    await ask('Short');
    assert.equal(thread.scrollTop, end(), 'a short answer does not end at the bottom');
  });
});

/* On a phone the chat opens in a low box, and who he is had gone above the
   edge by the time anyone looked: the thread followed the greeting down to
   its last line, with nobody having asked anything yet. */
test('the greeting is read from its first line, in a box lower than the greeting', async () => {
  const script = { menu: { msgs: ['hello', 'a long message, who he is', 'and a short one'], opts: [['More', 'more']] }, more: { msgs: ['yes'], opts: [['More', 'more']] } };
  await openChat(script, async ({ thread, ask, end }) => {
    assert.equal(thread.scrollTop, 0, 'the greeting is no longer at its first line');
    await ask('More');
    assert.equal(thread.scrollTop, end(), 'the thread does not follow a question');
  });
});

/* The question that was chosen is taken off the page, and the focus went with
   it: the next Tab began again at the head of the chat, before everything
   that had been said. */
test('whoever asks with the keyboard stays in the conversation', async () => {
  const script = { menu: { msgs: ['hello'], opts: [['More', 'more']] }, more: { msgs: ['yes'], opts: [['Menu', 'menu']] } };
  await openChat(script, async ({ thread, replies, ask }) => {
    const elsewhere = {};
    globalThis.document.activeElement = elsewhere;
    await ask('More');
    assert.equal(globalThis.document.activeElement, elsewhere, 'a tap with a finger moves no focus');
    replies.children[0].focus();
    await ask('Menu');
    assert.equal(globalThis.document.activeElement, thread);
  });
  // It can hold the focus, and says what it is.
  for (const lang of ['ar', 'en']) {
    const box = readFileSync(lang === 'ar' ? 'chat.html' : 'en/chat.html', 'utf8').match(/<div class="chat__thread"[^>]*>/)[0];
    assert.match(box, / tabindex="0"/);
    assert.ok(box.includes(` aria-label="${loadDb('data').copy[lang].nav.chat}"`), box);
  }
});

/* A sign before a question is decoration: it was read out as "robot face",
   and on a phone eight of them cost a row. */
test('the sign before a question is hidden from a screen reader, and on a phone from everyone', async () => {
  const sign = (s) => `<span class="chat__sign" aria-hidden="true">${s} </span>`;
  await openChat({ menu: { msgs: ['hello'], opts: [['🤖 Work', 'menu'], ['🛠 Tools', 'menu'], ['⌂ Menu', 'menu'], ['♞ Chess', 'menu'], ['1… d5', 'menu'], ['Run', 'menu']] } }, async ({ thread, replies, ask }) => {
    assert.deepEqual(replies.children.map((b) => b.html), [`${sign('🤖')}Work`, `${sign('🛠')}Tools`, `${sign('⌂')}Menu`, `${sign('♞')}Chess`, '1… d5', 'Run']);
    await ask(`${sign('🤖')}Work`);
    assert.ok(thread.children[1].html.startsWith(`${sign('🤖')}Work`), 'the question as it was asked');
  });
  for (const [name, SCRIPT] of [['en', EN], ['ar', AR]]) for (const [label] of SCRIPT.start.opts) assert.match(label, /^\P{L}+ \p{L}/u, `${name}: "${label}"`);
  assert.match(readFileSync('assets/css/phone.css', 'utf8').replace(/\r\n/g, '\n'), /\n\.chat__sign \{ display: none; \}/);
  // Unicode has moved the chess pieces in and out of the pictographs: Node
  // counts the knight and Chrome does not, so the engine names it.
  assert.ok(readFileSync('assets/js/chat/engine.js', 'utf8').includes('[⌂♞]'));
});

/* The questions to tap came up only when his whole greeting had been typed:
   four seconds of an empty box on the page that says "pick a question". */
test('the questions of the greeting can be tapped while it is still being typed', async () => {
  const pending = [];
  const wait = globalThis.setTimeout;
  const said = (thread) => thread.children.map((el) => el.html.split('<span')[0]);
  const node = () => {
    const el = { children: [], listeners: {}, style: {}, classList: { on: false, add() { this.on = true; }, remove() { this.on = false; } }, scrollTop: 0, scrollHeight: 0, clientHeight: 0,
      set innerHTML(html) { this.html = html; if (html === '') this.children = []; }, appendChild(child) { this.children.push(child); }, addEventListener(name, fn) { this.listeners[name] = fn; }, contains(child) { return this.children.includes(child); }, getBoundingClientRect: () => ({ top: 0 }) };
    return el;
  };
  const saved = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = { documentElement: { lang: 'en' }, createElement: node };
  globalThis.setTimeout = (fn) => pending.push(fn);
  const settle = () => new Promise((resolve) => wait(resolve, 2));
  const next = async () => { pending.shift()?.(); await settle(); };
  try {
    // A module of its own: whether motion is reduced is read once, when it loads.
    const { createChat } = await import('../assets/js/chat/engine.js?typed');
    const [thread, typing, replies] = [node(), node(), node()];
    const script = { start: { msgs: ['hello', 'who I am'], opts: [['Work', 'work']] }, work: { msgs: ['this', 'and that'], opts: [['Back', 'start']] } };
    const seen = [];
    const box = { scrollIntoView: (how) => seen.push([said(thread).at(-1), how.block]) };
    createChat({ script, thread, typing, replies, box }).start();
    assert.deepEqual(replies.children.map((b) => b.html), ['Work'], 'nothing to tap while he is still typing');
    await next();
    assert.deepEqual(said(thread), ['hello']);
    assert.deepEqual(seen, [], 'the page moved under a reader who asked nothing');
    // Whoever knows what they want does not wait for the rest of the greeting, and it does not come in the middle of the answer.
    replies.children[0].listeners.click();
    await settle();
    for (let i = 0; i < 6; i += 1) await next();
    assert.deepEqual(said(thread), ['hello', 'Work', 'this', 'and that']);
    assert.equal(typing.classList.on, false, 'the dots of the greeting are still there');
    // An answer is read before the next question is offered.
    assert.deepEqual(replies.children.map((b) => b.html), ['Back']);
    // The box grows on a phone once there is a question in it (phone.css), and is brought whole onto the screen.
    assert.deepEqual(seen, [['Work', 'nearest']]);
  } finally {
    Object.assign(globalThis, saved);
    globalThis.setTimeout = wait;
  }
});

/* The box shares the first screen with the heading of the page and leaves the
   answers a window three lines high. Once a question is asked it is what the
   reader is there for, and takes the room between the header and the tabs. */
test('on a phone the conversation takes the screen once it has begun', () => {
  const css = readFileSync('assets/css/phone.css', 'utf8').replace(/\r\n/g, '\n');
  const rule = css.match(/\n\.chat:has\(\.chat__msg--user\) \{ block-size: ([^;]+); \}/)?.[1] ?? '';
  for (const part of ['100svh', 'var(--filter)', 'var(--tabs)', 'env(safe-area-inset-bottom, 0px)', 'var(--consent-space, 0px)']) assert.ok(rule.includes(part), `${part} is not counted: "${rule}"`);
  for (const lang of ['ar', 'en']) assert.match(readFileSync(`assets/js/chat/boot.${lang}.js`, 'utf8'), /box: document\.querySelector\('\.chat'\)/, lang);
  // The first questions stand there whole, with no scroll of their own, and the next ones take one row.
  assert.match(css, /\n\.chat__replies \{[^}]*max-block-size: none;[^}]*\}/);
  assert.match(css, /\n\.chat:has\(\.chat__msg--user\) \.chat__replies \{[^}]*flex-wrap: nowrap;[^}]*overflow-x: auto;[^}]*\}/);
  // On a small phone the answer had a window three lines high between who he is and what to ask next.
  assert.match(css, /\n\.chat:has\(\.chat__msg--user\) \.chat__head \{ display: none; \}/);
});

test('the time beside a message can be read', () => {
  const css = readFileSync('assets/css/chat.css', 'utf8').replace(/\r\n/g, '\n');
  const rule = css.split('\n.chat__time {')[1].split('}')[0];
  assert.ok(!/opacity/.test(rule), 'faded once more, over a colour that is already faint');
  assert.ok(Number(rule.match(/font-size: ([\d.]+)rem/)[1]) >= 0.72, rule);
  assert.match(css, /\n\.chat__msg--user \.chat__time \{ color: var\(--accent-ink\); \}/);
  // With no script nobody answers: the box is not there, and the transcript under it is.
  assert.match(css, /\nhtml:not\(\.js\) \.chat \{ display: none; \}/);
});

/* A chat message is HTML, so "&" is written "&amp;" in it. The transcript
   escapes its text itself, and printed the entity as it stood: "&amp;amp;"
   in the source, "&amp;" on the page. */
test('an ampersand in a chat message is an ampersand in the transcript', () => {
  assert.equal(textOf('<b>IBM</b> Python for Data Science &amp; AI<br>next'), 'IBM Python for Data Science & AI next');
  assert.equal(textOf('1 &lt; 2 &gt; 0, &quot;quoted&quot;, it&#39;s'), '1 < 2 > 0, "quoted", it\'s');
  // Decoded once: text that speaks about an entity keeps it.
  assert.equal(textOf('write &amp;amp; for an ampersand'), 'write &amp; for an ampersand');

  assert.ok(JSON.stringify(EN).includes('&amp;'), 'no chat message carries an ampersand any more, so this proves nothing');
  for (const lang of ['en', 'ar']) {
    const t = buildTranscript(lang);
    assert.ok(!t.includes('&amp;amp;') && !t.includes('&amp;lt;'), `${lang}: an entity escaped twice`);
  }
  const en = buildTranscript('en');
  assert.ok(en.includes('Frontend Developer &amp; Project Coordinator') && en.includes('Python for Data Science &amp; AI'));
  // Decoding must not let markup through: what was text is escaped again.
  assert.ok(!/<(?!\/?(?:div|table|thead|tbody|tr|th|td|p|button)\b)/.test(en), 'a tag the transcript did not write itself');
});

/* The Arabic data moved to Western digits, and the chat was the one place
   left that wrote a figure in Arabic-Indic digits, beside "React 19" and
   "1. d4" in the same answers and against "70" on the Smart Scanner page. */
test('the Arabic chat writes its numbers in Western digits, as the pages do', () => {
  // Arabic-Indic and Persian digits, and the percent, decimal and thousands signs that go with them.
  const other = /.{0,25}[\u0660-\u0669\u066A-\u066C\u06F0-\u06F9].{0,25}/;
  for (const file of ['assets/js/chat/script.ar.js', 'assets/js/chat/engine.js']) {
    const hit = readFileSync(file, 'utf8').match(other);
    assert.equal(hit, null, `${file}: "${hit?.[0]}"`);
  }
  const transcript = buildTranscript('ar');
  assert.equal(transcript.match(other), null, 'the Arabic transcript');
  for (const figure of ['من 1 إلى 10', 'أكثر من 70 حقلاً', '204 ملفات مصدرية', '494 اختباراً آلياً', 'نحو 3 أضعاف', 'بنحو 75%', '2019–2024', 'عام 2021']) {
    assert.ok(transcript.includes(figure), `the Arabic transcript lost "${figure}"`);
  }
  // The time beside a message is written by the browser, which is asked for the same digits.
  assert.ok(readFileSync('assets/js/chat/engine.js', 'utf8').includes("numberingSystem: 'latn'"), 'the time of a message follows the browser again');

  // Every answer gives the same figures in both languages. A digit inside a
  // word ("B2B") is part of a name and not a figure.
  const said = (node) => [...(node.msgs ?? []), node.card ?? '', ...(node.msgs2 ?? []), ...(node.opts ?? []).map(([label]) => label)].map(textOf).join(' ');
  const figures = (node) => (said(node).match(/(?<![A-Za-z\d])\d+(?![A-Za-z])/g) ?? []).sort();
  for (const id of Object.keys(EN)) assert.deepEqual(figures(AR[id]), figures(EN[id]), `${id}: the two languages give different figures`);
  assert.ok(figures(EN.smartscanner).includes('494') && figures(EN.history).length > 5, 'no figure was read, so this proves nothing');
});

test('transcript renders every reachable node as a table row', () => {
  const t = buildTranscript('en');
  assert.ok(t.includes('Smart Scanner'));
  assert.ok(t.includes('494'));

  // The chat's own markup must not survive into the transcript — only the
  // table wrapper the transcript builds itself is allowed.
  assert.ok(!t.includes('<b>'), 'bold tags must be stripped');
  assert.ok(!t.includes('<br'), 'line breaks must be stripped');
  assert.ok(!t.includes('chat__card'), 'chat card classes must be stripped');
  assert.ok(!t.includes('<a '), 'anchors must not survive into the transcript');

  assert.ok(t.includes('<table class="transcript__table">'), 'should render a table');
  assert.ok(t.includes('<thead>'), 'table needs a header row');
  for (const id of Object.keys(EN)) assert.ok(t.includes(`id="say-${id}"`), `missing node ${id}`);
});

test('transcript rows carry a readable topic taken from the chat buttons', () => {
  const t = buildTranscript('en', { chat: { transcriptTopic: 'Topic', transcriptAnswer: 'Answer', transcriptOpening: 'Opening' } });
  assert.match(t, /<th scope="col">Topic<\/th>/);
  // each topic is a real button, so rows open by click and by keyboard. It
  // claims no state in the HTML: without scripts every row is shown whole and
  // the button does nothing, so the script that clamps the rows says "closed".
  assert.match(t, /<button type="button" class="transcript__toggle" aria-controls="answer-start">Opening<\/button>/);
  assert.ok(!t.includes('aria-expanded'), 'the HTML says a row is collapsed while it is shown whole');
  assert.match(readFileSync('assets/js/motion.js', 'utf8'), /querySelectorAll\('\.transcript__toggle'\)\.forEach\(\(toggle\) => toggle\.setAttribute\('aria-expanded', 'false'\)\)/);
  // a node reached by a button borrows that button's wording, without the sign before it
  assert.match(t, /class="transcript__toggle"[^>]*>[^<]*Smart Scanner[^<]*<\/button>/);
  for (const lang of ['en', 'ar']) for (const [, topic] of buildTranscript(lang).matchAll(/class="transcript__toggle"[^>]*>([^<]*)<\/button>/g)) assert.ok(!/\p{Extended_Pictographic}|⌂/u.test(topic), `${lang}: "${topic}"`);
});

test('every transcript toggle controls a real answer cell', () => {
  const t = buildTranscript('en');
  const controls = [...t.matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(controls.length > 0);
  for (const id of controls) {
    assert.ok(t.includes(`<td id="${id}">`), `${id} has no matching cell`);
  }
});

test('transcript renders in Arabic too', () => {
  const t = buildTranscript('ar');
  assert.ok(t.includes('نور'));
  assert.ok(!t.includes('<b>'));
});

test('transcript rejects an unknown language', () => {
  assert.throws(() => buildTranscript('fr'), /unknown language/);
});

test('a chat link that leaves the site opens a new tab, carries noopener and says so', () => {
  const db = loadDb('data');
  for (const [name, SCRIPT] of [['en', EN], ['ar', AR]]) {
    const links = [...JSON.stringify(SCRIPT).replaceAll('\\"', '"').matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)];
    const away = links.filter(([, attrs]) => attrs.includes('href="http'));
    assert.ok(away.length >= 2, `${name}: no link leaves the site, so this proves nothing`);
    for (const [link, attrs, words] of links) {
      const out = away.some((a) => a[0] === link);
      assert.equal(attrs.includes('target="_blank" rel="noopener noreferrer"'), out, `${name}: ${link}`);
      assert.equal(words.includes(`<span class="visually-hidden"> (${db.copy[name].ui.opensInNewTab})</span>`), out, `${name}: ${link}`);
    }
    // The hint belongs to the link, and the transcript has none.
    assert.ok(!buildTranscript(name).includes(db.copy[name].ui.opensInNewTab), name);
  }
});

test('the transcript strips chat markup but keeps its words', () => {
  const t = buildTranscript('en');
  assert.ok(t.includes('two of the three layers'), 'the words inside bold markup must survive');
  assert.ok(!/<\/?(a|b)\b/.test(t), 'markup must not survive into the transcript');
});

/* The chat is written by hand. Its figures were held to each other and to
   literals in this file, so a number that moved in data/ left the chat and
   its transcript saying the old one with every test green. The figures a
   page prints from the data are read from the data here. */
test('the figures the chat gives are the ones in the data', () => {
  const db = loadDb('data');
  const scanner = db.projects.find((p) => p.id === 'smart-scanner');
  const metric = (label) => scanner.metrics.find((m) => m.label.en === label)?.value;
  const card = EN.smartscanner.card;
  for (const [value, words] of [[metric('fields extracted'), 'fields'], [metric('source files'), 'source files'], [metric('automated tests'), 'automated tests']]) {
    assert.ok(value && card.includes(`<b>${value} ${words}</b>`), `the chat does not say "${value} ${words}" as the Smart Scanner page does`);
  }

  // The timeline: one line for each role in the data, newest first, with its years.
  const years = (role) => {
    const [from, to] = [role.start.slice(0, 4), (role.end ?? role.start).slice(0, 4)];
    return from === to ? from : `${from}–${to.slice(2)}`;
  };
  const dated = (script) => [...script.history.card.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(dated(EN).slice(0, db.experience.length), db.experience.map(years));
  // The Arabic card gives the same years in the same order.
  assert.deepEqual(dated(AR), dated(EN));
});

/* The transcript is the one place a reader without scripts can read the
   answers. Its clamp, its openers and the signs of a working toggle live
   under .js, and the openers must outrank the clamp, or no row opens. */
test('without scripts every transcript row is whole, and with them a row opens', () => {
  const css = readFileSync('assets/css/components.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selectors: selector.split(',').map((s) => s.trim()), body }));
  const touching = (part) => rules.filter((r) => r.selectors.some((s) => s.includes(part)));
  // Specificity of a simple selector: ids, classes with attributes and pseudo-classes, elements with pseudo-elements.
  const weight = (s) => {
    const ids = (s.match(/#[\w-]+/g) ?? []).length;
    const classes = (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length;
    const elements = (s.replace(/\[[^\]]*\]/g, '').match(/(?:^|[\s>+~])[a-z][\w-]*|::[\w-]+/g) ?? []).length;
    return ids * 10000 + classes * 100 + elements;
  };

  const clamp = rules.filter((r) => /line-clamp/.test(r.body) && r.selectors.some((s) => s.includes('transcript')));
  assert.deepEqual(clamp.map((r) => r.selectors), [['.js .transcript__table tbody td']], 'the clamp reaches a reader without scripts');
  const openers = touching('transcript__row').filter((r) => /--lines:\s*99/.test(r.body));
  assert.deepEqual(openers.map((r) => r.selectors), [['.js .transcript__row.is-open td', '.js .transcript__row:target td']]);
  for (const s of openers[0].selectors) assert.ok(weight(s) > weight(clamp[0].selectors[0]), `${s} no longer outranks the clamp, so no row opens`);
  // Whatever makes a toggle look like it works.
  for (const r of touching('transcript__toggle').filter((r) => /content:|cursor:\s*pointer|color:\s*var\(--lime\)/.test(r.body))) {
    for (const s of r.selectors) assert.ok(s.startsWith('.js '), `${s} makes a toggle look alive without scripts`);
  }
  assert.ok(touching('transcript__toggle').some((r) => r.selectors.includes(".js .transcript__toggle[aria-expanded='true']::after")));
});
