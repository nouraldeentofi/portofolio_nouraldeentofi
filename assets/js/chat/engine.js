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

export function createChat({ script, thread, typing, replies, fallbackNode = 'menu' }) {
  let busy = false;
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
     end only its last line was in view. Before the first question, never past
     the top of the last message: on a phone the box is lower than his
     greeting. */
  const scrollDown = () => {
    const end = thread.scrollHeight - thread.clientHeight;
    const first = asked ?? thread.children[thread.children.length - 1];
    const top = first ? thread.scrollTop + first.getBoundingClientRect().top - thread.getBoundingClientRect().top - 12 : end;
    thread.scrollTop = Math.min(end, top);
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

  function typeThen(fn, len) {
    if (reduced) { fn(); return Promise.resolve(); }
    return new Promise((resolve) => {
      typing.classList.add('is-on');
      scrollDown();
      setTimeout(() => {
        typing.classList.remove('is-on');
        fn();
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
      btn.innerHTML = label;
      btn.style.animationDelay = `${i * 0.05}s`;
      btn.addEventListener('click', () => {
        if (busy) return;
        addMsg(label, 'user');
        run(next);
      });
      replies.appendChild(btn);
    });
    // The buttons take their room from the thread, so its end moved.
    scrollDown();
  }

  async function run(id) {
    const node = script[id] ?? script[fallbackNode];
    if (!node) return;

    busy = true;
    replies.innerHTML = '';

    for (const m of node.msgs ?? []) await typeThen(() => addMsg(m, 'bot'), m.length);
    if (node.card) await typeThen(() => addCard(node.card), 80);
    for (const m of node.msgs2 ?? []) await typeThen(() => addMsg(m, 'bot'), m.length);

    showOpts(node.opts ?? script[fallbackNode].opts);
    busy = false;
  }

  return { start: (id = 'start') => run(id) };
}
