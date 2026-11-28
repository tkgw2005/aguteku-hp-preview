const hero = document.querySelector('.hero-town');
const canvas = hero.querySelector('.hero-town-scene');
const motion = hero.querySelector('.hero-town-motion');
const canAnimate = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

let town;
let starting = false;
let failed = false;
let onScreen = false;
let paused = false;
let frame = 0;
let previous;
let elapsed = 0;
let pointerX = 0;
let pointerY = 0;
let tiltX = 0;
let tiltY = 0;

function isActive() {
  return canAnimate.matches && onScreen && !document.hidden && !failed;
}

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  previous = undefined;
}

function fallBack() {
  failed = true;
  stop();
  hero.dataset.render = 'fallback';
  motion.hidden = true;
  town?.dispose();
  town = undefined;
}

function draw(now) {
  const delta = previous === undefined ? 0 : Math.min((now - previous) / 1000, .05);
  previous = now;
  elapsed += delta;
  const damping = 1 - Math.exp(-4 * delta);
  tiltX += (pointerX - tiltX) * damping;
  tiltY += (pointerY - tiltY) * damping;
  const progress = Math.max(0, Math.min(1, -hero.getBoundingClientRect().top / hero.clientHeight));
  town.render(elapsed, tiltX, tiltY, progress);
}

// 動画の書き出しでは ?capture を付け、時刻を指定して1コマずつ描く。
const capture = new URLSearchParams(location.search).has('capture');
if (capture) {
  window.seekHero = time => {
    elapsed = time;
    town?.render(time);
    return Boolean(town);
  };
}

function animate(now) {
  frame = 0;
  if (!isActive() || paused || capture) return;
  draw(now);
  frame = requestAnimationFrame(animate);
}

function fit() {
  const width = hero.clientWidth;
  const height = hero.clientHeight;
  // 高密度の PC 画面でも描画面積を約 210 万ピクセルまでに抑える。
  const pixelRatio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2_100_000 / (width * height)));
  town.size(width, height, pixelRatio);
  draw(performance.now());
}

async function update() {
  if (!isActive()) {
    stop();
    return;
  }
  if (!town && !starting) {
    starting = true;
    try {
      const { createTown } = await import('./hero-town.js');
      if (!isActive()) return;
      town = createTown(canvas);
      fit();
      if (failed || canvas.getContext('webgl2')?.isContextLost()) {
        fallBack();
        return;
      }
      hero.dataset.render = 'webgl';
      motion.hidden = false;
    } catch {
      fallBack();
    } finally {
      starting = false;
    }
  }
  if (town && isActive() && !paused && !frame) {
    // 画面外・別タブ・停止の間に大きさが変わっていても、引き伸ばさずに描き直してから再開する。
    fit();
    frame = requestAnimationFrame(animate);
  }
}

canvas.addEventListener('webglcontextlost', fallBack);
motion.addEventListener('click', () => {
  paused = !paused;
  motion.textContent = paused ? '動きを再開する' : '動きを止める';
  if (paused) stop();
  else update();
});

hero.addEventListener('pointermove', event => {
  if (!isActive() || event.pointerType !== 'mouse') return;
  const bounds = hero.getBoundingClientRect();
  pointerX = (event.clientX - bounds.left) / bounds.width * 2 - 1;
  pointerY = (event.clientY - bounds.top) / bounds.height * 2 - 1;
}, { passive: true });
hero.addEventListener('pointerleave', () => { pointerX = pointerY = 0; });

new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  update();
}).observe(hero);
new ResizeObserver(() => {
  if (town && isActive()) fit();
}).observe(hero);
canAnimate.addEventListener('change', () => {
  if (town && isActive()) fit();
  update();
});
document.addEventListener('visibilitychange', update);
