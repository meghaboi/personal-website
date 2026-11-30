/**
 * Neon Nights OG images + favicons — meghanadh.online
 *
 * Renders og-card.html in headless Chrome (real fonts, real CSS) and writes:
 *   ../og/<slug>.png         1200x630 share cards, one per essay + home
 *   ../favicon-48.png, ../apple-touch-icon.png, ../icon-192.png, ../icon-512.png
 *
 * Usage:
 *   node generate-og.js                 # everything
 *   node generate-og.js --only <slug>   # one card
 *
 * New essay: add a row to ESSAYS ("|" splits title lines). Chrome path can be overridden with CHROME_PATH.
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const ESSAYS = [
  { slug: 'invested-blindness', n: '01', cat: 'STRATEGY', title: 'Invested|Blindness' },
  { slug: 'prompting-matters-more', n: '02', cat: 'AI', title: 'Prompting|Matters|More Now' },
  { slug: 'distribution-over-product', n: '03', cat: 'STRATEGY', title: 'Distribution|Over Product' },
  { slug: 'nobody-knows-whats-worth', n: '04', cat: 'MARKETS', title: 'Nobody Knows|What It\u2019s Worth' },
  { slug: 'open-source-won-frontier-broke', n: '05', cat: 'AI', title: 'Open Source Won.|The Frontier|Broke.' },
  { slug: 'why-gemini-wins', n: '06', cat: 'AI', title: 'Why Gemini|Wins the|AI Race' },
  { slug: 'trillion-on-vibes', n: '07', cat: 'MARKETS', title: '$1.77 Trillion|On Vibes' },
  { slug: 'ai-bubble-debate', n: '08', cat: 'MARKETS', title: 'The AI Bubble|Debate Is Asking|The Wrong Question' }
];

const only = (() => {
  const i = process.argv.indexOf('--only');
  return i > -1 ? process.argv[i + 1] : null;
})();

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  const card = 'file:///' + path.join(__dirname, 'og-card.html').replace(/\\/g, '/');
  fs.mkdirSync(path.join(ROOT, 'og'), { recursive: true });

  const shoot = async (query, out) => {
    await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
    await page.goto(`${card}?${new URLSearchParams(query)}`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('body[data-ready]');
    await page.screenshot({ path: out });
    console.log('✓', path.relative(ROOT, out));
  };

  if (!only || only === 'home') await shoot({ mode: 'home' }, path.join(ROOT, 'og', 'home.png'));
  for (const e of ESSAYS) {
    if (only && only !== e.slug) continue;
    await shoot({ n: e.n, cat: e.cat, title: e.title }, path.join(ROOT, 'og', `${e.slug}.png`));
  }

  if (!only) {
    const svg = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8');
    for (const [name, size] of [['favicon-48.png', 48], ['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
      await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
      // apple-touch-icon gets a full-bleed background (iOS rounds corners itself)
      const bleed = name === 'apple-touch-icon.png' ? 'background:#0b0420;' : '';
      await page.setContent(`<html><body style="margin:0;${bleed}">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
      await page.screenshot({ path: path.join(ROOT, name), omitBackground: !bleed, clip: { x: 0, y: 0, width: size, height: size } });
      console.log('✓', name);
    }
  }
  await browser.close();
})();
