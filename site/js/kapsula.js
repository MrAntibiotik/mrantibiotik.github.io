/* Kapsula — 3D-лого Mr Antibiotik (капсула) на чистому WebGL, без бібліотек.
   Kapsula.mount(canvas, {particles, gyro, interactive, idle, fps, onFail}) -> {burst(), open(on), splash(ms), destroy(), info}
   Що вміє: повільне обертання, нахил за курсором/пальцем/гіроскопом, розкручування пальцем з інерцією,
   розсипання на частинки (дотик), відкриття навпіл з гранулами (утримання). */
(function () {
  'use strict';
  const L = 0.78, R = 0.43, TH = 0.035, TANH = 0.5, CAM = 4.2, BASE_ROLL = 0.61; // 35°: як у лого — темна половина зліва внизу, помаранчева справа вгорі

  const VS_Q = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS_Q = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform mat3 uR; uniform float uSep, uShow, uPx, uZoom, uRim;
const float L=${L.toFixed(3)}, R=${R.toFixed(3)}, TH=${TH.toFixed(3)}, TANH=${TANH.toFixed(2)}, CAM=${CAM.toFixed(2)};
float cap(vec3 q,float r){q.x-=clamp(q.x,-L,L);return length(q)-r;}
vec3 hit; // x: відстань, y: матеріал, z: сире значення капсули (для внутрішньої поверхні)
float map(vec3 p){
  vec3 q=p*uR;
  vec3 a=q+vec3(uSep,0.,0.); float ca=cap(a,R); float da=max(max(ca,-ca-2.*TH),a.x);
  vec3 b=q-vec3(uSep,0.,0.); float cb=cap(b,R*1.035); float db=max(max(cb,-cb-2.*TH),-b.x);
  if(da<db){hit=vec3(da,0.,ca);return da;} hit=vec3(db,1.,cb);return db;
}
vec3 nrm(vec3 p){vec2 e=vec2(.0008,-.0008);
  return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
vec3 env(vec3 d){
  vec3 c=mix(vec3(.02,.016,.013),vec3(.16,.12,.10),clamp(d.y*.5+.5,0.,1.));
  c+=vec3(1.5,1.4,1.3)*smoothstep(.45,.7,d.y)*smoothstep(.75,.35,abs(d.x+.15))*.9;      // софтбокс зверху
  c+=vec3(1.3,.55,.32)*smoothstep(.55,.9,d.x)*smoothstep(.6,.1,abs(d.y))*.7;             // теплий бік
  c+=vec3(.5,.45,.4)*smoothstep(.6,.95,-d.x)*smoothstep(.5,0.,abs(d.y-.1))*.35;
  return c;
}
vec3 shade(vec3 p,vec3 rd,vec3 h,float pw){
  vec3 n=nrm(p); map(p); h=hit; vec3 q=p*uR;
  bool inner=h.z<-TH;
  float g=clamp(q.y/R*.5+.5,0.,1.);
  vec3 cD=mix(vec3(.035,.028,.024),vec3(.10,.085,.075),g), cO=mix(vec3(.42,.08,.04),vec3(.78,.24,.14),g);
  float m=uSep<.01&&!inner?smoothstep(-pw,pw,q.x):h.y;                                     // плавний (згладжений) перехід кольору на шві
  vec3 base=mix(cD,cO,m);
  if(inner) base=mix(base,vec3(.55,.5,.45),.35);
  vec3 L1=normalize(vec3(-.5,.8,.6)), L2=normalize(vec3(.8,.15,-.55));
  float nv=max(dot(n,-rd),0.), dif=max(dot(n,L1),0.);
  vec3 col=base*(dif*1.1+mix(.08,.3,n.y*.5+.5));
  float fr=.04+.96*pow(1.-nv,5.);
  vec3 rf=env(reflect(rd,n));
  col+=rf*(inner?.06:mix(.08,1.,fr));
  col+=vec3(1.)*pow(max(dot(n,normalize(L1-rd)),0.),inner?8.:110.)*(inner?.05:1.3);
  col+=vec3(1.,.42,.25)*pow(max(dot(n,L2),0.),2.)*.35*mix(.6,1.,m);
  if(!inner) col+=vec3(.95,.9,.84)*pow(1.-nv,2.2)*uRim;                                  // світлий контур (для маленького лого)
  if(!inner&&uSep<.01) col*=mix(.35,1.,smoothstep(.0,.014+pw,abs(q.x)));                  // шов
  return col;
}
void main(){
  vec2 uv=(2.*gl_FragCoord.xy-uRes)/uRes.y;
  vec3 ro=vec3(0.,0.,CAM), rd=normalize(vec3(uv*TANH/uZoom,-1.));
  float br=L+R+uSep+.08, b=dot(ro,rd), c=dot(ro,ro)-br*br, h=b*b-c;
  if(h<0.){gl_FragColor=vec4(0.);return;}
  h=sqrt(h); float t=max(-b-h,0.), t1=-b+h, md=1e9, mt=t; bool ok=false;
  for(int i=0;i<96;i++){
    float d=map(ro+rd*t);
    if(d<md){md=d;mt=t;}
    if(d<.0004*t){ok=true;break;}
    t+=d; if(t>t1)break;
  }
  float px=uPx*mt*1.4, a=1.;
  if(!ok){ if(md>px){gl_FragColor=vec4(0.);return;} a=1.-md/px; t=mt; }
  vec3 col=shade(ro+rd*t,rd,hit,uPx*t*1.2);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);                                       // ACES
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  a*=uShow; gl_FragColor=vec4(col*a,a);
}`;

  const VS_P = `
precision highp float;
attribute vec3 aP, aD; attribute vec2 aK;
uniform mat3 uR; uniform vec2 uRes; uniform float uE, uMode, uT, uClose, uPass, uSz, uZoom;
varying vec3 vC; varying float vA, vM;
const float TANH=${TANH.toFixed(2)}, CAM=${CAM.toFixed(2)};
void main(){
  vec3 w; float a=1.;
  if(uMode<.5){                                    // розсипання: точки поверхні летять назовні
    float e=uE*(.45+aK.y*.5);
    vec3 l=aP+aD*e;
    float s=e*(aK.y*2.-1.)*2.2, cs=cos(s), sn=sin(s);
    l.yz=mat2(cs,-sn,sn,cs)*l.yz;
    w=uR*l; a=smoothstep(0.,.08,uE);
    vC=aK.x<.5?mix(vec3(.55,.48,.42),vec3(1.,.93,.85),uE):mix(vec3(1.,.42,.25),vec3(1.,.8,.6),uE*.6);
  } else if(uMode>1.5){                            // нікнейм: частинки виходять з капсули, шикуються в напис, потім втягуються назад
    float k=clamp(uE*1.35-aK.y*.35,0.,1.); k=k*k*(3.-2.*k);
    vec3 st=uR*(aP*.18);
    vec3 side=normalize(vec3(aK.y-.5,.35,aK.x-.5)+1e-3);
    w=mix(st,aD,k)+side*sin(k*3.1416)*(.35+aK.y*.5);
    a=smoothstep(0.,.25,uE);
    float hx=fract(aK.x*7.13);
    vC=mix(vec3(1.,.94,.86),vec3(1.,.55,.36),step(.55,hx)*.85);
  } else {                                         // гранули: висипаються зі щілини
    float per=1.7, st=uT-aK.y*per;
    float life=mod(st,per), born=uT-life;
    if(st<0.||born>uClose){gl_Position=vec4(9.);gl_PointSize=0.;return;}
    vec3 v=uR*aD;
    w=uR*aP+v*life+vec3(0.,-1.9,0.)*life*life*.5;
    a=smoothstep(0.,.12,life)*(1.-smoothstep(per*.6,per,life));
    vC=aK.x<.5?vec3(.97,.93,.86):vec3(1.,.55,.35);
  }
  if((uPass<.5&&w.z>0.)||(uPass>.5&&w.z<=0.)){gl_Position=vec4(9.);gl_PointSize=0.;return;}
  float z=CAM-w.z;
  gl_Position=vec4(w.x/z/TANH*uZoom*uRes.y/uRes.x,w.y/z/TANH*uZoom,0.,1.);
  gl_PointSize=uSz*uRes.y*.5/TANH*uZoom/z*(uMode<.5?(.6+aK.y*.8):uMode>1.5?(.85+aK.y*.3):(.8+aK.y*.5));
  vA=a; vM=uMode;
}`;
  const FS_P = `
precision mediump float;
varying vec3 vC; varying float vA, vM;
void main(){
  vec2 c=gl_PointCoord*2.-1.; c.y=-c.y; float r=dot(c,c);
  if(r>1.)discard;
  if(vM<.5||vM>1.5){ float g=pow(1.-r,vM>1.5?1.2:2.); gl_FragColor=vec4(vC*g*vA,g*vA*(vM>1.5?.95:.8)); }
  else { vec3 n=vec3(c,sqrt(1.-r)); float d=max(dot(n,normalize(vec3(-.5,.7,.6))),0.);
    vec3 col=vC*(.25+d*.9)+pow(max(n.z,0.),24.)*.25; float a=smoothstep(1.,.8,r)*vA; gl_FragColor=vec4(col*a,a); }
}`;

  function sh(gl, t, s) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  function prog(gl, v, f) { const p = gl.createProgram(); gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
  function rnd(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  function surfacePoints(n) {
    const r = rnd(7), d = new Float32Array(n * 8), cyl = 4 * L / (4 * L + 4 * R);
    for (let i = 0; i < n; i++) {
      let x, y, z, nx, ny, nz;
      if (r() < cyl) { const a = r() * 6.2832; x = (r() * 2 - 1) * L; ny = Math.cos(a); nz = Math.sin(a); nx = 0; y = ny * R; z = nz * R; }
      else { const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u); nx = u; ny = s * Math.cos(a); nz = s * Math.sin(a); x = nx * R + (nx < 0 ? -L : L); y = ny * R; z = nz * R; }
      const o = i * 8; d[o] = x; d[o + 1] = y; d[o + 2] = z;
      d[o + 3] = nx * .9 + (r() * 2 - 1) * .7; d[o + 4] = ny * .9 + (r() * 2 - 1) * .7 + .15; d[o + 5] = nz * .9 + (r() * 2 - 1) * .7;
      d[o + 6] = x < 0 ? 0 : 1; d[o + 7] = r();
    }
    return d;
  }
  function granules(n) {
    const r = rnd(11), d = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.2832, rr = Math.sqrt(r()) * R * .75, o = i * 8;
      d[o] = (r() * 2 - 1) * .08; d[o + 1] = Math.cos(a) * rr; d[o + 2] = Math.sin(a) * rr;
      d[o + 3] = (r() * 2 - 1) * .35; d[o + 4] = Math.cos(a) * (.4 + r() * .6) + .25; d[o + 5] = Math.sin(a) * (.4 + r() * .6);
      d[o + 6] = r() < .78 ? 0 : 1; d[o + 7] = r();
    }
    return d;
  }

  const ease = { out: t => 1 - Math.pow(1 - t, 3), io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mount(cv, o) {
    o = Object.assign({ zoom: 1, rim: 0, particles: true, gyro: false, interactive: true, idle: .35, fps: 60, maxDpr: 2, onFail: null }, o || {});
    let gl;
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); } catch (e) {}
    if (!gl) { o.onFail && o.onFail('webgl'); return null; }
    let PQ, PP;
    try { PQ = prog(gl, VS_Q, FS_Q); if (o.particles) PP = prog(gl, VS_P, FS_P); } catch (e) { console.warn('Kapsula', e); o.onFail && o.onFail('shader'); return null; }
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const U = n => gl.getUniformLocation(PQ, n), uq = { res: U('uRes'), R: U('uR'), sep: U('uSep'), show: U('uShow'), px: U('uPx'), zoom: U('uZoom'), rim: U('uRim') };
    let uP, bufS, bufG, NS = 0, NG = 0;
    if (PP) {
      const V = n => gl.getUniformLocation(PP, n);
      uP = { R: V('uR'), res: V('uRes'), E: V('uE'), mode: V('uMode'), T: V('uT'), close: V('uClose'), pass: V('uPass'), sz: V('uSz'), zoom: V('uZoom') };
      const s = surfacePoints(NS = o.points || 2200), g = granules(NG = 260);
      bufS = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufS); gl.bufferData(gl.ARRAY_BUFFER, s, gl.STATIC_DRAW);
      bufG = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufG); gl.bufferData(gl.ARRAY_BUFFER, g, gl.STATIC_DRAW);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const S = { te: 0, roll: 0, yaw: o.roll ? .35 : .5, pitch: 0, vy: 0, vp: 0, tx: 0, ty: 0, ttx: 0, tty: 0, e: 0, show: 1, sep: 0, sepT: 0, gT: -1, gClose: 1e9, spin: 0, tw: [] };
    // якість: на звичайних моніторах (DPR 1) малюємо з запасом — 1.5× — щоб краї й шов були гладкі; знижуємо, лише якщо стабільно гальмує, і повертаємо назад
    const baseDpr = Math.min(devicePixelRatio || 1, o.maxDpr), SMAX = Math.min(1.5, 2.5 / baseDpr);
    let scale = SMAX, W = 0, H = 0, alive = true, vis = true, raf = 0, last = 0, acc = 0, frames = 0, slow = 0, still = reduced();
    const info = { scale: 1, fps: 0, mode: still ? 'static' : 'live' };

    function resize() {
      const r = cv.getBoundingClientRect(), d = baseDpr * scale;
      const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
      if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; }
    }
    function rot() {
      const y = S.yaw + S.tx, p = S.pitch + S.ty, c = BASE_ROLL;
      const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(c), sr = Math.sin(c);
      // R = Rx(p)·Ry(y)·Rz(c), стовпцями (column-major) для GLSL
      const Rz = [cr, sr, 0, -sr, cr, 0, 0, 0, 1], Ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Rx = [1, 0, 0, 0, cp, sp, 0, -sp, cp];
      const m = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += A[k * 3 + j] * B[i * 3 + k]; o[i * 3 + j] = s; } return o; };
      if (!o.roll) return new Float32Array(m(Rx, m(Ry, Rz)));
      const ca = Math.cos(S.roll), sa = Math.sin(S.roll), Ra = [1, 0, 0, 0, ca, sa, 0, -sa, ca];   // обертання навколо власної осі капсули
      return new Float32Array(m(Rx, m(Ry, m(Rz, Ra))));
    }
    function attrs(buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const a = n => gl.getAttribLocation(PP, n), P = a('aP'), D = a('aD'), K = a('aK');
      gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(D); gl.vertexAttribPointer(D, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(K); gl.vertexAttribPointer(K, 2, gl.FLOAT, false, 32, 24);
    }
    function points(M, pass, now) {
      gl.useProgram(PP); gl.uniformMatrix3fv(uP.R, false, M); gl.uniform2f(uP.res, W, H); gl.uniform1f(uP.pass, pass); gl.uniform1f(uP.zoom, o.zoom);
      if (S.e > .001 && S.e < 1.5) { attrs(bufS); gl.uniform1f(uP.mode, 0); gl.uniform1f(uP.E, S.e); gl.uniform1f(uP.sz, .028); gl.drawArrays(gl.POINTS, 0, NS); }
      if (S.te > .001 && bufT) { attrs(bufT); gl.uniform1f(uP.mode, 2); gl.uniform1f(uP.E, S.te); gl.uniform1f(uP.sz, .024); gl.drawArrays(gl.POINTS, 0, NT); }
      if (S.gT >= 0) { attrs(bufG); gl.uniform1f(uP.mode, 1); gl.uniform1f(uP.T, (now - S.gT) / 1000); gl.uniform1f(uP.close, S.gClose === 1e9 ? 1e9 : (S.gClose - S.gT) / 1000); gl.uniform1f(uP.sz, .05); gl.drawArrays(gl.POINTS, 0, NG); }
    }
    function draw(now) {
      resize(); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const M = rot();
      if (PP) points(M, 0, now);
      if (S.show > .002) {
        gl.useProgram(PQ); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        for (let i = 0; i < 4; i++) try { gl.disableVertexAttribArray(i); } catch (e) {}
        const A = gl.getAttribLocation(PQ, 'a'); gl.enableVertexAttribArray(A); gl.vertexAttribPointer(A, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(uq.res, W, H); gl.uniformMatrix3fv(uq.R, false, M); gl.uniform1f(uq.sep, S.sep); gl.uniform1f(uq.show, S.show); gl.uniform1f(uq.px, 2 * TANH / o.zoom / H); gl.uniform1f(uq.zoom, o.zoom); gl.uniform1f(uq.rim, o.rim);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (PP) points(M, 1, now);
      o.onFrame && o.onFrame(now);
    }
    function tween(key, to, ms, fn, delay) { S.tw.push({ key, from: null, to, ms, fn: fn || ease.io, t0: performance.now() + (delay || 0) }); kick(); }
    function step(now) {
      const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
      {
        if (!drag) { if (o.roll) { S.roll += ((still ? 0 : o.idle) + S.spin) * dt; S.yaw = .35 + Math.sin(now / 2600) * .25; } else S.yaw += ((still ? 0 : o.idle) + S.spin) * dt; S.yaw += S.vy * dt; S.vy *= Math.pow(.04, dt); S.spin *= Math.pow(.15, dt); S.pitch += S.vp * dt; S.vp *= Math.pow(.04, dt); S.pitch *= Math.pow(.35, dt); }
        S.tx += (S.ttx - S.tx) * Math.min(1, dt * 5); S.ty += (S.tty - S.ty) * Math.min(1, dt * 5);
      }
      S.sep += (S.sepT - S.sep) * Math.min(1, dt * (S.sepT > S.sep ? 7 : 9));
      S.tw = S.tw.filter(t => { if (now < t.t0) return true; if (t.from === null) t.from = S[t.key]; const k = Math.min(1, (now - t.t0) / t.ms); S[t.key] = t.from + (t.to - t.from) * t.fn(k); return k < 1; });
      if (S.gT >= 0 && S.gClose !== 1e9 && now - S.gClose > 1800) S.gT = -1;
    }
    let lastDraw = 0;
    function loop(now) {
      raf = 0; if (!alive) return;
      const minGap = 1000 / o.fps - 2;
      if (now - lastDraw >= minGap) {
        const t0 = performance.now(); step(now); draw(now); lastDraw = now;
        // адаптивна якість: якщо кадри повільні — зменшуємо роздільність
        acc += now - (loop.p || now); loop.p = now; frames++;
        if (frames >= 45) { const avg = acc / frames, tgt = 1000 / Math.min(o.fps, 60); info.fps = Math.round(1000 / avg); if (document.hidden) {} else if (avg > tgt * 1.6 && scale > .6) { scale = Math.max(.6, scale * .85); } else if (avg < tgt * 1.2 && scale < SMAX) { scale = Math.min(SMAX, scale * 1.12); } else if (avg > 70 && scale <= .6) { slow++; if (slow > 3) { still = true; info.mode = 'static(slow)'; } } info.scale = +scale.toFixed(2); acc = 0; frames = 0; }
        void t0;
      }
      if (vis && ((o.busy && o.busy()) || !still || busy || drag || Math.abs(S.vy) > .02 || Math.abs(S.vp) > .02 || S.spin > .05 || S.tw.length || S.e > 0 || S.gT >= 0 || Math.abs(S.sep - S.sepT) > .001)) raf = requestAnimationFrame(loop);
      else loop.p = 0;
    }
    function kick() { if (!raf && alive && vis) { last = 0; raf = requestAnimationFrame(loop); } }

    // --- нікнейм із частинок: точки тексту в площині екрана (світові координати) ---
    let bufT = null, NT = 0;
    function textBuffer() {
      const nick = o.nick || 'MR ANTIBIOTIK', asp = W / H || 1;
      const lines = asp < 1.25 && nick.includes(' ') ? nick.split(' ') : [nick];
      const c = document.createElement('canvas'), x = c.getContext('2d'), fs = 120;
      x.font = `800 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`;
      const tw = Math.max(...lines.map(l => x.measureText(l).width)), lh = fs * 1.05;
      c.width = Math.ceil(tw + 20); c.height = Math.ceil(lh * lines.length + 20);
      x.font = `800 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      lines.forEach((l, i) => x.fillText(l, c.width / 2, 10 + lh * (i + .5)));
      const im = x.getImageData(0, 0, c.width, c.height).data, pts = [];
      const zt = .55, dist = CAM - zt, halfW = dist * TANH / o.zoom * asp * .8, halfH = dist * TANH / o.zoom * .42;
      const sc = Math.min(2 * halfW / c.width, 2 * halfH / c.height);
      let step = 3; for (;;) { pts.length = 0; for (let y = 0; y < c.height; y += step) for (let xx = 0; xx < c.width; xx += step) if (im[(y * c.width + xx) * 4 + 3] > 140) pts.push(xx, y); if (pts.length / 2 <= 2600 || step > 8) break; step++; }
      NT = pts.length / 2;
      const src = surfacePoints(NT), d = new Float32Array(NT * 8), r = rnd(5);
      for (let i = 0; i < NT; i++) {
        const o8 = i * 8, j = (r() - .5) * step * sc * .5;
        d[o8] = src[o8]; d[o8 + 1] = src[o8 + 1]; d[o8 + 2] = src[o8 + 2];
        d[o8 + 3] = (pts[i * 2] - c.width / 2) * sc + j; d[o8 + 4] = -(pts[i * 2 + 1] - c.height / 2) * sc + j; d[o8 + 5] = zt + (r() - .5) * .04;
        d[o8 + 6] = pts[i * 2] / c.width; d[o8 + 7] = r();
      }
      bufT = bufT || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufT); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    }

    // --- дії ---
    let busy = false;
    function burst() {
      if (!PP || busy || S.sep > .05) { S.spin += 9; kick(); return; }
      busy = true;
      let txt = o.nick !== false; if (txt) { try { textBuffer(); } catch (e) { txt = false; } }
      tween('e', 1, 750, ease.out); tween('show', 0, 160, ease.out);
      if (txt) {   // напис тримається ~1 с, потім усе втягується в капсулу
        tween('te', 1, 1000, ease.io, 120);
        tween('te', 0, 950, ease.io, 2200); tween('e', 0, 1000, ease.io, 2150); tween('show', 1, 260, ease.io, 2950);
        setTimeout(() => { busy = false; S.e = 0; S.te = 0; }, 3300);
      } else {
        tween('e', 0, 1000, ease.io, 1100); tween('show', 1, 260, ease.io, 1900);
        setTimeout(() => { busy = false; S.e = 0; }, 2200);
      }
    }
    function open(on) {
      if (!PP || busy) return;
      if (on) { S.sepT = .4; S.gT = performance.now(); S.gClose = 1e9; }
      else { S.sepT = 0; if (S.gT >= 0) S.gClose = performance.now(); }
      kick();
    }
    function splash(ms) {
      if (!PP) return; busy = true; S.e = 1; S.show = 0; S.spin = 6;
      tween('e', 0, ms || 1100, ease.io); tween('show', 1, 300, ease.io, (ms || 1100) - 250);
      setTimeout(() => { busy = false; S.e = 0; }, (ms || 1100) + 80); kick();
    }

    // --- взаємодія ---
    let tapT = 0; const toggle = on => { if (busy || !PP) return; open(on); o.onToggle && o.onToggle(on); };
    let drag = false, pd = null, hold = 0, held = false, lx = 0, lt = 0;
    const onMove = e => { if (pd || still) return; const r = cv.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width - .5), y = ((e.clientY - r.top) / r.height - .5); S.ttx = Math.max(-.5, Math.min(.5, x * .7)); S.tty = Math.max(-.4, Math.min(.4, y * .6)); kick(); };
    function down(e) {
      if (e.button > 0) return;
      pd = { x: e.clientX, y: e.clientY, t: performance.now() }; lx = e.clientX; lt = pd.t; drag = false; held = false;
      clearTimeout(hold); if (!o.tapOpen) hold = setTimeout(() => { if (pd && !drag) { held = true; open(true); } }, 320);
    }
    function move(e) {
      if (!pd) return;
      const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
      if (!drag && Math.hypot(dx, dy) > 8) { drag = true; clearTimeout(hold); if (held) { open(false); held = false; } }
      if (drag) { const now = performance.now(), k = 5 / cv.getBoundingClientRect().width; S.yaw += (e.clientX - lx) * k; S.vy = (e.clientX - lx) * k / Math.max(.008, (now - lt) / 1000); S.vy = Math.max(-25, Math.min(25, S.vy)); lx = e.clientX; lt = now; kick(); }
    }
    function up(e) {
      if (!pd) return; clearTimeout(hold);
      if (held) open(false);
      else if (!drag && e.type === 'pointerup' && performance.now() - pd.t < 320) {
        if (!o.tapOpen) burst();
        else if (tapT) { clearTimeout(tapT); tapT = 0; if (S.sepT > 0) toggle(false); burst(); }
        else tapT = setTimeout(() => { tapT = 0; toggle(S.sepT === 0); }, 260);
      }
      if (drag && performance.now() - lt > 80) S.vy = 0;
      pd = null; drag = false; held = false; kick();
    }
    if (o.interactive) {   // «менше руху» в системі вимикає лише самостійне обертання; дотики й кліки працюють
      cv.addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: true });
      addEventListener('pointerup', up); addEventListener('pointercancel', up);
      addEventListener('pointermove', onMove, { passive: true });
      cv.addEventListener('contextmenu', e => e.preventDefault());
    }
    // гіроскоп: нахил рахується від того, як телефон тримали на початку (калібрування),
    // а дозвіл на iPhone питаємо лише з «кліку» (pointerdown iOS не вважає жестом для дозволу)
    let gyroOn = false, b0 = null, g0 = null, gSeen = 0;
    const onOri = e => {
      if (e.beta == null || e.gamma == null) return;
      gSeen++; info.gyro = 'працює';
      if (b0 === null) { b0 = e.beta; g0 = e.gamma; }
      b0 += (e.beta - b0) * .004; g0 += (e.gamma - g0) * .004;          // повільно «забуває» стару позицію
      const gx = e.gamma - g0, by = e.beta - b0;
      S.ttx = Math.max(-.7, Math.min(.7, gx / 25 * .6)); S.tty = Math.max(-.6, Math.min(.6, by / 25 * .5)); kick();
    };
    function askGyro() {
      const D = window.DeviceOrientationEvent;
      if (!D) { info.gyro = 'немає датчика'; return Promise.resolve('none'); }
      if (typeof D.requestPermission === 'function') {
        return D.requestPermission().then(st => { info.gyro = st === 'granted' ? 'дозволено' : 'заборонено'; if (st === 'granted' && !gyroOn) { gyroOn = true; addEventListener('deviceorientation', onOri); } return st; })
          .catch(err => { info.gyro = 'помилка: ' + err.message; return 'error'; });
      }
      if (!gyroOn) { gyroOn = true; addEventListener('deviceorientation', onOri); info.gyro = 'чекаю датчик'; setTimeout(() => { if (!gSeen) info.gyro = 'датчик мовчить'; }, 1500); }
      return Promise.resolve('granted');
    }
    const needPerm = () => !!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function');
    info.gyro = o.gyro ? (needPerm() ? 'потрібен дозвіл' : '…') : 'вимкнено';
    if (o.gyro && !still) {
      if (needPerm()) cv.addEventListener('click', () => { if (!gyroOn) askGyro(); });
      else askGyro();
    }

    // пауза поза екраном / у фоновій вкладці
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { vis = es[0].isIntersecting && !document.hidden; vis ? kick() : 0; }) : null;
    io && io.observe(cv);
    const onVis = () => { vis = !document.hidden; vis && kick(); };
    document.addEventListener('visibilitychange', onVis);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); alive = false; o.onFail && o.onFail('lost'); });
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => kick()) : null; ro && ro.observe(cv);

    kick();
    return {
      burst, open, splash, info, gyro: askGyro, needGyroPermission: needPerm, toggle, kick,
      get isOpen() { return S.sepT > 0; }, get zoom() { return o.zoom; },
      // CSS zoom на <html> (сайт масштабує сторінку на великих екранах): розміри з getBoundingClientRect ділимо на нього
      project(x, y, z) { const f = parseFloat(getComputedStyle(document.documentElement).zoom) || 1, r = cv.getBoundingClientRect(), W2 = r.width / f, H2 = r.height / f, zz = CAM - z; return { x: (x / zz / TANH * o.zoom * H2 * .5) + W2 / 2, y: H2 / 2 - (y / zz / TANH * o.zoom * H2 * .5), s: CAM / zz, z }; },
      spin(v) { S.spin += v || 8; kick(); },
      set(k, v) { o[k] = v; if (k === 'still') { still = v; info.mode = v ? 'static' : 'live'; } kick(); },
      destroy() { alive = false; cancelAnimationFrame(raf); io && io.disconnect(); ro && ro.disconnect(); document.removeEventListener('visibilitychange', onVis); removeEventListener('deviceorientation', onOri); removeEventListener('pointermove', move); removeEventListener('pointermove', onMove); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); }
    };
  }
  window.Kapsula = { mount, supported: () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl')); } catch (e) { return false; } } };
})();
