// Вектор-06Ц в браузере: ядро v06x (v06x.wasm), T-72 или РДС, REANIMAT.COM, мышь KTSerg
import { KEYMAP } from './keys.js';
const VER = '9e1ae6c8';
const $ = (id) => document.getElementById(id);
const screen = $('screen'), ctx = screen.getContext('2d');
const say = (t) => { $('status').textContent = t; };
let M, W, H, BORDER, img, pix, running = false, paused = false, frames = 0, last = 0, acc = 0;

function frame() {
  frames++;
  const p = M._v_frame();
  pix.set(M.HEAPU8.subarray(p, p + W * H * 4));
  M._v_audio(960);   // звук не нужен, но ядру надо забирать буфер
}
function loop(t) {
  requestAnimationFrame(loop);
  if (!running || paused) { last = t; return; }
  acc += Math.min(200, t - (last || t)); last = t;
  let n = 0;
  while (acc >= 20 && n < 6) { frame(); acc -= 20; n++; }
  if (acc > 100) acc = 0;
  if (n) { ctx.putImageData(img, 0, 0); screen.classList.toggle('mouse', !!M._v_mouse_enabled()); }
}

const held = new Set();
function key(e, down) {
  if (!running) return;
  const c = KEYMAP[e.code];
  if (c === undefined || (e.metaKey && e.code !== 'MetaLeft' && e.code !== 'MetaRight')) return;
  e.preventDefault();
  if (down) { if (held.has(e.code)) return; held.add(e.code); } else held.delete(e.code);
  M._v_key(c, down ? 1 : 0);
}
addEventListener('keydown', (e) => key(e, true));
addEventListener('keyup', (e) => key(e, false));
addEventListener('blur', () => { if (running) for (const c of held) M._v_key(KEYMAP[c], 0); held.clear(); });

let mb = 0;
function toVector(cx, cy) {
  const r = screen.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const tx = (cx - r.left) * W / r.width, ty = (cy - r.top) * H / r.height;
  const x = Math.floor(tx - BORDER), row = Math.floor(ty + (312 - H) - 40);
  return { x, y: 255 - row, inside: x >= 0 && x < 512 && row >= 0 && row < 256 };
}
// Захват мыши (Pointer Lock): курсор системы скрыт, указатель игры ходит по относительным сдвигам.
// Включается первым кликом по экрану или F10, отпускается F10 (Esc браузер тоже отпускает, но игра его не получит).
let locked = false, lx = 256, ly = 128;
const SENS = parseFloat(new URLSearchParams(location.search).get('sens')) || 0.8;   // множитель к сдвигу мыши; ?sens=0.4 для ещё медленнее
const isLocked = () => document.pointerLockElement === screen;
function mouse(e, wheel = 0) {
  if (!running) return;
  if (locked) {
    const r = screen.getBoundingClientRect();
    lx = Math.max(0, Math.min(511, lx + e.movementX * SENS * W / r.width));
    ly = Math.max(0, Math.min(255, ly - e.movementY * SENS * H / r.height));
    M._v_mouse(Math.round(lx), Math.round(ly), mb, wheel, 1);
    return;
  }
  const v = toVector(e.clientX, e.clientY);
  if (v) { lx = Math.max(0, Math.min(511, v.x)); ly = Math.max(0, Math.min(255, v.y)); M._v_mouse(v.x, v.y, mb, wheel, v.inside ? 1 : 0); }
}
const send = () => M._v_mouse(Math.round(lx), Math.round(ly), mb, 0, 1);
function toggleLock() {
  if (isLocked()) { document.exitPointerLock(); return; }
  screen.focus();
  const p = screen.requestPointerLock();
  if (p && p.catch) p.catch(() => say('Браузер не дал захватить мышь.'));
  if (document.fullscreenElement && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(() => {});
}
document.addEventListener('pointerlockchange', () => {
  locked = isLocked();
  screen.classList.toggle('locked', locked);
  if (!locked) { mb = 0; if (running) M._v_mouse(Math.round(lx), Math.round(ly), 0, 0, 1); }
});
addEventListener('keydown', (e) => { if (e.code === 'F10') { e.preventDefault(); toggleLock(); } });
screen.addEventListener('mousemove', mouse);
let autoLockDone = false;   // первый клик по экрану захватывает мышь; после отпускания возвращать её кнопкой или F10
// программа смотрит мышь раз в кадр: короткий щелчок держим не меньше 3 кадров
const pressed = {};
screen.addEventListener('mousedown', (e) => {
  e.preventDefault(); screen.focus();
  if (!running) return;
  if (!autoLockDone && !locked) { autoLockDone = true; toggleLock(); return; }
  const b = [1, 4, 2][e.button] || 0;
  mouse(e);
  pressed[b] = (async () => { await waitFrames(2); mb |= b; send(); await waitFrames(3); })();
});
addEventListener('mouseup', async (e) => {
  const b = [1, 4, 2][e.button] || 0, p = pressed[b];
  if (!p) return;
  await p;
  if (pressed[b] !== p) return;   // успели нажать снова
  pressed[b] = null; mb &= ~b; send();
});
screen.addEventListener('wheel', (e) => { mouse(e, -Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
screen.addEventListener('contextmenu', (e) => e.preventDefault());

const RDS = new URLSearchParams(location.search).has('rds');   // ?rds: T-72 запускает РДС, та - программу
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFrames(n) { const f0 = frames; while (frames - f0 < n) await sleep(10); }
async function fetchBin(u) {
  const r = await fetch(u + '?v=' + VER);
  if (!r.ok) throw new Error(u + ': ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
function put(b) { const p = M._malloc(b.length); M.HEAPU8.set(b, p); return p; }

async function boot() {
  M = await V06X({ locateFile: (f) => f + '?v=' + VER, print: (t) => console.debug(t), printErr: (t) => console.debug(t) });
  M.FS.mkdirTree('/sd/fdd');
  M.ccall('v_init', 'number', ['string', 'string', 'number'], ['/sd', '/combolite.settings', 0]);
  W = M._v_width(); H = M._v_height(); BORDER = M._v_border();
  screen.width = W; screen.height = H;
  img = ctx.createImageData(W, H); pix = img.data;
  const [rom, c, a] = await Promise.all(['data/os-t72f.rom', RDS ? 'data/c-rds.edd' : 'data/c.edd', 'data/a.fdd'].map(fetchBin));
  M.FS.writeFile('/a.fdd', a);
  M.ccall('v_attach_fdd', null, ['string', 'number'], ['/a.fdd', 0]);
  let p = put(c); M._v_load_edd(p, c.length, 0); M._free(p);
  p = put(rom); M._v_load_rom(p, rom.length, 0x100); M._free(p);
  M._v_reset(0);
  running = true;
  requestAnimationFrame(loop);
  say(RDS ? 'T-72 запускает РДС, РДС запускает REANIMAT.COM с диска C:.' : 'T-72 запускает REANIMAT.COM с диска C:.');
  screen.focus();
}
if (RDS) { $('os').href = './'; $('os').textContent = 'Из T-72'; }
$('reset').onclick = () => location.reload();
$('pause').onclick = (e) => { paused = !paused; e.target.textContent = paused ? 'ДАЛЬШЕ' : 'ПАУЗА'; screen.focus(); };
$('full').onclick = () => { (document.querySelector('.case').requestFullscreen || (() => {})).call(document.querySelector('.case')); screen.focus(); };
boot().catch((e) => { say('Ошибка: ' + e.message); console.error(e); });
// отладка
window.rePeek = (a) => M._v_peek(a);
window.reFrames = () => frames;
window.reStep = (n) => { for (let i = 0; i < n; i++) frame(); ctx.putImageData(img, 0, 0); return frames; };
window.reMouse = (x, y, b) => M._v_mouse(x, y, b, 0, 1);
