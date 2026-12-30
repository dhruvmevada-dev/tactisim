/* 3D match view, in plain three.js. Types are in stage.d.ts.
   Pitch metres (x 0-105, y 0-68) map to world X and Z, centred on the centre spot.
   Player running is illustrative: it never feeds back into the probabilities. */
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function makeStage(box, api) {
  const FPS = 30, BIG = 1.35, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const phone = Math.min(innerWidth, innerHeight) < 600;
  const gl = new T.WebGLRenderer({ antialias: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  const el = gl.domElement;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', '3D pitch. Use the passing options table to choose a pass by keyboard.');
  box.prepend(el);

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 0.3, 400);
  scene.background = new T.Color('#0c1a24');
  scene.fog = new T.Fog('#0c1a24', 110, 260);
  const orbit = new OrbitControls(cam, el);
  Object.assign(orbit, { maxPolarAngle: 1.5, minDistance: 6, maxDistance: 120, enableZoom: false, enablePan: false });
  el.style.touchAction = 'pan-y';
  const W = (x, y, h = 0) => new T.Vector3(x - 52.5, h, y - 34);
  const mix = (a, b, u) => a + (b - a) * u, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  /* ---------- Lights ---------- */
  scene.add(new T.HemisphereLight('#dcebff', '#24513a', 0.75 * Math.PI));
  const sun = new T.DirectionalLight('#fff6e0', 1.25 * Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 10, far: 150 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  /* ---------- Pitch and stadium ---------- */
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'));
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = gl.capabilities.getMaxAnisotropy();
    return t;
  };
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const flat = (w, h, y, mat) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
    scene.add(m);
  };
  flat(105, 68, 0, new T.MeshLambertMaterial({ map: paint(2100, 1360, g => {
    for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#2f7d3f' : '#3a8c49'; g.fillRect(i * 105, 0, 106, 1360); }
    for (let i = 0; i < 26000; i++) { g.fillStyle = rand() > 0.5 ? 'rgba(255,255,200,.05)' : 'rgba(0,30,0,.08)'; g.fillRect(rand() * 2100, rand() * 1360, 3, 6); }
    g.scale(20, 20); g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.16;
    const arc = (x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
    const spot = (x, y) => { g.beginPath(); g.arc(x, y, 0.2, 0, 7); g.fill(); };
    g.strokeRect(0.1, 0.1, 104.8, 67.8);
    g.beginPath(); g.moveTo(52.5, 0); g.lineTo(52.5, 68); g.stroke();
    arc(52.5, 34, 9.15, 0, 7); spot(52.5, 34);
    for (const s of [0, 1]) {
      const X = v => (s ? 105 - v : v);
      for (const [d, w] of [[16.5, 40.32], [5.5, 18.32]]) g.strokeRect(Math.min(X(0), X(d)), 34 - w / 2, d, w);
      spot(X(11), 34);
      arc(X(11), 34, 9.15, s ? Math.PI - 0.93 : -0.93, s ? Math.PI + 0.93 : 0.93);
      for (const y of [0, 68]) arc(X(0), y, 1, 0, 7);
    }
  }) }));
  flat(150, 112, -0.06, new T.MeshLambertMaterial({ color: '#245c33' }));

  const white = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
  const rod = (a, b, r = 0.06) => {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, a.distanceTo(b), 8), white);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = true; scene.add(m);
  };
  for (const s of [0, 1]) {
    const x = s ? 105 : 0, o = s ? 2 : -2, l = 34 - 3.66, r = 34 + 3.66, H = 2.44, net = [];
    rod(W(x, l), W(x, l, H)); rod(W(x, r), W(x, r, H)); rod(W(x, l, H), W(x, r, H));
    const line = (a, b) => net.push(a, b);
    for (let i = 0; i <= 24; i++) { const y = mix(l, r, i / 24); line(W(x + o, y), W(x + o, y, H)); line(W(x, y, H), W(x + o, y, H)); }
    for (let i = 0; i <= 8; i++) { const h = (H * i) / 8; line(W(x + o, l, h), W(x + o, r, h)); for (const y of [l, r]) { line(W(x, y, h), W(x + o, y, h)); line(W(x + (o * i) / 8, y), W(x + (o * i) / 8, y, H)); } }
    scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(net), new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 })));
  }

  // Each stand hides itself when the camera is behind it.
  const stands = [], concrete = new T.MeshLambertMaterial({ color: '#33424c' });
  const board = paint(1024, 64, g => {
    g.fillStyle = '#0f3d2a'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#ffd23f'; g.font = '800 40px Archivo, "Segoe UI", sans-serif'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) g.fillText('TactiSim', 40 + i * 256, 34);
  });
  board.wrapS = T.RepeatWrapping; board.repeat.x = 5;
  const boardMat = new T.MeshLambertMaterial({ map: board });
  const headMat = new T.MeshLambertMaterial({ color: '#b98a6a' });
  const fans = ['#e9ecef', '#1f4fa8', '#22272c', '#b9423a', '#c9b27a', '#5a6a76'].map(c => new T.Color(c));
  for (const [ax, sign, len, edge] of [['z', 1, 116, 34], ['z', -1, 116, 34], ['x', 1, 80, 52.5], ['x', -1, 80, 52.5]]) {
    const g = new T.Group(), rows = 13, seats = Math.floor(len / 0.95), M = new T.Matrix4();
    const crowd = new T.InstancedMesh(new T.CylinderGeometry(0.2, 0.26, 0.75, 6), new T.MeshLambertMaterial(), rows * seats);
    const heads = new T.InstancedMesh(new T.SphereGeometry(0.17, 6, 5), headMat, rows * seats);
    let n = 0;
    for (let i = 0; i < rows; i++) {
      const step = new T.Mesh(new T.BoxGeometry(len, 1 + i * 0.75, 1.15), concrete);
      step.position.set(0, (1 + i * 0.75) / 2, 8 + i * 1.1); g.add(step);
      for (let j = 0; j < seats; j++) {
        if (rand() > 0.9) continue;
        M.setPosition(-len / 2 + (j + 0.5) * 0.95 + rand() * 0.2, 1.35 + i * 0.75 + rand() * 0.15, 8 + i * 1.1);
        crowd.setMatrixAt(n, M); M.elements[13] += 0.55; heads.setMatrixAt(n, M); crowd.setColorAt(n++, fans[Math.floor(rand() * fans.length)]);
      }
    }
    crowd.count = heads.count = n;
    const ad = new T.Mesh(new T.PlaneGeometry(len, 0.95), boardMat);
    ad.rotation.y = Math.PI; ad.position.set(0, 0.5, 5);
    g.add(crowd, heads, ad);
    g.rotation.y = ax === 'z' ? (sign > 0 ? 0 : Math.PI) : (sign * Math.PI) / 2;
    g.position[ax] = sign * edge;
    scene.add(g); stands.push({ g, ax, sign, edge });
  }

  /* ---------- Player figures: five meshes each, vertex coloured ---------- */
  const merge = parts => {
    const P = [], N = [], C = [];
    for (const [geo, color, x, y, z, sx = 1, sy = 1, sz = 1] of parts) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(new T.Matrix4().makeScale(sx, sy, sz)).applyMatrix4(new T.Matrix4().makeTranslation(x, y, z)), c = new T.Color(color);
      P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    return out;
  };
  const cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 10), ball8 = r => new T.SphereGeometry(r, 14, 10);
  const skin = '#c99a78', kit = (shirt, shorts, socks) => ({
    body: merge([[new T.CapsuleGeometry(0.2, 0.3, 4, 12), shirt, 0, 1.24, 0, 0.72, 1, 1.12], [cyl(0.19, 0.2, 0.24), shorts, 0, 0.94, 0, 0.8, 1, 1.05], [cyl(0.055, 0.06, 0.12), skin, 0, 1.53, 0], [ball8(0.12), skin, 0, 1.67, 0, 0.95, 1.15, 0.9], [ball8(0.125), '#2b211b', -0.018, 1.7, 0, 0.98, 1.08, 0.95]]),
    leg: merge([[cyl(0.105, 0.115, 0.34), shorts, 0, -0.14, 0], [cyl(0.075, 0.06, 0.24), skin, 0, -0.4, 0], [cyl(0.065, 0.05, 0.34), socks, 0, -0.67, 0], [new T.BoxGeometry(0.26, 0.09, 0.1), '#15191c', 0.05, -0.86, 0]]),
    arm: merge([[cyl(0.07, 0.065, 0.26), shirt, 0, -0.11, 0], [cyl(0.045, 0.038, 0.32), skin, 0, -0.38, 0]]),
  });
  const kits = { own: kit('#f7f7f5', '#17191b', '#f7f7f5'), opp: kit('#1b46c2', '#1b46c2', '#1b46c2'), gk: kit('#f08a24', '#f08a24', '#f08a24') };
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const ringGeo = new T.RingGeometry(0.62, 0.8, 32).rotateX(-Math.PI / 2);
  const ringMat = c => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 });
  const rings = { mate: ringMat('#ffffff'), pick: ringMat('#ffd23f'), opp: ringMat('#6f9bff') };

  const tags = new Map();
  const tag = (text, bg) => {
    const id = text + bg;
    if (!tags.has(id)) {
      const w = text.length > 2 ? 60 + text.length * 34 : 112;
      tags.set(id, { ratio: w / 112, map: paint(w, 112, g => {
        g.fillStyle = bg; g.strokeStyle = '#10231a'; g.lineWidth = 8;
        g.beginPath(); g.arc(56, 56, 50, Math.PI / 2, -Math.PI / 2); g.arc(w - 56, 56, 50, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#10231a'; g.font = '800 60px Archivo, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 60);
      }) });
    }
    return tags.get(id);
  };

  let figs = [], people = new T.Group(), path = new T.Group();
  scene.add(people, path);
  const figure = o => {
    const k = kits[o.keeper ? 'gk' : o.own ? 'own' : 'opp'], g = new T.Group(), part = (geo, y, z) => {
      const m = new T.Mesh(geo, cloth); m.position.set(0, y, z); m.castShadow = true; g.add(m); return m;
    };
    part(k.body, 0, 0);
    o.legs = [part(k.leg, 0.92, -0.11), part(k.leg, 0.92, 0.11)];
    o.arms = [part(k.arm, 1.41, -0.25), part(k.arm, 1.41, 0.25)];
    o.arms[0].rotation.x = 0.14; o.arms[1].rotation.x = -0.14;
    const ring = new T.Mesh(ringGeo, rings[o.pick ? 'pick' : o.own ? 'mate' : 'opp']);
    ring.position.y = 0.03; g.add(ring);
    if (o.text) {
      const t = tag(o.text, o.pick ? '#ffd23f' : '#ffffff');
      o.tag = new T.Sprite(new T.SpriteMaterial({ map: t.map, depthTest: false }));
      o.tag.ratio = t.ratio; o.tag.position.y = 2.25; o.tag.renderOrder = 5; g.add(o.tag);
    }
    g.scale.setScalar(BIG); o.g = g; people.add(g);
    return o;
  };
  const ball = new T.Mesh(new T.SphereGeometry(0.2, 18, 12), white);
  ball.castShadow = true; scene.add(ball);

  /* ---------- Build the frozen moment ---------- */
  let track = null, time = 0, playing = false, slow = 1, stamp = 0, seen = null, shown = false;
  const pathLine = (from, to, color, arc, dashed) => {
    for (const c of [...path.children]) { path.remove(c); c.geometry.dispose(); c.material.dispose(); }
    const d = Math.max(far(from, to), 0.1), cut = Math.max(d - 1.3, 0.3) / d, mat = new T.MeshBasicMaterial({ color });
    const at = u => W(mix(from[0], to[0], u * cut), mix(from[1], to[1], u * cut), 0.14 + arc * 4 * u * cut * (1 - u * cut));
    const n = dashed ? Math.max(Math.round(d / 1.6), 2) : 1;
    for (let i = 0; i < n; i++) {
      const pts = [], a = i / n, b = dashed ? (i + 0.55) / n : 1;
      for (let j = 0; j <= 24; j++) pts.push(at(mix(a, b, j / 24)));
      path.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.11, 8), mat));
    }
    const tip = new T.Mesh(new T.ConeGeometry(0.42, 1, 14), mat);
    tip.position.copy(at(1));
    tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), at(1).sub(at(0.96)).normalize());
    path.add(tip);
  };
  const arcOf = (d, high) => (high ? clamp(d * 0.16, 1.5, 6) : 0);

  function sync() {
    const { m, S, side } = api.state(), alt = side === 'alt', src = alt ? S : m;
    stop(); track = null; time = 0;
    for (const f of figs) f.tag?.material.dispose();
    people.clear(); figs = [];
    figs.push(figure({ own: true, passer: true, home: [...m.ball], text: api.last(m.player) }));
    src.mates.forEach((p, i) => figs.push(figure({ own: true, list: 'mates', i, keeper: !!p[2], home: [p[0], p[1]], text: api.letter(i), pick: alt && i === S.pick })));
    src.opps.forEach((p, i) => figs.push(figure({ own: false, list: 'opps', i, keeper: !!p[2], home: [p[0], p[1]] })));
    const to = alt ? S.mates[S.pick] : m.end, d = far(m.ball, to);
    pathLine(m.ball, to, alt ? '#ffd23f' : '#ffffff', alt ? 0 : arcOf(d, m.height === 'High Pass'), !alt && !m.complete);
    path.visible = true;
    pose(0);
    if (shown && seen !== m) view(preset);
    seen = m;
    api.onTime(0, 1, '');
    draw();
  }

  /* ---------- Turn events into a ball script ---------- */
  function realScript(m) {
    const names = new Map([[m.player, figs[0]]]), d = far(m.ball, m.end), high = m.height === 'High Pass';
    const keys = [{ t: 0, p: m.ball, z: 0, own: true, who: figs[0], txt: `${api.last(m.player)} plays the pass` }];
    const mate = figs[1 + m.target];
    if (m.complete && m.receiver) names.set(m.receiver, mate);
    keys.push({ t: Math.max(d / (high ? 16 : 13), 0.4), p: m.end, z: 0, arc: arcOf(d, high), own: m.complete, who: m.complete ? mate : null, txt: m.complete ? `${api.last(m.receiver)} receives` : 'The pass is lost' });
    const cast = (name, own, p, t) => {
      if (!names.has(name)) {
        const used = new Set(names.values());
        const free = figs.filter(f => f.own === own && !f.keeper && !used.has(f)).sort((a, b) => far(a.home, p) - far(b.home, p))[0];
        // Too far to have run there: this is someone who was outside the camera view.
        names.set(name, free && far(free.home, p) < 4 + 7 * t ? free : figs[figs.push(figure({ own, extra: true, home: [...p], from: t - 1 })) - 1]);
      }
      return names.get(name);
    };
    const verb = { Pass: 'passes', Carry: 'carries the ball', Shot: 'shoots', 'Ball Recovery': 'wins the ball', Interception: 'intercepts', Clearance: 'clears', Dribble: 'takes on a defender' };
    m.after.forEach((a, i) => {
      const prev = keys[keys.length - 1], p = [a.x, a.y], t = Math.max(prev.t + Math.max(far(prev.p, p) / 24, 0.12), a.t);
      keys.push({ t, p, z: 0, arc: prev.high ? arcOf(far(prev.p, p), true) : 0, own: a.own, who: cast(a.player, a.own, p, t), high: a.high, txt: `${api.last(a.player)} ${verb[a.type]}${a.type === 'Shot' ? `: ${api.shotText(a.outcome)}` : ''}` });
      if (a.end && (a.type === 'Shot' || i === m.after.length - 1)) {
        const q = [a.end[0], a.end[1]], shot = a.type === 'Shot';
        keys.push({ t: t + Math.max(far(p, q) / (shot ? 24 : a.type === 'Carry' ? 6 : 13), 0.3), p: q, z: a.end[2] || 0, arc: a.high ? arcOf(far(p, q), true) : 0, own: a.own, who: a.type === 'Carry' ? names.get(a.player) : null, txt: keys[keys.length - 1].txt });
      }
    });
    return keys;
  }

  function altScript(m, S, run) {
    const to = figs[1 + S.pick], now = new Map(figs.map(f => [f, [...f.home]])), name = f => (f.passer ? api.last(m.player) : `Player ${api.letter(f.i)}`);
    const keys = [{ t: 0, p: m.ball, z: 0, own: true, who: figs[0], txt: `${api.last(m.player)} passes to ${api.letter(S.pick)}` }];
    const add = (p, who, own, txt, speed, extra = {}) => {
      const prev = keys[keys.length - 1], run = who ? far(now.get(who), p) / 7 : 0;
      keys.push({ t: prev.t + Math.max(far(prev.p, p) / speed, run, 0.45), p, z: 0, own, who, txt, ...extra });
      if (who) now.set(who, p);
    };
    const closest = (own, p) => figs.filter(f => f.own === own && !f.keeper).sort((a, b) => far(now.get(a), p) - far(now.get(b), p))[0];
    if (run.end === 'pass lost') {
      const d = [to.home[0] - m.ball[0], to.home[1] - m.ball[1]], L = d[0] ** 2 + d[1] ** 2;
      const cut = figs.filter(f => !f.own).map(f => {
        const u = clamp(((f.home[0] - m.ball[0]) * d[0] + (f.home[1] - m.ball[1]) * d[1]) / L, 0.35, 1), p = [m.ball[0] + d[0] * u, m.ball[1] + d[1] * u];
        return { f, p, gap: far(f.home, p) };
      }).sort((a, b) => a.gap - b.gap)[0];
      add(cut.p, cut.f, false, `${api.opponent()} cut out the pass`, 13);
      return keys;
    }
    add([...to.home], to, true, `${name(to)} receives`, 13);
    for (const z of run.trail.slice(1)) {
      const x0 = Math.floor(z / 8) * 8.75, y0 = (z % 8) * 8.5, into = p => [clamp(p[0], x0 + 1, x0 + 7.75), clamp(p[1], y0 + 1, y0 + 7.5)];
      const who = figs.filter(f => f.own && !f.keeper).map(f => ({ f, p: into(now.get(f)) })).sort((a, b) => far(now.get(a.f), a.p) - far(now.get(b.f), b.p))[0];
      const same = who.f === keys[keys.length - 1].who;
      if (same && far(keys[keys.length - 1].p, who.p) < 0.5) continue;
      add(who.p, who.f, true, same ? `${name(who.f)} carries the ball` : `Pass to ${name(who.f)}`, same ? 5.5 : 13);
    }
    const at = keys[keys.length - 1];
    if (run.end === 'goal') add([106.4, 34 + (at.p[1] > 34 ? -2.4 : 2.4)], null, true, `Goal for ${m.team}`, 24, { z: 1.1 });
    else if (run.end === 'miss') add([107, 34 + (at.p[1] > 34 ? -5.2 : 5.2)], null, true, `${m.team} shoot but do not score`, 24, { z: 1.6 });
    else if (run.end === 'lost') { const f = closest(false, at.p), q = now.get(f); add([mix(at.p[0], q[0], 0.35), mix(at.p[1], q[1], 0.35)], f, false, `${api.opponent()} win the ball`, 9); }
    else keys[keys.length - 1].txt = `${m.team} keep the ball`;
    return keys;
  }

  /* ---------- Pre-compute every frame, so the slider can jump anywhere ---------- */
  function makeTrack() {
    const { m, S, side } = api.state(), keys = side === 'alt' ? altScript(m, S, api.sample()) : realScript(m);
    const n = figs.length, length = keys[keys.length - 1].t + 1, frames = Math.ceil(length * FPS) + 1, dt = 1 / FPS;
    const pos = new Float32Array(frames * n * 4), balls = new Float32Array(frames * 3), txt = [];
    const at = figs.map(f => ({ x: f.home[0], y: f.home[1], vx: 0, vy: 0, a: null, d: 0 }));
    for (let f = 0, k = 0; f < frames; f++) {
      const t = f * dt;
      while (k < keys.length - 2 && t >= keys[k + 1].t) k++;
      const a = keys[k], b = keys[k + 1], u = clamp((t - a.t) / (b.t - a.t), 0, 1), done = t >= b.t;
      const B = [mix(a.p[0], b.p[0], u), mix(a.p[1], b.p[1], u)], own = (done ? b : a).own;
      balls.set([B[0], B[1], mix(a.z, b.z, u) + (b.arc || 0) * 4 * u * (1 - u)], f * 3);
      txt.push((done ? b : a).txt);
      const press = figs.map((g, i) => i).filter(i => figs[i].own !== own && !figs[i].keeper).sort((i, j) => far([at[i].x, at[i].y], B) - far([at[j].x, at[j].y], B)).slice(0, 2);
      figs.forEach((g, i) => {
        const s = at[i], dir = g.own ? 1 : -1, next = keys.find(q => q.t > t - 0.001 && q.who === g), sx = B[0] - m.ball[0], sy = B[1] - m.ball[1];
        let gx, gy, max;
        if (next && (next === b || far([s.x, s.y], next.p) / 5 + 0.6 > next.t - t)) {
          gx = next.p[0] - 0.55 * dir; gy = next.p[1]; max = clamp(Math.hypot(gx - s.x, gy - s.y) / Math.max(next.t - t, 0.08), 0, 9);
        } else if (done && b.who === g) { gx = B[0] - 0.55 * dir; gy = B[1]; max = 5; }
        else if (g.keeper) { gx = g.home[0] + clamp(sx * 0.05, -2, 2); gy = clamp(g.home[1] + (B[1] - g.home[1]) * 0.2, 30, 38); max = 4; }
        else if (press.includes(i)) { gx = B[0] - dir * 1.5; gy = B[1] + (i === press[0] ? 0.5 : -1.8); max = 6.2; }
        else if (g.own === own) { gx = g.home[0] + dir * Math.min(t, 5) * 1.3 + sx * 0.2; gy = g.home[1] + sy * 0.12; max = 4.6; }
        else { gx = g.home[0] + sx * 0.35; gy = g.home[1] + sy * 0.3; max = 4.6; }
        const dx = clamp(gx, 1, 104.5) - s.x, dy = clamp(gy, 1, 67) - s.y, d = Math.hypot(dx, dy), v = Math.min(max, d * 4), e = Math.min(dt * (next === b ? 14 : 5), 1);
        s.vx += ((d ? dx / d : 0) * v - s.vx) * e; s.vy += ((d ? dy / d : 0) * v - s.vy) * e;
      });
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, d = Math.hypot(dx, dy) || 0.01;
        if (d < 1 && f) { const q = ((1 - d) / d) * 0.12; at[i].x -= dx * q; at[i].y -= dy * q; at[j].x += dx * q; at[j].y += dy * q; }
      }
      at.forEach((s, i) => {
        const v = Math.hypot(s.vx, s.vy);
        if (f) { s.x += s.vx * dt; s.y += s.vy * dt; s.d += v * dt; }
        const want = v > 0.8 ? Math.atan2(s.vy, s.vx) : Math.atan2(B[1] - s.y, B[0] - s.x);
        s.a = s.a === null ? want : s.a + Math.atan2(Math.sin(want - s.a), Math.cos(want - s.a)) * 0.18;
        pos.set([s.x, s.y, s.a, s.d], (f * n + i) * 4);
      });
    }
    return { pos, balls, txt, frames, length: (frames - 1) / FPS };
  }

  function pose(t) {
    const n = figs.length;
    if (!track) {
      const b = api.state().m.ball;
      figs.forEach(f => {
        const away = f.passer ? 0.55 : 0, x = f.home[0] - away;
        f.g.position.copy(W(x, f.home[1])); f.g.rotation.y = f.passer ? 0 : -Math.atan2(b[1] - f.home[1], b[0] - f.home[0]);
      });
      ball.position.copy(W(b[0], b[1], 0.2));
      return;
    }
    const q = clamp(t * FPS, 0, track.frames - 1), a = Math.floor(q), b = Math.min(a + 1, track.frames - 1), u = q - a, P = track.pos;
    figs.forEach((f, i) => {
      const A = (a * n + i) * 4, B = (b * n + i) * 4, v = (P[B + 3] - P[A + 3]) * FPS, swing = Math.sin(mix(P[A + 3], P[B + 3], u) * 2.1) * Math.min(v / 6, 1) * 0.95;
      f.g.visible = !f.extra || t >= f.from;
      f.g.position.copy(W(mix(P[A], P[B], u), mix(P[A + 1], P[B + 1], u)));
      f.g.rotation.y = -P[B + 2];
      f.legs[0].rotation.z = f.passer && t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 1.1 : swing;
      f.legs[1].rotation.z = -swing; f.arms[0].rotation.z = -swing * 0.8; f.arms[1].rotation.z = swing * 0.8;
    });
    const K = track.balls, at = k => mix(K[a * 3 + k], K[b * 3 + k], u);
    ball.position.copy(W(at(0), at(1), 0.2 + at(2)));
    ball.rotation.z = -at(0) * 3;
  }

  /* ---------- Camera ---------- */
  let tween = null, follow = true, preset = 'tv';
  function view(name, jump) {
    preset = name; follow = true;
    const { m, S, side } = api.state(), to = side === 'alt' ? S.mates[S.pick] : m.end, all = [m.ball, m.end, ...m.mates, ...m.opps].filter(p => !p[2]);
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const wide = Math.max(Math.max(...xs) - Math.min(...xs) + 6, 24), deep = Math.max(...ys) - Math.min(...ys) + 6, half = Math.tan((cam.fov * Math.PI) / 360);
    const d = clamp(Math.max(wide / (2 * half * cam.aspect), (deep * 0.6) / (2 * half)) * 0.86 + deep * 0.24, 20, 90);
    let look = W(mid[0], mid[1], 0.8), from;
    if (name === 'top') from = look.clone().add(new T.Vector3(0, clamp(Math.max(wide / cam.aspect, deep) / (2 * half), 30, 110), 0.05));
    else if (name === 'goal') { from = W(clamp(Math.max(...xs) + 17, 60, 117), mix(34, mid[1], 0.7), 8); look = W(mid[0], mid[1], 0.5); }
    else if (name === 'passer') {
      const a = Math.atan2(to[1] - m.ball[1], to[0] - m.ball[0]);
      from = W(m.ball[0] - Math.cos(a) * 7.5, m.ball[1] - Math.sin(a) * 7.5, 4.2); look = W(m.ball[0] + Math.cos(a) * 7, m.ball[1] + Math.sin(a) * 7, 1);
    } else from = look.clone().add(new T.Vector3(0, d * 0.5, d * 0.87));
    sun.target.position.copy(W(mid[0], mid[1])); sun.position.copy(W(mid[0] - 28, mid[1] + 22, 62));
    if (jump || still) { cam.position.copy(from); orbit.target.copy(look); orbit.update(); tween = null; }
    else tween = { u: 0, a: cam.position.clone(), b: from, c: orbit.target.clone(), d: look };
    draw();
  }

  /* ---------- Drawing: only when something changed ---------- */
  let queued = 0;
  const draw = () => { if (!queued) queued = requestAnimationFrame(frame); };
  function frame(now) {
    queued = 0;
    const dt = clamp((now - stamp) / 1000 || 0, 0, 0.3); stamp = now;
    if (tween) {
      tween.u = Math.min(tween.u + dt / 0.7, 1);
      const e = tween.u * tween.u * (3 - 2 * tween.u);
      cam.position.lerpVectors(tween.a, tween.b, e); orbit.target.lerpVectors(tween.c, tween.d, e); orbit.update();
      if (tween.u === 1) tween = null;
    }
    if (playing) {
      time = Math.min(time + dt * slow, track.length); seek(time);
      if (follow && !tween && preset !== 'top') {
        const move = ball.position.clone().sub(orbit.target).setY(0);
        if (move.length() > 7) { move.multiplyScalar(Math.min(dt * 0.9, 1)); cam.position.add(move); orbit.target.add(move); orbit.update(); }
      }
      if (time >= track.length) { playing = false; api.onPlay(false); }
    }
    for (const s of stands) s.g.visible = cam.position[s.ax] * s.sign < s.edge + 6;
    const px = (2 * Math.tan((cam.fov * Math.PI) / 360) * (phone ? 24 : 28)) / (el.clientHeight || 1) / BIG;
    for (const f of figs) if (f.tag) { const h = cam.position.distanceTo(f.g.position) * px; f.tag.scale.set(h * f.tag.ratio, h, 1); }
    gl.render(scene, cam);
    if (playing || tween) draw();
  }
  function seek(t) { time = t; pose(t); path.visible = t < 0.05; api.onTime(t, track.length, track.txt[Math.min(Math.round(t * FPS), track.frames - 1)]); }
  function ready() { if (!track) { track = makeTrack(); } }
  function play() {
    if (playing) return stop();
    ready();
    if (time >= track.length) time = 0;
    // Pressing Play is a request for motion, so it runs even with reduced motion set.
    playing = true; stamp = performance.now(); api.onPlay(true); draw();
  }
  function stop() { if (playing) { playing = false; api.onPlay(false); } }

  /* ---------- Tap to pass, drag to move ---------- */
  const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), v3 = new T.Vector3();
  let held = null;
  const toGround = e => {
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    return ray.ray.intersectPlane(ground, v3) && [v3.x + 52.5, v3.z + 34];
  };
  const hit = e => {
    const r = el.getBoundingClientRect();
    let best = null, near = 30;
    for (const f of figs) if (f.list) for (const h of [0.2, 1.2, 2.25]) {
      v3.copy(f.g.position).setY(h * BIG).project(cam);
      const d = Math.hypot(((v3.x + 1) / 2) * r.width - (e.clientX - r.left), ((1 - v3.y) / 2) * r.height - (e.clientY - r.top));
      if (v3.z < 1 && d < near) { near = d; best = f; }
    }
    return best;
  };
  el.addEventListener('touchstart', e => { if (e.touches.length > 1 || hit(e.touches[0])) e.preventDefault(); }, { passive: false });
  el.addEventListener('pointerdown', e => {
    tween = null; orbit.enableZoom = true;
    const f = hit(e);
    if (!f) return;
    e.stopImmediatePropagation();
    const g = toGround(e);
    held = { list: f.list, i: f.i, x: e.clientX, y: e.clientY, off: g ? [f.home[0] - g[0], f.home[1] - g[1]] : [0, 0], moved: false, tapOnly: !!track && time > 0 };
    el.setPointerCapture(e.pointerId);
  }, true);
  el.addEventListener('pointermove', e => {
    if (!held) { el.style.cursor = hit(e) ? 'pointer' : 'grab'; return; }
    e.stopImmediatePropagation();
    if ((!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) || held.tapOnly || api.state().side !== 'alt') return;
    const g = toGround(e);
    if (!g) return;
    if (!held.moved) { held.moved = true; api.grab(held.list, held.i); }
    api.move(held.list, held.i, clamp(g[0] + held.off[0], 1, 104), clamp(g[1] + held.off[1], 1, 67));
  }, true);
  const release = e => {
    if (!held) return;
    e.stopImmediatePropagation();
    const h = held; held = null;
    if (h.moved) api.drop();
    else if (h.list === 'mates' && e.type === 'pointerup') api.pick(h.i);
  };
  el.addEventListener('pointerup', release, true);
  el.addEventListener('pointercancel', release, true);
  el.addEventListener('pointerleave', () => { orbit.enableZoom = false; });
  orbit.addEventListener('change', draw);
  orbit.addEventListener('start', () => { follow = false; });

  const resize = new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (!shown) { shown = true; view('tv', true); }
    draw();
  });
  resize.observe(box);

  const dispose = () => {
    cancelAnimationFrame(queued); queued = -1; playing = false;
    resize.disconnect(); orbit.dispose();
    scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } });
    gl.dispose(); el.remove();
  };

  return {
    dispose, sync, stop, play, draw,
    view: n => view(n),
    seek: t => { ready(); stop(); seek(t * track.length); draw(); },
    slow: on => { slow = on ? 0.35 : 1; },
    zoom: f => { cam.position.sub(orbit.target).multiplyScalar(f).add(orbit.target); orbit.update(); draw(); },
    // For tests: screen position of a player.
    where: (list, i) => { const f = figs.find(q => q.list === list && q.i === i), r = el.getBoundingClientRect(); cam.updateMatrixWorld(); v3.copy(f.g.position).setY(1.2 * BIG).project(cam); return [r.left + ((v3.x + 1) / 2) * r.width, r.top + ((1 - v3.y) / 2) * r.height]; },
  };
}
