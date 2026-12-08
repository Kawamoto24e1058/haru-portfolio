/**
 * 始まりの演出：宇宙に浮かぶ地球儀が回りながら近づき、架空の島へ降りていく。
 * 地球儀は 1 枚の三角形に描く（光線と球の交わりを画素ごとに計算）。島の部分には、これから見せる島の絵をそのまま貼るので、
 * 降りきったところで下の地図と同じ形・同じ大きさになり、そのまま地図へ切り替わる。
 */
const VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

const FS = (fov: number) => `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uD, uSpin, uLat, uS, uT, uCloud, uMark;
uniform sampler2D uIsl;
out vec4 o;
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+1.7; a*=.5; } return s; }
vec3 rotX(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c); }
vec3 rotY(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); }
void main(){
  vec2 uv=(gl_FragCoord.xy*2.-uRes)/uRes.y;
  vec3 ro=vec3(0.,0.,uD), rd=normalize(vec3(uv,-1./tan(${(fov / 2).toFixed(5)})));
  // 星
  vec3 sd=rd*220.; float st=h3(floor(sd));
  vec3 col=vec3(.012,.016,.03)+vec3(.9,.92,1.)*step(.9975,st)*(.5+.5*sin(uT*2.+st*40.));
  float b=dot(ro,rd), c=dot(ro,ro)-1., disc=b*b-c;
  float dm=length(ro+rd*max(-b,0.));
  // 大気の縁の光
  if(-b>0.) col+=vec3(.25,.5,1.)*exp(-max(dm-1.,0.)*16.)*.9;
  if(disc>0.){
    vec3 n=normalize(ro+rd*(-b-sqrt(disc)));
    vec3 q=rotY(rotX(n,-uLat),uSpin);
    vec3 T=vec3(0.,sin(uLat),cos(uLat)), E=vec3(1.,0.,0.), N=vec3(0.,cos(uLat),-sin(uLat));
    float ang=acos(clamp(dot(q,T),-1.,1.));
    // 大陸（島のまわりは海にして、島がひとつ浮かぶようにする）
    float land=fbm(q*2.3+3.)-.5-(1.-smoothstep(uS*3.,uS*9.,ang))*.6;
    vec3 sea=mix(vec3(.04,.13,.24),vec3(.11,.29,.38),smoothstep(-.12,0.,land));
    vec3 g=mix(vec3(.33,.48,.25),vec3(.55,.5,.38),smoothstep(.55,.75,fbm(q*6.)));
    vec3 s=land>0.?g:sea;
    s=mix(s,vec3(.92,.94,.96),smoothstep(.82,.9,abs(q.y)));
    // 島：これから見せる地図と同じ絵
    vec2 l=vec2(dot(q,E),dot(q,N))/uS;
    if(abs(l.x)<1.&&abs(l.y)<1.&&dot(q,T)>0.){ vec4 t=texture(uIsl,vec2(l.x+1.,1.-l.y)*.5); s=mix(s,t.rgb,t.a); }
    float dif=max(dot(n,normalize(vec3(-.45,.5,.75))),0.);
    vec3 lit=s*(.16+.95*dif);
    // 雲
    float cl=smoothstep(.55,.75,fbm(q*4.+vec3(uT*.015,0.,0.)))*uCloud;
    lit=mix(lit,vec3(.95)*(.25+.8*dif),cl*.85);
    // 島の印（波紋）
    float ph=fract(uT*.55);
    float mk=(exp(-pow((ang-ph*uS*3.)/(uS*.18),2.))*(1.-ph)*.8+exp(-pow(ang/(uS*.5),2.))*.5)*uMark;
    lit+=vec3(1.,.86,.64)*mk*.55;
    lit+=vec3(.25,.5,1.)*pow(1.-max(dot(n,-rd),0.),3.)*.7;
    col=lit;
  }
  o=vec4(col,1.);
}`;

export interface GlobeOpts {
  fov: number;
  /** 島の絵 */
  img: Uint8Array; size: number;
  /** 島の半分の幅（地球の上でのラジアン） */
  s: number;
  /** 降りきったときの高さ（地球の半径を 1 として） */
  endAlt: number;
  /** 地図へ切り替える瞬間 */
  onHandoff: () => void;
  onDone: () => void;
}

export function playGlobe(canvas: HTMLCanvasElement, o: GlobeOpts) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) { o.onHandoff(); o.onDone(); return () => {}; }
  const p = gl.createProgram()!;
  for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS(o.fov)]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, src); gl.compileShader(sh);
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { o.onHandoff(); o.onDone(); return () => {}; }
  gl.useProgram(p);
  const u = (n: string) => gl.getUniformLocation(p, n);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.size, o.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, o.img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(u('uIsl'), 0);
  gl.uniform1f(u('uLat'), 0.42);
  gl.uniform1f(u('uS'), o.s);

  const HOLD = 700, ZOOM = 3600, FADE = 700;
  const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const t0 = performance.now();
  let raf = 0, handed = false, done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    if (!handed) { handed = true; o.onHandoff(); }
    canvas.classList.add('is-out');
    setTimeout(() => { gl.getExtension('WEBGL_lose_context')?.loseContext(); o.onDone(); }, FADE);
  };
  const frame = (now: number) => {
    const ms = now - t0;
    const k = Math.min(1, Math.max(0, (ms - HOLD) / ZOOM));
    const e = ease(k);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    // 高さは対数で縮める（遠くはゆっくり、近くでもなめらかに）
    // 縦長の画面でも地球が丸ごと入る高さから始める
    const a0 = 3.2 / Math.min(1, W / H);
    const alt = Math.exp(Math.log(a0) + (Math.log(o.endAlt) - Math.log(a0)) * (0.35 * e + 0.65 * ease(Math.max(0, (k - 0.25) / 0.75))));
    gl.uniform2f(u('uRes'), W, H);
    gl.uniform1f(u('uD'), 1 + alt);
    // 回転は寄りきる前に止め、島が真ん中に来てから降りる
    const ks = ease(Math.min(1, k / 0.6));
    gl.uniform1f(u('uSpin'), -2.6 * (1 - ks) - (1 - ks) * ms * 0.0001);
    gl.uniform1f(u('uT'), ms / 1000);
    gl.uniform1f(u('uCloud'), 1 - sm(0.55, 0.9, k));
    gl.uniform1f(u('uMark'), 1 - sm(0.8, 1, k));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (k >= 1) { finish(); return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return finish;
}
