/**
 * The logos that pass by: under the hero of the home page, and at the head
 * of the footer of every page.
 *
 * The list and its button are in the HTML (`logoStrip` and `logosPause` in
 * scripts/lib/blocks.mjs) and the motion is in assets/css/logos.css. This
 * module only decides when it runs:
 *
 *   - while the strip is on screen (`is-live`), so nothing is animated out
 *     of sight,
 *   - until a visitor stops it with the button (`is-paused`), which stops
 *     every strip of the page, because what was asked is that it stop,
 *   - never while someone is on the row with the keyboard (`is-still`): the
 *     logo that has focus could be out of sight, so the row stands still as
 *     a plain row and scrolls to it. A click does not do this, or the logo
 *     would move from under the pointer before the click is over.
 *
 * For a visitor who asked for less motion the stylesheet moves nothing, and
 * the button stays hidden. Without this script nothing moves either.
 */
export function initLogos(doc = document, win = window) {
  const strips = [...doc.querySelectorAll('[data-logos]')];
  if (!strips.length) return;
  const buttons = [...doc.querySelectorAll('[data-logos-pause]')];

  const less = win.matchMedia('(prefers-reduced-motion: reduce)');
  const offer = () => buttons.forEach((button) => {
    button.hidden = less.matches;
  });
  offer();
  less.addEventListener('change', offer);

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const paused = !strips[0].classList.contains('is-paused');
      strips.forEach((strip) => strip.classList.toggle('is-paused', paused));
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(paused)));
    });
  });

  strips.forEach((strip) => {
    const row = strip.querySelector('.logos__row');
    row.addEventListener('focusin', ({ target }) => {
      if (!target.matches(':focus-visible')) return;
      strip.classList.toggle('is-still', true);
      target.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    row.addEventListener('focusout', ({ relatedTarget }) => {
      if (!row.contains(relatedTarget)) strip.classList.toggle('is-still', false);
    });
  });

  if (!win.IntersectionObserver) {
    strips.forEach((strip) => strip.classList.toggle('is-live', true));
    return;
  }
  const io = new win.IntersectionObserver((entries) => entries.forEach((entry) => entry.target.classList.toggle('is-live', entry.isIntersecting)));
  strips.forEach((strip) => io.observe(strip));
}
