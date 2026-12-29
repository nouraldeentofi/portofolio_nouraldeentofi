/**
 * Chat rendering engine.
 *
 * Knows nothing about Nour — it renders whatever conversation graph it is
 * handed. A missing node id falls back to `menu` rather than dead-ending.
 */

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Timestamps follow the page language, not the browser locale: the Arabic
   page shows "06:17 م" even on a device set to English, and vice versa. The
   digits are Western in both, as every number on the site is, whatever the
   browser would pick for the language by itself. */
const locale = document.documentElement.lang || undefined;
const now = () => new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', numberingSystem: 'latn' });

/* The sign before the words of a question is decoration: hidden from a
   screen reader, and left out on a phone (phone.css). */
const signed = (label) => label.replace(/^(?:\p{Extended_Pictographic}\uFE0F?|[⌂♞])\s+/u, (sign) => `<span class="chat__sign" aria-hidden="true">${sign}</span>`);

/* `box` is what holds the three, brought whole onto the screen when a question
   is asked: on a phone it has just grown to the height of it. */
export function createChat({ script, thread, typing, replies, box, fallbackNode = 'menu' }) {
  /* Each question opens a turn, and what an earlier turn was still typing is
     dropped: whoever taps a question during the greeting gets the answer, not
     the rest of the greeting in the middle of it. */
  let turn = 0;
  let audio = null;
  let asked = null;

  function blip(freq) {
    if (reduced) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.05, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.13);
    } catch {
      /* audio is a nicety, never a requirement */
    }
  }

  /* Follow the conversation down, but never past the question it is
     answering: an answer with a card is taller than the box, and at the very
     end only its last line was in view. Before the first question the thread
     stays at its first line, where he says who he is: on a phone the box is
     lower than his greeting. */
  const scrollDown = () => {
    if (!asked) return;
    const top = thread.scrollTop + asked.getBoundingClientRect().top - thread.getBoundingClientRect().top - 12;
    thread.scrollTop = Math.min(thread.scrollHeight - thread.clientHeight, top);
  };

  function addMsg(html, who) {
    const el = document.createElement('div');
    el.className = `chat__msg chat__msg--${who}`;
    el.innerHTML = `${html}<span class="chat__time">${now()}</span>`;
    thread.appendChild(el);
    if (who === 'user') asked = el;
    scrollDown();
    blip(who === 'bot' ? 620 : 840);
  }

  function addCard(html) {
    const el = document.createElement('div');
    el.className = 'chat__card';
    el.innerHTML = html;
    thread.appendChild(el);
    scrollDown();
    blip(620);
  }

  function typeThen(mine, fn, len) {
    if (mine !== turn) return Promise.resolve();
    if (reduced) { fn(); return Promise.resolve(); }
    return new Promise((resolve) => {
      typing.classList.add('is-on');
      scrollDown();
      setTimeout(() => {
        if (mine === turn) {
          typing.classList.remove('is-on');
          fn();
        }
        resolve();
      }, Math.min(1400, 380 + len * 8));
    });
  }

  function showOpts(opts) {
    replies.innerHTML = '';
    opts.forEach(([label, next], i) => {
      const btn = document.createElement('button');
      btn.className = 'chat__reply';
      btn.type = 'button';
      btn.innerHTML = signed(label);
      btn.style.animationDelay = `${i * 0.05}s`;
      btn.addEventListener('click', () => {
        addMsg(signed(label), 'user');
        box?.scrollIntoView({ block: 'nearest' });
        run(next);
      });
      replies.appendChild(btn);
    });
    // The buttons take their room from the thread, so its end moved.
    scrollDown();
  }

  /* An answer is read first, and then comes what to ask next. The greeting
     asks for nothing, so its questions stand under it from the start. */
  async function run(id, { greeting = false } = {}) {
    const node = script[id] ?? script[fallbackNode];
    if (!node) return;

    turn += 1;
    const mine = turn;
    const opts = node.opts ?? script[fallbackNode].opts;
    // The question that was chosen goes, and must not take the keyboard with it.
    if (replies.contains(document.activeElement)) thread.focus({ preventScroll: true });
    replies.innerHTML = '';
    if (greeting) showOpts(opts);

    for (const m of node.msgs ?? []) await typeThen(mine, () => addMsg(m, 'bot'), m.length);
    if (node.card) await typeThen(mine, () => addCard(node.card), 80);
    for (const m of node.msgs2 ?? []) await typeThen(mine, () => addMsg(m, 'bot'), m.length);

    if (!greeting && mine === turn) showOpts(opts);
  }

  return { start: (id = 'start') => run(id, { greeting: true }) };
}
