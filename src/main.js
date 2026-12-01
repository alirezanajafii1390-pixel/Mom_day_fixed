import "@fontsource/vazirmatn/200.css";
import "@fontsource/vazirmatn/300.css";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as THREE from "three";
import { LightProbeGenerator } from "three/addons/lights/LightProbeGenerator.js";

/* -------------------------------------------------------
   تنها دو جای قابل ویرایش برای متن نامهٔ پایانی
   ------------------------------------------------------- */
const FINAL_LINE = `مادر عزیزم،
امروز این گل آرام باز شد، اما مهر تو از روز اول در تمام زندگی‌ام شکفته بود.
برای تمام شب‌هایی که آرامش را به من بخشیدی و همیشه پناهم بودی، از ته دل ممنونم.
حضور تو زیباترین معنای خانه است.`;
const SIGNATURE = `فرزندت`;

const finalLineEl = document.getElementById("final-line");
const signatureEl = document.getElementById("final-signature");
if (finalLineEl) finalLineEl.textContent = FINAL_LINE;
if (signatureEl) signatureEl.textContent = `— ${SIGNATURE}`;

/* قفل کردن ارتفاع ثابت سکشن‌ها در پیکسل برای جلوگیری از پرش هنگام تغییر نوار ابزار مرورگر */
let lastLayoutWidth = window.innerWidth;
let stableViewportPx = Math.round(window.innerHeight);
function applyStableVh() {
  stableViewportPx = Math.max(480, Math.round(window.innerHeight));
  const stationPx = Math.round(stableViewportPx * 0.85);
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty("--stable-vh", `${stableViewportPx * 0.01}px`);
  rootStyle.setProperty("--pin-height", `${stableViewportPx}px`);
  rootStyle.setProperty("--station-height", `${stationPx}px`);
}
applyStableVh();

/* خواندن gsap و ScrollTrigger از window و ثبت پلاگین */
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.defaults({
  scroller: "body",
});
ScrollTrigger.config({
  ignoreMobileResize: true,
  autoRefreshEvents: "DOMContentLoaded",
});

const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

/* تابع کمکی ریاضی */
function smoothstep(x, min = 0, max = 1) {
  const t = Math.max(0, Math.min(1, (x - min) / (max - min)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/* -------------------------------------------------------
   ساخت قلب‌های حاشیه (خارج از مسیر گل)
   ------------------------------------------------------- */
const marginHeartsRoot = document.getElementById("margin-hearts");
const heartSpecs = [
  { side: "right", offset: 14, top: 14, size: 12, baseOp: 0.14, phase: 0.2 },
  { side: "left", offset: 18, top: 24, size: 10, baseOp: 0.11, phase: 1.4 },
  { side: "right", offset: 20, top: 44, size: 13, baseOp: 0.13, phase: 2.6 },
  { side: "left", offset: 14, top: 58, size: 11, baseOp: 0.12, phase: 3.9 },
  { side: "right", offset: 16, top: 76, size: 10, baseOp: 0.10, phase: 5.1 },
  { side: "left", offset: 22, top: 84, size: 12, baseOp: 0.12, phase: 0.9 },
];

const heartEls = heartSpecs.map((spec) => {
  const el = document.createElement("div");
  el.className = "margin-heart";
  el.style.top = `${spec.top}%`;
  el.style.width = `${spec.size}px`;
  el.style.height = `${spec.size}px`;
  if (spec.side === "left") {
    el.style.left = `${spec.offset}px`;
  } else {
    el.style.right = `${spec.offset}px`;
  }
  el.style.opacity = String(spec.baseOp);
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 20.3C12 20.3 4.2 14.9 4.2 9.4C4.2 6.8 6.2 4.8 8.7 4.8C10.3 4.8 11.4 5.6 12 6.7C12.6 5.6 13.7 4.8 15.3 4.8C17.8 4.8 19.8 6.8 19.8 9.4C19.8 14.9 12 20.3 12 20.3Z"/></svg>`;
  marginHeartsRoot.appendChild(el);
  return { el, spec };
});

function updateMarginHearts(bloomProgress, timeSec) {
  const midBoost = Math.sin(bloomProgress * Math.PI) * 0.16;
  for (let i = 0; i < heartEls.length; i++) {
    const { el, spec } = heartEls[i];
    const driftY = prefersReducedMotion
      ? 0
      : Math.sin(timeSec * 0.45 + spec.phase) * 7;
    const driftX = prefersReducedMotion
      ? 0
      : Math.cos(timeSec * 0.35 + spec.phase) * 2.5;
    const op = Math.min(
      0.34,
      spec.baseOp +
        midBoost +
        (prefersReducedMotion ? 0 : Math.sin(timeSec * 0.6 + spec.phase) * 0.03)
    );
    el.style.opacity = op.toFixed(3);
    el.style.transform = `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0)`;
  }
}

/* -------------------------------------------------------
   وضعیت مشترک پیشرفت گل (۰ = غنچه، ۱ = شکفته)
   ------------------------------------------------------- */
const state = {
  rawProgress: prefersReducedMotion ? 1 : 0,
  bloomProgress: prefersReducedMotion ? 1 : 0,
  pageProgress: prefersReducedMotion ? 1 : 0,
  stemZoomProgress: 0,
  overviewProgress: prefersReducedMotion ? 1 : 0,
  smoothStemZoom: 0,
  smoothOverview: prefersReducedMotion ? 1 : 0,
  latchedFrontYaw: null,
  stageOpacity: prefersReducedMotion ? 1 : 0.28,
  stageScale: prefersReducedMotion ? 0.92 : 0.92,
  stageBlur: 0,
  idleAngle: 0.4,
  userYaw: 0,
  targetUserYaw: 0,
  userPitch: 0,
  targetUserPitch: 0,
  pulseEnergy: 0,
  scrollSpeed: 0,
  smoothScrollSpeed: 0,
  lastScrollY: window.scrollY || 0,
  prevBloomForSpeed: prefersReducedMotion ? 1 : 0,
  timeSec: 0,
};

const stageVisualEl = document.getElementById("rose-stage-visual");
const canvasEl = document.getElementById("rose-canvas");
const cssFallbackEl = document.getElementById("css-rose-fallback");
const cssRoseRigEl = document.getElementById("css-rose-rig");
const stemHintEl = document.getElementById("stem-hint");
const letterSheetEl = document.getElementById("letter-sheet");
const finaleGreetingEl = document.getElementById("finale-greeting");

const ROW_COUNTS = [5, 7, 8, 9, 10];
const ROW_COLORS = ["#C45C6A", "#B23E4E", "#A32030", "#8E1B2C", "#6B1020"];

/* -------------------------------------------------------
   ساخت گل سه‌بعدی با Three.js (یا جایگزین CSS 3D)
   ------------------------------------------------------- */
let useThree = false;
let renderer = null;
let scene = null;
let camera = null;
let roseRoot = null;
let stemNoteGroup = null;
let cardPivot = null;
let cardCenterHelper = null;
let lightProbe = null;
let ambientLight = null;
let hemiLight = null;
let keyLight = null;
let fillLight = null;
let rimPoint = null;
let cardFillLight = null;
let stageProbeSH = null;
let _probeShWork = null;
let motesPoints = null;
let moteData = null;
let lastMoteTime = null;
let threePetals = [];
let threeCorePetals = [];
let threeSepals = [];
const petalUniforms = [];
let isSoftwareGl = false;
let frameTimer = 0;
let needsRender = true;
let _camPosA = null;
let _camPosB = null;
let _camPosC = null;
let _lookA = null;
let _lookB = null;
let _lookC = null;
let _cardWorldPos = null;

function detectSoftwareGl() {
  try {
    const probe = document.createElement("canvas");
    const gl =
      probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return { supported: false, software: true };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      gpu
    );
    return { supported: true, software };
  } catch {
    return { supported: false, software: true };
  }
}

/* جدول جایگشت قطعی برای نویز پرلین دوبعدی (Classic 2D Perlin Noise) */
const PERLIN_PERM = (() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 9187;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  return perm;
})();

function perlinFade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function perlinGrad(hash, x, y) {
  const h = hash & 7;
  const u = h < 4 ? x : y;
  const v = h < 4 ? y : x;
  return ((h & 1) !== 0 ? -u : u) + ((h & 2) !== 0 ? -2.0 * v : 2.0 * v);
}

function perlin2D(x, y) {
  const xi = Math.floor(x) & 255;
  const yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const u = perlinFade(xf);
  const v = perlinFade(yf);

  const aa = PERLIN_PERM[PERLIN_PERM[xi] + yi];
  const ab = PERLIN_PERM[PERLIN_PERM[xi] + yi + 1];
  const ba = PERLIN_PERM[PERLIN_PERM[xi + 1] + yi];
  const bb = PERLIN_PERM[PERLIN_PERM[xi + 1] + yi + 1];

  const x1 = lerp(perlinGrad(aa, xf, yf), perlinGrad(ba, xf - 1, yf), u);
  const x2 = lerp(
    perlinGrad(ab, xf, yf - 1),
    perlinGrad(bb, xf - 1, yf - 1),
    u
  );
  return lerp(x1, x2, v) * 0.45;
}

function fbmPerlin2D(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.52;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    val += amp * perlin2D(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

/* بافت گیاهی مخملی با نویز پرلین چنداکتاو و رگبرگ‌های لطیف */
function createPetalAlbedoTexture(rowIndex, maxAniso) {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const tRow = rowIndex / (ROW_COUNTS.length - 1);
  const baseColor = "#1F0308";
  const midColor =
    tRow < 0.35
      ? "#BC3D50"
      : tRow < 0.7
        ? "#981A2C"
        : "#731020";
  const tipColor =
    tRow < 0.35
      ? "#E88B98"
      : tRow < 0.7
        ? "#CC4A5D"
        : "#A12538";

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, baseColor);
  grad.addColorStop(0.24, "#5E0D1B");
  grad.addColorStop(0.64, midColor);
  grad.addColorStop(0.92, tipColor);
  grad.addColorStop(1.0, tRow < 0.5 ? "#F2A6B2" : "#BD4054");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const sideGrad = ctx.createLinearGradient(0, 0, size, 0);
  sideGrad.addColorStop(0, "rgba(18, 2, 6, 0.40)");
  sideGrad.addColorStop(0.22, "rgba(18, 2, 6, 0.0)");
  sideGrad.addColorStop(0.78, "rgba(18, 2, 6, 0.0)");
  sideGrad.addColorStop(1, "rgba(18, 2, 6, 0.40)");
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, size, size);

  // رگبرگ‌های بادبزنی نرم روی بافت رنگ
  ctx.lineCap = "round";
  for (let i = -14; i <= 14; i++) {
    const norm = i / 14;
    const startX = size * 0.5 + norm * 30;
    const ctrlX = size * 0.5 + norm * 165;
    const endX = size * 0.5 + norm * 238;
    const alpha = 0.085 * (1 - Math.abs(norm) * 0.45);
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(255, 196, 206, ${alpha.toFixed(3)})`
        : `rgba(34, 4, 9, ${(alpha * 1.45).toFixed(3)})`;
    ctx.lineWidth = 1.2 + (1 - Math.abs(norm)) * 1.1;
    ctx.beginPath();
    ctx.moveTo(startX, size);
    ctx.quadraticCurveTo(ctrlX, size * 0.52, endX, size * 0.04);
    ctx.stroke();
  }

  // مدولاسیون بافت مخملی با نویز پرلین چنداکتاو
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rowSeed = rowIndex * 11.7;
  for (let py = 0; py < size; py++) {
    const v = 1 - py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;
      const warp = fbmPerlin2D(u * 5.0 + rowSeed, v * 3.8, 2) * 0.12;
      const nap = fbmPerlin2D((u + warp) * 14.0 + rowSeed, v * 7.5, 3);
      const micro = perlin2D(u * 26.0 + rowSeed, v * 22.0);
      const shade = nap * 18 + micro * 7;
      data[idx] = Math.max(0, Math.min(255, data[idx] + shade));
      data[idx + 1] = Math.max(
        0,
        Math.min(255, data[idx + 1] + shade * 0.42)
      );
      data[idx + 2] = Math.max(
        0,
        Math.min(255, data[idx + 2] + shade * 0.52)
      );
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/* نقشهٔ عمیق Bump و Roughness با نویز پرلین چندلایه برای حالت مخملی واقعی */
function createPetalDetailMaps(maxAniso) {
  const size = 512;
  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext("2d");

  const roughC = document.createElement("canvas");
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext("2d");

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bData = bImg.data;
  const rData = rImg.data;

  for (let py = 0; py < size; py++) {
    const v = 1 - py / size; // 0 = پایه، 1 = لبهٔ بالایی
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;

      // تاب‌دار کردن مختصات بادبزنی جهت دنبال کردن انحنای طبیعی گلبرگ
      const fanAngle = (u - 0.5) / (0.28 + 0.72 * Math.pow(v, 0.62));
      const domainWarp = fbmPerlin2D(u * 4.2, v * 4.2, 2) * 0.14;

      // موج‌های نرم مخملی و بافت طولی الیاف گلبرگ بدون دانه‌دانه شدن تصویر
      const macroUndulation = fbmPerlin2D(
        (u + domainWarp) * 4.8,
        v * 3.4,
        3
      );
      const velvetFibers = fbmPerlin2D(
        fanAngle * 11.0 + domainWarp * 2.5,
        v * 5.0,
        3
      );
      const softVelvet = perlin2D(u * 24.0, v * 20.0);

      // رگبرگ‌های بادبزنی نرم در بافر ارتفاع
      const ribWave = Math.pow(
        Math.max(0, Math.cos(fanAngle * Math.PI * 10.5)),
        6.0
      );
      const centerMidrib = Math.exp(-Math.pow((u - 0.5) * 26.0, 2)) * (1 - v * 0.65);

      const bumpVal =
        128 +
        macroUndulation * 40 +
        velvetFibers * 36 +
        softVelvet * 18 +
        (ribWave * 24 + centerMidrib * 34) * (0.35 + 0.65 * (1 - v * 0.5));

      const bv = Math.max(0, Math.min(255, Math.round(bumpVal)));
      bData[idx] = bData[idx + 1] = bData[idx + 2] = bv;
      bData[idx + 3] = 255;

      // زبری مخملی بالاتر در گودی‌های سلولی و کمی نرم‌تر روی رگبرگ‌های برجسته
      const baseRough = lerp(132, 212, Math.pow(v, 0.75));
      const roughVal =
        baseRough -
        ribWave * 20 -
        centerMidrib * 24 -
        velvetFibers * 22 +
        softVelvet * 14;
      const rv = Math.max(70, Math.min(248, Math.round(roughVal)));
      rData[idx] = rData[idx + 1] = rData[idx + 2] = rv;
      rData[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpTex = new THREE.CanvasTexture(bumpC);
  bumpTex.colorSpace = THREE.NoColorSpace;
  bumpTex.anisotropy = maxAniso;

  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.anisotropy = maxAniso;

  return { bumpTex, roughTex };
}

function createSoftMoteTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255, 204, 216, 1)");
  g.addColorStop(0.35, "rgba(255, 95, 125, 0.58)");
  g.addColorStop(1, "rgba(163, 32, 48, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* بافت کاغذ نخی و خط‌اطی ظریف کارت بسته شده روی ساقه */
function drawStemLetterCanvas(c) {
  const w = c.width;
  const h = c.height;
  const ctx = c.getContext("2d");

  // کاغذ کتان گرم عاجی
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, "#F4ECE1");
  bgGrad.addColorStop(0.55, "#ECE0D1");
  bgGrad.addColorStop(1, "#E2D3C0");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // بافت لطیف الیاف کاغذ
  ctx.strokeStyle = "rgba(120, 96, 80, 0.045)";
  ctx.lineWidth = 1;
  for (let y = 8; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 8; x < w; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // کادر ظریف دور کارت
  ctx.strokeStyle = "rgba(142, 27, 44, 0.28)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(26, 26, w - 52, h - 52);
  ctx.strokeStyle = "rgba(142, 27, 44, 0.12)";
  ctx.lineWidth = 1;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // سوراخ بند در بالای کارت
  ctx.fillStyle = "rgba(42, 20, 24, 0.72)";
  ctx.beginPath();
  ctx.arc(w * 0.5, 62, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(168, 128, 92, 0.65)";
  ctx.lineWidth = 4;
  ctx.stroke();

  // تیتر ظریف روی پاکت/کارت
  ctx.fillStyle = "#1D0B0F";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.font = "400 44px Vazirmatn, sans-serif";
  ctx.fillText("برای مادر عزیزم", w * 0.5, 225);

  // خطوط تزئینی شبیه دست‌خط بسته
  ctx.strokeStyle = "rgba(62, 26, 32, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(116, 295);
  ctx.lineTo(w - 116, 295);
  ctx.moveTo(152, 336);
  ctx.lineTo(w - 152, 336);
  ctx.moveTo(186, 377);
  ctx.lineTo(w - 186, 377);
  ctx.stroke();

  // مهر مومی لاکی قرمز پایین کارت
  const sealX = w * 0.5;
  const sealY = 492;
  const sealGrad = ctx.createRadialGradient(
    sealX - 8,
    sealY - 8,
    4,
    sealX,
    sealY,
    42
  );
  sealGrad.addColorStop(0, "#C43E52");
  sealGrad.addColorStop(0.65, "#8E1B2C");
  sealGrad.addColorStop(1, "#5C0D19");
  ctx.fillStyle = sealGrad;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 212, 218, 0.35)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 30, 0, Math.PI * 2);
  ctx.stroke();

  // قلب کوچک نقش‌شده روی مهر مومی
  ctx.strokeStyle = "rgba(255, 226, 230, 0.72)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sealX, sealY + 12);
  ctx.bezierCurveTo(
    sealX - 18,
    sealY,
    sealX - 16,
    sealY - 14,
    sealX,
    sealY - 5
  );
  ctx.bezierCurveTo(
    sealX + 16,
    sealY - 14,
    sealX + 18,
    sealY,
    sealX,
    sealY + 12
  );
  ctx.stroke();
}

function createStemLetterTexture(maxAniso) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 640;
  drawStemLetterCanvas(c);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      drawStemLetterCanvas(c);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

function createStudioEnvironment(targetRenderer) {
  const pmrem = new THREE.PMREMGenerator(targetRenderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090507);

  const softKey = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd2d8, side: THREE.DoubleSide })
  );
  softKey.position.set(-4, 6, 4);
  softKey.lookAt(0, 0, 0);
  envScene.add(softKey);

  const softWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({ color: 0xb82e44, side: THREE.DoubleSide })
  );
  softWarm.position.set(4, 2.5, -4);
  softWarm.lookAt(0, 0, 0);
  envScene.add(softWarm);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  softKey.geometry.dispose();
  softKey.material.dispose();
  softWarm.geometry.dispose();
  softWarm.material.dispose();
  return envRT.texture;
}

/* هندسهٔ مجسمه‌سازی‌شدهٔ گلبرگ با حاشیهٔ خمیدهٔ محیطی تا لبه‌ها از میان گلبرگ‌های مجاور بیرون نزنند */
function buildPetalGeometry(variant) {
  const width = variant === 0 ? 0.34 : variant === 1 ? 0.43 : 0.50;
  const height = variant === 0 ? 0.68 : variant === 1 ? 0.78 : 0.86;
  const geo = new THREE.PlaneGeometry(width, height, 22, 26);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const rawY = pos.getY(i);
    const v = Math.max(0, Math.min(1, (rawY + height * 0.5) / height)); // 0 (پایه) تا 1 (نوک)
    const u = x / (width * 0.5); // -1 تا 1

    // فرم طبیعی گلبرگ: پایهٔ ظریف، شانه‌های متعادل و لبهٔ بالایی گرد
    const shoulder = Math.sin(Math.pow(v, 0.56) * Math.PI * 0.90);
    const tipTaper = 1 - 0.25 * Math.pow(v, 2.5);
    const widthProfile = (0.22 + 0.82 * shoulder) * tipTaper;
    const nx = x * Math.max(0.16, widthProfile);

    // فرورفتگی قلبی لطیف و موج ملایم لبهٔ بالایی
    const topCleft =
      variant === 2
        ? -0.018 * (1 - u * u) * Math.pow(v, 3.2)
        : -0.010 * (1 - u * u) * Math.pow(v, 3.0);
    const edgeWave =
      Math.sin(u * Math.PI * 0.75 + variant * 0.9) *
      0.006 *
      Math.pow(v, 2.4);

    const arcY =
      (variant === 0 ? 0.52 : variant === 1 ? 0.57 : 0.61) *
        Math.sin(v * 1.15) +
      0.09 * v -
      0.036 * u * u * Math.pow(v, 1.3) +
      topCleft +
      edgeWave;

    // انحنای کاسه‌ای و شکم‌دادگی طبیعی غنچه + جمع‌شدن لبه‌های کناری روی دایرهٔ ردیف
    const cup = 0.072 * (1 - u * u) * Math.sin(v * Math.PI);
    const wrapEdge = -0.086 * (u * u) * Math.sin(v * Math.PI * 0.90);
    const bellyOut = 0.088 * Math.sin(v * Math.PI * 0.88);
    const outwardLean = 0.042 * v;

    // برگشتن ظریف نوک گلبرگ‌های میانی و بیرونی فقط در یک‌سوم بالایی
    const reflex =
      variant === 0
        ? 0.014 * Math.pow(Math.max(0, v - 0.74) / 0.26, 2)
        : variant === 1
          ? 0.042 * Math.pow(Math.max(0, v - 0.70) / 0.30, 2)
          : 0.075 * Math.pow(Math.max(0, v - 0.66) / 0.34, 2);

    const ruffleZ =
      Math.sin(u * Math.PI * 0.95 + variant * 1.2) *
      0.005 *
      Math.pow(v, 2.2);

    const nz = cup + wrapEdge + bellyOut + outwardLean + reflex + ruffleZ;
    pos.setXYZ(i, nx, arcY, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

/* هندسهٔ کاسبرگ گیاهی */
function buildSepalGeometry() {
  const geo = new THREE.PlaneGeometry(0.16, 0.52, 8, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const rawY = pos.getY(i);
    const v = Math.max(0, Math.min(1, (rawY + 0.26) / 0.52));
    const u = x / 0.08;
    const taper = (1 - Math.pow(v, 1.35)) * (0.4 + 0.7 * Math.sin(v * Math.PI * 0.85));
    const nx = x * Math.max(0.05, taper);
    const ny = 0.44 * Math.sin(v * 1.15);
    const nz = 0.22 * v + 0.04 * (1 - u * u) * Math.sin(v * Math.PI);
    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

/* شیدر مخمل، رگبرگ برجسته و نویز پرلین روی گلبرگ‌ها */
const PETAL_SHADER_COMMON_GLSL = /* glsl */ `
  varying vec2 vPetalUv;
  uniform float uGlowBoost;
  uniform float uPetalSeed;

  vec2 petalHash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  float petalPerlin(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(petalHash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
    float b = dot(petalHash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(petalHash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(petalHash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float petalVelvetFbm(vec2 p) {
    float v = 0.0;
    float amp = 0.55;
    for (int k = 0; k < 3; k++) {
      v += amp * petalPerlin(p);
      p = p * 2.06 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  // میدان رگبرگ‌های بادبزنی، رگبرگ میانی و انشعابات ریز گلبرگ
  float petalVeinField(vec2 uv, float seed) {
    float v = clamp(uv.y, 0.0, 1.0);
    float spread = 0.24 + 0.76 * pow(max(v, 0.001), 0.62);
    float fan = (uv.x - 0.5) / spread;
    float warp = petalPerlin(vec2(uv.x * 5.0 + seed, v * 4.0)) * 0.045;

    // رگبرگ اصلی مرکزی
    float midrib = exp(-pow((uv.x - 0.5 + warp * 0.22) * 28.0, 2.0)) * (1.0 - v * 0.72);

    // رگبرگ‌های اولیهٔ منشعب
    float primaryPhase = (fan + warp * 0.55) * 18.5;
    float primaryVeins = pow(max(0.0, cos(primaryPhase)), 9.0) * smoothstep(0.04, 0.22, v) * (1.0 - 0.52 * v);

    // رگبرگ‌های ثانویهٔ ظریف بین خطوط اصلی
    float secondaryPhase = (fan - warp * 0.35 + 0.045 * sin(v * 9.0)) * 42.0;
    float secondaryVeins = pow(max(0.0, cos(secondaryPhase)), 12.0) * smoothstep(0.18, 0.45, v) * (1.0 - 0.35 * v) * 0.55;

    return midrib * 0.9 + primaryVeins * 0.68 + secondaryVeins * 0.42;
  }
`;

const PETAL_SHADER_FRAG_ONLY_GLSL = /* glsl */ `
  float samplePetalRelief(vec2 uv, float seed) {
    float veins = petalVeinField(uv, seed);
    float velvet = petalVelvetFbm(vec2(uv.x * 16.0 + seed, uv.y * 11.0));
    return veins * 0.85 + velvet * 0.22;
  }

  vec3 perturbVeinNormal(vec3 surfPos, vec3 surfNorm, vec2 uv, float seed, float bumpAmt) {
    float eps = 0.003;
    float hL = samplePetalRelief(uv - vec2(eps, 0.0), seed);
    float hR = samplePetalRelief(uv + vec2(eps, 0.0), seed);
    float hD = samplePetalRelief(uv - vec2(0.0, eps), seed);
    float hU = samplePetalRelief(uv + vec2(0.0, eps), seed);
    float dHdu = (hR - hL) / (2.0 * eps);
    float dHdv = (hU - hD) / (2.0 * eps);

    vec2 dUvDx = dFdx(uv);
    vec2 dUvDy = dFdy(uv);
    float dHdx = (dHdu * dUvDx.x + dHdv * dUvDx.y) * bumpAmt;
    float dHdy = (dHdu * dUvDy.x + dHdv * dUvDy.y) * bumpAmt;

    vec3 dpdx = dFdx(surfPos);
    vec3 dpdy = dFdy(surfPos);
    vec3 r1 = cross(dpdy, surfNorm);
    vec3 r2 = cross(surfNorm, dpdx);
    float det = dot(dpdx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 surfGrad = sign(det) * (dHdx * r1 + dHdy * r2);
    return normalize(abs(det) * surfNorm - surfGrad);
  }
`;

function applyVelvetShader(mat, uniformRef, seedVal = 1.0) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlowBoost = uniformRef;
    shader.uniforms.uPetalSeed = { value: seedVal };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${PETAL_SHADER_COMMON_GLSL}`
      )
      .replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        vPetalUv = uv;
        float vVeinDisp = petalVeinField(uv, uPetalSeed);
        float vVelvetWave = petalPerlin(vec2(uv.x * 5.0 + uPetalSeed, uv.y * 4.0)) * 0.0055;
        transformed += normalize(objectNormal) * (vVeinDisp * 0.0085 + vVelvetWave * smoothstep(0.1, 0.9, uv.y));
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${PETAL_SHADER_COMMON_GLSL}\n${PETAL_SHADER_FRAG_ONLY_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        `
        #include <color_fragment>
        float shVein = petalVeinField(vPetalUv, uPetalSeed);
        float shVelvet = petalVelvetFbm(vec2(vPetalUv.x * 16.0 + uPetalSeed, vPetalUv.y * 10.0));
        diffuseColor.rgb *= (1.0 - shVein * 0.14 + shVelvet * 0.07);
        `
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `
        #include <roughnessmap_fragment>
        float rVein = petalVeinField(vPetalUv, uPetalSeed);
        float rVelvet = petalVelvetFbm(vec2(vPetalUv.x * 20.0 + uPetalSeed, vPetalUv.y * 15.0));
        roughnessFactor = clamp(roughnessFactor - rVein * 0.14 + rVelvet * 0.10, 0.30, 0.94);
        `
      )
      .replace(
        "#include <normal_fragment_maps>",
        `
        #include <normal_fragment_maps>
        normal = perturbVeinNormal(-vViewPosition, normal, vPetalUv, uPetalSeed, 0.0042);
        `
      )
      .replace(
        "#include <dithering_fragment>",
        `
        vec3 vDir = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(abs(dot(normalize(normal), vDir)), 0.0, 1.0), 2.15);
        float edgeMask = smoothstep(0.20, 0.98, vPetalUv.y);
        float dVelvet = petalVelvetFbm(vec2(vPetalUv.x * 14.0 + uPetalSeed, vPetalUv.y * 11.0));
        float dVein = petalVeinField(vPetalUv, uPetalSeed);
        float velvetGlow = fres * edgeMask * (0.85 + 0.30 * dVelvet) * uGlowBoost;
        float veinTranslucency = dVein * (0.20 + 0.42 * fres) * uGlowBoost;
        gl_FragColor.rgb += vec3(0.58, 0.10, 0.19) * velvetGlow + vec3(0.30, 0.04, 0.08) * veinTranslucency;
        #include <dithering_fragment>
        `
      );
  };
}

/* ساخت گنبدهای نوری صحنه‌محور و استخراج LightProbe (هارمونیک‌های کروی) برای هر مرحله */
function buildStageLightProbePresets(targetRenderer) {
  const presets = {};
  const stageDefs = {
    bud: {
      bg: 0x090407,
      topColor: 0xffd2da,
      topIntensity: 1.8,
      sideColor: 0x9c1e34,
      sideIntensity: 1.5,
      rimColor: 0xff4066,
      rimIntensity: 2.2,
      floorColor: 0x16060b,
    },
    bloom: {
      bg: 0x0d0609,
      topColor: 0xffe4e8,
      topIntensity: 2.6,
      sideColor: 0xd4425a,
      sideIntensity: 2.1,
      rimColor: 0xff5a7a,
      rimIntensity: 2.8,
      floorColor: 0x3b0c17,
    },
    stem: {
      bg: 0x100a0c,
      topColor: 0xfff3ea,
      topIntensity: 2.4,
      sideColor: 0xf0d6c8,
      sideIntensity: 2.1,
      rimColor: 0xd9687a,
      rimIntensity: 1.4,
      floorColor: 0x2c1a1d,
    },
    finale: {
      bg: 0x0b0508,
      topColor: 0xffeaee,
      topIntensity: 2.5,
      sideColor: 0xc93b52,
      sideIntensity: 1.85,
      rimColor: 0xff4e70,
      rimIntensity: 2.5,
      floorColor: 0x260911,
    },
  };

  // مقداردهی اولیهٔ فوری با هارمونیک‌های کروی تحلیلی تا رندر و ScrollTrigger معطل نشوند
  for (const key of Object.keys(stageDefs)) {
    const d = stageDefs[key];
    const sh = new THREE.SphericalHarmonics3();
    const cTop = new THREE.Color(d.topColor).multiplyScalar(d.topIntensity * 0.35);
    const cSide = new THREE.Color(d.sideColor).multiplyScalar(d.sideIntensity * 0.25);
    const cRim = new THREE.Color(d.rimColor).multiplyScalar(d.rimIntensity * 0.2);
    const cFloor = new THREE.Color(d.floorColor).multiplyScalar(0.35);
    sh.coefficients[0].set(
      (cTop.r + cSide.r + cRim.r + cFloor.r) * 0.48,
      (cTop.g + cSide.g + cRim.g + cFloor.g) * 0.48,
      (cTop.b + cSide.b + cRim.b + cFloor.b) * 0.48
    );
    sh.coefficients[1].set(
      (cTop.r - cFloor.r) * 0.35,
      (cTop.g - cFloor.g) * 0.35,
      (cTop.b - cFloor.b) * 0.35
    );
    sh.coefficients[2].set(
      (cSide.r - cRim.r) * 0.25,
      (cSide.g - cRim.g) * 0.25,
      (cSide.b - cRim.b) * 0.25
    );
    sh.coefficients[3].set(-cTop.r * 0.18, -cTop.g * 0.18, -cTop.b * 0.18);
    presets[key] = sh;
  }

  // پالایش غیرهمگام با LightProbeGenerator واقعی از گنبد نوری صحنه (Three.js r170 async API)
  if (LightProbeGenerator && targetRenderer) {
    (async () => {
      let cubeRT = null;
      let topPanelGeo = null;
      let sidePanelGeo = null;
      let floorGeo = null;
      let topMat = null;
      let sideMat = null;
      let rimMat = null;
      let floorMat = null;
      try {
        cubeRT = new THREE.WebGLCubeRenderTarget(32, {
          generateMipmaps: false,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        });
        const cubeCam = new THREE.CubeCamera(0.1, 30, cubeRT);
        const probeScene = new THREE.Scene();

        topPanelGeo = new THREE.PlaneGeometry(12, 12);
        sidePanelGeo = new THREE.PlaneGeometry(8, 8);
        floorGeo = new THREE.PlaneGeometry(18, 18);

        topMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
        sideMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
        rimMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
        floorMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

        const topPanel = new THREE.Mesh(topPanelGeo, topMat);
        topPanel.position.set(-2.5, 6.5, 3.5);
        topPanel.lookAt(0, 0, 0);
        probeScene.add(topPanel);

        const sidePanel = new THREE.Mesh(sidePanelGeo, sideMat);
        sidePanel.position.set(5.5, 2.0, 3.0);
        sidePanel.lookAt(0, 0, 0);
        probeScene.add(sidePanel);

        const rimPanel = new THREE.Mesh(sidePanelGeo, rimMat);
        rimPanel.position.set(0.2, 3.0, -5.5);
        rimPanel.lookAt(0, 0, 0);
        probeScene.add(rimPanel);

        const floorPanel = new THREE.Mesh(floorGeo, floorMat);
        floorPanel.position.set(0, -5.5, 0);
        floorPanel.lookAt(0, 0, 0);
        probeScene.add(floorPanel);

        for (const key of Object.keys(stageDefs)) {
          const d = stageDefs[key];
          probeScene.background = new THREE.Color(d.bg);
          topMat.color.setHex(d.topColor).multiplyScalar(d.topIntensity);
          sideMat.color.setHex(d.sideColor).multiplyScalar(d.sideIntensity);
          rimMat.color.setHex(d.rimColor).multiplyScalar(d.rimIntensity);
          floorMat.color.setHex(d.floorColor);

          cubeCam.update(targetRenderer, probeScene);
          const generated = await LightProbeGenerator.fromCubeRenderTarget(
            targetRenderer,
            cubeRT
          );
          if (generated && generated.sh) {
            presets[key].copy(generated.sh);
          }
        }
      } catch {
        // حفظ هارمونیک‌های تحلیلی در صورت محدودیت درایور
      } finally {
        if (topPanelGeo) topPanelGeo.dispose();
        if (sidePanelGeo) sidePanelGeo.dispose();
        if (floorGeo) floorGeo.dispose();
        if (topMat) topMat.dispose();
        if (sideMat) sideMat.dispose();
        if (rimMat) rimMat.dispose();
        if (floorMat) floorMat.dispose();
        if (cubeRT) cubeRT.dispose();
      }
    })();
  }

  return presets;
}

function interpolateProbeSH(outSh, shA, shB, t) {
  const aC = shA.coefficients;
  const bC = shB.coefficients;
  const oC = outSh.coefficients;
  for (let i = 0; i < 9; i++) {
    oC[i].copy(aC[i]).lerp(bC[i], t);
  }
}

function initThreeRose() {
  if (!THREE) return false;
  const glProbe = detectSoftwareGl();
  if (!glProbe.supported) return false;
  isSoftwareGl = glProbe.software;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
  } catch {
    return false;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );

  const rect = stageVisualEl.getBoundingClientRect();
  const w = Math.max(300, rect.width || Math.min(window.innerWidth, 480));
  const h = Math.max(400, rect.height || window.innerHeight);
  renderer.setSize(w, h, false);

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#070709");
  scene.fog = new THREE.FogExp2(0x070709, 0.068);
  scene.environment = createStudioEnvironment(renderer);
  scene.environmentIntensity = 0.85;

  camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 40);
  camera.position.set(0, 1.42, 5.2);
  camera.lookAt(0, 0.24, 0);

  // سیستم LightProbe برای نورپردازی محیطی استودیویی متناسب با هر صحنه
  stageProbeSH = buildStageLightProbePresets(renderer);
  _probeShWork = new THREE.SphericalHarmonics3();
  lightProbe = new THREE.LightProbe(stageProbeSH.bud.clone(), 0.95);
  scene.add(lightProbe);

  // نورپردازی نرم استودیویی + ShadowMap متمرکز فقط بر روی گل از DirectionalLight
  ambientLight = new THREE.AmbientLight(0x280d14, 0.22);
  scene.add(ambientLight);

  hemiLight = new THREE.HemisphereLight(0xf8e2e6, 0x12060a, 0.36);
  scene.add(hemiLight);

  keyLight = new THREE.DirectionalLight(0xfff0f2, 1.85);
  keyLight.position.set(-3.0, 5.2, 3.8);
  keyLight.target.position.set(0, 0.12, 0);
  keyLight.castShadow = true;
  const shadowRes = isSoftwareGl ? 512 : 1024;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.near = 1.6;
  keyLight.shadow.camera.far = 11.0;
  keyLight.shadow.camera.left = -1.15;
  keyLight.shadow.camera.right = 1.15;
  keyLight.shadow.camera.top = 1.15;
  keyLight.shadow.camera.bottom = -0.95;
  keyLight.shadow.bias = -0.0012;
  keyLight.shadow.normalBias = 0.032;
  keyLight.shadow.radius = 2.8;
  if ("intensity" in keyLight.shadow) {
    keyLight.shadow.intensity = 0.22;
  }
  scene.add(keyLight.target);
  scene.add(keyLight);

  fillLight = new THREE.DirectionalLight(0xc4485c, 0.72);
  fillLight.position.set(3.4, 2.0, 2.6);
  fillLight.castShadow = false;
  scene.add(fillLight);

  rimPoint = new THREE.PointLight(0xff4264, 4.8, 14, 1.35);
  rimPoint.position.set(0.2, 2.2, -2.4);
  rimPoint.castShadow = false;
  scene.add(rimPoint);

  cardFillLight = new THREE.PointLight(0xffeadd, 0.0, 4.5, 1.4);
  cardFillLight.position.set(-0.35, -0.65, 1.15);
  cardFillLight.castShadow = false;
  scene.add(cardFillLight);

  _camPosA = new THREE.Vector3();
  _camPosB = new THREE.Vector3();
  _camPosC = new THREE.Vector3();
  _lookA = new THREE.Vector3();
  _lookB = new THREE.Vector3();
  _lookC = new THREE.Vector3();
  _cardWorldPos = new THREE.Vector3();

  roseRoot = new THREE.Group();
  roseRoot.position.set(0, -0.05, 0);
  scene.add(roseRoot);

  const maxAniso = isSoftwareGl
    ? 1
    : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const { bumpTex, roughTex } = createPetalDetailMaps(maxAniso);

  const petalGeos = [
    buildPetalGeometry(0),
    buildPetalGeometry(1),
    buildPetalGeometry(2),
  ];

  // نهنج طبیعی با LatheGeometry (متصل به پایهٔ همهٔ گلبرگ‌ها)
  const recepPoints = [
    new THREE.Vector2(0.026, -0.34),
    new THREE.Vector2(0.062, -0.25),
    new THREE.Vector2(0.165, -0.13),
    new THREE.Vector2(0.192, -0.04),
    new THREE.Vector2(0.115, 0.015),
  ];
  const botanicalMat = new THREE.MeshPhysicalMaterial({
    color: 0x202719,
    roughness: 0.74,
    metalness: 0.04,
    sheen: 0.35,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color("#4f5d42"),
    side: THREE.DoubleSide,
  });
  const receptacle = new THREE.Mesh(
    new THREE.LatheGeometry(recepPoints, 20),
    botanicalMat
  );
  receptacle.castShadow = true;
  receptacle.receiveShadow = true;
  roseRoot.add(receptacle);

  // ساقهٔ خمیدهٔ طبیعی با TubeGeometry
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.28, 0),
    new THREE.Vector3(0.02, -0.58, 0.015),
    new THREE.Vector3(-0.025, -0.92, -0.01),
    new THREE.Vector3(0.01, -1.28, 0.02),
  ]);
  const stemMesh = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 18, 0.026, 10, false),
    botanicalMat
  );
  roseRoot.add(stemMesh);

  // دو برگ تیره و ظریف روی ساقه
  const leafGeo = buildSepalGeometry();
  for (let l = 0; l < 2; l++) {
    const leaf = new THREE.Mesh(leafGeo, botanicalMat);
    leaf.position.set(l === 0 ? 0.02 : -0.02, -0.66 - l * 0.16, 0);
    leaf.rotation.y = l === 0 ? 0.6 : -2.4;
    leaf.rotation.x = 0.68;
    leaf.scale.set(1.25, 0.85, 1.0);
    roseRoot.add(leaf);
  }

  // نامه و پاپیون روبان ابریشمی بسته شده به ساقهٔ گل
  const stemTiePos = stemCurve.getPointAt(0.68);
  stemNoteGroup = new THREE.Group();
  stemNoteGroup.position.copy(stemTiePos);
  roseRoot.add(stemNoteGroup);

  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#9A1B2E"),
    roughness: 0.36,
    metalness: 0.04,
    sheen: 1.0,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color("#FFA6B6"),
    clearcoat: 0.12,
    side: THREE.DoubleSide,
  });

  // حلقهٔ روبان دور ساقه
  const collarMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.011, 10, 26),
    ribbonMat
  );
  collarMesh.rotation.x = Math.PI * 0.5;
  stemNoteGroup.add(collarMesh);

  // گرهٔ مرکزی پاپیون
  const knotMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.019, 12, 10),
    ribbonMat
  );
  knotMesh.scale.set(1.15, 0.9, 0.9);
  knotMesh.position.set(0, 0, 0.04);
  stemNoteGroup.add(knotMesh);

  // دو حلقهٔ پاپیون
  for (let b = -1; b <= 1; b += 2) {
    const loopMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0085, 10, 22, Math.PI * 1.48),
      ribbonMat
    );
    loopMesh.position.set(b * 0.036, 0.012, 0.042);
    loopMesh.rotation.z = b * -0.45;
    loopMesh.rotation.y = b * 0.25;
    stemNoteGroup.add(loopMesh);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.04),
      new THREE.Vector3(b * 0.032, -0.055, 0.052),
      new THREE.Vector3(b * 0.058, -0.115, 0.045),
    ]);
    const tailMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tailCurve, 10, 0.0065, 8, false),
      ribbonMat
    );
    stemNoteGroup.add(tailMesh);
  }

  // نخ باریک متصل از گره به سوراخ کارت نامه
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.004, 0.042),
    new THREE.Vector3(0.032, -0.035, 0.058),
    new THREE.Vector3(0.068, -0.068, 0.064),
  ]);
  const cordMesh = new THREE.Mesh(
    new THREE.TubeGeometry(cordCurve, 10, 0.0042, 6, false),
    ribbonMat
  );
  stemNoteGroup.add(cordMesh);

  // لولای آویزان شدن کارت نامه
  cardPivot = new THREE.Group();
  cardPivot.position.set(0.068, -0.068, 0.064);
  cardPivot.rotation.set(-0.08, 0.16, -0.15);
  stemNoteGroup.add(cardPivot);

  const letterTex = createStemLetterTexture(maxAniso);
  const cardPaperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#E7DAC8"),
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.2,
    sheenColor: new THREE.Color("#FFF4E6"),
  });
  const cardFrontMat = new THREE.MeshPhysicalMaterial({
    map: letterTex,
    color: new THREE.Color("#FFFFFF"),
    roughness: 0.78,
    metalness: 0.02,
    sheen: 0.25,
    sheenColor: new THREE.Color("#FFF4E6"),
  });
  const cardMaterials = [
    cardPaperMat,
    cardPaperMat,
    cardPaperMat,
    cardPaperMat,
    cardFrontMat,
    cardPaperMat,
  ];
  const cardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.30, 0.009),
    cardMaterials
  );
  cardMesh.position.set(0, -0.125, 0);
  cardPivot.add(cardMesh);

  // حلقهٔ کوچک فلزی روی سوراخ کارت
  const grommetMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.011, 0.003, 8, 16),
    new THREE.MeshStandardMaterial({
      color: 0xc29b68,
      roughness: 0.35,
      metalness: 0.75,
    })
  );
  grommetMesh.position.set(0, -0.006, 0.0055);
  cardPivot.add(grommetMesh);

  // نقطهٔ هدف دوربین هنگام زوم روی ساقه و نامه
  cardCenterHelper = new THREE.Object3D();
  cardCenterHelper.position.set(-0.015, -0.105, 0.006);
  cardPivot.add(cardCenterHelper);

  // ۵ کاسبرگ متحرک دور نهنج
  const sepalGeo = buildSepalGeometry();
  for (let sIdx = 0; sIdx < 5; sIdx++) {
    const angle = (sIdx / 5) * Math.PI * 2 + 0.25;
    const holder = new THREE.Group();
    holder.rotation.y = angle;
    const sepalMesh = new THREE.Mesh(sepalGeo, botanicalMat);
    sepalMesh.position.set(0, -0.05, 0.145);
    sepalMesh.castShadow = true;
    sepalMesh.receiveShadow = true;
    holder.add(sepalMesh);
    roseRoot.add(holder);
    threeSepals.push({
      mesh: sepalMesh,
      jitter: Math.sin(sIdx * 3.7) * 0.06,
    });
  }

  // قلب مرکزی پیچیده (۳ گلبرگ ریز درونی با هم‌پوشانی یک‌جهت بدون تداخل)
  const coreAlbedo = createPetalAlbedoTexture(0, maxAniso);
  const coreUniform = { value: 0.45 };
  petalUniforms.push(coreUniform);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#F8DCE0"),
    map: coreAlbedo,
    roughness: 0.68,
    metalness: 0.015,
    sheen: 1.0,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color("#FFC4CE"),
    clearcoat: 0.03,
    bumpMap: bumpTex,
    bumpScale: 0.015,
    roughnessMap: roughTex,
    side: THREE.DoubleSide,
  });
  applyVelvetShader(coreMat, coreUniform, 0.7);

  for (let cIdx = 0; cIdx < 3; cIdx++) {
    const holder = new THREE.Group();
    holder.rotation.y = (cIdx / 3) * Math.PI * 2 + 0.15;
    const mesh = new THREE.Mesh(petalGeos[0], coreMat);
    mesh.rotation.y = 0.24;
    mesh.position.set(0, 0.058, 0.024);
    mesh.scale.setScalar(0.36);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    holder.add(mesh);
    roseRoot.add(holder);
    threeCorePetals.push({ mesh, index: cIdx });
  }

  // ۵ ردیف گلبرگ اصلی: ۵، ۷، ۸، ۹، ۱۰ با هم‌پوشانی هم‌سو (Shingled Imbrication)
  const goldenAngle = 2.39996;
  for (let r = 0; r < ROW_COUNTS.length; r++) {
    const count = ROW_COUNTS[r];
    const tRow = r / (ROW_COUNTS.length - 1);
    const albedoTex = createPetalAlbedoTexture(r, maxAniso);
    const glowUniform = { value: 0.45 };
    petalUniforms.push(glowUniform);

    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tRow < 0.35 ? "#FDF0F2" : "#E8D5D8"),
      map: albedoTex,
      roughness: 0.68 + tRow * 0.1,
      metalness: 0.015,
      sheen: 1.0,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(tRow < 0.5 ? "#FFC0CC" : "#F28B9C"),
      clearcoat: 0.03,
      clearcoatRoughness: 0.58,
      bumpMap: bumpTex,
      bumpScale: 0.018,
      roughnessMap: roughTex,
      side: THREE.DoubleSide,
    });
    applyVelvetShader(mat, glowUniform, 1.3 + r * 2.17);

    const geoChoice =
      r <= 1 ? petalGeos[0] : r <= 3 ? petalGeos[1] : petalGeos[2];

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + r * goldenAngle;
      const ringHolder = new THREE.Group();
      ringHolder.rotation.y = angle;

      const petalMesh = new THREE.Mesh(geoChoice, mat);
      petalMesh.castShadow = true;
      petalMesh.receiveShadow = true;

      // چرخش هم‌پوشانی یک‌جهت تا لبه‌های کناری در کنار هم قرار بگیرند و از هم عبور نکنند
      const yawJitter = Math.sin(r * 5.1 + i * 2.7) * 0.015;
      const rollJitter = Math.cos(r * 3.3 + i * 4.1) * 0.012;
      const baseYaw = 0.215 + yawJitter;
      const baseRoll = 0.028 + rollJitter;
      petalMesh.rotation.y = baseYaw;
      petalMesh.rotation.z = baseRoll;

      ringHolder.add(petalMesh);
      roseRoot.add(ringHolder);

      // تأخیر ناهمگون ولی مهارشده در هر لایه تا هم‌زمانی ارگانیک بدون تداخل ایجاد شود
      const asymHash =
        Math.abs(Math.sin(r * 12.9898 + i * 78.233) * 43758.5453) % 1;
      const asymDelay = (i / count) * 0.034 + asymHash * 0.028;

      threePetals.push({
        mesh: petalMesh,
        row: r,
        tRow,
        index: i,
        count,
        spiralNorm: i / count,
        asymDelay,
        curlBias: Math.sin(r * 6.3 + i * 4.9) * 0.022,
        baseYaw,
        baseRoll,
        jitter: Math.sin(r * 7.3 + i * 2.1) * 0.018,
        scaleVar: 1 + Math.cos(r * 4.7 + i * 3.1) * 0.032,
      });
    }
  }

  // ذرات نوری معلق اطراف گل با حرکت براونی و تغییر مداوم شفافیت
  const moteCount = 44;
  const moteHome = new Float32Array(moteCount * 3);
  const motePos = new Float32Array(moteCount * 3);
  const moteVel = new Float32Array(moteCount * 3);
  const moteAlpha = new Float32Array(moteCount);
  const moteSize = new Float32Array(moteCount);
  const moteColorMix = new Float32Array(moteCount);
  const moteMeta = [];

  for (let m = 0; m < moteCount; m++) {
    const a = m * 2.39996;
    const hNorm = (m + 0.5) / moteCount;
    const rad = 0.58 + (m % 5) * 0.19 + Math.sin(m * 1.7) * 0.08;
    const hx = Math.cos(a) * rad;
    const hy = lerp(-0.55, 0.92, hNorm);
    const hz = Math.sin(a) * rad;

    moteHome[m * 3] = hx;
    moteHome[m * 3 + 1] = hy;
    moteHome[m * 3 + 2] = hz;

    motePos[m * 3] = hx;
    motePos[m * 3 + 1] = hy;
    motePos[m * 3 + 2] = hz;

    moteAlpha[m] = 0.5;
    moteSize[m] = 16 + (m % 4) * 5.5;
    moteColorMix[m] = (m * 0.37) % 1;

    moteMeta.push({
      phaseA: m * 1.73,
      phaseB: m * 2.91 + 1.1,
      freqA: 0.65 + (m % 7) * 0.16,
      freqB: 1.35 + (m % 5) * 0.24,
      orbitSpeed: (m % 2 === 0 ? 1 : -1) * (0.04 + (m % 4) * 0.015),
    });
  }

  const moteGeo = new THREE.BufferGeometry();
  const motePosAttr = new THREE.BufferAttribute(motePos, 3);
  const moteAlphaAttr = new THREE.BufferAttribute(moteAlpha, 1);
  const moteSizeAttr = new THREE.BufferAttribute(moteSize, 1);
  motePosAttr.setUsage(THREE.DynamicDrawUsage);
  moteAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  moteGeo.setAttribute("position", motePosAttr);
  moteGeo.setAttribute("aAlpha", moteAlphaAttr);
  moteGeo.setAttribute("aSize", moteSizeAttr);
  moteGeo.setAttribute(
    "aColorMix",
    new THREE.BufferAttribute(moteColorMix, 1)
  );

  const moteTex = createSoftMoteTexture();
  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: moteTex },
      uGlobalOpacity: { value: 0.28 },
      uPixelRatio: {
        value: isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
      },
    },
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      attribute float aColorMix;
      varying float vAlpha;
      varying float vColorMix;
      uniform float uPixelRatio;

      void main() {
        vAlpha = aAlpha;
        vColorMix = aColorMix;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (3.2 / max(0.8, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uGlobalOpacity;
      varying float vAlpha;
      varying float vColorMix;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 warmRose = vec3(1.0, 0.72, 0.78);
        vec3 deepHighlight = vec3(1.0, 0.36, 0.50);
        vec3 col = mix(warmRose, deepHighlight, vColorMix);
        float finalAlpha = tex.a * vAlpha * uGlobalOpacity;
        if (finalAlpha < 0.005) discard;
        gl_FragColor = vec4(col * tex.rgb, finalAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  motesPoints = new THREE.Points(moteGeo, moteMat);
  motesPoints.frustumCulled = false;
  scene.add(motesPoints);

  moteData = {
    count: moteCount,
    home: moteHome,
    pos: motePos,
    vel: moteVel,
    alpha: moteAlpha,
    posAttr: motePosAttr,
    alphaAttr: moteAlphaAttr,
    meta: moteMeta,
    seed: 7331,
  };

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  canvasEl.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    activateCssFallback();
  });

  return true;
}

/* -------------------------------------------------------
   گل جایگزین با CSS 3D در صورت نبود WebGL
   ------------------------------------------------------- */
const cssPetals = [];
function buildCssFallbackRose() {
  cssRoseRigEl.innerHTML = "";
  cssPetals.length = 0;

  for (let r = 0; r < ROW_COUNTS.length; r++) {
    const count = ROW_COUNTS[r];
    const tRow = r / (ROW_COUNTS.length - 1);
    const ring = document.createElement("div");
    ring.className = "css-petal-ring";
    cssRoseRigEl.appendChild(ring);

    for (let i = 0; i < count; i++) {
      const angleDeg = (i / count) * 360 + r * 38;
      const el = document.createElement("div");
      el.className = "css-petal";
      const w = lerp(42, 68, tRow);
      const h = lerp(74, 108, tRow);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.marginLeft = `${-w / 2}px`;
      el.style.marginTop = `${-h}px`;
      el.style.background = `linear-gradient(175deg, ${ROW_COLORS[r]} 0%, #3d0914 100%)`;
      ring.appendChild(el);

      cssPetals.push({ el, angleDeg, tRow, spiralNorm: i / count });
    }
  }
}

function activateCssFallback() {
  useThree = false;
  canvasEl.style.display = "none";
  if (cssPetals.length === 0) buildCssFallbackRose();
  cssFallbackEl.classList.add("is-active");
  document.body.setAttribute("data-renderer", "css3d");
  updateCssRose(state.bloomProgress, state.idleAngle);
}

function updateCssRose(progress, yAngle) {
  const s = smoothstep(progress, 0, 1);
  const rigScale = lerp(0.84, 1.14, s);
  const yawDeg = ((yAngle + state.userYaw) * 180) / Math.PI;
  const pitchDeg = lerp(22, 36, s) + state.userPitch * 22;
  cssRoseRigEl.style.transform = `scale(${rigScale.toFixed(3)}) rotateX(${pitchDeg.toFixed(1)}deg) rotateY(${yawDeg.toFixed(1)}deg)`;

  for (let i = 0; i < cssPetals.length; i++) {
    const p = cssPetals[i];
    const invRow = 1 - p.tRow;
    const startAt = invRow * 0.44 + p.spiralNorm * 0.06;
    const endAt = Math.min(1, startAt + 0.48);
    const localP = smoothstep(s, startAt, endAt);
    const radius = lerp(10 + p.tRow * 14, 16 + p.tRow * 44, localP);
    const tiltDeg = lerp(-66 + p.tRow * 8, -14 + p.tRow * 32, localP);
    p.el.style.transform = `rotateY(${p.angleDeg}deg) translateZ(${radius.toFixed(1)}px) rotateX(${tiltDeg.toFixed(1)}deg)`;
  }
}

/* پنجره‌های زمانی و منحنی‌های تند ناهمگون از لایهٔ بیرونی به درونی با جدایش فیزیکی لایه‌ها */
const ROW_OPEN_SCHEDULE = [
  { start: 0.61, duration: 0.39, pIn: 1.78, pOut: 2.6, radPow: 0.92, rebound: 0.018 }, // ردیف ۰ (داخلی‌ترین ۵)
  { start: 0.45, duration: 0.41, pIn: 1.62, pOut: 2.9, radPow: 0.90, rebound: 0.024 }, // ردیف ۱ (۷)
  { start: 0.29, duration: 0.43, pIn: 1.48, pOut: 3.1, radPow: 0.88, rebound: 0.030 }, // ردیف ۲ (۸)
  { start: 0.14, duration: 0.42, pIn: 1.35, pOut: 3.3, radPow: 0.86, rebound: 0.034 }, // ردیف ۳ (۹)
  { start: 0.00, duration: 0.36, pIn: 1.22, pOut: 3.6, radPow: 0.84, rebound: 0.038 }, // ردیف ۴ (بیرونی‌ترین ۱۰)
];

const ROW_CLOSED_R = [0.048, 0.076, 0.106, 0.138, 0.172];
const ROW_OPEN_R = [0.064, 0.096, 0.128, 0.160, 0.192];
const ROW_CLOSED_TILT = [-0.04, 0.02, 0.08, 0.14, 0.20];
const ROW_OPEN_TILT = [0.28, 0.52, 0.76, 1.00, 1.24];
const ROW_CLOSED_Y = [0.042, 0.028, 0.014, 0.000, -0.016];
const ROW_OPEN_Y = [0.036, 0.018, 0.000, -0.018, -0.036];
const ROW_CLOSED_SCALEX = [0.34, 0.44, 0.52, 0.62, 0.72];
const ROW_OPEN_SCALEX = [0.66, 0.78, 0.90, 1.00, 1.10];
const ROW_CLOSED_SCALEY = [0.50, 0.58, 0.66, 0.74, 0.82];
const ROW_OPEN_SCALEY = [0.68, 0.80, 0.92, 1.02, 1.12];
const _rowMinTilt = [Infinity, Infinity, Infinity, Infinity, Infinity];
const _rowMinRad = [Infinity, Infinity, Infinity, Infinity, Infinity];

function steepAsymCurve(t, pIn, pOut) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = Math.pow(t, pIn);
  return 1 - Math.pow(1 - u, pOut);
}

function nextMoteRand() {
  moteData.seed = (moteData.seed * 16807) % 2147483647;
  return (moteData.seed & 16383) / 16383 - 0.5;
}

function updateThreeRose(progress, yAngle, timeSec) {
  const s = smoothstep(progress, 0, 1);
  const sz = smoothstep(state.smoothStemZoom, 0, 1);
  const ov = smoothstep(state.smoothOverview, 0, 1);
  const scrollGlow = Math.max(0, Math.min(1, state.smoothScrollSpeed));

  // تطبیق اندازهٔ گل با نسبت تصویر باریک موبایل تا کناره‌ها بریده نشوند
  const aspectFit = Math.min(1, camera.aspect * 1.30);
  const breath = prefersReducedMotion
    ? 0
    : Math.sin(timeSec * 0.95) * 0.010 + state.pulseEnergy * 0.026;
  const wholeScale = (lerp(0.86, 1.06, s) + breath * 0.35) * aspectFit;

  roseRoot.scale.setScalar(wholeScale);

  // مدیریت جهت چرخش حول Y تا در زوم ساقه، نامه رو به دوربین قرار بگیرد
  const currentYaw = yAngle + state.userYaw * (1 - sz * 0.85);
  if (sz > 0.015) {
    if (state.latchedFrontYaw === null) {
      const twoPi = Math.PI * 2;
      state.latchedFrontYaw =
        Math.round(currentYaw / twoPi) * twoPi - 0.14;
    }
  } else {
    state.latchedFrontYaw = null;
  }
  const targetFrontYaw =
    state.latchedFrontYaw !== null ? state.latchedFrontYaw : currentYaw;
  const gentleSway = prefersReducedMotion
    ? 0
    : Math.sin(timeSec * 0.75) * 0.025 * sz;
  roseRoot.rotation.y = lerp(currentYaw, targetFrontYaw, sz) + gentleSway;

  const basePitch = lerp(0.14, 0.34, s);
  const overPitch = 0.24;
  const normalPitch = lerp(basePitch, overPitch, ov) + state.userPitch * (1 - sz);
  roseRoot.rotation.x = lerp(normalPitch, 0.05, sz);

  // تاب‌خوردن بسیار لطیف کارت روی ساقه
  if (cardPivot) {
    const swing = prefersReducedMotion
      ? 0
      : Math.sin(timeSec * 1.25) * 0.032;
    cardPivot.rotation.z = -0.15 + swing;
    cardPivot.rotation.x = -0.08 + Math.cos(timeSec * 0.9) * 0.018;
  }

  roseRoot.updateMatrixWorld(true);

  // ۱) دوربین حالت عادی و شکفتن
  _camPosA.set(0, lerp(1.38, 1.50, s), lerp(5.2, 3.74, s));
  _lookA.set(0, lerp(0.22, 0.16, s), 0);

  // ۲) دوربین نمای کلی نهایی (گل باز + ساقه + کارت نامه)
  _camPosB.set(0, 1.04, 4.95);
  _lookB.set(0, -0.34, 0);

  // ترکیب مسیر شکفتن به نمای کلی
  _camPosA.lerp(_camPosB, ov);
  _lookA.lerp(_lookB, ov);

  // ۳) دوربین زوم استودیویی روی ساقه و نامهٔ آویزان
  if (cardCenterHelper) {
    cardCenterHelper.getWorldPosition(_cardWorldPos);
  } else {
    _cardWorldPos.set(0.05 * wholeScale, -1.05 * wholeScale, 0.05 * wholeScale);
  }
  const stemDist =
    Math.max(1.38, 0.74 / Math.max(0.4, camera.aspect)) * wholeScale;
  _camPosC.set(
    _cardWorldPos.x - 0.01 * wholeScale,
    _cardWorldPos.y + 0.035 * wholeScale,
    _cardWorldPos.z + stemDist
  );
  _lookC.copy(_cardWorldPos);

  camera.position.copy(_camPosA).lerp(_camPosC, sz);
  _lookA.lerp(_lookC, sz);
  camera.lookAt(_lookA);

  // به‌روزرسانی LightProbe و نورهای استودیویی متناسب با صحنه (غنچه -> شکفته -> نامه -> نمای کلی)
  if (lightProbe && stageProbeSH && _probeShWork) {
    interpolateProbeSH(_probeShWork, stageProbeSH.bud, stageProbeSH.bloom, s);
    interpolateProbeSH(lightProbe.sh, _probeShWork, stageProbeSH.finale, ov);
    if (sz > 0.001) {
      interpolateProbeSH(lightProbe.sh, lightProbe.sh, stageProbeSH.stem, sz);
    }
    lightProbe.intensity = lerp(
      lerp(0.82, 1.20, s),
      1.15,
      Math.max(ov, sz)
    );
  }
  if (ambientLight) {
    ambientLight.intensity = lerp(0.18, 0.25, s) + sz * 0.12;
  }
  if (hemiLight) {
    hemiLight.intensity = lerp(0.28, 0.42, s) + ov * 0.08;
  }
  if (keyLight) {
    keyLight.intensity = lerp(1.65, 2.18, s) - sz * 0.25;
    keyLight.position.set(
      lerp(-3.0, -2.55, s),
      lerp(5.2, 4.30, s),
      lerp(3.8, 3.15, s)
    );
    keyLight.target.position.set(0, lerp(0.14, 0.06, s), 0);
    keyLight.target.updateMatrixWorld();
    if ("intensity" in keyLight.shadow) {
      keyLight.shadow.intensity =
        lerp(0.22, 0.92, smoothstep(s, 0.28, 0.92)) * (1 - sz * 0.55);
    }
  }
  if (fillLight) {
    fillLight.intensity = lerp(0.54, 0.84, s) + ov * 0.12;
  }
  scene.environmentIntensity = lerp(0.72, 1.02, s);

  // تنظیم نرم نور و مه هنگام زوم روی کارت نامه
  if (scene.fog) {
    scene.fog.density = lerp(0.068, 0.025, sz);
  }
  if (cardFillLight) {
    cardFillLight.intensity = lerp(0.0, 1.45, sz) + lerp(0.0, 0.42, ov);
    cardFillLight.position.set(
      camera.position.x - 0.35,
      camera.position.y + 0.25,
      camera.position.z + 0.2
    );
  }

  // روشنایی پشت گل هنگام شکفتن و لمس جان بگیرد
  if (rimPoint) {
    rimPoint.intensity = lerp(3.4, 5.8, s) + state.pulseEnergy * 2.4;
  }
  const glowVal = lerp(0.32, 0.88, s) + state.pulseEnergy * 0.35;
  for (let u = 0; u < petalUniforms.length; u++) {
    petalUniforms[u].value = glowVal;
  }

  // کاسبرگ‌ها در غنچه به سمت بالا هستند و با باز شدن گل به‌آرامی به پایین خم می‌شوند
  const sepalRaw = Math.max(0, Math.min(1, s / 0.36));
  const sepalStage = steepAsymCurve(sepalRaw, 1.15, 2.8);
  for (let k = 0; k < threeSepals.length; k++) {
    const sp = threeSepals[k];
    sp.mesh.rotation.x = lerp(-0.12, 1.15, sepalStage) + sp.jitter;
  }

  // قلب مرکزی پیچیده (تا اواخر شکفتن بسته می‌ماند و سپس آرام نفس می‌کشد)
  const heartRaw = Math.max(0, Math.min(1, (s - 0.68) / 0.32));
  const heartStage = steepAsymCurve(heartRaw, 1.65, 2.4);
  for (let c = 0; c < threeCorePetals.length; c++) {
    const cp = threeCorePetals[c];
    cp.mesh.rotation.x =
      lerp(-0.18, -0.02, heartStage) + breath * 0.45;
  }

  // انیمیشن غیرخطی با منحنی‌های تند و ناهمگون از بیرون به درون + تضمین عدم تداخل لایه‌ها
  for (let r = 0; r < 5; r++) {
    _rowMinTilt[r] = Infinity;
    _rowMinRad[r] = Infinity;
  }

  for (let i = threePetals.length - 1; i >= 0; i--) {
    const p = threePetals[i];
    const r = p.row;
    const sched = ROW_OPEN_SCHEDULE[r];
    const pStart = Math.min(0.86, sched.start + p.asymDelay);
    const pEnd = Math.min(1.0, pStart + sched.duration);
    const rawT = Math.max(
      0,
      Math.min(1, (s - pStart) / Math.max(0.08, pEnd - pStart))
    );

    // منحنی تند ناهمگون: باز شدن پرشتاب اولیه و نشستن لطیف ارگانیک
    const steepTilt = steepAsymCurve(rawT, sched.pIn, sched.pOut);
    const organicArc =
      steepTilt +
      Math.sin(rawT * Math.PI) * sched.rebound * (1 - rawT * 0.5);
    const radCurve = Math.pow(steepTilt, sched.radPow);
    const twistWave = Math.sin(Math.pow(rawT, 0.85) * Math.PI);

    const microWave = prefersReducedMotion
      ? 0
      : Math.sin(timeSec * 1.12 - r * 0.65 + p.index * 0.45) * 0.008 +
        state.pulseEnergy * Math.sin(p.tRow * Math.PI) * 0.032;

    let targetTilt =
      lerp(ROW_CLOSED_TILT[r], ROW_OPEN_TILT[r], organicArc) +
      p.jitter * 0.25 +
      microWave;
    let targetRad = lerp(ROW_CLOSED_R[r], ROW_OPEN_R[r], radCurve);

    // نگهبان فیزیکی فاصله بین ردیف‌ها: هیچ گلبرگ درونی اجازهٔ عبور از لایهٔ بیرونی مجاور ندارد
    if (r < 4) {
      const maxAllowedTilt = _rowMinTilt[r + 1] - 0.055;
      const maxAllowedRad = _rowMinRad[r + 1] - 0.024;
      if (targetTilt > maxAllowedTilt) targetTilt = maxAllowedTilt;
      if (targetRad > maxAllowedRad) targetRad = maxAllowedRad;
    }

    if (targetTilt < _rowMinTilt[r]) _rowMinTilt[r] = targetTilt;
    if (targetRad < _rowMinRad[r]) _rowMinRad[r] = targetRad;

    p.mesh.rotation.x = targetTilt;
    p.mesh.rotation.y = p.baseYaw + Math.abs(p.curlBias) * 0.28 * twistWave;
    p.mesh.rotation.z = p.baseRoll + p.curlBias * 0.35 * twistWave;

    p.mesh.position.z = targetRad;
    p.mesh.position.y = lerp(ROW_CLOSED_Y[r], ROW_OPEN_Y[r], radCurve);

    const scaleX =
      lerp(ROW_CLOSED_SCALEX[r], ROW_OPEN_SCALEX[r], steepTilt) * p.scaleVar;
    const scaleY =
      lerp(ROW_CLOSED_SCALEY[r], ROW_OPEN_SCALEY[r], steepTilt) * p.scaleVar;
    p.mesh.scale.set(scaleX, scaleY, scaleY);
  }

  // به‌روزرسانی حرکت براونی ذرات با نویز پرلین + شفافیت وابسته به سرعت اسکرول
  if (motesPoints && moteData) {
    const dtMote =
      lastMoteTime === null
        ? 0.016
        : Math.min(0.05, Math.max(0.001, timeSec - lastMoteTime));
    lastMoteTime = timeSec;

    const { count, home, pos, vel, alpha, posAttr, alphaAttr, meta } =
      moteData;
    const brownianStrength = prefersReducedMotion
      ? 0
      : 0.38 + scrollGlow * 0.34;
    const damping = Math.exp(-3.2 * dtMote);
    const springK = 2.0;

    for (let m = 0; m < count; m++) {
      const i3 = m * 3;
      const mt = meta[m];
      const ang = timeSec * mt.orbitSpeed;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const hx = home[i3] * cosA - home[i3 + 2] * sinA;
      const hy =
        home[i3 + 1] +
        (prefersReducedMotion
          ? 0
          : perlin2D(timeSec * 0.35 + mt.phaseA, mt.phaseB) * 0.09);
      const hz = home[i3] * sinA + home[i3 + 2] * cosA;

      if (!prefersReducedMotion) {
        // ترکیب نویز پرلین سه‌محوره + گام براونی برای حرکت ارگانیک و زندهٔ ذرات
        const nTime = timeSec * 0.44;
        const nX = fbmPerlin2D(
          pos[i3] * 1.45 + nTime + mt.phaseA,
          pos[i3 + 1] * 1.45 - nTime * 0.72,
          2
        );
        const nY = fbmPerlin2D(
          pos[i3 + 1] * 1.45 + mt.phaseB,
          pos[i3 + 2] * 1.45 + nTime * 0.82,
          2
        );
        const nZ = fbmPerlin2D(
          pos[i3 + 2] * 1.45 - nTime * 0.64,
          pos[i3] * 1.45 + mt.phaseA,
          2
        );
        const noiseForce = 0.72 + scrollGlow * 0.85;
        const jScale = brownianStrength * Math.sqrt(dtMote);

        vel[i3] +=
          ((hx - pos[i3]) * springK + nX * noiseForce) * dtMote +
          nextMoteRand() * jScale;
        vel[i3 + 1] +=
          ((hy - pos[i3 + 1]) * springK + nY * noiseForce * 0.85) * dtMote +
          nextMoteRand() * jScale * 0.8;
        vel[i3 + 2] +=
          ((hz - pos[i3 + 2]) * springK + nZ * noiseForce) * dtMote +
          nextMoteRand() * jScale;

        vel[i3] *= damping;
        vel[i3 + 1] *= damping;
        vel[i3 + 2] *= damping;

        pos[i3] += vel[i3] * dtMote;
        pos[i3 + 1] += vel[i3 + 1] * dtMote;
        pos[i3 + 2] += vel[i3 + 2] * dtMote;

        // شفافیت غیرخطی با نویز پرلین + افزایش درخشش هم‌زمان با سرعت اسکرول
        const shimmerNoise = fbmPerlin2D(
          timeSec * mt.freqA * 0.58 + mt.phaseA,
          mt.phaseB + scrollGlow * 1.9 + pos[i3 + 1] * 0.85,
          2
        );
        const noisePulse = Math.max(0, shimmerNoise * 0.95 + 0.36);
        const scrollSparkle =
          scrollGlow * (0.34 + 0.52 * Math.max(0, shimmerNoise + 0.45));
        alpha[m] = Math.max(
          0.06,
          Math.min(1.0, 0.22 + 0.48 * noisePulse + scrollSparkle)
        );
      } else {
        pos[i3] = hx;
        pos[i3 + 1] = hy;
        pos[i3 + 2] = hz;
        alpha[m] = 0.52;
      }
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    const scrollOpacityBoost = scrollGlow * 0.44;
    motesPoints.material.uniforms.uGlobalOpacity.value =
      (lerp(0.24, 0.58, s) + scrollOpacityBoost + state.pulseEnergy * 0.16) *
      (1 - sz * 0.72);
  }
}

useThree = initThreeRose();
if (useThree) {
  document.body.setAttribute("data-renderer", "webgl");
  window.__roseDebug = {
    state,
    get keyLight() {
      return keyLight;
    },
    get renderer() {
      return renderer;
    },
    get motesPoints() {
      return motesPoints;
    },
    get moteData() {
      return moteData;
    },
    get threePetals() {
      return threePetals;
    },
  };
} else {
  activateCssFallback();
}

/* -------------------------------------------------------
   حلقهٔ رندر ایمن برای GPU و Software WebGL
   ------------------------------------------------------- */
let lastTime = performance.now();

function renderOnce() {
  if (useThree) {
    updateThreeRose(state.bloomProgress, state.idleAngle, state.timeSec);
    renderer.render(scene, camera);
  } else {
    updateCssRose(state.bloomProgress, state.idleAngle);
  }
}

function afterDraw(cb) {
  const gl = renderer.getContext();
  if (!gl || typeof gl.fenceSync !== "function") {
    frameTimer = window.setTimeout(cb, 80);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (status === gl.UNSIGNALED) {
      frameTimer = window.setTimeout(poll, 6);
    } else {
      if (sync) gl.deleteSync(sync);
      frameTimer = window.setTimeout(cb, 80);
    }
  };
  frameTimer = window.setTimeout(poll, 6);
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;
  state.timeSec = now * 0.001;

  // چرخش بیکار خیلی کم حول Y + میرایی نرم تعامل لمسی و فازهای دوربین
  if (!prefersReducedMotion) {
    const idleSpeedFactor = 1 - smoothstep(state.smoothStemZoom, 0, 0.5);
    state.idleAngle += dt * 0.095 * idleSpeedFactor;
    state.bloomProgress +=
      (state.rawProgress - state.bloomProgress) *
      (1 - Math.exp(-6.5 * dt));

    state.smoothStemZoom +=
      (state.stemZoomProgress - state.smoothStemZoom) *
      (1 - Math.exp(-8.5 * dt));
    state.smoothOverview +=
      (state.overviewProgress - state.smoothOverview) *
      (1 - Math.exp(-8.5 * dt));

    state.userYaw +=
      (state.targetUserYaw - state.userYaw) * (1 - Math.exp(-5.5 * dt));
    state.userPitch +=
      (state.targetUserPitch - state.userPitch) * (1 - Math.exp(-5.5 * dt));
    state.targetUserPitch *= Math.exp(-1.4 * dt);
    state.pulseEnergy *= Math.exp(-2.2 * dt);

    const curScrollY = window.scrollY || 0;
    const scrollDelta = Math.abs(curScrollY - state.lastScrollY);
    state.lastScrollY = curScrollY;
    const bloomDelta = Math.abs(state.rawProgress - state.prevBloomForSpeed);
    state.prevBloomForSpeed = state.rawProgress;
    const safeDt = Math.max(dt, 0.008);
    const rawVel = Math.min(
      1.5,
      (scrollDelta / safeDt) * 0.0012 + (bloomDelta / safeDt) * 0.48
    );
    state.scrollSpeed = rawVel;
    const speedRate = rawVel > state.smoothScrollSpeed ? 14.0 : 3.2;
    state.smoothScrollSpeed +=
      (rawVel - state.smoothScrollSpeed) * (1 - Math.exp(-speedRate * dt));
  }

  // به‌روزرسانی نمای صحنه، حاشیه و صدای محیطی لطیف
  stageVisualEl.style.opacity = state.stageOpacity.toFixed(3);
  stageVisualEl.style.transform = `scale(${state.stageScale.toFixed(3)})`;
  stageVisualEl.style.filter = `blur(${state.stageBlur.toFixed(2)}px)`;
  updateMarginHearts(state.bloomProgress, state.timeSec);
  updateTouchAura(dt);
  updateAmbientAudio(state.bloomProgress, state.smoothStemZoom, state.smoothOverview, state.pulseEnergy);

  if (useThree) {
    renderOnce();
    if (isSoftwareGl) {
      afterDraw(() => requestAnimationFrame(tick));
    } else {
      requestAnimationFrame(tick);
    }
  } else {
    if (needsRender || !prefersReducedMotion) {
      renderOnce();
      needsRender = false;
    }
    requestAnimationFrame(tick);
  }
}

/* -------------------------------------------------------
   هالهٔ قرمز و تعامل مستقیم لمس/اشاره‌گر با گل
   ------------------------------------------------------- */
const touchAuraEl = document.getElementById("touch-aura");
const pointer = {
  active: false,
  down: false,
  targetX: 0,
  targetY: 0,
  prevX: 0,
  prevY: 0,
  x: 0,
  y: 0,
  opacity: 0,
  lastMove: 0,
};

function handlePointerDown(e) {
  if (prefersReducedMotion) return;
  pointer.down = true;
  pointer.prevX = e.clientX;
  pointer.prevY = e.clientY;
  state.pulseEnergy = Math.min(1.0, state.pulseEnergy + 0.65);
  handlePointerMove(e);
}

function handlePointerMove(e) {
  if (prefersReducedMotion) return;
  const dx = pointer.active ? e.clientX - pointer.prevX : 0;
  const dy = pointer.active ? e.clientY - pointer.prevY : 0;
  pointer.prevX = e.clientX;
  pointer.prevY = e.clientY;

  pointer.targetX = e.clientX;
  pointer.targetY = e.clientY;
  if (!pointer.active) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }
  pointer.lastMove = performance.now();

  // کشیدن افقی یا حرکت نرم دست، گل را به‌آرامی می‌چرخاند
  const normX = (e.clientX / window.innerWidth - 0.5) * 2;
  if (pointer.down) {
    state.targetUserYaw += dx * 0.0085;
    state.targetUserPitch = Math.max(
      -0.25,
      Math.min(0.25, state.targetUserPitch + dy * 0.0025)
    );
  } else {
    state.targetUserYaw += dx * 0.0018;
    state.targetUserPitch = Math.max(
      -0.12,
      Math.min(0.12, normX * 0.04)
    );
  }
}

function handlePointerLeave() {
  pointer.down = false;
  pointer.lastMove = 0;
}

window.addEventListener("pointerdown", handlePointerDown, { passive: true });
window.addEventListener("pointermove", handlePointerMove, { passive: true });
window.addEventListener("pointerup", handlePointerLeave, { passive: true });
window.addEventListener("pointercancel", handlePointerLeave, {
  passive: true,
});

function updateTouchAura(dt) {
  if (prefersReducedMotion || !touchAuraEl) return;
  const recentlyMoved =
    pointer.active && performance.now() - pointer.lastMove < 420;
  const targetOp = recentlyMoved ? 1 : 0;

  pointer.x += (pointer.targetX - pointer.x) * (1 - Math.exp(-10 * dt));
  pointer.y += (pointer.targetY - pointer.y) * (1 - Math.exp(-10 * dt));
  pointer.opacity +=
    (targetOp - pointer.opacity) * (1 - Math.exp(-7 * dt));

  touchAuraEl.style.opacity = pointer.opacity.toFixed(3);
  touchAuraEl.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0)`;
}

/* -------------------------------------------------------
   موسیقی محیطی لطیف و پویا با Web Audio API (شروع با اولین اسکرول)
   ------------------------------------------------------- */
const ambientAudio = {
  triggered: false,
  ctx: null,
  masterGain: null,
  masterFilter: null,
  layer1Gain: null,
  layer2Gain: null,
  layer3Gain: null,
  lfoGain: null,
  chimeGain: null,
  chimeTimer: null,
  chimeCount: 0,
  lastMasterVal: 0,
  lastFilterVal: 240,
  lastLayerGains: [0, 0, 0],
  complexity: 0,
};

window.__ambientAudio = ambientAudio;

function createAmbientImpulse(ctx, seconds = 2.4) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    let seed = 5119 + ch * 313;
    for (let i = 0; i < length; i++) {
      seed = (seed * 16807) % 2147483647;
      const white = ((seed & 65535) / 32768) - 1;
      lp = lp * 0.84 + white * 0.16;
      const env = Math.pow(1 - i / length, 2.6);
      data[i] = lp * env * 0.42;
    }
  }
  return buf;
}

function initAmbientAudioGraph() {
  if (ambientAudio.ctx) return true;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    ambientAudio.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);
    ambientAudio.masterGain = masterGain;

    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.setValueAtTime(240, ctx.currentTime);
    masterFilter.Q.setValueAtTime(0.65, ctx.currentTime);
    masterFilter.connect(masterGain);
    ambientAudio.masterFilter = masterFilter;

    // بازتاب نرم محیطی و تاخیر فضایی لطیف
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.68;
    dryGain.connect(masterFilter);

    const convolver = ctx.createConvolver();
    convolver.buffer = createAmbientImpulse(ctx, 2.5);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.42;
    convolver.connect(wetGain);
    wetGain.connect(masterFilter);

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.44;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.28;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 880;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.26;
    delay.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delay);
    delayFilter.connect(delayOut);
    delayOut.connect(convolver);
    delayOut.connect(masterFilter);

    const routeToSpace = (node, dryAmt = 0.65, wetAmt = 0.65) => {
      const dG = ctx.createGain();
      dG.gain.value = dryAmt;
      node.connect(dG);
      dG.connect(dryGain);

      const wG = ctx.createGain();
      wG.gain.value = wetAmt;
      node.connect(wG);
      wG.connect(convolver);
      wG.connect(delay);
    };

    // LFO تنفس آرام برای فیلتر و رنگ صدای گرم
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.085;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 36;
    lfo.connect(lfoGain);
    lfoGain.connect(masterFilter.frequency);
    lfo.start();
    ambientAudio.lfoGain = lfoGain;

    // لایه ۱: پهنهٔ عمیق پایه (D3 + زیرهارمونیک D2)
    const layer1Gain = ctx.createGain();
    layer1Gain.gain.value = 0.36;
    routeToSpace(layer1Gain, 0.8, 0.45);
    ambientAudio.layer1Gain = layer1Gain;

    const makePadVoice = (freq, type, detuneCents, panVal, targetGain, amp = 0.25) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detuneCents;
      const g = ctx.createGain();
      g.gain.value = amp;
      if (typeof ctx.createStereoPanner === "function") {
        const pan = ctx.createStereoPanner();
        pan.pan.value = panVal;
        osc.connect(g);
        g.connect(pan);
        pan.connect(targetGain);
      } else {
        osc.connect(g);
        g.connect(targetGain);
      }
      osc.start();
      return osc;
    };

    makePadVoice(73.42, "sine", 0, 0, layer1Gain, 0.28);
    makePadVoice(146.83, "sine", -3.5, -0.1, layer1Gain, 0.34);
    makePadVoice(146.83, "triangle", 3.5, 0.1, layer1Gain, 0.12);

    // لایه ۲: فاصلهٔ پنجم و نهم مخملی (A3 + E4) — هم‌زمان با شکفتن گلبرگ‌های بیرونی
    const layer2Gain = ctx.createGain();
    layer2Gain.gain.value = 0.0001;
    routeToSpace(layer2Gain, 0.55, 0.72);
    ambientAudio.layer2Gain = layer2Gain;

    makePadVoice(220.0, "sine", -4, -0.26, layer2Gain, 0.28);
    makePadVoice(220.0, "triangle", 4, 0.22, layer2Gain, 0.12);
    makePadVoice(329.63, "sine", 2.5, 0.28, layer2Gain, 0.22);

    // لایه ۳: درخشش هفتم بزرگ در اوج شکفتن (F4 + A4 + C5)
    const layer3Gain = ctx.createGain();
    layer3Gain.gain.value = 0.0001;
    routeToSpace(layer3Gain, 0.32, 0.9);
    ambientAudio.layer3Gain = layer3Gain;

    makePadVoice(349.23, "sine", -3, -0.32, layer3Gain, 0.18);
    makePadVoice(440.0, "sine", 3, 0.3, layer3Gain, 0.16);
    makePadVoice(523.25, "sine", -2, 0.0, layer3Gain, 0.14);

    // باس خروجی ذرات نوری صوتی (نت‌های ملایم زنگوله‌ای متناسب با پیچیدگی شکفتن)
    const chimeGain = ctx.createGain();
    chimeGain.gain.value = 0.85;
    routeToSpace(chimeGain, 0.28, 0.95);
    ambientAudio.chimeGain = chimeGain;

    const scaleNotes = [293.66, 329.63, 349.23, 440.0, 523.25, 659.25, 880.0];
    const playSoftChime = (freq, delaySec, peakAmp) => {
      if (!ambientAudio.ctx || ambientAudio.ctx.state !== "running" || document.hidden) {
        return;
      }
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakAmp, t0 + 0.16);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.8);

      if (typeof ctx.createStereoPanner === "function") {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.sin(ambientAudio.chimeCount * 1.9) * 0.42;
        osc.connect(env);
        env.connect(pan);
        pan.connect(chimeGain);
      } else {
        osc.connect(env);
        env.connect(chimeGain);
      }
      osc.start(t0);
      osc.stop(t0 + 2.95);
      ambientAudio.chimeCount += 1;
    };

    const scheduleChimes = () => {
      if (!ambientAudio.ctx) return;
      const b = smoothstep(state.bloomProgress, 0, 1);
      if (ambientAudio.triggered && b > 0.12 && !document.hidden) {
        const maxPool = b < 0.45 ? 4 : b < 0.78 ? 6 : 7;
        const idx = Math.floor(Math.random() * maxPool);
        const amp = lerp(0.032, 0.075, b);
        playSoftChime(scaleNotes[idx], 0.04, amp);
        if (b > 0.52 && Math.random() < b * 0.75) {
          const idx2 = (idx + 2) % maxPool;
          playSoftChime(scaleNotes[idx2], 0.48, amp * 0.72);
        }
      }
      const nextMs = lerp(4200, 2600, b) + Math.random() * 1400;
      ambientAudio.chimeTimer = window.setTimeout(scheduleChimes, nextMs);
    };
    ambientAudio.chimeTimer = window.setTimeout(scheduleChimes, 1800);

    return true;
  } catch {
    return false;
  }
}

function resumeAmbientIfAllowed() {
  const ctx = ambientAudio.ctx;
  if (!ctx || ctx.state !== "suspended") return;
  const hasGesture =
    !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (hasGesture) {
    ctx.resume().catch(() => {});
  }
}

function triggerAmbientOnFirstScroll() {
  if (ambientAudio.triggered) {
    resumeAmbientIfAllowed();
    return;
  }
  ambientAudio.triggered = true;
  if (initAmbientAudioGraph()) {
    resumeAmbientIfAllowed();
  }
}

function updateAmbientAudio(bloomProgress, stemZoom, overview, pulseEnergy) {
  if (!ambientAudio.triggered || !ambientAudio.ctx) return;
  const ctx = ambientAudio.ctx;
  const now = ctx.currentTime;
  const b = smoothstep(bloomProgress, 0, 1);

  // اگر تب پنهان است صدا را به‌نرمی محو کن
  const visFactor = document.hidden ? 0 : 1;
  // هنگام خواندن نامه تمام‌صفحه کمی آرام‌تر می‌شود تا تمرکز خواندن حفظ شود
  const readingSoften = 1 - stemZoom * 0.24 + overview * 0.12;
  const targetMaster =
    visFactor * lerp(0.026, 0.076, b) * Math.min(1.05, readingSoften);

  const targetFilter =
    lerp(240, 740, b) + pulseEnergy * 95 - stemZoom * 110;
  const l1 = 0.36;
  const l2 = lerp(0.0, 0.30, smoothstep(b, 0.06, 0.56));
  const l3 = lerp(0.0, 0.22, smoothstep(b, 0.42, 0.94));

  ambientAudio.lastMasterVal = targetMaster;
  ambientAudio.lastFilterVal = targetFilter;
  ambientAudio.lastLayerGains[0] = l1;
  ambientAudio.lastLayerGains[1] = l2;
  ambientAudio.lastLayerGains[2] = l3;
  ambientAudio.complexity = Number(
    (0.25 + b * 0.75).toFixed(3)
  );

  if (ambientAudio.masterGain) {
    ambientAudio.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, targetMaster),
      now,
      0.35
    );
  }
  if (ambientAudio.masterFilter) {
    ambientAudio.masterFilter.frequency.setTargetAtTime(
      Math.max(160, targetFilter),
      now,
      0.28
    );
  }
  if (ambientAudio.layer2Gain) {
    ambientAudio.layer2Gain.gain.setTargetAtTime(
      Math.max(0.0001, l2),
      now,
      0.35
    );
  }
  if (ambientAudio.layer3Gain) {
    ambientAudio.layer3Gain.gain.setTargetAtTime(
      Math.max(0.0001, l3),
      now,
      0.40
    );
  }
}

// راه‌اندازی انحصاری با اولین اسکرول کاربر (بدون پخش خودکار پیش از تعامل)
function handleFirstScrollCheck() {
  if (window.scrollY > 2) {
    triggerAmbientOnFirstScroll();
  }
}

window.addEventListener("scroll", handleFirstScrollCheck, { passive: true });
window.addEventListener(
  "wheel",
  (e) => {
    if (Math.abs(e.deltaY) > 0 || window.scrollY > 2) {
      triggerAmbientOnFirstScroll();
    }
  },
  { passive: true }
);
window.addEventListener(
  "touchstart",
  () => {
    if (ambientAudio.triggered) resumeAmbientIfAllowed();
  },
  { passive: true }
);
window.addEventListener(
  "pointerdown",
  () => {
    if (ambientAudio.triggered) resumeAmbientIfAllowed();
  },
  { passive: true }
);
window.addEventListener(
  "keydown",
  (e) => {
    if (
      ["ArrowDown", "PageDown", "Space", " "].includes(e.key) ||
      ambientAudio.triggered
    ) {
      if (ambientAudio.triggered) resumeAmbientIfAllowed();
    }
  },
  { passive: true }
);
document.addEventListener("visibilitychange", () => {
  if (ambientAudio.triggered) {
    updateAmbientAudio(
      state.bloomProgress,
      state.smoothStemZoom,
      state.smoothOverview,
      state.pulseEnergy
    );
  }
});

/* -------------------------------------------------------
   تنظیم ScrollTrigger و تایم‌لاین‌های صفحه
   ------------------------------------------------------- */
const bloomLabels = Array.from(document.querySelectorAll(".bloom-label"));

function updateBloomCaptions(p) {
  if (prefersReducedMotion) return;
  for (let i = 0; i < bloomLabels.length; i++) {
    const el = bloomLabels[i];
    const [startStr, endStr] = el.dataset.range.split(",");
    const start = parseFloat(startStr);
    const end = parseFloat(endStr);
    const span = end - start;
    const fadeInEnd = start + span * 0.25;
    const fadeOutStart = end - span * 0.25;

    let op = 0;
    let y = 10;

    if (p >= start && p <= end) {
      if (p < fadeInEnd) {
        const t = smoothstep(p, start, fadeInEnd);
        op = t;
        y = lerp(10, 0, t);
      } else if (p > fadeOutStart && end < 1) {
        const t = smoothstep(p, fadeOutStart, end);
        op = 1 - t;
        y = lerp(0, -8, t);
      } else if (end === 1 && p > end - 0.04) {
        op = 1;
        y = 0;
      } else {
        op = 1;
        y = 0;
      }
    }
    el.style.opacity = op.toFixed(3);
    el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  }
}

if (!prefersReducedMotion) {
  // ۱ و ۲) انتقال نرم از صفحهٔ فتح و کارت شیشه‌ای به نمای کامل گل در سکشن شکفتن
  ScrollTrigger.create({
    trigger: "#quote-section",
    scroller: "body",
    start: "top 80%",
    end: "bottom top",
    scrub: 0.7,
    onUpdate: (self) => {
      if (!self.isActive) return;
      const t = smoothstep(self.progress, 0, 1);
      state.stageOpacity = lerp(0.28, 1.0, t);
      state.stageScale = lerp(0.92, 1.0, t);
      state.stageBlur = 0;
      state.stemZoomProgress = 0;
      state.overviewProgress = 0;
    },
    onLeave: () => {
      state.stageOpacity = 1.0;
      state.stageScale = 1.0;
      state.stageBlur = 0;
    },
    onLeaveBack: () => {
      state.stageOpacity = 0.28;
      state.stageScale = 0.92;
      state.stageBlur = 0;
    },
  });

  // ۳) سکشن شکفتن گل: پین با pinType: 'fixed' و scroller: 'body'
  ScrollTrigger.create({
    trigger: "#bloom-section",
    scroller: "body",
    start: "top top",
    end: () => `+=${Math.round(stableViewportPx * 3.2)}`,
    pin: true,
    pinType: "fixed",
    pinReparent: true,
    pinSpacing: true,
    anticipatePin: 1,
    scrub: 0.7,
    onUpdate: (self) => {
      if (!self.isActive) return;
      state.rawProgress = self.progress;
      state.stageOpacity = 1;
      state.stageScale = 1;
      state.stageBlur = 0;
      state.stemZoomProgress = 0;
      state.overviewProgress = 0;
      updateBloomCaptions(self.progress);
    },
    onLeave: () => {
      state.rawProgress = 1;
      updateBloomCaptions(1);
    },
    onLeaveBack: () => {
      state.rawProgress = 0;
      updateBloomCaptions(0);
    },
  });

  // ۴) ایستگاه‌های دل‌نوشته: گل کمی آرام و محو در پس‌زمینه، سپس دوباره جان می‌گیرد
  ScrollTrigger.create({
    trigger: ".stations-wrap",
    scroller: "body",
    start: "top 85%",
    end: "bottom 15%",
    scrub: 0.7,
    onUpdate: (self) => {
      if (!self.isActive) return;
      const p = self.progress;
      if (p < 0.16) {
        const t = smoothstep(p, 0, 0.16);
        state.stageOpacity = lerp(1.0, 0.18, t);
        state.stageScale = lerp(1.0, 0.78, t);
        state.stageBlur = lerp(0, 4, t);
      } else if (p <= 0.84) {
        state.stageOpacity = 0.18;
        state.stageScale = 0.78;
        state.stageBlur = 4;
      } else {
        const t = smoothstep(p, 0.84, 1.0);
        state.stageOpacity = lerp(0.18, 0.88, t);
        state.stageScale = lerp(0.78, 0.96, t);
        state.stageBlur = lerp(4, 0, t);
      }
      state.stemZoomProgress = 0;
      state.overviewProgress = 0;
    },
    onLeave: () => {
      state.stageOpacity = 0.88;
      state.stageScale = 0.96;
      state.stageBlur = 0;
    },
    onLeaveBack: () => {
      state.stageOpacity = 1.0;
      state.stageScale = 1.0;
      state.stageBlur = 0;
    },
  });

  // ورود یک‌بارهٔ ایستگاه‌های متنی با fade + کمی بالا آمدن
  gsap.utils.toArray(".station-line").forEach((line) => {
    gsap.fromTo(
      line,
      { opacity: 0, y: 22 },
      {
        opacity: 1,
        y: 0,
        duration: 1.05,
        ease: "power2.out",
        scrollTrigger: {
          trigger: line,
          scroller: "body",
          start: "top 82%",
          once: true,
        },
      }
    );
  });

  // ۵) زوم استودیویی روی ساقه و کارت بسته شده، باز شدن نامه تمام‌صفحه، و اوج گرفتن دوربین
  ScrollTrigger.create({
    trigger: "#letter-sequence",
    scroller: "body",
    start: "top top",
    end: () => `+=${Math.round(stableViewportPx * 3.4)}`,
    pin: true,
    pinType: "fixed",
    pinReparent: true,
    pinSpacing: true,
    anticipatePin: 1,
    scrub: 0.7,
    onUpdate: (self) => {
      if (!self.isActive) return;
      const p = self.progress;

      // فاز ۱ (۰ تا ۰.۳۴): فرود آرام دوربین روی ساقه و زوم روی کارت نامه
      if (p <= 0.34) {
        const zoomT = smoothstep(p, 0.0, 0.34);
        const wakeT = smoothstep(p, 0.0, 0.12);
        state.rawProgress = 1;
        state.stemZoomProgress = zoomT;
        state.overviewProgress = 0;
        state.stageOpacity = lerp(0.88, 1.0, wakeT);
        state.stageScale = lerp(0.96, 1.0, wakeT);
        state.stageBlur = 0;

        if (stemHintEl) {
          const hintIn = smoothstep(p, 0.05, 0.15);
          const hintOut = 1 - smoothstep(p, 0.25, 0.34);
          const hintOp = Math.min(hintIn, hintOut);
          stemHintEl.style.opacity = hintOp.toFixed(3);
          stemHintEl.style.transform = `translate3d(0, ${lerp(12, 0, hintIn).toFixed(1)}px, 0)`;
        }
        if (letterSheetEl) {
          letterSheetEl.style.opacity = "0";
          letterSheetEl.style.transform = "scale(0.82) translateY(28px)";
          letterSheetEl.style.pointerEvents = "none";
        }
      }
      // فاز ۲ (۰.۳۴ تا ۰.۴۸): باز شدن نامه و گرفتن تمام صفحه
      else if (p <= 0.48) {
        const openT = smoothstep(p, 0.34, 0.48);
        state.rawProgress = 1;
        state.stemZoomProgress = 1;
        state.overviewProgress = 0;
        state.stageOpacity = lerp(1.0, 0.22, openT);
        state.stageScale = 1;
        state.stageBlur = lerp(0, 5, openT);

        if (stemHintEl) {
          stemHintEl.style.opacity = "0";
        }
        if (letterSheetEl) {
          letterSheetEl.style.opacity = openT.toFixed(3);
          letterSheetEl.style.transform = `scale(${lerp(0.82, 1.0, openT).toFixed(3)}) translateY(${lerp(28, 0, openT).toFixed(1)}px)`;
          letterSheetEl.style.pointerEvents = openT > 0.5 ? "auto" : "none";
        }
      }
      // فاز ۳ (۰.۴۸ تا ۰.۸۰): مکث برای خواندن آرام نامه در تمام صفحه
      else if (p <= 0.80) {
        state.rawProgress = 1;
        state.stemZoomProgress = 1;
        state.overviewProgress = 0;
        state.stageOpacity = 0.22;
        state.stageScale = 1;
        state.stageBlur = 5;

        if (stemHintEl) {
          stemHintEl.style.opacity = "0";
        }
        if (letterSheetEl) {
          letterSheetEl.style.opacity = "1";
          letterSheetEl.style.transform = "scale(1) translateY(0px)";
          letterSheetEl.style.pointerEvents = "auto";
        }
      }
      // فاز ۴ (۰.۸۰ تا ۱.۰۰): بسته شدن لطیف نامه و اوج گرفتن دوربین به نمای کلی گل کامل
      else {
        const closeT = smoothstep(p, 0.80, 0.90);
        const ascendT = smoothstep(p, 0.83, 1.00);
        const clearT = smoothstep(p, 0.81, 0.94);

        state.rawProgress = 1;
        state.stemZoomProgress = 1 - ascendT;
        state.overviewProgress = ascendT;
        state.stageOpacity = lerp(0.22, 1.0, clearT);
        state.stageScale = 1;
        state.stageBlur = lerp(5, 0, clearT);

        if (stemHintEl) {
          stemHintEl.style.opacity = "0";
        }
        if (letterSheetEl) {
          letterSheetEl.style.opacity = (1 - closeT).toFixed(3);
          letterSheetEl.style.transform = `scale(${lerp(1.0, 0.92, closeT).toFixed(3)}) translateY(${lerp(0, -22, closeT).toFixed(1)}px)`;
          letterSheetEl.style.pointerEvents = closeT < 0.4 ? "auto" : "none";
        }
      }
    },
    onLeave: () => {
      state.stemZoomProgress = 0;
      state.overviewProgress = 1;
      state.stageOpacity = 1;
      state.stageScale = 1;
      state.stageBlur = 0;
      if (stemHintEl) stemHintEl.style.opacity = "0";
      if (letterSheetEl) {
        letterSheetEl.style.opacity = "0";
        letterSheetEl.style.pointerEvents = "none";
      }
    },
    onLeaveBack: () => {
      state.stemZoomProgress = 0;
      state.overviewProgress = 0;
      if (stemHintEl) stemHintEl.style.opacity = "0";
      if (letterSheetEl) {
        letterSheetEl.style.opacity = "0";
        letterSheetEl.style.pointerEvents = "none";
      }
    },
  });

  // ۶) نمای پایانی گل کامل و نمایش «روزت مبارک مادر»
  ScrollTrigger.create({
    trigger: "#finale-section",
    scroller: "body",
    start: "top 88%",
    end: "bottom bottom",
    scrub: 0.7,
    onUpdate: (self) => {
      if (!self.isActive) return;
      const t = smoothstep(self.progress, 0.15, 0.82);
      state.rawProgress = 1;
      state.stemZoomProgress = 0;
      state.overviewProgress = 1;
      state.stageOpacity = 1;
      state.stageScale = 1;
      state.stageBlur = 0;

      if (finaleGreetingEl) {
        finaleGreetingEl.style.opacity = t.toFixed(3);
        finaleGreetingEl.style.transform = `translate3d(0, ${lerp(20, 0, t).toFixed(1)}px, 0)`;
      }
    },
    onLeave: () => {
      state.rawProgress = 1;
      state.stemZoomProgress = 0;
      state.overviewProgress = 1;
      state.stageOpacity = 1;
      state.stageScale = 1;
      state.stageBlur = 0;
      if (finaleGreetingEl) {
        finaleGreetingEl.style.opacity = "1";
        finaleGreetingEl.style.transform = "translate3d(0, 0px, 0)";
      }
    },
    onLeaveBack: () => {
      if (finaleGreetingEl) {
        finaleGreetingEl.style.opacity = "0";
        finaleGreetingEl.style.transform = "translate3d(0, 20px, 0)";
      }
    },
  });

  updateBloomCaptions(0);
} else {
  document.body.setAttribute("data-bloom", "1.00");
  document.body.setAttribute("data-stage", "finale");
}

/* تغییر اندازهٔ واکنش‌گرا (بدون بازمحاسبهٔ اسکرول در تغییر نوار آدرس موبایل) */
function handleResize() {
  const currentWidth = window.innerWidth;
  const widthChanged = Math.abs(currentWidth - lastLayoutWidth) > 2;
  if (widthChanged) {
    lastLayoutWidth = currentWidth;
    applyStableVh();
  }

  if (useThree && renderer && camera) {
    const rect = stageVisualEl.getBoundingClientRect();
    const w = Math.max(300, rect.width || Math.min(window.innerWidth, 480));
    const h = Math.max(400, rect.height || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(w, h, false);
  }

  if (widthChanged) {
    ScrollTrigger.refresh();
  }
}

window.addEventListener("resize", handleResize);

// شروع حلقه رندر
renderOnce();
requestAnimationFrame(tick);