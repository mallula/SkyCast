// Four small islands, built from code. Each world is one baked mesh (vertex colours)
// plus a few moving parts. One shared material handles snow, wetness, lit windows and sway.
const T = THREE, R = 5.6;
let seed = 7;
const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const v = seed / 2147483647; return b === undefined ? v * a : a + v * (b - a); };
const pick = a => a[Math.floor(rnd(a.length))];
const hash = (x, y, z) => { const s = Math.sin(Math.round(x * 90) * 12.9898 + Math.round(y * 90) * 78.233 + Math.round(z * 90) * 37.719) * 43758.5453; return s - Math.floor(s); };

const U = { uSnow: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uLit: { value: new T.Vector3() }, uLush: { value: .6 }, uSky: { value: new T.Color('#9cc') }, uWind: { value: new T.Vector2() }, uTime: { value: 0 }, uGrow: { value: 1 } };
// Opening a place: everything above ground springs up in a wave from the centre
const GROW = 'float gd=clamp(uGrow*1.75-length(position.xz)*.134,0.,1.)-1.; if(uGrow<1.&&transformed.y>0.) transformed.y*=max(.001,1.+2.1*gd*gd*gd+1.1*gd*gd);';
const DEPTH = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); DEPTH.onBeforeCompile = s => { s.uniforms.uGrow = U.uGrow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GROW); };

const MAT = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 });
MAT.onBeforeCompile = s => {
  Object.assign(s.uniforms, U);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 glow; attribute vec3 ext; uniform float uGrow; uniform vec2 uWind; uniform float uTime;
      varying vec4 vGlow; varying vec3 vWN; varying vec3 vWP; varying float vKeep;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float gust = .65 + .35*sin(uTime*(1.6+length(uWind)*3.) + ext.y);
      transformed.xz += uWind*ext.x*gust; transformed.y -= length(uWind)*ext.x*.3*gust;
      ${GROW}
      vGlow = glow; vKeep = ext.z; vWN = normalize(mat3(modelMatrix)*normal); vWP = (modelMatrix*vec4(transformed,1.)).xyz;`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uSnow, uWet, uNight; varying vec4 vGlow; varying vec3 vWN; varying vec3 vWP; varying float vKeep;
      float n2(vec2 p){ return .5+.25*sin(p.x*1.7+sin(p.y*2.3))+.25*sin(p.y*2.1+sin(p.x*1.3)*1.7); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float up = smoothstep(.25,.7,vWN.y);
      float snow = up*(1.-vKeep)*smoothstep(0.,.25,uSnow*1.3-n2(vWP.xz*1.4)*.95);
      diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.3*uWet*up), vec3(.93,.96,1.), snow);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .3, uWet*up*(1.-snow));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vGlow.rgb*smoothstep(vGlow.a, vGlow.a+.15, uNight);`);
};

const M4 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), COL = new T.Color(), GLO = new T.Color();
class Bake {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.e = []; }
  // o: {r:[x,y,z], s:[x,y,z], glow, th, sway, base, phase, keep, jit, fn, var}
  add(geo, color, x = 0, y = 0, z = 0, o = {}) {
    let g = geo.clone();
    if (o.jit) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const X = a.getX(i), Y = a.getY(i), Z = a.getZ(i); a.setXYZ(i, X + (hash(X, Y, Z) - .5) * o.jit, Y + (hash(Y, Z, X) - .5) * o.jit, Z + (hash(Z, X, Y) - .5) * o.jit); } }
    if (g.index) g = g.toNonIndexed();
    const r = o.r || [0, 0, 0], s = o.s || [1, 1, 1];
    M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(r[0], r[1], r[2])), S.set(s[0], s[1], s[2]));
    g.applyMatrix4(M4); g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, ph = o.phase ?? rnd(6);
    GLO.set(o.glow || 0);
    for (let i = 0; i < P.count; i++) {
      const X = P.getX(i), Y = P.getY(i), Z = P.getZ(i);
      if (i % 3 === 0) {
        const k = 1 + (rnd() - .5) * (o.var ?? .07);
        COL.set(o.fn ? o.fn((X + P.getX(i + 1) + P.getX(i + 2)) / 3, (Y + P.getY(i + 1) + P.getY(i + 2)) / 3, N.getY(i)) : color).multiplyScalar(k);
      }
      this.p.push(X, Y, Z); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(COL.r, COL.g, COL.b);
      this.g.push(GLO.r, GLO.g, GLO.b, o.th ?? .3);
      const h = Math.max(0, Y - (o.base || 0));
      this.e.push(o.sway ? o.sway * h * h : 0, ph, o.keep ? 1 : 0);
    }
    return this;
  }
  box(w, h, d, c, x, y, z, o) { return this.add(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, o); }
  cyl(a, b, h, n, c, x, y, z, o) { return this.add(new T.CylinderGeometry(a, b, h, n), c, x, y + h / 2, z, o); }
  ball(r, c, x, y, z, o) { return this.add(new T.IcosahedronGeometry(r, 1), c, x, y, z, { jit: r * .25, ...o }); }
  bar(a, b, r, c, o) { // rod between two points
    const A = new T.Vector3(...a), B = new T.Vector3(...b), D = B.clone().sub(A), g = new T.CylinderGeometry(r, r, D.length(), 5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize()));
    A.add(B).multiplyScalar(.5); return this.add(g, c, A.x, A.y, A.z, o);
  }
  gable(w, h, d, c, x, y, z, o) { // roof prism, ridge along x
    const s = new T.Shape([new T.Vector2(-d / 2, 0), new T.Vector2(d / 2, 0), new T.Vector2(0, h)]);
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    return this.add(g, c, x, y, z, o);
  }
  poly(pts, h, c, y, o) { // flat slab from x,z points
    const g = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], -p[1]))), { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); return this.add(g, c, 0, y, 0, o);
  }
  strip(a, b, h, c, y, alongX, o) { // band across the round island
    const f = v => Math.sqrt(Math.max(0, (R - .02) ** 2 - v * v)), up = [], dn = [];
    for (let i = 0; i <= 8; i++) { const v = a + (b - a) * i / 8; up.push([v, f(v)]); dn.unshift([v, -f(v)]); }
    return this.poly(up.concat(dn).map(p => alongX ? [p[1], p[0]] : p), h, c, y, o);
  }
  *slowMesh() { // the same mesh, with a pause between its parts
    const g = new T.BufferGeometry(); for (const [n, a, k] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['glow', this.g, 4], ['ext', this.e, 3]]) { g.setAttribute(n, new T.Float32BufferAttribute(a, k)); yield; }
    const m = new T.Mesh(g, MAT); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = DEPTH; return m;
  }
  mesh() {
    const g = new T.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k));
    A('position', this.p, 3); A('normal', this.n, 3); A('color', this.c, 3); A('glow', this.g, 4); A('ext', this.e, 3);
    const m = new T.Mesh(g, MAT); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = DEPTH; return m;
  }
}
const part = f => { const b = new Bake(); f(b); return b.mesh(); };

function plinth(b, top, layers) {
  b.cyl(R, R, .35, 56, top, 0, -.35, 0, { var: .02 });
  let y = -.35, r = R;
  layers.forEach(([c, h, k]) => { const r2 = r * k; b.add(new T.CylinderGeometry(r, r2, h, 26, 2), c, 0, y - h / 2, 0, { jit: .3, var: .14 }); y -= h; r = r2 * .98; });
}
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
function halo(w, c, s, x, y, z) {
  const m = new T.Sprite(new T.SpriteMaterial({ map: dot, color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  m.position.set(x, y, z); m.scale.setScalar(s); w.g.add(m); w.halos.push(m); return m;
}
function lamp(w, c, power, x, y, z, dist = 6) { const l = new T.PointLight(c, 0, dist, 1.6); l.position.set(x, y, z); l.userData.k = power; w.g.add(l); w.lamps.push(l); return l; }
function sign(w, txt, bg, fg, W, H, x, y, z, ry = 0) {
  const c = document.createElement('canvas'), v = H > W; c.width = 128; c.height = Math.round(128 * H / W);
  const k = c.getContext('2d'); k.fillStyle = bg; k.fillRect(0, 0, c.width, c.height); k.strokeStyle = fg; k.lineWidth = 7; k.strokeRect(9, 9, c.width - 18, c.height - 18);
  k.fillStyle = fg; k.textAlign = 'center'; k.textBaseline = 'middle';
  const ch = [...txt], st = v ? (c.height - 30) / ch.length : (c.width - 24) / ch.length, fs = Math.min(st, v ? 92 : c.height * .66); k.font = `800 ${fs}px sans-serif`;
  ch.forEach((t, i) => v ? k.fillText(t, 64, 15 + st * (i + .5)) : k.fillText(t, 12 + st * (i + .5), c.height / 2));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.BoxGeometry(W, H, .12), new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#fff', roughness: .6 }));
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; w.g.add(m); w.signs.push(m.material);
}
function windows(b, W, H, D, x, y, z, nx, ny, nz, glow = '#ffc873') {
  const f = (w, d, px, py, pz) => { const on = rnd() < .68; b.box(w, H / ny * .5, d, '#4a6683', px, py, pz, { glow: on ? glow : '#0d1220', th: rnd(.15, .6), keep: 1 }); };
  for (let j = 0; j < ny; j++) {
    const py = y + H * (j + .28) / ny;
    for (let i = 0; i < nx; i++) { const px = x - W / 2 + W * (i + .5) / nx; f(W / nx * .55, .05, px, py, z + D / 2); f(W / nx * .55, .05, px, py, z - D / 2); }
    for (let i = 0; i < nz; i++) { const pz = z - D / 2 + D * (i + .5) / nz; f(.05, D / nz * .55, x + W / 2, py, pz); f(.05, D / nz * .55, x - W / 2, py, pz); }
  }
}
function pine(b, x, z, h, y = 0) {
  b.cyl(.07, .1, h * .25, 5, '#5b3d2a', x, y, z);
  for (let i = 0; i < 4; i++) { const r = h * (.29 - .06 * i); b.add(new T.ConeGeometry(r, h * .36, 7), i % 2 ? '#24634c' : '#1d5543', x, y + h * (.32 + .2 * i), z, { r: [0, rnd(3), 0], jit: .06, sway: .01, base: y + h * .2, phase: x }); }
}
function person(coat, umb) {
  return part(b => {
    b.box(.1, .16, .1, '#2a2d3d', 0, 0, 0); b.cyl(.06, .11, .24, 7, coat, 0, .14, 0); b.ball(.075, '#e6b18c', 0, .45, 0, { jit: 0 });
    if (umb) { b.cyl(.01, .01, .3, 4, '#ddd', .05, .4, 0); b.add(new T.ConeGeometry(.27, .15, 8), umb, .05, .72, 0, { keep: 1 }); }
  });
}

// ---------- particles: rain, snow, dust ----------
function particles(kind, n) {
  const a = [], c = [], ix = [];
  for (let i = 0; i < n; i++) {
    const t = rnd(6.283), q = Math.sqrt(rnd()) * 5.5, k = rnd(), v = rnd();
    [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(s => { a.push(Math.cos(t) * q, k, Math.sin(t) * q); c.push(s[0], s[1], v, i / n); });
    const o = i * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.setAttribute('q', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix);
  const m = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { amt: { value: 0 }, col: { value: new T.Color('#fff') }, op: { value: 1 }, deck: { value: new T.Vector3(.6, 0, 1) }, ph: { value: 0 }, uTime: U.uTime, uWind: U.uWind },
    vertexShader: `attribute vec4 q; uniform float amt,uTime,ph; uniform vec3 deck; uniform vec2 uWind; varying vec2 uvv; varying float fade;
      void main(){ vec3 p=position; float H=7., y; uvv=vec2(q.x,q.y*2.-1.); fade=1.;
      ${kind !== 'dust' ? `
        // Drops land evenly on the whole island. Each starts inside the cloud bank, straight above as seen on screen.
        mat4 P=projectionMatrix; vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz, g=(viewMatrix*vec4(p.x*.97,.12,p.z*.97,1.)).xyz; float A=P[1][1], B=P[2][1]+deck.x, h=max(.3,-(A*g.y+B*g.z)/(A*up.y+B*up.z));
        float X=(P[0][0]*g.x+P[2][0]*g.z)/-g.z, k=clamp(dot(uWind,vec2(viewMatrix[0][0],viewMatrix[2][0])),-.7,.7)*${kind === 'rain' ? '.28' : '.4'}*deck.z, from=clamp(X-k,deck.y-deck.z,deck.y+deck.z);
        float s=fract(p.y+ph*(1.+q.z*.35)); y=h*(1.-s) ${kind === 'rain' ? '+q.y*min(.45+q.z*.35,h*s)' : ''}; vec3 c=g+up*y; c.x=-c.z*(mix(X,from,y/h)+P[2][0])/P[0][0];
        ${kind === 'rain' ? 'vec4 v=vec4(c,1.); v.x+=q.x*.013;'
        : 'c.x+=sin(uTime*.9+q.z*40.)*.2*min(1.,s*4.); vec4 v=vec4(c,1.); v.xy+=vec2(q.x,q.y*2.-1.)*(.035+q.z*.04);'}`
      : `y=pow(p.y,1.6)*4.; vec2 d=normalize(uWind+vec2(.0001)); float k=fract(q.z+uTime*(.05+length(uWind)*.35))*2.-1.; vec2 side=vec2(-d.y,d.x);
        vec2 xz=d*k*5.8+side*dot(p.xz,side); vec3 w=vec3(xz.x,y+sin(uTime+q.z*20.)*.15,xz.y); fade=(1.-k*k)*step(length(xz),5.9); vec4 v=viewMatrix*vec4(w,1.); v.xy+=vec2(q.x*3.,q.y*2.-1.)*(.03+q.z*.13);`}
      gl_Position = q.w<amt ? projectionMatrix*v : vec4(2.,2.,2.,1.); }`,
    fragmentShader: `uniform vec3 col; uniform float op; varying vec2 uvv; varying float fade;
      void main(){ float a=op*fade; ${kind === 'rain' ? 'a*=.5+.5*uvv.y;' : 'float d=dot(uvv,uvv); if(d>1.) discard; ' + (kind === 'dust' ? 'a*=(1.-d);' : '')} gl_FragColor=vec4(col,a);
      #include <colorspace_fragment>
      }`
  }));
  m.frustumCulled = false; m.renderOrder = kind === 'dust' ? 5 : 2.9; return m; // rain and snow pass behind the clouds, so they come out of their base
}
function cloudMesh() { // soft rounded puffs with a flattened base, smooth shaded
  const P = [], N = [], I = [];
  [[0, .02, 0, .56], [.6, -.06, .1, .42], [-.6, -.08, 0, .41], [.24, .27, -.08, .43], [-.26, .2, .16, .38], [1.02, -.16, 0, .26], [-1, -.17, .04, .24], [.3, -.1, .34, .34], [-.24, -.1, -.3, .34]].forEach(([x, y, z, r]) => {
    const g = new T.SphereGeometry(r, 16, 11), p = g.attributes.position, n = g.attributes.normal, o = P.length / 3;
    for (let i = 0; i < p.count; i++) { const Y = p.getY(i) * .88 + y, low = Y < -.3; P.push(p.getX(i) + x, low ? -.3 + (Y + .3) * .22 : Y, p.getZ(i) + z); N.push(n.getX(i), low ? -1 : n.getY(i), n.getZ(i)); }
    for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); g.dispose();
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I);
  const m = new T.Mesh(g, MAT); m.castShadow = true; return m;
}

// ---------- small details that follow the real weather ----------
function swarm(n, vert, frag, add) { // n little quads, placed and coloured by the snippets
  const a = [], c = [], ix = [];
  for (let i = 0; i < n; i++) { const t = rnd(6.283), q = Math.sqrt(rnd()) * 5.2, y = rnd(), v = rnd(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(k => { a.push(Math.cos(t) * q, y, Math.sin(t) * q); c.push(k[0], k[1], v, i / n); }); const o = i * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.setAttribute('q', new T.Float32BufferAttribute(c, 4)); g.setIndex(ix);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: add ? T.AdditiveBlending : T.NormalBlending,
    uniforms: { amt: { value: 0 }, land: { value: -99 }, c1: { value: new T.Color('#fff') }, c2: { value: new T.Color('#fff') }, uTime: U.uTime, uWind: U.uWind },
    vertexShader: `attribute vec4 q; uniform float amt,uTime,land; uniform vec2 uWind; varying vec2 uvv; varying float k,z; void main(){ vec3 p=position; uvv=q.xy; z=q.z; k=1.; vec4 v; ${vert} gl_Position=q.w<amt?projectionMatrix*v:vec4(2.,2.,2.,1.); }`,
    fragmentShader: `uniform vec3 c1,c2; varying vec2 uvv; varying float k,z; void main(){ ${frag}
      #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = 4; m.visible = false; return m;
}
const amount = (m, v) => { m.visible = v > .01; m.material.uniforms.amt.value = v; };
function season(o) { // trees change with the calendar outside the tropics
  if (Math.abs(o.lat) < 24) return 'green'; const m = (new Date().getMonth() + (o.lat < 0 ? 6 : 0)) % 12;
  return m > 10 || m < 2 ? 'bare' : m < 4 ? 'bloom' : m > 7 && m < 11 ? 'gold' : 'green';
}
const LEAF = { green: ['#5fa84a', '#4d9440', '#79b955'], bloom: ['#f7a8c4', '#fbc6d6', '#ee8fb2'], gold: ['#f0a02c', '#d9692f', '#f5c33b'], bare: ['#8d7a57', '#a08a5f', '#78694c'] };
function details(w, o, kind) {
  const g = w.g, sea = kind === 'coast', leaf = kind === 'desert' ? ['#c9b06a', '#a98f55'] : kind === 'city' && o.cc === 'JP' ? ['#f5bd2e', '#ffd257'] : LEAF[season(o)];
  // rings where raindrops land
  const rip = swarm(170, `float c=uTime*(1.1+z*.5)+p.y*7.; k=fract(c); vec2 o=fract(vec2(sin(floor(c)*12.9+z*78.),sin(floor(c)*39.3+z*11.))*437.5)-.5; p.xz+=o*1.6; p.xz*=min(1.,5.35/length(p.xz)); float y=p.x<land?.47:.075; v=viewMatrix*vec4(p.x+q.x*.24*k,y,p.z+q.y*.24*k,1.);`, `float d=length(uvv); float a=smoothstep(.6,.85,d)*(1.-smoothstep(.85,1.,d))*(1.-k); gl_FragColor=vec4(c1,a*.8);`);
  rip.material.uniforms.land.value = sea ? -.9 : -99;
  // leaves torn loose by strong gusts
  const lv = swarm(46, `vec2 d=normalize(uWind+vec2(.0001)); float s=fract(z+uTime*(.05+length(uWind)*.22))*2.-1.; vec2 e=vec2(-d.y,d.x); vec2 h=d*s*5.6+e*dot(p.xz,e); k=step(length(h),5.7); float a=uTime*(3.+z*4.)+z*30.; v=viewMatrix*vec4(h.x,.4+p.y*2.6+sin(uTime*2.+z*20.)*.3,h.y,1.); vec2 r=vec2(q.x*.085,q.y*.05*sin(a*1.3)); v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*r;`, `if(k<.5||abs(uvv.y)>1.-uvv.x*uvv.x) discard; gl_FragColor=vec4(mix(c1,c2,step(.5,z)),1.);`);
  lv.material.uniforms.c1.value.set(leaf[0]); lv.material.uniforms.c2.value.set(leaf[1]);
  // fireflies on warm, still nights
  const fly = swarm(34, `p.y=.35+p.y*1.3+sin(uTime*.6+z*30.)*.25; p.x=p.x*.9+sin(uTime*.35+z*50.)*.5; p.z=p.z*.9+cos(uTime*.3+z*40.)*.5; if(land>-90.) p.x=-abs(p.x)-.4; k=smoothstep(.1,.9,sin(uTime*(1.2+z)+z*60.)); v=viewMatrix*vec4(p,1.); v.xy+=q.xy*.13;`, `float d=length(uvv); if(d>1.) discard; gl_FragColor=vec4(c1,k*(pow(1.-d,2.5)+smoothstep(.28,.18,d)));`, true);
  fly.material.uniforms.c1.value.set('#ffe36e'); fly.material.uniforms.land.value = sea ? 1 : -99; g.add(rip, lv, fly);
  // rainbow, when the sun returns to a wet island
  const bow = new T.Mesh(new T.RingGeometry(4.5, 5.35, 72, 1, 0, Math.PI), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float a; varying vec2 p; void main(){ float t=(length(p)-4.5)/.85; float h=(1.-t)*.78; vec3 c=clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); gl_FragColor=vec4(mix(c,vec3(1.),.06),a*sin(t*3.1416)*smoothstep(.0,2.2,p.y)); }' }));
  const hub = new T.Group(); bow.position.set(0, .2, -3.2); bow.renderOrder = -1; hub.add(bow); g.add(hub);
  // lightning
  const bolts = [0, 1, 2].map(i => { const b = new Bake(); let p = [0, 7, 0]; for (let j = 0; j < 9; j++) { const q = [p[0] + rnd(-.45, .45), p[1] - .72, p[2] + rnd(-.3, .3)]; b.bar(p, q, .045 - j * .003, '#fff'); if (j === 3 || j === 5) b.bar(q, [q[0] + rnd(-1, 1), q[1] - .9, q[2]], .02, '#fff'); p = q; } const m = b.mesh(); m.material = new T.MeshBasicMaterial({ color: '#f3f0ff', transparent: true }); m.castShadow = false; m.visible = false; g.add(m); return m; });
  // birds by day; a balloon when it is clear and calm
  const birds = sea ? [] : [0, 1, 2, 3, 4].map(() => { const m = part(b => { [-1, 1].forEach(k => { const A = [0, 0, .045], B = [0, 0, -.04], C = [k * .13, .07, -.005], D = [k * .25, .03, .05], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...B, ...A, ...C, ...D, ...A, ...D, ...C], 3)); b.add(g, '#39415a'); }); b.box(.03, .025, .15, '#2f364c', 0, -.012, 0); }); m.castShadow = false; g.add(m); return m; });
  let bal; if (kind !== 'city' && !sea) { const cs = kind === 'desert' ? ['#e2466a', '#ffd166'] : ['#ff6b4a', '#fff3dc']; bal = part(b => { const geo = new T.SphereGeometry(.62, 16, 10); b.add(geo, '', 0, 0, 0, { s: [1, 1.12, 1], var: .02, keep: 1, glow: '#7a2a10', th: .3, fn: (x, y) => cs[(Math.floor((y + 1) * 5.2)) & 1] }); b.cyl(.36, .12, .34, 10, cs[0], 0, -.92, 0, { keep: 1 }); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(k => b.bar([k[0] * .1, -.9, k[1] * .1], [k[0] * .1, -1.2, k[1] * .1], .01, '#6b4a33')); b.box(.26, .2, .26, '#9a6a3f', 0, -1.38, 0); }); g.add(bal); }
  let show = 0, on = 0, was = false;
  w.bolts = bolts; w.fx = (t, x, l, az, flash) => {
    amount(rip, x.rain * .95); amount(lv, x.depth > 3 ? 0 : clamp01((x.gust - 26) / 34) * (1 - x.fog)); rip.material.uniforms.c1.value.set(l.day > .5 ? '#f2f9ff' : '#9fb8ff');
    amount(fly, !x.still && l.day < .25 && x.t > 15 && x.wind < 16 && x.rain < .05 && kind !== 'desert' && kind !== 'city' ? 1 : 0);
    const a = l.e > .08 && x.rain < .25 && x.wet > .22 && x.cloud < .8 ? clamp01((x.wet - .2) / .3) * clamp01((.85 - x.cloud) / .3) * .8 : 0; bow.visible = a > .02; bow.material.uniforms.a.value = a; hub.rotation.y = az;
    if (flash > .9 && !was) on = Math.floor(Math.random() * 3); was = flash > .9; bolts.forEach((b, i) => { b.visible = i === on && flash > .25; b.material.opacity = Math.min(1, flash * 1.4); });
    const fair = !x.still && l.day > .5 && x.rain < .05 && x.snow < .05 && x.dust < .2 && !x.fog;
    birds.forEach((m, i) => { m.visible = fair && x.wind < 38; const k = t * .22 - i * .1 - (i % 2) * .05, r = 3.6 + (i % 3) * .28; m.position.set(Math.cos(k) * r, 5 + (i % 2) * .22 + Math.sin(t * .4) * .3, Math.sin(k) * r); m.rotation.y = -k; m.scale.set(.5, .1 + Math.sin(t * 7 + i * 1.3) * .6, .5); });
    if (bal) { show = fair && x.gust < 30 && x.cloud < .65 ? 1 : 0; bal.visible = !!show; const k = t * .035 + 5.4; bal.position.set(Math.cos(k) * 3.9, 5.1 + Math.sin(t * .3) * .25, Math.sin(k) * 3.9); }
  };
  return w;
}
const clamp01 = v => Math.min(1, Math.max(0, v));

function base() {
  const g = new T.Group(), w = { g, halos: [], lamps: [], signs: [], clouds: [], up: [] };
  for (let i = 0; i < 11; i++) { // up to five on a dry day, all of them as one bank when it rains or snows
    // Each cloud is drawn twice: once solid behind the whole city, so it fills only open sky, and once in front as a
    // see-through veil, so just the part that crosses a building turns translucent.
    const c = cloudMesh(), back = m => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.w*(.9985+.0014*gl_Position.z/gl_Position.w);'); }; return m; };
    const mat = () => new T.MeshStandardMaterial({ color: '#fff', roughness: 1, transparent: true, depthFunc: T.LessEqualDepth }), hide = () => new T.MeshBasicMaterial({ colorWrite: false, transparent: true }), add = (m, o) => { const q = new T.Mesh(c.geometry, m); q.renderOrder = o; c.add(q); return q; };
    c.material = back(mat()); c.receiveShadow = c.castShadow = false; c.renderOrder = 3 + i * .02 + .005; c.solid = add(back(hide()), 3 + i * .02); add(hide(), 4 + i * .02); c.veil = add(mat(), 4 + i * .02 + .005);
    c.userData = { a: i * 1.05 + rnd(.5), r: 2.6 + rnd(2.4), y: 6 + rnd(1.5), s: .75 + rnd(.55), th: Math.min(i, 5) / 7 }; g.add(c); w.clouds.push(c);
  }
  w.rain = particles('rain', 900); w.snow = particles('snow', 900); w.dust = particles('dust', 420); g.add(w.rain, w.snow, w.dust);
  const sh = new T.Mesh(new T.PlaneGeometry(15, 15), new T.MeshBasicMaterial({ map: dot, color: '#10163a', transparent: true, opacity: .4, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = -4.6; g.add(sh);
  return w;
}

// ---------- Tokyo ----------
function city(o) {
  const jp = o.cc === 'JP';
  const w = base(), b = new Bake();
  plinth(b, '#c3c6cc', [['#7d6a63', .55, .97], ['#a5664a', .7, .86], ['#6f4a49', .9, .68]]);
  b.strip(.75, 2.35, .03, '#3f4654', 0, true, { var: .02 }); b.strip(.2, 1.6, .025, '#3f4654', 0, false, { var: .02 });
  for (let x = -5; x < 5.2; x += .75) if (x < -.6 || x > 2.3) b.box(.36, .012, .06, '#f3efe2', x, .03, 1.55);
  for (let i = 0; i < 6; i++) { b.box(.5, .012, .13, '#f6f4ec', -.2, .03, .86 + i * .27); b.box(.13, .012, .5, '#f6f4ec', .34 + i * .225, .03, 2.72); }
  // buildings
  const tower = (x, z, W, H, D, c, a, d, e) => { b.box(W, H, D, c, x, 0, z); windows(b, W, H - .7, D, x, .7, z, a, d, e); b.box(W + .12, .12, D + .12, '#e9e6de', x, H, z); };
  tower(-2.75, -.75, 1.7, 3.9, 1.7, '#d98f6c', 3, 5, 3); tower(-.75, -1.5, 1.5, 5.3, 1.6, '#e8e2d5', 3, 7, 3); tower(-2, -3, 1.7, 2.9, 1.4, '#7f98b5', 3, 4, 2);
  tower(2.35, -.55, 1.4, 2.7, 1.5, '#5e87a0', 2, 4, 3); tower(.95, -3.1, 1.6, 3.6, 1.4, '#c9b28f', 3, 5, 2);
  b.box(1.72, .55, .08, '#fbe3b0', -2.75, .08, .12, { glow: '#ffbf66', th: .1 }); b.box(1.4, .5, .08, '#dff0f2', 2.35, .08, .22, { glow: '#9fe6ff', th: .1 });
  for (let i = 0; i < 7; i++) b.box(.25, .07, .42, i % 2 ? '#fff6e8' : '#1f8a83', -3.5 + i * .25, .72, .3, { r: [.35, 0, 0] });
  b.cyl(.35, .35, .55, 10, '#7fa8a4', -2.9, 4.2, -1, {}); b.add(new T.ConeGeometry(.4, .25, 10), '#5d8783', -2.9, 4.87, -1);
  b.box(.4, .3, .4, '#b8bcc0', -.5, 5.42, -1.7); b.cyl(.02, .03, 1.1, 5, '#d8443c', -1.1, 5.4, -1.2); b.box(.5, .3, .35, '#aab0b5', 2.4, 2.82, -.8); b.box(.8, .1, .8, '#5f9b52', 1, 3.72, -3.1); b.ball(.25, '#6fb05b', 1.1, 3.95, -3.1); b.ball(.2, '#5a9d4b', .75, 3.9, -3);
  // lattice mast
  const mx = 3.15, mz = -2.75, lv = [[0, .95], [1.4, .58], [2.8, .36], [4.3, .2], [5.6, .1]];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], p = cs[k], q = cs[(k + 1) % 4], [y0, r0] = lv[i], [y1, r1] = lv[i + 1], c = i % 2 ? '#fbf7ee' : '#ef5a35', o = { glow: '#c23a12', th: .25 };
    b.bar([mx + p[0] * r0, y0, mz + p[1] * r0], [mx + p[0] * r1, y1, mz + p[1] * r1], .055, c, o); b.bar([mx + p[0] * r0, y0, mz + p[1] * r0], [mx + q[0] * r1, y1, mz + q[1] * r1], .028, c, o); b.bar([mx + p[0] * r1, y1, mz + p[1] * r1], [mx + q[0] * r1, y1, mz + q[1] * r1], .035, c, o);
  }
  b.box(.95, .3, .95, '#fbf7ee', mx, 2.75, mz, { glow: '#ffb35c', th: .15 }); b.cyl(.02, .05, 1.1, 5, '#ef5a35', mx, 5.6, mz);
  // ramen cart
  b.box(1.35, .5, .7, '#9a5232', -2.35, .12, 3.1); b.box(1.5, .07, .85, '#d9a05f', -2.35, .62, 3.1); [[-.65, -.33], [.65, -.33], [-.65, .33], [.65, .33]].forEach(p => b.cyl(.03, .03, 1.05, 5, '#6f3c25', -2.35 + p[0], .5, 3.1 + p[1]));
  b.gable(1.8, .42, 1.25, '#b8322c', -2.35, 1.5, 3.1); for (let i = 0; i < 5; i++) b.box(.26, .3, .03, i % 2 ? '#c53a33' : '#d6453c', -2.89 + i * .27, 1.2, 3.56, { glow: '#7a1a12', th: .1 });
  [-3.2, -1.5].forEach(x => { b.ball(.14, '#ff6a4d', x, 1.28, 3.7, { glow: '#ff4a2a', th: .05, jit: 0, s: [1, 1.25, 1] }); }); [-2.8, -2.35, -1.9].forEach(x => b.cyl(.11, .09, .3, 8, '#5a6272', x, 0, 3.85)); b.cyl(.16, .14, .16, 9, '#c8ccd2', -2.1, .69, 3.05);
  // gate (Japan) or fountain, and trees
  const gx = 3.05, gz = 3.05; b.poly([[1.95, 2.55], [4.15, 2.55], [3.85, 3.6], [2.95, 4.3], [1.95, 4.5]], .05, '#a9b58c', .0);
  if (!jp) { b.cyl(.62, .68, .2, 14, '#d8d3c8', gx, .02, gz); b.cyl(.54, .54, .02, 14, '#4cb6d8', gx, .21, gz, { keep: 1 }); b.cyl(.07, .1, .5, 8, '#d8d3c8', gx, .2, gz); b.cyl(.27, .1, .1, 10, '#d8d3c8', gx, .66, gz); b.ball(.1, '#bfe9f5', gx, .82, gz, { keep: 1 }); }
  else { [-.5, .5].forEach(d => b.cyl(.075, .09, 1.35, 8, '#d8442c', gx + d, 0, gz)); b.box(1.5, .13, .2, '#2d2b35', gx, 1.4, gz); b.box(1.4, .1, .15, '#d8442c', gx, 1.3, gz); b.box(1.1, .09, .12, '#d8442c', gx, 1, gz); }
  const gk = (x, z, h) => { b.cyl(.05, .08, h * .5, 6, '#6b5140', x, 0, z); for (let i = 0; i < 7; i++) b.ball(h * rnd(.17, .25), pick(jp && season(o) === 'bare' ? ['#f5bd2e', '#f0a922', '#ffd257'] : LEAF[season(o)]), x + rnd(-.25, .25) * h, h * rnd(.5, .95), z + rnd(-.25, .25) * h, { sway: .02, base: .4, phase: x }); };
  gk(2.35, 3.75, 1.6); gk(-4.15, 2.85, 1.25); gk(3.9, .25, 1.2);
  // vending machines, lamps
  [['#e2413b', -3.98], ['#3a78d8', -4.38]].forEach(([c, x]) => { b.box(.34, .75, .32, c, x, 0, .1); b.box(.25, .32, .03, '#eef7ff', x, .36, .27, { glow: '#d6f1ff', th: .1 }); });
  [[-1.1, 2.6], [1.85, .5], [-4.6, .55]].forEach(([x, z]) => { b.cyl(.03, .045, 1.7, 6, '#3c424f', x, 0, z); b.box(.42, .06, .13, '#3c424f', x + .15, 1.68, z); b.box(.26, .03, .1, '#fff4d2', x + .2, 1.655, z, { glow: '#ffd68a', th: .1 }); halo(w, '#ffcf87', .9, x + .2, 1.6, z); });
  // ring railway
  const rr = 4.95, ry = 1.75; b.add(new T.TorusGeometry(rr, .13, 4, 72), '#dcd9d2', 0, ry, 0, { r: [Math.PI / 2, 0, 0], var: .03 }); for (let i = 0; i < 10; i++) { const a = i * .628 + .3; b.box(.18, ry, .18, '#b3b1ad', Math.cos(a) * rr, 0, Math.sin(a) * rr, { r: [0, -a, 0] }); }
  w.g.add(b.mesh());
  sign(w, jp ? 'ラーメン' : 'HOTEL', '#e5264f', '#fff3d6', .42, 1.75, -1.72, 2.6, .22); sign(w, jp ? '酒場' : 'BAR', '#1fb6c9', '#ffffff', .4, .95, -3.78, 2.3, .25); sign(w, jp ? 'カフェ' : 'CAFE', '#7a3cf0', '#ffe27a', .4, 1.3, .16, 3.4, -.55, 0); sign(w, jp ? '薬' : '+', '#19a35b', '#ffffff', .6, .6, 2.35, 2.2, .28); sign(w, jp ? '東京' : 'OPEN', '#ff3d86', '#ffffff', 1.3, .65, -.75, 5.85, -.8);
  halo(w, '#ff2f6d', 3, -1.7, 2.6, .5); halo(w, '#8a4bff', 2.4, .2, 3.4, -.3); halo(w, '#ff4f9a', 2.8, -.75, 5.8, -.5); halo(w, '#25d3ea', 1.8, -3.8, 2.3, .5); halo(w, '#ff8a3c', 2, -2.35, 1.1, 3.6);
  lamp(w, '#ff2f7a', 26, -1.4, 2, 1.3); lamp(w, '#8f5bff', 16, 1.1, 2.2, .7); lamp(w, '#ffa04d', 10, -2.35, 1.1, 3.9, 4);
  const train = [0, 1, 2].map(i => { const m = part(b => { b.box(.42, .42, 1.12, '#f2f4f2', 0, 0, 0); b.box(.44, .09, 1.13, '#4bb263', 0, .05, 0); b.box(.45, .16, .95, '#33475c', 0, .19, 0, { glow: '#ffe2a0', th: .15, keep: 1 }); }); w.g.add(m); return m; });
  const car = c => part(b => { b.box(.72, .17, .36, c, 0, .08, 0); b.box(.4, .15, .32, '#2f3d4c', -.03, .25, 0); b.box(.42, .03, .33, c, -.03, .39, 0); b.box(.03, .07, .28, '#fff', .36, .13, 0, { glow: '#fff0c0', th: .1 }); b.box(.03, .06, .28, '#d22', -.36, .13, 0, { glow: '#ff2020', th: .1 }); [-.22, .22].forEach(x => b.box(.14, .14, .38, '#1c1f26', x, 0, 0)); });
  const c1 = car('#ffc531'), c2 = car('#3aa0c9'); c2.rotation.y = Math.PI; w.g.add(c1, c2);
  const ppl = [['#e55353', '#ff4d6d'], ['#3b6fd1', '#ffd23f'], ['#47a573', '#3fd0ff'], ['#8958c9', '#ffffff']].map(([c, u], i) => { const a = person(c), z = person(c, u); w.g.add(a, z); return { a, z, i }; });
  w.update = (t, wx) => {
    train.forEach((m, i) => { const a = t * .22 - i * .24; m.position.set(Math.cos(a) * rr, ry + .13, Math.sin(a) * rr); m.rotation.y = -a; });
    const go = (m, s, z, d) => { const x = ((t * s) % 10.4) - 5.2; m.position.set(x * d, .03, z); m.scale.setScalar(Math.min(1, Math.max(.001, (5.15 - Math.abs(x)) * 2.4))); };
    go(c1, .8, 1.95, 1); go(c2, .62, 1.13, -1);
    ppl.forEach(({ a, z, i }) => {
      const k = Math.sin(t * .16 + i * 1.7), p = i % 2 ? [k * 3.6, 0, 2.55 + i * .02] : [k * 3.4 - .4, 0, .52], v = wx.rain > .08; [a, z].forEach(m => { m.position.set(p[0], Math.abs(Math.sin(t * 5 + i)) * .03, p[2]); }); a.visible = !v; z.visible = v;
    });
  };
  return w;
}

// ---------- Manali ----------
function mount(o) {
  const him = ['IN', 'NP', 'BT', 'CN', 'PK'].includes(o.cc);
  const w = base(), b = new Bake();
  plinth(b, '#79ad5a', [['#8a6a48', .5, .98], ['#8d8b8f', .8, .86], ['#6b6d78', 1, .66]]);
  const rock = (x, z, r, h) => b.add(new T.ConeGeometry(r, h, 9, 6), '#8b90a0', x, h / 2 - .05, z, { jit: r * .33, r: [0, rnd(3), 0], fn: (X, Y, ny) => Y > h * .62 + Math.sin(X * 5) * .25 ? '#f6f9fd' : Y > h * .3 ? '#8d93a6' : ny > .5 ? '#7d9a68' : '#767c8c' });
  rock(-1.6, -3.1, 2.05, 5.6); rock(1, -3.4, 1.75, 4.2); rock(-3.5, -2.1, 1.35, 3); rock(2.9, -3, 1.3, 2.7);
  // river
  const riv = []; for (let i = 0; i <= 14; i++) { const t = i / 14, z = -2.2 + t * 7.5, x = 1.9 + Math.sin(t * 5) * .75 - t * 1.2; riv.push([x, z, .32 + t * .3]); }
  riv[14][1] = Math.sqrt(R * R - riv[14][0] ** 2) - .05;
  b.poly([...riv.map(p => [p[0] - p[2] - .14, p[1]]), ...riv.slice().reverse().map(p => [p[0] + p[2] + .14, p[1]])], .03, '#c9c4b4', 0); b.poly([...riv.map(p => [p[0] - p[2], p[1]]), ...riv.slice().reverse().map(p => [p[0] + p[2], p[1]])], .045, '#49b3d6', 0, { keep: 1, var: .05 });
  riv.forEach(p => { if (rnd() < .9) b.ball(rnd(.1, .22), '#a3a6ad', p[0] + (rnd() < .5 ? -1 : 1) * (p[2] + .1), .06, p[1] * .96); });
  // timber and stone house
  const house = (x, z, W, D, n, ry) => { const g = new Bake(); for (let i = 0; i < n; i++) { g.box(W, .17, D, '#b3aca2', 0, i * .32, 0); g.box(W + .03, .15, D + .03, '#8c5a35', 0, i * .32 + .17, 0); }
    const H = n * .32; g.box(W + .55, .08, D + .55, '#6e4226', 0, H - .72, 0); g.box(W + .5, .05, .04, '#c98a4f', 0, H - .42, D / 2 + .25); g.box(W + .5, .05, .04, '#c98a4f', 0, H - .42, -D / 2 - .25); for (let i = 0; i < 8; i++) g.box(.04, .28, .04, '#a4683a', -W / 2 - .2 + i * (W + .4) / 7, H - .66, D / 2 + .25);
    g.gable(W + .9, .75, D + .95, '#56606f', 0, H, 0); g.box(.24, .6, .24, '#9c958c', W * .25, H + .35, -.2);
    for (let i = 0; i < 3; i++) { g.box(.26, .3, .05, '#54718a', -W / 3 + i * W / 3, H - .55, D / 2 + .02, { glow: '#ffb657', th: .2 + i * .08, keep: 1 }); } g.box(.32, .55, .05, '#2e6f73', 0, 0, D / 2 + .02); g.box(.05, .3, .3, '#54718a', W / 2 + .02, H - .55, 0, { glow: '#ffb657', th: .3, keep: 1 });
    const m = g.mesh(); m.position.set(x, 0, z); m.rotation.y = ry; w.g.add(m); return H; };
  house(-2.35, .85, 1.7, 1.35, 6, .35); house(3.55, .9, 1.25, 1.05, 4, -.5); house(-3.75, -.55, 1, .9, 3, .7);
  // tiered cedar temple
  const tx = 3.05, tz = 3;
  if (!him) { b.box(.8, .75, 1.1, '#f6f1e6', tx, 0, tz); b.gable(1.25, .5, .95, '#7a4b3a', tx, .75, tz, { r: [0, Math.PI / 2, 0] }); b.box(.42, 1.35, .42, '#f6f1e6', tx, 0, tz + .65); b.add(new T.ConeGeometry(.36, .8, 4), '#7a4b3a', tx, 1.75, tz + .65, { r: [0, Math.PI / 4, 0] }); b.box(.16, .26, .03, '#54718a', tx, .95, tz + .87, { glow: '#ffb657', th: .2, keep: 1 }); b.box(.18, .35, .03, '#5a3a25', tx, 0, tz + .87); }
  else { b.box(1.3, .15, 1.3, '#a9a49b', tx, 0, tz); b.box(.95, .7, .95, '#7a4a2b', tx, .15, tz); b.box(.3, .45, .04, '#3a2015', tx, .15, tz + .48, { glow: '#ff9a3c', th: .2 }); [[1.0, .5, .8], [.78, .45, 1.22], [.55, .45, 1.62]].forEach(([r, h, y]) => { b.add(new T.ConeGeometry(r, h, 4), '#4a3226', tx, y + h / 2, tz, { r: [0, Math.PI / 4, 0] }); }); b.cyl(.02, .04, .35, 5, '#e8b440', tx, 2, tz); }
  // bridge
  const bp = riv[8]; b.box(1.9, .07, .5, '#9a653c', bp[0], .22, bp[1]); [-.24, .24].forEach(d => { b.box(1.9, .04, .04, '#7a4b2a', bp[0], .52, bp[1] + d); [-.9, -.3, .3, .9].forEach(x => b.box(.05, .5, .05, '#7a4b2a', bp[0] + x, .05, bp[1] + d)); });
  [[-4.6, .9, 1.7], [-4.3, 1.9, 1.4], [-4.55, -1.1, 1.8], [-3.3, 2.9, 1.5], [-2.7, 3.9, 1.8], [-1.7, 4.4, 1.3], [-.4, -1.35, 1.6], [.35, -1.6, 1.3], [4.5, -.8, 1.9], [4.75, .1, 1.3], [3.7, -1.3, 1.6], [4.6, 1.9, 1.5], [1.75, 4.65, 1.4], [-1, -1.1, 1.2]].forEach(p => pine(b, ...p));
  // prayer flags
  if (him) { const A = [-3.1, 2.7, 2], B = [-.1, 1.5, 3.6], N = 14; b.cyl(.03, .04, 1.55, 5, '#6b4a33', B[0], 0, B[2]); let last = null; for (let i = 0; i <= N; i++) { const t = i / N, p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - Math.sin(t * Math.PI) * .45, A[2] + (B[2] - A[2]) * t]; if (last) b.bar(last, p, .008, '#ddd'); if (i && i < N) b.box(.17, .19, .01, ['#2f7de0', '#f7f7f2', '#e23f3f', '#3aa35a', '#f4c430'][i % 5], p[0], p[1] - .2, p[2], { r: [0, -.5, 0], keep: 1 }); last = p; }
  b.bar([A[0], 0, A[2]], A, .03, '#6b4a33'); }
  for (let i = 0; i < 26; i++) { const a = rnd(6.28), r = rnd(1.5, 5.2), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 1 && (x < .3)) b.ball(.05, pick(['#ffd44d', '#f7f2ff', '#e8679b']), x, .04, z, { jit: 0 }); }
  w.g.add(b.mesh());
  lamp(w, '#ff9f45', 12, -2, 1, 2.3, 5); lamp(w, '#ff9f45', 7, 3.05, .9, 4, 4); halo(w, '#ffa850', 2, -2, 1.3, 1.7); halo(w, '#ffa850', 1.3, 3.3, .8, 1.6);
  const yak = () => part(b => { b.box(.6, .34, .32, him ? '#4a3830' : '#f3ece0', 0, .2, 0); b.box(him ? .5 : .24, him ? .14 : .35, him ? .36 : .33, him ? '#382a25' : '#9a5a34', 0, him ? .12 : .2, 0); b.box(.24, .24, .22, him ? '#3a2c27' : '#9a5a34', .38, .36, 0); b.box(.12, .1, .16, '#d8cbbd', .52, .36, 0); [-.13, .13].forEach(z => b.bar([.4, .56, z], [.44, .72, z * 1.8], .022, '#efe6d3')); [[-.2, -.1], [.2, -.1], [-.2, .1], [.2, .1]].forEach(p => b.box(.08, .2, .08, '#2b211d', p[0], 0, p[1])); });
  const yk = [yak(), yak()]; yk[1].scale.setScalar(.7); w.g.add(...yk);
  const man = part(b => { b.ball(.25, '#fbfdff', 0, .2, 0, { jit: 0 }); b.ball(.18, '#fbfdff', 0, .53, 0, { jit: 0 }); b.ball(.13, '#fbfdff', 0, .78, 0, { jit: 0 }); b.add(new T.ConeGeometry(.03, .18, 5), '#f08a2c', 0, .78, .19, { r: [Math.PI / 2, 0, 0] }); b.box(.3, .06, .3, '#d3393e', 0, .63, 0, { keep: 1 }); b.cyl(.1, .13, .12, 8, '#7a2f8a', 0, .87, 0, { keep: 1 }); }); man.position.set(-1.05, 0, 3.1); man.rotation.y = .5; w.g.add(man);
  const puff = [...Array(6)].map(() => { const m = new T.Sprite(new T.SpriteMaterial({ map: dot, color: '#f2f3f7', transparent: true, depthWrite: false })); w.g.add(m); return m; });
  w.update = (t, wx) => {
    yk.forEach((y, i) => { const a = t * .06 + i * .6, x = -1.2 + Math.cos(a) * 1.1, z = 2.55 + Math.sin(a) * .75; y.position.set(x - i * .3, 0, z); y.rotation.y = -a - Math.PI / 2; });
    const s = Math.min(1, Math.max(0, (wx.depth - 8) / 9)); man.visible = s > .02; man.scale.setScalar(s);
    puff.forEach((m, i) => { const k = (t * .16 + i / 6) % 1; m.position.set(-2 + U.uWind.value.x * k * 2.4, 2.9 + k * 1.7, .5 + U.uWind.value.y * k * 2.4); m.scale.setScalar(.35 + k * 1.1); m.material.opacity = .55 * (1 - k); });
  };
  return w;
}

// ---------- Kochi ----------
function coast(o) {
  const ind = o.cc === 'IN', warm = Math.abs(o.lat) < 32;
  const w = base(), b = new Bake();
  b.cyl(R, R * .985, 1, 56, '#1f98a6', 0, -1.12, 0, { var: .02, keep: 1 }); b.add(new T.CylinderGeometry(R * .985, R * .86, .7, 26, 2), '#d9b57c', 0, -1.45, 0, { jit: .3 }); b.add(new T.CylinderGeometry(R * .85, R * .62, .9, 26, 2), '#a87a55', 0, -2.25, 0, { jit: .3 });
  const arc = (r, k) => { const p = []; for (let i = 0; i <= 22; i++) { const a = 1.95 + i / 22 * 3.1; p.push([Math.cos(a) * r, Math.sin(a) * r]); } const [e, s] = [p[22], p[0]]; for (let i = 1; i < 12; i++) { const t = i / 12; p.push([e[0] + (s[0] - e[0]) * t + Math.sin(t * Math.PI) * k + Math.sin(t * 9) * .22, e[1] + (s[1] - e[1]) * t]); } return p; };
  b.poly(arc(5.47, 1.05), .75, '#ecd3a0', -.55); b.poly(arc(5.36, .4), .32, '#6fae4c', .1);
  const Y = .42;
  // tiled house with veranda
  const h = new Bake(); h.box(2, .16, 1.7, '#b0533a', 0, 0, 0); h.box(1.55, .85, 1.2, '#fff4dc', 0, .16, 0); const hip = (W, D, H, y, c) => h.add(new T.ConeGeometry(.7071, H, 4), c, 0, y + H / 2, 0, { r: [0, Math.PI / 4, 0], s: [1, 1, 1] }); h.gable(2.3, .75, 2, '#c4502f', 0, 1, 0); h.gable(2.0, .7, 1.05, '#d8623a', 0, 1.3, 0); [-.85, -.28, .28, .85].forEach(x => h.cyl(.045, .055, .85, 7, '#7c4a2e', x, .16, .74)); h.box(.3, .55, .04, '#2f7f73', 0, .16, .61); [-.5, .5].forEach(x => h.box(.28, .32, .04, '#5c7f8e', x, .38, .61, { glow: '#ffc067', th: .2, keep: 1 })); h.box(.04, .32, .3, '#5c7f8e', .79, .38, 0, { glow: '#ffc067', th: .3, keep: 1 });
  const hm = h.mesh(); hm.position.set(-3.1, Y, -.6); hm.rotation.y = .95; w.g.add(hm);
  // palms bend with the wind through the sway attribute
  const palm = (x, z, H, lean) => { const n = 7, dx = Math.cos(lean) * .07, dz = Math.sin(lean) * .07, o = { sway: .042, base: Y, phase: x + z }; let px = x, pz = z; for (let i = 0; i < n; i++) { b.cyl(.065 - i * .003, .085 - i * .003, H / n + .03, 6, i % 2 ? '#a37e58' : '#8f6b49', px, Y + H * i / n, pz, o); px += dx * i * .5; pz += dz * i * .5; }
    for (let k = 0; k < 9; k++) { const a = k * .698 + rnd(.3), g = new T.BufferGeometry(), P = []; const pt = i => { const t = i / 4, r = t * 1.25, wd = Math.sin((t * .85 + .12) * Math.PI) * .17; return [r, .28 * Math.sin(t * 2) - t * t * .75, wd]; }; for (let i = 0; i < 4; i++) { const p = pt(i), q = pt(i + 1); [1, -1].forEach(s => { const A = [p[0], p[1], 0], B = [q[0], q[1], 0], C = [q[0], q[1] - .07, s * q[2]], D = [p[0], p[1] - .07, s * p[2]]; P.push(...(s > 0 ? [...A, ...D, ...C, ...A, ...C, ...B] : [...A, ...C, ...D, ...A, ...B, ...C])); P.push(...(s > 0 ? [...A, ...C, ...D, ...A, ...B, ...C] : [...A, ...D, ...C, ...A, ...C, ...B])); }); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.add(g, k % 2 ? '#3f9148' : '#55a84f', px, Y + H, pz, { ...o, r: [0, a, 0], var: .16 }); }
    for (let k = 0; k < 4; k++) b.ball(.085, '#c98b3a', px + Math.cos(k * 1.6) * .13, Y + H - .1, pz + Math.sin(k * 1.6) * .13, { ...o, jit: 0 }); };
  if (warm) { palm(-1.85, -2.4, 3.1, 0); palm(-3.3, -2.9, 3.6, 2); palm(-4.65, -.9, 3, 2.6); palm(-4.2, 1.1, 3.4, 2.2); palm(-2.9, 2.6, 2.7, .6); palm(-1.75, 1.35, 3.3, .1); palm(-3.5, 3.3, 3.1, 1.6); }
  else [[-1.85, -2.6, 1.7], [-3.3, -2.9, 2.1], [-4.65, -.9, 1.8], [-4.3, 1.3, 2], [-2.9, 2.7, 1.6], [-3.6, 3.1, 1.9]].forEach(p => pine(b, ...p, Y));
  for (let i = 0; i < 12; i++) { const a = rnd(2.2, 4.9), r = rnd(3.4, 5); b.ball(rnd(.12, .24), pick(['#4d9440', '#5fa84a', '#e85d8a']), Math.cos(a) * r, Y + .06, Math.sin(a) * r); }
  [[-.55, -3.6], [-.2, 2.9], [.05, -2.2], [1, 4.6], [4.2, -2.7]].forEach(([x, z]) => { b.ball(rnd(.22, .4), '#7b7f86', x, .02, z); b.ball(rnd(.15, .25), '#8f949b', x + .3, 0, z + .15); });
  // jetty
  b.box(2.3, .07, .55, '#a5764c', -.25, .33, 0); for (let i = 0; i < 4; i++) [-.22, .22].forEach(d => b.cyl(.045, .045, 1, 6, '#7c5535', -.6 + i * .5, -.55, d)); b.cyl(.03, .04, 1.2, 6, '#4b4f57', .8, .4, -.2); b.box(.17, .2, .17, '#fff0c4', .8, 1.55, -.2, { glow: '#ffcf7a', th: .05 });
  halo(w, '#ffc66e', 1.8, .8, 1.65, -.2); lamp(w, '#ffb45c', 12, .8, 1.5, .1, 5); lamp(w, '#ffb45c', 8, -2, 1.2, .2, 4); w.g.add(b.mesh());
  // cantilevered fishing nets
  const net = (x, z, ry) => { const base = part(b => { [-.45, .45].forEach(d => { b.bar([0, -.5, d], [0, 1.1, d * .55], .05, '#6e4a30'); b.bar([-.8, .1, d], [0, 1.1, d * .55], .035, '#6e4a30'); }); b.bar([0, 1.08, -.4], [0, 1.08, .4], .05, '#5c3c26'); });
    const arm = part(b => { [-.3, .3].forEach(d => { b.bar([0, 0, d], [2.3, 1.35, 0], .035, '#8a5f3d'); b.bar([0, 0, d], [-1.35, 1, d], .035, '#8a5f3d'); b.bar([-1.35, 1, d], [2.3, 1.35, 0], .01, '#d8c9a8'); }); [-.3, 0, .3].forEach(d => b.ball(.12, '#6f7278', -1.35, .55, d));
      const c = [2.3, 1.35, 0]; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(s => { let l = c; for (let i = 1; i <= 5; i++) { const t = i / 5, p = [c[0] + s[0] * t * .95, c[1] - t * t * 1.25, s[1] * t * .95]; b.bar(l, p, .02, '#a87b50'); l = p; } }); });
    const gp = new T.PlaneGeometry(1.9, 1.9, 9, 9); gp.rotateX(-Math.PI / 2); const a = gp.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i) / .95, v = a.getZ(i) / .95; a.setY(i, -.45 * (1 - u * u) * (1 - v * v)); } const nm = new T.Mesh(gp, new T.MeshBasicMaterial({ color: '#f1e6c8', wireframe: true, transparent: true, opacity: .55 })); nm.position.set(2.3, .1, 0); arm.add(nm); arm.position.y = 1.08; base.add(arm); base.position.set(x, 0, z); base.rotation.y = ry; w.g.add(base); return arm; };
  const nets = ind ? [net(-.35, -1.75, .25), net(-.05, 1.75, -.35)] : []; let beam;
  if (!ind) { const lx = -1.15, lz = -2.75, m = part(b => { b.cyl(.62, .8, .35, 10, '#8a8d92', lx, .35, lz, { }); for (let i = 0; i < 5; i++) b.cyl(.42 - i * .045, .465 - i * .045, .6, 14, i % 2 ? '#2f6fb0' : '#fbf8f0', lx, .7 + i * .6, lz); b.cyl(.36, .36, .06, 14, '#33404f', lx, 3.7, lz); b.cyl(.2, .2, .36, 10, '#fff3c8', lx, 3.76, lz, { glow: '#ffe6a0', th: .1 }); b.add(new T.ConeGeometry(.32, .3, 12), '#2f6fb0', lx, 4.27, lz); }); w.g.add(m); halo(w, '#ffe6a0', 1.8, lx, 3.95, lz);
    beam = new T.Group(); beam.position.set(lx, 3.94, lz); [0, Math.PI].forEach(r => { const g = new T.ConeGeometry(.75, 5.5, 20, 1, true); g.translate(0, -2.75, 0); g.rotateZ(Math.PI / 2); const k = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#ffe9ae', transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); k.rotation.y = r; beam.add(k); }); w.g.add(beam); }
  // water surface
  const wg = new T.CircleGeometry(R - .01, 56, 0); const ring = new T.RingGeometry(.01, R - .02, 56, 16); ring.rotateX(-Math.PI / 2); wg.dispose();
  const wu = { a: { value: .05 } }, wm = new T.MeshStandardMaterial({ color: '#27aeb8', roughness: .28, flatShading: true });
  wm.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.wa = wu.a; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,wa; varying float vh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvh=sin(position.x*1.9-uTime*1.7)+sin(position.z*2.3+position.x*.8-uTime*1.3)*.7+sin(position.x*3.7-position.z*2.9-uTime*2.6)*.35; transformed.y+=vh*wa;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float wa; varying float vh;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.96,.95),smoothstep(1.15,1.75,vh)*smoothstep(.05,.13,wa));'); };
  const water = new T.Mesh(ring, wm); water.receiveShadow = true; w.g.add(water);
  const wave = (x, z, t) => (Math.sin(x * 1.9 - t * 1.7) + Math.sin(z * 2.3 + x * .8 - t * 1.3) * .7) * wu.a.value;
  // houseboat and canoe
  const boat = part(b => { if (!ind) { b.add(new T.CylinderGeometry(.34, .14, 1.8, 6, 4), '#f5f2ea', 0, .12, 0, { r: [0, 0, Math.PI / 2] }); b.box(1.6, .05, .6, '#a5713f', 0, .28, 0); b.cyl(.025, .035, 2.1, 5, '#6b4a33', .1, .3, 0); const f = P => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...P, ...P.slice(6), ...P.slice(3, 6), ...P.slice(0, 3)], 3)); return g; }; b.add(f([.05, .5, 0, .05, 2.3, 0, -.95, .5, .12]), '#ffffff', 0, 0, 0, { keep: 1 }); b.add(f([.16, .5, 0, .85, .45, .1, .16, 1.95, 0]), '#e8574a', 0, 0, 0, { keep: 1 }); return; } b.add(new T.CylinderGeometry(.42, .2, 2.5, 6, 6), '#5b3a26', 0, .12, 0, { r: [0, 0, Math.PI / 2], s: [1, 1, 1] }); b.box(2.1, .06, .74, '#8a5c38', 0, .3, 0); b.add(new T.CylinderGeometry(.43, .43, 1.6, 9, 1, false, 0, Math.PI), '#d8ae68', 0, .62, 0, { r: [0, 0, Math.PI / 2], s: [1, 1, 1] }); b.box(1.55, .36, .72, '#b98548', 0, .33, 0); [-.45, 0, .45].forEach(x => [-1, 1].forEach(s => b.box(.24, .2, .03, '#4d3b2c', x, .42, s * .37, { glow: '#ffb14e', th: .15 }))); b.ball(.07, '#ffd27a', 1.05, .72, 0, { glow: '#ffc05a', th: .05, jit: 0 }); });
  const can = part(b => { b.box(1, .12, .26, '#c0392b', 0, 0, 0); b.box(.85, .03, .18, '#f0d9a8', 0, .11, 0); b.cyl(.05, .09, .26, 6, '#f4f1e8', -.15, .12, 0); b.ball(.065, '#9a6544', -.15, .44, 0, { jit: 0 }); b.add(new T.ConeGeometry(.14, .08, 8), '#e2c37a', -.15, .53, 0); }); w.g.add(boat, can);
  const gulls = [0, 1, 2].map(() => { const m = part(b => { b.box(.3, .015, .08, '#fff', .14, 0, 0, { r: [0, 0, .3] }); b.box(.3, .015, .08, '#fff', -.14, 0, 0, { r: [0, 0, -.3] }); b.box(.06, .05, .2, '#eee', 0, -.04, 0); }); w.g.add(m); return m; });
  w.update = (t, wx) => {
    wu.a.value = .03 + Math.min(1, wx.wind / 75) * .16; wm.color.set('#27aeb8').lerp(new T.Color('#2f6f86'), Math.min(1, wx.cloud * .8));
    if (beam) { beam.rotation.y = t * .7; beam.children.forEach(k => { k.material.opacity = .2 * Math.max(0, U.uNight.value * 1.3 - .3); }); }
    nets.forEach((n, i) => { n.rotation.z = -.22 + Math.sin(t * .35 + i * 2) * .2 + (wx.wind > 45 ? .28 : 0); });
    const f = (m, x, z, ry, k) => { m.position.set(x, wave(x, z, t) + .02, z); m.rotation.set(wave(x, z + .5, t) * k, ry, (wave(x + .6, z, t) - wave(x - .6, z, t)) * .8); };
    f(boat, 3.35 + Math.sin(t * .07) * .3, .3 + Math.sin(t * .05) * 1.1, 1.35, 1); f(can, 3.1 + Math.cos(t * .09) * .5, 3.2, .5 + Math.sin(t * .1) * .3, 1.4);
    gulls.forEach((m, i) => { const a = t * .35 + i * 2.1; m.visible = wx.wind < 50 && U.uNight.value < .5; m.position.set(1.5 + Math.cos(a) * 2.6, 3.4 + i * .4 + Math.sin(t + i) * .2, Math.sin(a) * 2.6); m.rotation.y = -a; });
  };
  return w;
}

// ---------- Jaisalmer ----------
function desert(o) {
  const old = !['US', 'MX', 'AU', 'CL', 'PE', 'AR', 'ZA', 'NA', 'BW'].includes(o.cc);
  const w = base(), b = new Bake();
  plinth(b, '#ecc07c', [['#d99a56', .55, .98], ['#c27a45', .8, .85], ['#94573b', .9, .66]]);
  const G = '#e2ab5c', G2 = '#cf9348', G3 = '#f0c178';
  if (old) {
  // hill and fort
  b.add(new T.CylinderGeometry(2.35, 3.05, 1.05, 18, 3), '#d9a460', -1.1, .5, -2, { jit: .3 }); const F = 1.02;
  const bast = (x, z, h, r = .36) => { b.cyl(r * .9, r * 1.15, h, 12, G, x, F, z); b.cyl(r * 1.02, r * .95, .14, 12, G3, x, F + h, z); for (let i = 0; i < 7; i++) b.box(.1, .13, .09, G3, x + Math.cos(i * .9) * r * .85, F + h + .14, z + Math.sin(i * .9) * r * .85, { r: [0, -i * .9, 0] }); b.box(.09, .2, .05, '#6a4322', x, F + h * .6, z + r * 1.02, { glow: '#ff9d3d', th: .25 }); };
  const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .2; pts.push([-1.1 + Math.cos(a) * 1.95, -2 + Math.sin(a) * 1.75]); } pts.forEach((p, i) => { bast(p[0], p[1], 1.15 + (i % 2) * .2); const q = pts[(i + 1) % 9], L = Math.hypot(q[0] - p[0], q[1] - p[1]); b.box(L, .85, .2, G2, (p[0] + q[0]) / 2, F, (p[1] + q[1]) / 2, { r: [0, -Math.atan2(q[1] - p[1], q[0] - p[0]), 0] }); });
  const keep = (x, z, W, H, D) => { b.box(W, H, D, G, x, F, z); b.box(W + .1, .08, D + .1, G3, x, F + H, z); const n = Math.round(W / .32); for (let j = 0; j < Math.floor(H / .55); j++) for (let i = 0; i < n; i++) [1, -1].forEach(s => b.box(.13, .24, .04, '#7a4b25', x - W / 2 + W * (i + .5) / n, F + .3 + j * .55, z + s * D / 2, { glow: '#ffa94a', th: rnd(.15, .5), keep: 1 })); };
  keep(-1.5, -2.2, 1.3, 2.3, 1); keep(-.35, -1.9, .9, 1.7, .9); keep(-1.2, -1.2, .8, 1.2, .5); keep(-1.9, -2.7, .7, 2.8, .6);
  const dome = (x, y, z, r) => { [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(s => b.cyl(.03, .03, .32, 5, G3, x + s[0] * r * .7, y, z + s[1] * r * .7)); b.box(r * 2, .05, r * 2, G2, x, y + .32, z); b.add(new T.SphereGeometry(r * .85, 9, 5, 0, 6.283, 0, 1.571), G3, x, y + .37, z); b.cyl(.01, .02, .18, 4, '#fff0c0', x, y + .36 + r * .8, z); }; dome(-1.5, F + 2.38, -2.2, .3); dome(-.35, F + 1.78, -1.9, .26); dome(-1.9, F + 2.88, -2.7, .24);
  } else { // red rock country
    const band = (X, Y, ny) => ny > .7 ? '#d98a55' : ['#c65f38', '#d9774a', '#b9522f', '#e08d5c'][Math.floor(Y * 2.1) & 3];
    [[-1.6, -2.4, 1.75, 1.35, 3.1], [.9, -3, 1.05, .8, 4], [-3.5, -1.8, .85, .65, 1.9], [2.5, -2.3, .6, .42, 2.3]].forEach(([x, z, a, c, h]) => { b.add(new T.CylinderGeometry(c, a, h, 11, 6), '', x, h / 2, z, { jit: .3, fn: band }); b.add(new T.CylinderGeometry(a, a * 1.55, h * .28, 11, 1), '#cf7f4d', x, h * .13, z, { jit: .2 }); });
    [[-4.2, 1.7, 1.2], [2.6, 3.2, 1.4], [-.6, 1.1, 1], [4.2, .6, 1.1], [.6, 4.5, .9]].forEach(([x, z, h]) => { const c = '#4f8f54'; b.cyl(.13 * h, .15 * h, h, 8, c, x, 0, z); b.add(new T.SphereGeometry(.13 * h, 8, 4), c, x, h, z); [[-1, .4], [1, .55]].forEach(([d, y]) => { b.bar([x, h * y, z], [x + d * .32 * h, h * y, z], .07 * h, c); b.cyl(.07 * h, .07 * h, h * .36, 7, c, x + d * .32 * h, h * y - .03, z); }); });
  }
  // dunes
  [[3.4, -2.6, 1.7, .85], [4.1, -.6, 1.2, .55], [1.95, -3.9, 1.35, .5], [3.7, 2.3, 1.45, .5], [-4.1, 1.6, 1.1, .45]].forEach(([x, z, r, h]) => b.add(new T.SphereGeometry(1, 14, 6, 0, 6.283, 0, 1.571), '#f2cb88', x, -.04, z, { s: [r, h, r * .72], r: [0, rnd(1), 0], jit: .05, var: .03 }));
  // town houses
  const hv = (x, z, W, H, D, ry) => { const g = new Bake(); g.box(W, H, D, G, 0, 0, 0); g.box(W + .1, .1, D + .1, G3, 0, H, 0); g.box(W * .5, .4, .2, G3, 0, H * .52, D / 2 + .1); g.box(W * .36, .22, .03, '#7a4b25', 0, H * .52 + .09, D / 2 + .21, { glow: '#ffb050', th: .2, keep: 1 }); g.add(new T.CylinderGeometry(.16, .16, .05, 10, 1, false, 0, Math.PI), '#6b3f20', 0, .42, D / 2 + .01, { r: [Math.PI / 2, -Math.PI / 2, 0] }); g.box(.32, .42, .05, '#2d7c8c', 0, 0, D / 2 + .01); const m = g.mesh(); m.position.set(x, 0, z); m.rotation.y = ry; w.g.add(m); }; hv(-3.75, .2, 1.1, 1.2, 1, .5); hv(-2.5, .95, .95, .9, .85, .2); hv(1.75, -.45, 1, 1.05, .9, -.35);
  // camp
  const tent = (x, z, c, k) => { b.add(new T.ConeGeometry(.72 * k, .55 * k, 8), c, x, .78 * k, z); b.cyl(.68 * k, .66 * k, .5 * k, 8, '#fff3dc', x, 0, z); for (let i = 0; i < 8; i += 2) b.box(.2 * k, .5 * k, .03, c, x + Math.sin(i * .785 + .39) * .64 * k, 0, z + Math.cos(i * .785 + .39) * .64 * k, { r: [0, i * .785 + .39, 0] }); b.box(.26, .38 * k, .05, '#5a2e1e', x, 0, z + .65 * k, { glow: '#ff9430', th: .15 }); b.cyl(.012, .012, .35, 4, '#7c4a2a', x, 1.03 * k, z); b.box(.22, .13, .01, '#e2403c', x + .11, 1.24 * k, z, { sway: .06, base: 1, keep: 1 }); };
  if (old) tent(-1.55, 3.1, '#d6455a', 1); if (old) { tent(.05, 3.75, '#f0912e', .85); tent(-2.75, 3.7, '#2b8c9a', .7); }
  b.cyl(.2, .24, .07, 9, '#7a5a44', -.75, 0, 2.55); [0, 1, 2].forEach(i => b.bar([-.75 + Math.cos(i * 2.1) * .17, .05, 2.55 + Math.sin(i * 2.1) * .17], [-.75, .3, 2.55], .03, '#5b3a28')); b.add(new T.ConeGeometry(.12, .34, 6), '#f0a24a', -.75, .26, 2.55, { glow: '#ff7a1e', th: .1, jit: .05 });
  // trees, well, cactus-free scrub
  const tree = (x, z, h) => { b.bar([x, 0, z], [x + .08, h * .6, z], .05, '#7a5a3e'); b.bar([x + .05, h * .4, z], [x - .3, h * .75, z + .1], .03, '#7a5a3e'); for (let i = 0; i < 5; i++) b.ball(h * .2, pick(['#7f9a4a', '#6c8a42']), x + rnd(-.4, .4), h * rnd(.72, .95), z + rnd(-.35, .35), { s: [1.3, .55, 1.3], sway: .03, base: .4, phase: x }); }; tree(2.85, .55, 1.5); tree(-4.55, -.75, 1.3); tree(1.55, 4.3, 1.25);
  b.cyl(.36, .38, .32, 12, '#c98a48', .75, 0, .75); b.cyl(.27, .27, .02, 12, '#3a8fa5', .75, .31, .75, { keep: 1 }); [-.33, .33].forEach(d => b.box(.06, .85, .06, '#7a5230', .75 + d, 0, .75)); b.box(.85, .06, .06, '#7a5230', .75, .85, .75);
  for (let i = 0; i < 16; i++) { const a = rnd(6.28), r = rnd(2.6, 5.2), z = Math.sin(a) * r; if (z > 0) b.ball(rnd(.06, .13), pick(['#a99a55', '#c08a55', '#93934d']), Math.cos(a) * r, .04, z); }
  w.g.add(b.mesh()); lamp(w, '#ff7f2a', 14, -.75, .7, 2.6, 5); halo(w, '#ff8f3a', 2, -.75, .4, 2.6); if (old) { lamp(w, '#ffa044', 26, -1.1, 2, .2, 5.5); halo(w, '#ffb055', 3.4, -1.3, 2.4, -1.2); }
  const camel = c => part(b => { b.box(.62, .26, .26, '#c68e55', 0, .5, 0); b.ball(.19, '#c68e55', -.02, .78, 0, { jit: 0, s: [1, .9, .8] }); b.box(.36, .08, .3, c, 0, .82, 0, { keep: 1 }); b.box(.34, .22, .29, c, 0, .6, 0, { keep: 1 }); b.bar([.28, .62, 0], [.5, .72, 0], .065, '#c68e55'); b.bar([.5, .7, 0], [.56, 1.08, 0], .055, '#c68e55'); b.box(.25, .13, .13, '#b87f48', .63, 1.04, 0); [[-.23, -.09], [.23, -.09], [-.23, .09], [.23, .09]].forEach(p => b.box(.065, .5, .065, '#a97442', p[0], 0, p[1])); b.bar([-.3, .62, 0], [-.38, .4, 0], .02, '#8d5e35'); });
  const cam = (old ? ['#d6394f', '#2a8fa0', '#f0a42e'] : []).map(c => { const m = camel(c); w.g.add(m); return m; });
  w.update = t => { cam.forEach((m, i) => { const a = -t * .045 - i * .27 + 1.2, x = 2.35 + Math.cos(a) * 1.35, z = 2.1 + Math.sin(a) * 1.25; m.position.set(x, Math.abs(Math.sin(t * 2.2 + i)) * .035 + .02, z); m.rotation.y = Math.PI / 2 - a; }); };
  return w;
}
// ---------- Countryside ----------
function country(o) {
  const w = base(), b = new Bake();
  plinth(b, '#86b552', [['#7d5a3c', .6, .97], ['#9a6b45', .8, .86], ['#6e5145', .9, .66]]);
  const hill = (x, z, r, h, c) => b.add(new T.SphereGeometry(1, 16, 7, 0, 6.283, 0, 1.571), c, x, -.05, z, { s: [r, h, r * .8], jit: .04, var: .05 }); hill(-2.7, -2.9, 1.9, 1.15, '#76a848'); hill(-.2, -3.7, 1.6, .8, '#8fbf5c'); hill(2.6, -3, 1.7, .7, '#79ac4b');
  // lane, fields
  const L = []; for (let i = 0; i <= 14; i++) { const t = i / 14, z = -1.6 + t * 7, x = -.9 + Math.sin(t * 3.4) * 1.1; L.push([x, Math.min(z, Math.sqrt(R * R - x * x) - .04)]); } b.poly([...L.map(p => [p[0] - .26, p[1]]), ...L.slice().reverse().map(p => [p[0] + .26, p[1]])], .035, '#d9c394', 0);
  const field = (x, z, W, D, c, c2, h) => { b.box(W, .05, D, '#8a6a42', x, 0, z); const n = Math.round(W / .24); for (let i = 0; i < n; i++) b.box(.13, h, D - .14, i % 2 ? c : c2, x - W / 2 + (i + .5) * W / n, .05, z, { sway: .25, base: .05 }); }; field(3.05, 1.35, 2.7, 1.7, '#e8bf45', '#dcae36', .32); field(2.35, 3.35, 2.1, 1.5, '#5d9c3f', '#6fae4c', .2); field(-3.45, 2.35, 1.9, 1.6, '#9a7ad0', '#8565c0', .24);
  // farmhouse, barn
  const bld = (x, z, W, H, D, c, rf, ry, barn) => { const g = new Bake(); g.box(W, H, D, c, 0, 0, 0); g.gable(W + .3, .62, D + .35, rf, 0, H, 0); g.box(.36, .55, .04, barn ? '#fff6e6' : '#3f6d8a', 0, 0, D / 2 + .01); [-1, 1].forEach(k => g.box(.26, .28, .04, '#54718a', k * W * .33, H * .5, D / 2 + .01, { glow: '#ffc067', th: .2, keep: 1 })); g.box(.04, .28, .28, '#54718a', W / 2 + .01, H * .5, 0, { glow: '#ffc067', th: .35, keep: 1 }); if (!barn) g.box(.22, .5, .22, '#b06a4c', W * .28, H + .3, -.1); const m = g.mesh(); m.position.set(x, 0, z); m.rotation.y = ry; w.g.add(m); }; bld(-2.75, .1, 1.6, 1, 1.15, '#fff3dc', '#b8503a', .3); bld(1.5, -1.1, 1.7, 1.15, 1.2, '#b5402f', '#5c6672', -.25, 1); b.cyl(.36, .36, 1.9, 12, '#c4cbd1', 2.95, 0, -1.4); b.add(new T.SphereGeometry(.36, 12, 5, 0, 6.283, 0, 1.571), '#9aa5ae', 2.95, 1.9, -1.4);
  // windmill tower
  const mx = -.55, mz = -2.6; b.cyl(.36, .62, 2.6, 10, '#f7f0e0', mx, .3, mz); b.add(new T.ConeGeometry(.48, .55, 10), '#8a4a36', mx, 3.17, mz); b.box(.24, .42, .05, '#6b4a33', mx, .55, mz + .58);
  const oak = (x, z, h) => { b.cyl(.06, .1, h * .5, 6, '#6b4a33', x, 0, z); for (let i = 0; i < 6; i++) b.ball(h * rnd(.2, .27), pick(LEAF[season(o)]), x + rnd(-.22, .22) * h, h * rnd(.55, .92), z + rnd(-.22, .22) * h, { sway: .02, base: .4, phase: x }); }; [[-4.4, -.9, 1.5], [-3.9, 1, 1.1], [.55, 1.3, 1.3], [4.4, -.7, 1.5], [-1.9, 4.5, 1.2], [.7, 4.8, 1.05], [-4.1, -2.2, 1.3], [3.8, -2.4, 1.2]].forEach(p => oak(...p));
  for (let i = 0; i < 9; i++) { const x = -2.2 + i * .28; b.box(.05, .3, .05, '#f4eee0', x - .6, 0, 1.25); } b.box(2.3, .04, .03, '#f4eee0', -1.68, .2, 1.25);
  [[.35, 2.2], [.8, 2.5]].forEach(([x, z]) => b.add(new T.CylinderGeometry(.19, .19, .3, 11), '#e6c25c', x, .2, z, { r: [0, 0, Math.PI / 2] }));
  w.g.add(b.mesh()); lamp(w, '#ffb45c', 12, -2.4, 1, 1.3, 5); lamp(w, '#ffb45c', 7, 1.2, 1, .1, 4); halo(w, '#ffc070', 1.8, -2.5, .8, .9);
  const sail = part(b => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4, c = Math.cos(a), s = Math.sin(a); b.bar([0, 0, 0], [c * 1.45, s * 1.45, 0], .035, '#6b4a33'); b.box(.95, .3, .02, '#fffaf0', c * .92 - s * .17, s * .92 + c * .17 - .15, .01, { r: [0, 0, a], keep: 1 }); } b.ball(.09, '#6b4a33', 0, 0, .03, { jit: 0 }); }); sail.position.set(mx, 2.75, mz + .56); w.g.add(sail);
  const sheep = [0, 1, 2, 3].map(() => { const m = part(b => { b.ball(.17, '#fdfaf2', 0, .24, 0, { s: [1.25, .95, 1] }); b.box(.12, .13, .11, '#3a3338', .23, .22, 0); [[-.1, -.07], [.1, -.07], [-.1, .07], [.1, .07]].forEach(p => b.box(.04, .12, .04, '#3a3338', p[0], 0, p[1])); }); w.g.add(m); return m; });
  const puff = [...Array(5)].map(() => { const m = new T.Sprite(new T.SpriteMaterial({ map: dot, color: '#f2f3f7', transparent: true, depthWrite: false })); w.g.add(m); return m; });
  let rot = 0, last = 0;
  w.update = (t, wx) => { puff.forEach((m, i) => { const k = (t * .17 + i / 5) % 1; m.visible = wx.t != null && wx.t < 17; m.position.set(-2.3 + U.uWind.value.x * k * 2.4, 1.85 + k * 1.5, -.1 + U.uWind.value.y * k * 2.4); m.scale.setScalar(.25 + k * .9); m.material.opacity = .55 * (1 - k); }); const dt = Math.min(.1, Math.max(0, t - last)); last = t; rot += dt * wx.wind * .055; sail.rotation.z = -rot; sheep.forEach((m, i) => { const a = t * .05 + i * 1.6; m.position.set(-1.75 + Math.cos(a) * (.5 + i * .12), 0, 2.4 + Math.sin(a) * (.5 + i * .1)); m.rotation.y = -a - Math.PI / 2; }); };
  return w;
}
const make = { city, mount, coast, desert, country }, build = {}; for (const k in make) build[k] = o => details(make[k](o), o, k);
window.WORLDS = { build, U, season };
