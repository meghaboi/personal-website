// Essay pages: starfield that warps with scroll speed, reading progress, title reveal, smooth scroll, music.
import Galaxy from './fx/galaxy.js';
import MidnightFM from './audio.js';

const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
const motion = Boolean(gsap && ScrollTrigger) && !reduce;
root.classList.toggle('motion', motion);
root.classList.add('is-ready');

let velocity = 0;
let lenis = null;
const frameFns = [];
const onFrame = fn => frameFns.push(fn);
const tick = () => frameFns.forEach(fn => fn());
if (gsap) gsap.ticker.add(tick);
else {
  const loop = () => {
    tick();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* Smooth scroll */
if (motion && window.Lenis) {
  gsap.registerPlugin(ScrollTrigger);
  lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on('scroll', e => {
    velocity = e.velocity || 0;
    ScrollTrigger.update();
  });
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
} else {
  let last = window.scrollY;
  onFrame(() => {
    velocity = window.scrollY - last;
    last = window.scrollY;
  });
}

/* Starfield */
let galaxy = null;
try {
  const bg = $('.post-bg');
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  if (bg && gl) {
    galaxy = new Galaxy(bg, {
      starColors: ['#ff6ad5', '#3ff0ff', '#ffd9a8', '#b18cff'],
      density: 1.1,
      glowIntensity: 0.32,
      twinkleIntensity: 0.5,
      rotationSpeed: 0.02,
      starSpeed: 0.35,
      mouseRepulsion: false,
      clickWarp: false,
      layers: 4,
      dpr: Math.min(window.devicePixelRatio || 1, 1.25)
    });
  }
} catch (error) {
  console.warn('[fx]', error);
}
let warp = 0;
onFrame(() => {
  warp += (Math.min(Math.abs(velocity) / 45, 1) - warp) * 0.08;
  galaxy?.warp(warp, true);
});

/* Reading progress */
const bar = $('.read-progress i');
onFrame(() => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
});

/* Nav */
const header = $('.site-header');
$$('.nav-links a').forEach(a => {
  a.dataset.text = a.textContent.trim();
  a.innerHTML = `<span>${a.textContent.trim()}</span>`;
});
let lastY = 0;
onFrame(() => {
  const y = window.scrollY;
  header?.classList.toggle('is-scrolled', y > 40);
  if (y > lastY + 2 && y > 300) header?.classList.add('is-hidden');
  else if (y < lastY - 2) header?.classList.remove('is-hidden');
  lastY = y;
});

/* Reveals */
if (motion) {
  const title = $('.blog-title');
  if (title) {
    const words = title.textContent.trim().split(/\s+/);
    title.setAttribute('aria-label', title.textContent.trim());
    title.innerHTML = words.map(w => `<span class="w"><span class="c">${w}</span></span>`).join(' ');
    gsap.from($$('.c', title), { yPercent: 115, rotate: 6, duration: 1.2, ease: 'expo.out', stagger: 0.05, delay: 0.15 });
  }
  gsap.from(['.back-link', '.blog-hero-tag', '.blog-byline span'], {
    y: 20,
    opacity: 0,
    duration: 1,
    ease: 'expo.out',
    stagger: 0.06,
    delay: 0.1
  });
  gsap.from('.blog-body .container', { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', delay: 0.35, clearProps: 'transform' });
}

/* Cursor */
if (finePointer && !reduce) {
  const cursor = $('.cursor');
  if (cursor) {
    root.classList.add('has-cursor');
    const ring = $('.cursor-ring', cursor);
    const dot = $('.cursor-dot', cursor);
    const label = $('.cursor-label', cursor);
    const m = { x: -100, y: -100 };
    const r = { x: -100, y: -100 };
    window.addEventListener('pointermove', e => {
      m.x = e.clientX;
      m.y = e.clientY;
    }, { passive: true });
    window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
    window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
    document.addEventListener('pointerover', e => {
      const el = e.target.closest?.('a, button, [data-cursor]');
      const text = el?.dataset.cursor || '';
      cursor.classList.toggle('is-hover', Boolean(el) && !text);
      cursor.classList.toggle('is-label', Boolean(text));
      label.textContent = text;
    });
    onFrame(() => {
      r.x += (m.x - r.x) * 0.2;
      r.y += (m.y - r.y) * 0.2;
      dot.style.transform = `translate3d(${m.x}px, ${m.y}px, 0) translate(-50%, -50%)`;
      ring.style.transform = `translate3d(${r.x}px, ${r.y}px, 0) translate(-50%, -50%)`;
      label.style.transform = ring.style.transform;
    });
  }
}

/* Music */
const radio = new MidnightFM();
const button = $('[data-sound-toggle]');
const npLabel = button ? $('.np-label', button) : null;
radio.onChange(playing => {
  button?.classList.toggle('is-playing', playing);
  button?.setAttribute('aria-pressed', String(playing));
  if (npLabel) npLabel.textContent = playing ? 'NOW PLAYING' : 'SOUND OFF';
});
button?.addEventListener('click', () => radio.toggle());
radio.armOnGesture();
onFrame(() => radio.setEnergy(Math.min(Math.abs(velocity) / 40, 1)));
