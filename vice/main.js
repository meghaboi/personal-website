import NeonLogo from './fx/neon-logo.js';
import SlicedWaves from './fx/sliced-waves.js';
import Topography from './fx/topography.js';
import FaultyTerminal from './fx/faulty-terminal.js';
import Galaxy from './fx/galaxy.js';
import NeonGlyphs from './fx/neon-glyphs.js';
import MidnightFM from './audio.js';

/* ------------------------------------------------------------------ */
/* Environment                                                         */
/* ------------------------------------------------------------------ */
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const mq = q => window.matchMedia?.(q).matches ?? false;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const reduce = mq('(prefers-reduced-motion: reduce)');
const finePointer = mq('(hover: hover) and (pointer: fine)');
const isSmall = () => window.innerWidth < 760;
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
const motion = Boolean(gsap && ScrollTrigger) && !reduce;
root.classList.toggle('motion', motion);

const hasWebGL = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
})();
root.classList.add(hasWebGL ? 'has-webgl' : 'no-webgl');

const DPR = Math.min(window.devicePixelRatio || 1, 2);
const FX_DPR = isSmall() ? Math.min(DPR, 1.25) : Math.min(DPR, 1.5);

if (motion) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
}
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/** Create a WebGL effect, marking the container on failure so CSS fallbacks show. */
const makeFx = (Cls, el, props) => {
  if (!el) return null;
  if (!hasWebGL) {
    el.classList.add('fx-failed');
    return null;
  }
  try {
    const fx = new Cls(el, props);
    if (!fx.ok) el.classList.add('fx-failed');
    return fx;
  } catch (error) {
    console.warn('[fx]', error);
    el.classList.add('fx-failed');
    return null;
  }
};

/** Per-frame loop on the GSAP ticker when available (keeps Lenis/ScrollTrigger in sync). */
const onFrame = fn => {
  if (gsap) {
    gsap.ticker.add(fn);
    return () => gsap.ticker.remove(fn);
  }
  let id = 0;
  let last = performance.now();
  const loop = now => {
    fn(now / 1000, now - last);
    last = now;
    id = requestAnimationFrame(loop);
  };
  id = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(id);
};

/* ------------------------------------------------------------------ */
/* Text splitting                                                      */
/* ------------------------------------------------------------------ */
function split(el, mode = 'chars') {
  if (el._split) return el._split;
  const label = el.textContent.replace(/\s+/g, ' ').trim();
  const chars = [];
  const words = [];
  const walk = (node, inEm) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(' '));
            return;
          }
          const w = document.createElement('span');
          w.className = 'w';
          const pieces = mode === 'chars' && !inEm ? [...part] : [part];
          pieces.forEach(p => {
            const c = document.createElement('span');
            c.className = 'c';
            c.textContent = p;
            w.appendChild(c);
            chars.push(c);
          });
          words.push(w);
          frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child, inEm || child.tagName === 'EM');
      }
    });
  };
  walk(el, false);
  if (/^H[1-6]$/.test(el.tagName)) el.setAttribute('aria-label', label);
  el._split = { chars, words };
  return el._split;
}

function scramble(el, text) {
  if (!el) return;
  if (reduce) {
    el.textContent = text;
    return;
  }
  const glyphs = '!<>-_/[]{}=+*^?#ABCDEF0123456789';
  let frame = 0;
  clearInterval(el._scramble);
  el._scramble = setInterval(() => {
    frame++;
    let out = '';
    for (let i = 0; i < text.length; i++) {
      out += i < frame / 2 || text[i] === ' ' ? text[i] : glyphs[Math.floor(Math.random() * glyphs.length)];
    }
    el.textContent = out;
    if (frame / 2 >= text.length) clearInterval(el._scramble);
  }, 28);
}

/* ------------------------------------------------------------------ */
/* Smooth scroll                                                       */
/* ------------------------------------------------------------------ */
let lenis = null;
let scrollVelocity = 0;

function setupLenis() {
  if (!motion || !window.Lenis) return;
  lenis = new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 1 });
  lenis.on('scroll', event => {
    scrollVelocity = event.velocity || 0;
    ScrollTrigger.update();
  });
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollToTarget(hash) {
  const target = hash === '#home' || hash === '#top' ? 0 : document.querySelector(hash);
  if (target === null) return;
  if (lenis) lenis.scrollTo(target, { duration: 1.6, easing: t => 1 - Math.pow(1 - t, 4) });
  else if (target === 0) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}

/* ------------------------------------------------------------------ */
/* Preloader                                                           */
/* ------------------------------------------------------------------ */
function runPreloader({ onCovered }) {
  return new Promise(resolve => {
    const pre = $('#preloader');
    if (!pre || !root.classList.contains('is-loading')) {
      onCovered();
      resolve();
      return;
    }

    let visited = false;
    try {
      visited = sessionStorage.getItem('mp-visited') === '1';
      sessionStorage.setItem('mp-visited', '1');
    } catch {}

    const minTime = reduce ? 250 : visited ? 1200 : 2700;
    const terminal = reduce
      ? null
      : makeFx(FaultyTerminal, $('.pre-fx', pre), {
        tint: '#ff3fa4',
        glyphs: 'characters',
        scale: 1.35,
        gridMul: [2, 1],
        digitSize: 1.3,
        timeScale: 0.7,
        scanlineIntensity: 0.6,
        glow: 1.1,
        brightness: 0.85,
        curvature: 0.22,
        chromaticAberration: 1.5,
        mouseStrength: 0.4,
        clickEffect: 'glitch',
        vignette: 0.55,
        persistence: 0.6,
        scramble: 0.8,
        dpr: Math.min(DPR, 1.25)
      });

    const num = $('.pre-num', pre);
    const bar = $('.pre-bar i', pre);
    const log = $('.pre-log', pre);
    const lines = [
      'BOOTING NEON_OS v8.6',
      'TUNING MIDNIGHT FM 88.1',
      'PLANTING PALM_TREES.DAT',
      'CALIBRATING SUNSET',
      'COMPILING SHADERS',
      'WELCOME TO THE NIGHT SHIFT'
    ];
    let logged = 0;

    const tasks = [
      document.fonts?.ready ?? Promise.resolve(),
      new Promise(r => (document.readyState === 'complete' ? r() : window.addEventListener('load', r, { once: true })))
    ];
    let finished = 0;
    tasks.forEach(p => Promise.resolve(p).catch(() => null).then(() => finished++));

    const start = performance.now();
    let shown = 0;
    let skip = false;
    let exiting = false;
    const onSkip = () => {
      skip = true;
    };
    pre.addEventListener('pointerdown', onSkip);
    window.addEventListener('keydown', onSkip);

    const finish = () => {
      pre.removeEventListener('pointerdown', onSkip);
      window.removeEventListener('keydown', onSkip);
      terminal?.destroy();
      root.classList.remove('is-loading');
      pre.remove();
      resolve();
    };

    const exit = () => {
      exiting = true;
      terminal?.hit(0.5, 0.5);
      if (!motion) {
        onCovered();
        finish();
        return;
      }
      gsap.to(['.pre-center', '.pre-top', '.pre-bottom'], {
        opacity: 0,
        scale: 1.04,
        duration: 0.35,
        delay: 0.25,
        ease: 'power2.in',
        onComplete: () =>
          pixelTransition({
            onCovered: () => {
              terminal?.destroy();
              pre.style.visibility = 'hidden';
              onCovered();
            },
            onDone: finish
          })
      });
    };

    let lastTick = start;
    const tick = () => {
      if (exiting) return;
      const now = performance.now();
      const elapsed = now - start;
      const dt = Math.min(0.25, (now - lastTick) / 1000);
      lastTick = now;
      const timeP = clamp(elapsed / minTime, 0, 1);
      const ready = finished >= tasks.length;
      let target = Math.min(timeP, ready ? 1 : 0.88);
      if (skip || elapsed > 6000) target = 1;
      shown += (target - shown) * (1 - Math.exp(-dt / (skip ? 0.06 : 0.22)));
      if (target === 1 && (shown > 0.995 || elapsed > 7000)) shown = 1;
      const pct = Math.round(shown * 100);
      if (num) num.textContent = String(pct).padStart(3, '0');
      if (bar) bar.style.transform = `scaleX(${shown})`;
      const want = Math.min(lines.length, Math.floor(shown * lines.length + 0.4));
      while (logged < want && log) {
        log.lastElementChild?.classList.add('ok');
        const li = document.createElement('li');
        li.textContent = lines[logged++];
        log.appendChild(li);
        terminal?.hit(Math.random(), Math.random());
      }
      if (shown >= 1) {
        log?.lastElementChild?.classList.add('ok');
        exit();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Pixel transition: the screen shatters into a grid of neon pixels that snap shut over the preloader,
 * then the grid opens from the centre outward (each pixel flashes, then collapses) to reveal the hero.
 */
function pixelTransition({ onCovered, onDone }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pixel-veil';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const w = window.innerWidth;
  const h = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  ctx.scale(ratio, ratio);

  const size = Math.max(22, Math.round(Math.max(w, h) / 32));
  const cols = Math.ceil(w / size);
  const rows = Math.ceil(h / size);
  const cx = cols / 2;
  const cy = rows / 2;
  const far = Math.hypot(cx, cy);
  const flash = ['#ff3fa4', '#3ff0ff', '#ff6ad5', '#ffe27a', '#b18cff'];
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / far;
      cells.push({
        x: x * size,
        y: y * size,
        inAt: Math.random() * 0.34,
        outAt: d * 0.6 + Math.random() * 0.22,
        color: flash[(Math.random() * flash.length) | 0],
        accent: Math.random() > 0.9
      });
    }
  }

  const COVER = 0.46;
  const FLASH = 0.09;
  const SHRINK = 0.32;
  const night = '#0b0420';
  const start = performance.now();
  let openAt = 0;
  let last = 0;
  let o = -0.12;

  const drawCell = (c, scale, fill, alpha = 1) => {
    const sz = size * scale;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fillRect(c.x + (size - sz) / 2, c.y + (size - sz) / 2, Math.ceil(sz), Math.ceil(sz));
  };

  const draw = now => {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, w, h);

    if (!openAt) {
      for (const c of cells) {
        const k = (t - c.inAt) / FLASH;
        if (k <= 0) continue;
        drawCell(c, 1, night);
        if (k < 1) drawCell(c, 1, c.color, 1 - k);
        else if (c.accent) drawCell(c, 0.86, c.color, 0.14);
      }
      ctx.globalAlpha = 1;
      if (t >= COVER) {
        onCovered();
        openAt = performance.now();
        last = openAt;
      }
      requestAnimationFrame(draw);
      return;
    }

    // Frame-capped clock: heavy WebGL init right after onCovered() can stall a few frames,
    // so advance at most ~1/30s per frame and the opening always plays out in full.
    o += Math.min((now - last) / 1000, 1 / 30);
    last = now;
    let alive = false;
    for (const c of cells) {
      const local = o - c.outAt;
      if (local < 0) {
        drawCell(c, 1, night);
        if (c.accent) drawCell(c, 0.86, c.color, 0.14);
        alive = true;
        continue;
      }
      const k = local / SHRINK;
      if (k >= 1) continue;
      alive = true;
      const scale = 1 - k * k * k;
      drawCell(c, scale, night);
      if (k < 0.45) drawCell(c, scale, c.color, 0.9 * (1 - k / 0.45));
    }
    ctx.globalAlpha = 1;
    if (alive) requestAnimationFrame(draw);
    else {
      canvas.remove();
      onDone();
    }
  };
  requestAnimationFrame(draw);
}

/** Neon sign power-on: the flare sweeps the dim tubes, then they stay lit. */
function switchOn(logo) {
  if (!logo || logo._on) return;
  logo._on = true;
  logo.ignite();
  setTimeout(() => logo.set({ idle: 'lit' }), reduce ? 0 : 900);
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */
let heroTerrain = null;
let heroLogo = null;
let heroGalaxy = null;
let heroIntro = null;

function initHero() {
  heroGalaxy = makeFx(Galaxy, $('.hero-galaxy'), {
    starColors: ['#ff6ad5', '#3ff0ff', '#ffd9a8', '#b18cff'],
    density: 1.15,
    glowIntensity: 0.42,
    twinkleIntensity: 0.55,
    rotationSpeed: 0.04,
    starSpeed: 0.6,
    repulsionStrength: 2.2,
    layers: 5,
    intro: true,
    dpr: isSmall() ? 1 : FX_DPR
  });

  heroTerrain = makeFx(Topography, $('.hero-terrain'), {
    color: '#ff3fa4',
    lineCount: 18,
    lineWidth: 1.2,
    elevation: 1,
    tilt: 26,
    speed: 0.5,
    glow: 0.9,
    markers: 'none',
    fog: 0.3,
    foreground: 0.25,
    detail: 0.35,
    morph: 0.25,
    depthOfField: 0.35,
    hoverEffect: 'lift',
    clickEffect: 'pulse',
    glitch: 0,
    mouseStrength: 0.7,
    parallax: 0.5,
    trail: 0.4,
    dpr: isSmall() ? 1 : FX_DPR
  });

  heroLogo = makeFx(NeonLogo, $('.hero-logo'), {
    text: 'Meghanadh',
    fontFamily: "'Mr Dafoe', cursive",
    fontWeight: 400,
    scale: 0.94,
    baseColor: '#ff5ec4',
    heat: 0.6,
    radius: 1.7,
    softness: 0.14,
    swell: 0.25,
    idle: 'drift',
    speed: 1.4,
    dpr: FX_DPR
  });

  if (!motion) {
    heroLogo?.set({ idle: 'lit' });
    return;
  }

  heroIntro = gsap
    .timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .from('.hero-terrain', { yPercent: 30, opacity: 0, duration: 2.2 }, 0.2)
    .from('.hero-logo', { opacity: 0, scale: 0.88, duration: 1.8 }, 0.35)
    .add(() => switchOn(heroLogo), 1.0)
    .from('.hero-roles > *', { yPercent: 120, opacity: 0, duration: 1, stagger: 0.06 }, 0.9)
    .from('.scroll-cue', { opacity: 0, duration: 1 }, 1.3)
    .from('.navbar', { yPercent: -100, opacity: 0, duration: 1.2 }, 0.9);

  // Scroll: punch into hyperspace while the name lifts away and the terrain tilts under you.
  gsap
    .timeline({
      scrollTrigger: {
        trigger: '.hero',
        start: 'top top',
        end: '+=100%',
        scrub: 1,
        pin: true,
        invalidateOnRefresh: true,
        onUpdate: self => {
          const p = self.progress;
          heroGalaxy?.warp(p * 1.3, true);
          heroTerrain?.set({ tilt: 26 + p * 40, elevation: 1 + p * 0.6, speed: 0.5 + p * 2 });
        }
      }
    })
    .to('.hero-inner', { yPercent: -14, scale: 1.15, opacity: 0, ease: 'power1.in' }, 0)
    .to('.hero-terrain', { y: () => window.innerHeight * 0.12, ease: 'none' }, 0)
    .to('.scroll-cue', { opacity: 0, ease: 'none' }, 0);
}

/* ------------------------------------------------------------------ */
/* Scroll choreography                                                 */
/* ------------------------------------------------------------------ */
function initScroll() {
  initMarquees();
  if (!motion) return;

  // Section titles: masked char rise.
  $$('[data-split="chars"]').forEach(el => {
    if (el.closest('.hero')) return;
    const { chars } = split(el);
    gsap.from(chars, {
      yPercent: 118,
      rotate: 8,
      opacity: (i, c) => (c.closest('em') ? 0 : 1),
      duration: 1.15,
      ease: 'expo.out',
      stagger: 0.022,
      scrollTrigger: { trigger: el, start: 'top 86%', toggleActions: 'play none none reverse' }
    });
  });

  // Manifesto: words light up as you read.
  $$('[data-scrub-words]').forEach(el => {
    const { chars: words } = split(el, 'words');
    gsap.fromTo(
      words,
      { opacity: 0.12 },
      {
        opacity: 1,
        stagger: 0.12,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 78%', end: 'bottom 45%', scrub: true }
      }
    );
  });

  // Counters.
  $$('[data-count]').forEach(el => {
    const end = Number(el.dataset.count) || 0;
    const counter = { v: 0 };
    el.textContent = '0';
    ScrollTrigger.create({
      trigger: el,
      start: 'top 92%',
      once: true,
      onEnter: () =>
        gsap.to(counter, {
          v: end,
          duration: end > 100 ? 2.4 : 1.4,
          ease: 'power3.out',
          onUpdate: () => {
            el.textContent = Math.round(counter.v).toLocaleString('en-US');
          }
        })
    });
  });

  // Card grids rise in with depth.
  [['.stats-grid', '.stat-chip'], ['.numbers-grid', '.number-card']].forEach(([grid, item]) => {
    const g = $(grid);
    if (!g) return;
    gsap.from($$(item, g), {
      y: 80,
      opacity: 0,
      scale: 0.94,
      duration: 1.2,
      ease: 'expo.out',
      stagger: { each: 0.08, grid: 'auto', from: 'start' },
      scrollTrigger: { trigger: g, start: 'top 85%' }
    });
  });

  // Numbers background marquee drifts diagonally.
  gsap.to('.numbers-marquee', {
    xPercent: -12,
    ease: 'none',
    scrollTrigger: { trigger: '.numbers', start: 'top bottom', end: 'bottom top', scrub: true }
  });

  // Experience: stacking case files.
  const cases = $$('.case-card');
  // Cards taller than the viewport pin by their bottom edge, so nothing gets covered before it is read.
  const pinCases = () => {
    cases.forEach(card => {
      card.style.top = '';
      const base = parseFloat(getComputedStyle(card).top) || 0;
      card.style.top = `${Math.min(base, window.innerHeight - card.offsetHeight - 24)}px`;
    });
  };
  pinCases();
  window.addEventListener('resize', pinCases);
  document.fonts?.ready.then(pinCases);
  cases.forEach((card, i) => {
    gsap.from(card, {
      y: 120,
      opacity: 0,
      duration: 1.3,
      ease: 'expo.out',
      scrollTrigger: { trigger: card, start: 'top 90%' }
    });
    const mask = $('.case-media-mask', card);
    if (mask) {
      gsap.fromTo(
        mask,
        { clipPath: 'inset(100% 0% 0% 0% round 20px)' },
        {
          clipPath: 'inset(0% 0% 0% 0% round 20px)',
          duration: 1.4,
          ease: 'expo.inOut',
          scrollTrigger: { trigger: mask, start: 'top 85%' }
        }
      );
      const img = $('img', mask);
      if (img) gsap.fromTo(
        img,
        { scale: 1.35, yPercent: -6 },
        { scale: 1, yPercent: 6, ease: 'none', scrollTrigger: { trigger: mask, start: 'top bottom', end: 'bottom top', scrub: true } }
      );
    }
    const next = cases[i + 1];
    if (next) {
      gsap.to($('.case-inner', card), {
        scale: 0.9,
        opacity: 0.3,
        ease: 'none',
        scrollTrigger: { trigger: next, start: 'top 85%', end: 'top 140px', scrub: true }
      });
    }
  });

  initCoverflow();

  // Stations tune in.
  gsap.from('.station', {
    y: 40,
    opacity: 0,
    duration: 1,
    ease: 'expo.out',
    stagger: 0.07,
    scrollTrigger: { trigger: '.station-list', start: 'top 82%' }
  });

  // Contact.
  gsap.from(['.contact-copy', '.contact-form'], {
    y: 60,
    opacity: 0,
    duration: 1.2,
    ease: 'expo.out',
    stagger: 0.12,
    scrollTrigger: { trigger: '.contact-wrap', start: 'top 70%' }
  });
  ScrollTrigger.create({
    trigger: '.contact-logo',
    start: 'top 75%',
    onEnter: () => switchOn(contactLogo),
    onEnterBack: () => contactLogo?.ignite()
  });

  // Footer wordmark rises letter by letter.
  const footer = $('.footer-big');
  if (footer) {
    const { chars } = split(footer);
    gsap.from(chars, {
      yPercent: 100,
      ease: 'none',
      stagger: 0.04,
      scrollTrigger: { trigger: '.site-footer', start: 'top bottom', end: 'bottom bottom', scrub: true }
    });
  }

  initTracking();
}

function initCoverflow() {
  const section = $('.work');
  const track = $('.work-track');
  if (!section || !track) return;
  const cards = [...track.children];
  const current = $('.work-current');
  const progress = $('.work-progress i');
  const total = $('.work-total');
  if (total) total.textContent = String(cards.length).padStart(2, '0');
  let active = -1;

  const update = () => {
    const vw = window.innerWidth;
    let best = 0;
    let bestD = Infinity;
    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const d = (r.left + r.width / 2 - vw / 2) / (vw / 2);
      const ad = Math.min(Math.abs(d), 1.8);
      const inner = card.firstElementChild;
      inner.style.transform = `translateZ(${(-ad * 280).toFixed(1)}px) rotateY(${clamp(-d * 40, -62, 62).toFixed(2)}deg) scale(${(1 - ad * 0.05).toFixed(3)})`;
      inner.style.opacity = String(clamp(1.35 - ad * 0.6, 0.15, 1).toFixed(3));
      if (Math.abs(d) < bestD) {
        bestD = Math.abs(d);
        best = i;
      }
    });
    if (best !== active) {
      cards[active]?.classList.remove('is-active');
      cards[best].classList.add('is-active');
      active = best;
      if (current) current.textContent = String(best + 1).padStart(2, '0');
    }
  };

  const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
  gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    onUpdate: update,
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => `+=${distance()}`,
      pin: true,
      scrub: 0.8,
      invalidateOnRefresh: true,
      onUpdate: self => progress && (progress.style.transform = `scaleX(${self.progress})`),
      onRefresh: update
    }
  });
  update();
}

function initMarquees() {
  const rows = $$('[data-marquee]').map(row => {
    const unit = row.firstElementChild;
    return { row, unit, speed: Number(row.dataset.marquee) || 1, x: 0, w: 0, visible: true };
  });
  if (!rows.length) return;
  const measure = () => {
    rows.forEach(r => {
      r.row.querySelectorAll('[data-clone]').forEach(n => n.remove());
      r.w = r.unit.offsetWidth || 1;
      const copies = Math.ceil((window.innerWidth * 2) / r.w) + 1;
      for (let i = 0; i < copies; i++) {
        const clone = r.unit.cloneNode(true);
        clone.dataset.clone = '';
        clone.setAttribute('aria-hidden', 'true');
        r.row.appendChild(clone);
      }
    });
  };
  measure();
  document.fonts?.ready.then(measure);
  window.addEventListener('resize', measure);
  if (reduce) return;

  const io = new IntersectionObserver(entries =>
    entries.forEach(e => {
      const r = rows.find(x => x.row === e.target);
      if (r) r.visible = e.isIntersecting;
    })
  );
  rows.forEach(r => io.observe(r.row));

  let skew = 0;
  let dir = 1;
  onFrame((t, dt) => {
    const v = scrollVelocity;
    if (Math.abs(v) > 0.5) dir = v < 0 ? -1 : 1;
    const boost = 1 + Math.min(Math.abs(v) * 0.12, 7);
    skew += (clamp(-v * 0.5, -10, 10) - skew) * 0.1;
    rows.forEach(r => {
      if (!r.visible) return;
      r.x -= r.speed * boost * dir * Math.min(dt, 50) * 0.07;
      if (r.x <= -r.w) r.x += r.w;
      if (r.x > 0) r.x -= r.w;
      r.row.style.transform = `translate3d(${r.x.toFixed(1)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
    });
  });
}

function initTracking() {
  const np = $('.np-track');
  const links = $$('.nav-links a');
  $$('section[data-track]').forEach(section => {
    const spacer = section.parentElement?.classList.contains('pin-spacer') ? section.parentElement : section;
    ScrollTrigger.create({
      trigger: spacer,
      start: 'top center',
      end: 'bottom center',
      onToggle: self => {
        if (!self.isActive) return;
        scramble(np, section.dataset.track);
        links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === `#${section.id}`));
      }
    });
  });
}

/* ------------------------------------------------------------------ */
/* Contact FX (lazy)                                                   */
/* ------------------------------------------------------------------ */
let contactLogo = null;

function lazyFx(el, create) {
  if (!el) return;
  const io = new IntersectionObserver(
    entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      create();
    },
    { rootMargin: '600px 0px' }
  );
  io.observe(el);
}

function initSectionFx() {
  lazyFx($('.manifesto-orb'), async () => {
    if (!hasWebGL) return;
    try {
      const { default: CrystalBall } = await import('./fx/crystal-ball.js');
      makeFx(CrystalBall, $('.manifesto-orb'), {
        preset: 'plasma',
        color: '#ff4fc8',
        size: 0.78,
        particleCount: isSmall() ? 8000 : 15000,
        hoverStrength: 0.8
      });
    } catch (error) {
      console.warn('[orb]', error);
    }
  });
  lazyFx($('.work-glyphs'), () =>
    makeFx(NeonGlyphs, $('.work-glyphs'), {
      colors: ['#ff6ad5', '#3ff0ff', '#ea6fe0', '#6fd6f7', '#ffd9a8'],
      cellSize: isSmall() ? 14 : 18,
      density: 0.09,
      tilt: 28,
      speed: 0.18,
      glow: 0.8,
      brightness: 0.9,
      fade: 0.8,
      dpr: isSmall() ? 1 : FX_DPR
    })
  );
}

function initContactFx() {
  const contact = $('#contact');
  if (!contact) return;
  const io = new IntersectionObserver(
    entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      makeFx(SlicedWaves, $('.contact-waves'), {
        color1: '#ffd9a8',
        color2: '#ff3fa4',
        color3: '#3ff0ff',
        ribbons: 3,
        spacing: 24,
        barWidth: 0.5,
        ribbonHeight: 0.24,
        amplitude: 0.12,
        spread: 0.12,
        position: 0.7,
        perspective: 0.5,
        curve: 0.55,
        glow: 1.2,
        brightness: 1.15,
        fade: 0.25,
        dpr: FX_DPR
      });
      contactLogo = makeFx(NeonLogo, $('.contact-logo'), {
        text: "Let's build",
        fontFamily: "'Mr Dafoe', cursive",
        fontWeight: 400,
        scale: 0.92,
        baseColor: '#5fe9ff',
        colors: ['#e9fdff', '#a6f3fa', '#6fd6f7', '#ff9ae6', '#ea6fe0', '#d351b6', '#5b1c8f', '#121646'],
        heat: 0.55,
        radius: 1.6,
        softness: 0.14,
        swell: 0.2,
        idle: 'drift',
        speed: 1.2,
        dpr: FX_DPR
      });
      if (!motion) contactLogo?.set({ idle: 'lit' });
    },
    { rootMargin: '700px 0px' }
  );
  io.observe(contact);
}

/* ------------------------------------------------------------------ */
/* Chrome: cursor, magnet, tilt, nav, menu, clock, anchors, form        */
/* ------------------------------------------------------------------ */
function initCursor() {
  if (!finePointer || reduce) return;
  const cursor = $('.cursor');
  if (!cursor) return;
  root.classList.add('has-cursor');
  const ring = $('.cursor-ring', cursor);
  const dot = $('.cursor-dot', cursor);
  const label = $('.cursor-label', cursor);
  const m = { x: -100, y: -100 };
  const r = { x: -100, y: -100 };
  window.addEventListener(
    'pointermove',
    e => {
      m.x = e.clientX;
      m.y = e.clientY;
    },
    { passive: true }
  );
  window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
  document.documentElement.addEventListener('pointerleave', () => (cursor.style.opacity = '0'));
  document.documentElement.addEventListener('pointerenter', () => (cursor.style.opacity = '1'));
  document.addEventListener('pointerover', e => {
    const el = e.target.closest?.('a, button, [data-cursor], .magnetic, input, textarea');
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

function initMagnetic() {
  if (!finePointer || !motion) return;
  $$('.magnetic').forEach(el => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
    el.addEventListener('pointermove', e => {
      const b = el.getBoundingClientRect();
      xTo((e.clientX - b.left - b.width / 2) * 0.35);
      yTo((e.clientY - b.top - b.height / 2) * 0.35);
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, 0.35)' });
    });
  });
}

function initTilt() {
  if (!finePointer || !motion) return;
  $$('[data-tilt]').forEach(el => {
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    el.addEventListener('pointermove', e => {
      const b = el.getBoundingClientRect();
      ry(((e.clientX - b.left) / b.width - 0.5) * 16);
      rx(-((e.clientY - b.top) / b.height - 0.5) * 16);
    });
    el.addEventListener('pointerleave', () => {
      rx(0);
      ry(0);
    });
  });
}

function initNav() {
  const header = $('.site-header');
  $$('.nav-links a').forEach(a => {
    a.innerHTML = `<span>${a.textContent}</span>`;
  });

  let lastY = 0;
  const onScroll = y => {
    header?.classList.toggle('is-scrolled', y > 40);
    const down = y > lastY + 2;
    const up = y < lastY - 2;
    if (down && y > window.innerHeight * 0.6) header?.classList.add('is-hidden');
    else if (up) header?.classList.remove('is-hidden');
    lastY = y;
  };
  if (lenis) lenis.on('scroll', e => onScroll(e.scroll));
  else window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });

  // Menu
  const toggle = $('.menu-toggle');
  const menu = $('#menu');
  const setMenu = open => {
    root.classList.toggle('menu-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    menu?.setAttribute('aria-hidden', String(!open));
    if (open) {
      lenis?.stop();
      header?.classList.remove('is-hidden');
      if (motion) gsap.fromTo('.menu-links li', { yPercent: 120, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, ease: 'expo.out', stagger: 0.06, delay: 0.15 });
    } else {
      lenis?.start();
    }
  };
  toggle?.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && root.classList.contains('menu-open')) setMenu(false);
  });

  // Anchor links
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const hash = a.getAttribute('href');
    if (hash.length < 2) return;
    e.preventDefault();
    if (root.classList.contains('menu-open')) setMenu(false);
    scrollToTarget(hash);
  });

  // Clock + rec timer
  const clock = $('.nav-clock');
  const rec = $('.hero-hud .tl');
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const t0 = Date.now();
  const tickClock = () => {
    if (clock) clock.textContent = `HYD ${fmt.format(new Date())}`;
    if (rec) {
      const s = Math.floor((Date.now() - t0) / 1000);
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      rec.textContent = `REC ● ${hh}:${mm}:${ss}`;
    }
  };
  tickClock();
  setInterval(tickClock, 1000);
}

function initForm() {
  const contactForm = $('#contact-form');
  const formMessage = $('#form-message');
  const formSuccess = $('#form-success');
  const submitBtn = contactForm?.querySelector('.submit-btn span');
  const button = contactForm?.querySelector('.submit-btn');
  const setFormMessage = text => {
    if (formMessage) formMessage.textContent = text;
  };

  contactForm?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!contactForm.reportValidity()) return;
    const originalLabel = submitBtn?.textContent;
    if (button) button.disabled = true;
    if (submitBtn) submitBtn.textContent = 'Sending...';
    setFormMessage('');
    try {
      const payload = Object.fromEntries(new FormData(contactForm));
      const res = await fetch(contactForm.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && String(json.success) === 'true') {
        contactForm.reset();
        contactForm.hidden = true;
        if (formSuccess) {
          formSuccess.hidden = false;
          if (motion) gsap.from(formSuccess, { scale: 0.9, opacity: 0, duration: 0.8, ease: 'expo.out' });
        }
        contactLogo?.ignite();
      } else {
        setFormMessage(json.message || `Could not send (error ${res.status}). Please try again.`);
      }
    } catch {
      setFormMessage('Network error. Check your connection and try again.');
    } finally {
      if (button) button.disabled = false;
      if (submitBtn) submitBtn.textContent = originalLabel;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Music                                                               */
/* ------------------------------------------------------------------ */
const radio = new MidnightFM();

function initSound() {
  const button = $('[data-sound-toggle]');
  const label = button ? $('.np-label', button) : null;
  radio.onChange(playing => {
    button?.classList.toggle('is-playing', playing);
    button?.setAttribute('aria-pressed', String(playing));
    if (label) label.textContent = playing ? 'NOW PLAYING' : 'SOUND OFF';
  });
  button?.addEventListener('click', () => radio.toggle());
  radio.armOnGesture();
  onFrame(() => radio.setEnergy(Math.min(Math.abs(scrollVelocity) / 40, 1)));
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
async function boot() {
  window.__mpBoot = true;
  const hash = location.hash && location.hash.length > 1 ? location.hash : '';
  window.scrollTo(0, 0);

  setupLenis();
  lenis?.stop();
  initNav();
  initCursor();
  initForm();
  initSound();

  let built = false;
  const build = () => {
    if (built) return;
    built = true;
    initHero();
    initScroll();
    initMagnetic();
    initTilt();
    initContactFx();
    initSectionFx();
    heroIntro?.play();
  };

  await runPreloader({ onCovered: build });
  build();

  lenis?.start();
  root.classList.add('is-ready');
  if (motion) {
    ScrollTrigger.refresh();
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }
  if (hash) setTimeout(() => scrollToTarget(hash), 150);
}

boot();
