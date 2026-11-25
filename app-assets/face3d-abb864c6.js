import * as T from "./three-r170.min.js";

const SKIN = 0xeccbb1, HAIR = 0x56402f, BROW = 0x3a2a20, LIP = 0x9a5550, SHIRT = 0x7f90a6;
let R = null, scene, cam, root, out2d = new Map();
const geoCache = new Map();

function sm(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function gs(du, dv, su, sv) { return Math.exp(-(du * du) / (su * su) - (dv * dv) / (sv * sv)); }
const F0 = { smile: .2, open: 0, brow: 0, tilt: 0, eye: .75, lx: 0, ly: 0, w: .9, len: 1, jw: 1, chin: 0, cheek: 0, es: 1, eg: 1, ey: 0, et: 0, bl: 1, nose: .8, nw: 1, nx: 0, mw: 1, mx: 0, lips: 0, hair: "short", ears: 1, ear: 1, glasses: 0, beard: 0, mous: 0 };

function init() {
  if (R) return;
  const cv = document.createElement("canvas");
  R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1);
  R.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  cam = new T.PerspectiveCamera(19, 1, .1, 50);
  cam.position.set(0, -.15, 9.2); cam.lookAt(0, -.33, 0);
  scene.add(new T.HemisphereLight(0xfff6ee, 0x6f6a78, 1.15));
  const k = new T.DirectionalLight(0xfff1e2, 2.2); k.position.set(-3, 4, 5); scene.add(k);
  const f = new T.DirectionalLight(0xffffff, .55); f.position.set(4, 0, 3); scene.add(f);
  const r = new T.DirectionalLight(0xffffff, .9); r.position.set(2, 3, -5); scene.add(r);
}

// geometry ---------------------------------------------------------------
function params(q) {
  const P = Object.assign({}, F0, q || {});
  const W = .72 * P.w / .9, L = P.len, sp = Math.max(0, P.smile);
  const ey = .01 + P.ey * .06, gx = .265 * P.eg * P.w / .9, by = ey + .155 + P.brow * .06;
  const ny = -.35 + P.nx * .06, my = -.57 + P.mx * .06, mw = .19 * P.mw * (1 + .12 * Math.abs(P.smile)) * (1 - .25 * P.open * (1 - sp));
  return { P, W, L, sp, ey, gx, by, ny, my, mw };
}
const crease = (G, u) => G.my + G.P.smile * .07 * Math.min(1.3, (u / G.mw) ** 2) - G.P.smile * .022;

function baseDeform(G, x, y, z, out) {
  const { P, W, L } = G;
  let X = x * W, Y = y * L, Z = z * (z > 0 ? .92 : 1);
  if (z < 0) { Z *= 1 + .14 * sm(-.5, .45, y); if (y < -.05) Z *= 1 - .4 * sm(-.05, -.75, y) * sm(.05, -.6, z); }
  if (y > .2 && z > 0) Z -= (y - .2) * .2 * z;
  const t = sm(-.12, -.95, y);
  X *= 1 - t * (1 - .72 * P.jw) * (1 + .12 * Math.max(0, P.chin));
  if (y < -.7) X *= 1 - .25 * Math.max(0, P.chin) * sm(-.7, -1, y);
  if (y < 0) { const lim = (-.6 - .38 * sm(-.15, .65, z)) * L, k = .09; Y = lim + k * Math.log(1 + Math.exp((Y - lim) / k)); }
  if (z > 0) Z += sm(-.55, -.95, y) * .06 * z;
  if (z > .4) Z -= (z - .4) * .2;
  out[0] = X; out[1] = Y; out[2] = Z;
}

function headGeo(G) {
  const g = new T.SphereGeometry(1, 300, 230), p = g.attributes.position, n = p.count;
  const col = new Float32Array(n * 3), o = [0, 0, 0], { P, ey, gx, by, ny, my, mw, sp } = G;
  const nose = P.nose, nw = P.nw, lips = P.lips, op = P.open;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    baseDeform(G, x, y, z, o);
    let [X, Y, Z] = o, c = [1, 1, 1];
    const fz = sm(.15, .65, z), u = X, v = Y, au = Math.abs(u);
    if (fz > 0) {
      let d = 0;
      d -= .06 * gs(au - gx, v - ey, .14, .09);
      d += .045 * gs(u, v - (ey + .13), .42, .06);
      d += (.06 + .035 * P.cheek + .035 * sp) * gs(au - .33, v - (ey - .2 - .03 * sp), .15, .13);
      // nose
      if (v < ey + .02 && v > ny - .1) {
        const k = Math.min(1, Math.max(0, (ey - v) / (ey - ny)));
        d += (.025 + .13 * nose * k * k) * Math.exp(-(u * u) / ((.045 + .03 * k) * nw) ** 2) * sm(ny - .1, ny - .02, v);
      }
      d += .06 * nose * gs(u, v - (ny + .035), .065 * nw, .055);
      d += .05 * nose * gs(au - .085 * nw, v - (ny + .005), .055, .045);
      if (Math.abs(au - .05 * nw) < .035 && v < ny + .01 && v > ny - .03) c = [.82, .7, .66];
      // lips
      const cy = crease(G, u), ins = sm(mw * 1.05, mw * .75, au);
      d += .045 * (1 + lips) * gs(u, v - (cy + .035), mw * .95, .035);
      d += .052 * (1 + lips) * gs(u, v - (cy - .05), mw * .85, .045);
      { const lt = Math.max(gs(u, v - (cy + .03), mw * .9, .028), gs(u, v - (cy - .045), mw * .8, .036)); if (lt > .25) { const a = Math.min(1, (lt - .25) / .4); c = [1 - .1 * a, 1 - .28 * a, 1 - .27 * a]; } }
      d += .02 * gs(u, v - (ny - .07), .05, .05);
      d -= .02 * gs(au - mw * 1.1, v - cy, .04, .05);
      if (op > .04 && Math.abs(v - cy) < .026 && ins > 0) d -= .03 * op * ins;
      Z += d * fz;
      // jaw drop
      const band = .025 + .32 * sm(mw * .9, mw * 2.6, au), jd = op * .13 * sm(cy - .004, cy - .004 - band, v) * sm(-.3, .25, z);
      Y -= jd;
    } else if (op > 0 && Y < G.my) {
      Y -= op * .13 * sm(-.3, .25, z) * sm(G.my - .05, G.my - .4, Y);
    }
    p.setXYZ(i, X, Y, Z); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute("color", new T.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// front height map for placing details on the surface
function heightMap(g) {
  const N = 160, A = 1.2, H = new Float32Array(N * N).fill(-9), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i); if (z < 0) continue;
    const cx = Math.round((p.getX(i) + A) / (2 * A) * (N - 1)), cy = Math.round((p.getY(i) + A) / (2 * A) * (N - 1));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const X = cx + a, Y = cy + b; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const k = Y * N + X; if (z > H[k]) H[k] = z;
    }
  }
  for (let pass = 0; pass < 12; pass++) { let any = 0; const H2 = H.slice();
    for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) { const k = Y * N + X; if (H[k] > -9) continue; let sum = 0, c = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = X + a, yy = Y + b; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const v = H[yy * N + xx]; if (v > -9) { sum += v; c++; } }
      if (c) { H2[k] = sum / c; any = 1; } }
    H.set(H2); if (!any) break; }
  for (let k = 0; k < H.length; k++) if (H[k] <= -9) H[k] = 0;
  return (x, y) => {
    const fx = (x + A) / (2 * A) * (N - 1), fy = (y + A) / (2 * A) * (N - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const s = (X, Y) => H[Math.min(N - 1, Math.max(0, Y)) * N + Math.min(N - 1, Math.max(0, X))];
    return (s(x0, y0) * (1 - tx) + s(x0 + 1, y0) * tx) * (1 - ty) + (s(x0, y0 + 1) * (1 - tx) + s(x0 + 1, y0 + 1) * tx) * ty;
  };
}

function tube(pts, r, mat, closed) {
  const c = new T.CatmullRomCurve3(pts.map(a => new T.Vector3(a[0], a[1], a[2])), !!closed);
  return new T.Mesh(new T.TubeGeometry(c, Math.max(12, pts.length * 6), r, 6, !!closed), mat);
}
function onSurf(hz, pts, off) { return pts.map(([x, y]) => [x, y, hz(x, y) + off]); }

function outline(mesh, th, mat) {
  const g = mesh.geometry.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * th, p.getY(i) + n.getY(i) * th, p.getZ(i) + n.getZ(i) * th);
  const m = new T.Mesh(g, mat); m.position.copy(mesh.position); m.rotation.copy(mesh.rotation); m.scale.copy(mesh.scale);
  return m;
}

function eyeTex(ink) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const x = c.getContext("2d"); x.fillStyle = "#f6f3ef"; x.fillRect(0, 0, 512, 256);
  const cx = 128, cy = 128;
  const ig = x.createRadialGradient(cx, cy, 8, cx, cy, 46); ig.addColorStop(0, "#8a6a3e"); ig.addColorStop(.7, "#5d4228"); ig.addColorStop(1, "#2e2116"); x.fillStyle = ig; x.beginPath(); x.ellipse(cx, cy, 46, 46, 0, 0, 7); x.fill();
  x.strokeStyle = "#1d150f"; x.lineWidth = 3; x.stroke();
  x.fillStyle = "#0e0b09"; x.beginPath(); x.ellipse(cx, cy, 18, 18, 0, 0, 7); x.fill();
  x.fillStyle = "#fff"; x.beginPath(); x.ellipse(cx - 8, cy - 10, 6, 6, 0, 0, 7); x.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

// shell from a head-like sphere, kept where keep(x,y,z,X,Y,Z) is true
function shell(G, off, cut, bump, res) {
  // cut(x,y,z,X,Y,Z) returns signed distance (>0 = hair). Edge thins into the skin.
  const g = new T.SphereGeometry(1, res || 220, res ? res * .75 | 0 : 170), p = g.attributes.position, o = [0, 0, 0], ok = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    baseDeform(G, x, y, z, o);
    const dd = cut(x, y, z, o[0], o[1], o[2]), f = sm(-.01, .11, dd);
    let k = (off + (bump ? bump(x, y, z) : 0)) * f - .03 * (1 - f);
    p.setXYZ(i, o[0] + x * k, o[1] + y * k, o[2] + z * k);
    ok[i] = dd > -.08 ? 1 : 0;
  }
  const idx = g.index.array, ni = [];
  for (let i = 0; i < idx.length; i += 3) if (ok[idx[i]] || ok[idx[i + 1]] || ok[idx[i + 2]]) ni.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(ni); g.computeVertexNormals();
  return g;
}

function build(q, ink) {
  const G = params(q), { P, ey, gx, by, ny, my, mw, sp } = G;
  const grp = new T.Group();
  const inkM = new T.MeshBasicMaterial({ color: ink });
  const hullM = new T.MeshBasicMaterial({ color: ink, side: T.BackSide });
  const skinV = new T.MeshStandardMaterial({ color: SKIN, roughness: .62, vertexColors: true });
  const skin = new T.MeshStandardMaterial({ color: SKIN, roughness: .62 });
  const browM = new T.MeshStandardMaterial({ color: BROW, roughness: .9 }), lipM = new T.MeshBasicMaterial({ color: LIP });
  const hairM = new T.MeshStandardMaterial({ color: HAIR, roughness: .7, side: T.DoubleSide });
  const add = (m, hull) => { grp.add(m); hull && grp.add(outline(m, hull, hullM)); return m; };

  const hg = headGeo(G), head = add(new T.Mesh(hg, skinV), .01), hz = heightMap(hg);

  // neck + shoulders
  const nr = .32 * P.w / .9, neck = new T.Mesh(new T.CylinderGeometry(nr, nr * 1.12, .95, 40, 1, !0), skin);
  neck.position.set(0, -.98, -.17); neck.rotation.x = .12; add(neck, .01);
  const tor = new T.Mesh(new T.SphereGeometry(1, 64, 40, 0, Math.PI * 2, 0, Math.PI * .8), new T.MeshStandardMaterial({ color: SHIRT, roughness: .85, side: T.DoubleSide }));
  tor.scale.set(1.28, .6, .66); tor.position.set(0, -1.68, -.17); add(tor, .01);
  // ears
  if (P.ears) [-1, 1].forEach(s => {
    const e = new T.Mesh(new T.SphereGeometry(1, 32, 24), skin);
    const ex = G.W * .96; e.scale.set(.045, .16 * P.ear, .1 * P.ear); e.position.set(s * ex, (ey + ny) / 2 + .02, -.1); e.rotation.set(0, s * -.35, s * .08);
    add(e, .012);
    const inner = tube([[0, .7, .3], [0, .2, .75], [0, -.45, .55], [0, -.7, .1]].map(([a, b, c]) => [s * (ex + .035), (ey + ny) / 2 + .02 + b * .16 * P.ear, -.1 + c * .085 * P.ear]), .006, inkM);
    grp.add(inner);
  });

  // eyes
  const tex = eyeTex(typeof ink === "string" ? ink : "#222"), eyeM = new T.MeshStandardMaterial({ map: tex, roughness: .35 });
  const re = .108 * P.es;
  const eyeOpen = Math.min(1.25, Math.max(0, P.eye));
  [-1, 1].forEach(s => {
    const ex = s * gx, ez = hz(ex, ey) - re * .3, eg = new T.Group();
    eg.position.set(ex, ey, ez);
    const ball = new T.Mesh(new T.SphereGeometry(re, 40, 24), eyeM);
    ball.rotation.set(-P.ly * .35, P.lx * .45 + s * .06, 0); eg.add(ball);
    const lid = new T.Group(); lid.rotation.z = s * -P.et * .25; eg.add(lid);
    const tu = Math.PI * (.58 - .38 * eyeOpen / 1.25), tl = Math.PI * (.32 + .07 * sp);
    const up = new T.Mesh(new T.SphereGeometry(re * 1.06, 40, 20, 0, Math.PI * 2, 0, tu), skin); lid.add(up);
    const lo = new T.Mesh(new T.SphereGeometry(re * 1.04, 40, 12, 0, Math.PI * 2, Math.PI - tl, tl), skin); lid.add(lo);
    const ring = (th, rr, w, a0, a1) => { const pts = []; for (let k = 0; k <= 16; k++) { const ph = a0 + (a1 - a0) * k / 16; pts.push([-Math.cos(ph) * Math.sin(th) * rr, Math.cos(th) * rr, Math.sin(ph) * Math.sin(th) * rr]); } return tube(pts, w, inkM); };
    lid.add(ring(tu, re * 1.07, .01, Math.PI * .5 - 1.25, Math.PI * .5 + 1.25));
    lid.add(ring(Math.PI - tl, re * 1.05, .0035, Math.PI * .5 - 1, Math.PI * .5 + 1));
    lid.add(ring(Math.max(.2, tu - .45), re * 1.12, .003, Math.PI * .5 - .9, Math.PI * .5 + .9));
    grp.add(eg);
    // brow
    const bi = s * (gx - .12), bo = s * (gx + .16), t = P.tilt * .05;
    const bp = []; for (let k = 0; k <= 8; k++) { const a = k / 8, x = bi + (bo - bi) * a; bp.push([x, by + t * (1 - a) + .025 * Math.sin(a * Math.PI) - .012 * a]); }
    const bt = tube(onSurf(hz, bp, .01), .017 * P.bl, browM); grp.add(bt);
  });

  // mouth lines
  const cl = []; for (let k = -10; k <= 10; k++) { const u = mw * k / 10; cl.push([u, crease(G, u)]); }
  if (P.open < .12) grp.add(tube(onSurf(hz, cl, .004), .006, lipM));
  else {
    const drop = P.open * .13, N = 24, M = 6, pos = [], col = [], ix = [];
    for (let a = 0; a <= N; a++) {
      const t = a / N * 2 - 1, u = t * mw * .93, sh = Math.pow(Math.max(0, 1 - t * t), .55), c0 = crease(G, u);
      const top = c0 + .014 * sh, bot = c0 - (drop + .016) * sh, teeth = top - Math.min(.04, (top - bot) * .38);
      for (let b = 0; b <= M; b++) { const k = b / M, v = top + (bot - top) * k; pos.push(u, v, hz(u, v) + .005); const w = v > teeth && sh > .25 && P.open > .25; col.push(...(w ? [.93, .92, .88] : [.13, .08, .08])); }
    }
    for (let a = 0; a < N; a++) for (let b = 0; b < M; b++) { const i = a * (M + 1) + b; ix.push(i, i + 1, i + M + 1, i + 1, i + M + 2, i + M + 1); }
    const mg = new T.BufferGeometry(); mg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); mg.setAttribute("color", new T.Float32BufferAttribute(col, 3)); mg.setIndex(ix);
    grp.add(new T.Mesh(mg, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
    grp.add(tube(onSurf(hz, cl.map(([u, v], i) => [u * .95, v + .014 * Math.pow(Math.max(0, 1 - (i / 10 - 1) ** 2), .55)]), .008), .006, inkM));
    grp.add(tube(onSurf(hz, cl.map(([u, v], i) => [u * .95, v - (drop + .016) * Math.pow(Math.max(0, 1 - (i / 10 - 1) ** 2), .55)]), .008), .006, inkM));
  }
  // smile lines
  if (P.smile > .6) [-1, 1].forEach(s => { const a = (P.smile - .6) / .4, x0 = s * (mw + .05); grp.add(tube(onSurf(hz, [[x0 + s * .02, ny + .02], [x0 + s * (.05 + .02 * a), my - .02], [x0 + s * .035, my - .05]], .004), .0025, inkM)); });
  if (P.brow > .5) for (let k = 0; k < 2; k++) grp.add(tube(onSurf(hz, [[-.22, by + .1 + k * .06], [0, by + .115 + k * .06], [.22, by + .1 + k * .06]], .004), .003, inkM));
  if (P.tilt < -.35) [-1, 1].forEach(s => grp.add(tube(onSurf(hz, [[s * .035, by - .01], [s * .03, by + .06]], .004), .003, inkM)));

  // facial hair
  if (P.mous) [-1, 1].forEach(s => { const a = [0, crease(G, 0) + .062], b = [s * mw * 1.12, crease(G, mw * 1.12) + .01], A = new T.Vector3(a[0], a[1], hz(a[0], a[1]) + .018), B = new T.Vector3(b[0], b[1], hz(b[0], b[1]) + .012), m = new T.Mesh(new T.CapsuleGeometry(.024, A.distanceTo(B), 6, 12), hairM); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); m.scale.set(1, 1, .7); add(m, .008); });
  if (P.beard) add(new T.Mesh(shell(G, .04, (x, y, z, X, Y, Z) => Math.min(ny - .03 - Y + .25 * sm(.5, .9, Math.abs(X) / G.W) * 0, z + .3, Math.max(Math.hypot(X / (mw * 1.25), (Y - crease(G, X) + .01) / .085) - 1, 0) * .3 + (Math.hypot(X / (mw * 1.25), (Y - crease(G, X) + .01) / .085) < 1 ? -.1 : 0)), (x, y, z) => .01 * Math.sin(x * 70) * Math.sin(y * 60)), hairM));

  // hair
  const hs = P.hair, hl = (z, X) => .47 + .09 * sm(.25, .7, Math.abs(X) / G.W) * sm(-.1, .5, z) - .95 * sm(.3, -.75, z);
  if (hs !== "none") {
    let cut = (x, y, z, X) => y - hl(z, X), bump = null, off = .055;
    if (hs === "side") cut = (x, y, z, X) => y - hl(z, X) + .14 * sm(.15, -.6, X) * sm(0, .6, z) - .04 * sm(-.1, .5, X) * sm(0, .6, z);
    if (hs === "curly") { off = .13; bump = (x, y, z) => .04 * (Math.sin(x * 34) * Math.sin(y * 30) * Math.sin(z * 32)); cut = (x, y, z, X) => y - hl(z, X) + .1; }
    if (hs === "long") cut = (x, y, z, X) => Math.max(y - hl(z, X) + .04, Math.min(.3 - z, y + .75));
    if (hs === "bun" || hs === "pony") off = .035;
    add(new T.Mesh(shell(G, off, cut, bump), hairM), .012);
    if (hs === "long") { // drape behind
      const d = new T.Mesh(new T.CylinderGeometry(G.W * 1.05, G.W * 1.12, 1.1, 48, 1, !0, Math.PI * .62, Math.PI * .76), hairM);
      d.position.set(0, -.55, -.06); add(d, .012);
    }
    if (hs === "bun") { const b = new T.Mesh(new T.SphereGeometry(.24, 32, 24), hairM); b.position.set(0, P.len * 1.02, -.32); add(b, .012); }
    if (hs === "pony") {
      const b = new T.Mesh(new T.SphereGeometry(.13, 24, 16), hairM); b.position.set(0, .45, -.86); add(b, .012);
      const tl = new T.Mesh(new T.CapsuleGeometry(.1, .75, 8, 16), hairM); tl.position.set(0, -.05, -.98); tl.rotation.x = -.25; add(tl, .012);
    }
    if (hs === "spiky") { const o = [0, 0, 0]; for (let k = 0; k < 15; k++) {
      const a = k / 15 * Math.PI * 2 + .3, rr = k % 3 === 0 ? .15 : k % 2 ? .62 : .4, nx = Math.cos(a) * rr, nz = Math.sin(a) * rr * .9 - .12, ny2 = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz));
      baseDeform(G, nx, ny2, nz, o); const n = new T.Vector3(nx, ny2 + .35, nz).normalize(), c = new T.Mesh(new T.ConeGeometry(.1, .32, 14), hairM);
      c.position.set(o[0] + n.x * .17, o[1] + n.y * .17, o[2] + n.z * .17); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), n); add(c, .01); } }
  }

  // glasses
  if (P.glasses) {
    const gz = hz(0, ey + .02) + .05, rr = .115 * Math.max(.85, P.es);
    [-1, 1].forEach(s => { const r = new T.Mesh(new T.TorusGeometry(rr, .011, 8, 40), inkM); r.scale.set(1.12, .85, 1); r.position.set(s * gx, ey, gz - .02 * Math.abs(gx)); r.rotation.y = s * .12; grp.add(r);
      grp.add(tube([[s * (gx + rr * 1.1), ey + .02, gz - .04], [s * G.W * .98, ey, -.05]], .009, inkM)); });
    grp.add(tube([[-gx + rr * 1.05, ey + .01, gz], [0, ey + .04, gz + .01], [gx - rr * 1.05, ey + .01, gz]], .009, inkM));
  }
  return grp;
}

// public ---------------------------------------------------------------
export function image(q, size, ink) {
  init();
  size = Math.max(128, Math.min(1024, 2 ** Math.ceil(Math.log2(size || 256))));
  ink = ink || "#1b1d22";
  const key = JSON.stringify(q) + "|" + size + "|" + ink;
  if (out2d.has(key)) { const v = out2d.get(key); out2d.delete(key); out2d.set(key, v); return v; }
  const gq = Object.assign({}, q); delete gq.yaw; delete gq.pitch;
  const gk = JSON.stringify(gq) + "|" + ink;
  let grp = geoCache.get(gk);
  if (!grp) {
    grp = build(gq, ink); geoCache.set(gk, grp);
    if (geoCache.size > 6) { const [k0, g0] = geoCache.entries().next().value; geoCache.delete(k0); g0.traverse(o => o.geometry && o.geometry.dispose()); }
  }
  if (root) scene.remove(root);
  root = new T.Group(); root.add(grp); scene.add(root);
  const yaw = (q && q.yaw || 0) * Math.PI / 180, pitch = (q && q.pitch || 0) * Math.PI / 180;
  root.rotation.set(pitch, yaw, 0, "YXZ");
  R.setSize(size, size, !1);
  R.render(scene, cam);
  scene.remove(root); root.remove(grp); root = null;
  const c = document.createElement("canvas"); c.width = c.height = size;
  c.getContext("2d").drawImage(R.domElement, 0, 0);
  out2d.set(key, c);
  if (out2d.size > 80) out2d.delete(out2d.keys().next().value);
  return c;
}
