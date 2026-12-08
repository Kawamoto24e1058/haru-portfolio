/**
 * サイト全体を1枚の地図にする。WebGL2 で大きな島を描き、ドラッグ・ホイール・ピンチ・ダブルクリックで動かす。
 * 遠く：地形だけ（代表作などのある所だけ、ほのかに灯る）
 * 近づく：代表作と自己紹介などの場所が建ち、名前が出る → ほかの作品 → 小さな制作物、の順に見えてくる
 * いちばん近く：真ん中の場所の中身を出す。
 * 文字はすべて HTML（読み上げ・選択・リンクができるように）。位置だけを毎フレーム合わせる。
 */
import { Mesh, N, R, type Spot, type Style, TIER_NO, type Terrain, type Tier, type Win, building, heightAt, makeTerrain, placeAll, terrainMesh, trees } from './island-gen';
import { type M4, inv, lookAt, mul, ortho, persp, xf } from './mat4';
import { isMotionOff, onMotion } from './motion';
import { frame, onQuality, perf } from './perf';
import { type Sky, skyAt } from './sky';

export interface Item {
  key: string;
  tier: Tier;
  style: Style;
  title: string;
  sub?: string;
  /** 色を抑える（非公開の制作物） */
  muted?: boolean;
  /** 海辺に置く */
  coast?: boolean;
  /** 中身が長い（自己紹介など）。大きな面で出す */
  wide?: boolean;
  card: () => HTMLElement;
}

// ---------- 見え方の段階（カメラの距離） ----------
/** この距離より近づくと、その種類の建物が生えはじめる。featured, section, work, repo, 木 */
/** 建物が建ってくる距離。代表作と自己紹介などは、いちばん遠くからでも建っている（名前は出さない） */
const SHOW = [1e4, 1e4, 34, 17, 60];
/** 名前の札を出す距離 */
const LBL = [95, 95, 34, 17, 60];
/** この距離より近いと、真ん中の場所の中身を自動で出す */
const AUTO = [17, 16, 10, 7];
/** 選んだときに寄る距離 */
const NEAR = [12, 11.5, 8, 5.5];
/** この距離より近づくと、その建物の中に入る */
const ENTER = [6, 6, 4.2, 3.6];
/** 窓の高さが画面の高さの何倍になったら中に入るか（少しはみ出すくらい） */
const FILL = 1.15;
/** 窓の灯りの色（昼・夜）。シェーダーの入口の窓と同じ */
const WIN_DAY = [0.62, 0.6, 0.58], WIN_NIGHT = [1, 0.78, 0.46];
/** 明るくする場所の数の上限（シェーダーの配列の大きさ） */
const SPOTS = 8;

// ---------- シェーダー ----------
const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCol; layout(location=2) in vec4 aExt; layout(location=3) in vec4 aGrp;
uniform mat4 uVP; uniform float uGrow[5];
out vec3 vPos, vColS; flat out vec3 vCol; flat out vec2 vInfo; out vec2 vUv;
void main(){
  vec3 p=aPos; vColS=aCol;
  if(aGrp.w>-.5){ float g=uGrow[int(aGrp.w+.5)]; p=aGrp.xyz+(aPos-aGrp.xyz)*g; if(g<.01) p=vec3(0.,-99.,0.); }
  vPos=p; vCol=aCol; vInfo=aExt.xy; vUv=aExt.zw; gl_Position=uVP*vec4(p,1.);
}`;
// 影：太陽（夜は月）から見た深さだけを描く
const SHADOW_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=3) in vec4 aGrp;
uniform mat4 uLVP; uniform float uGrow[5];
void main(){
  vec3 p=aPos;
  if(aGrp.w>-.5){ float g=uGrow[int(aGrp.w+.5)]; p=aGrp.xyz+(aPos-aGrp.xyz)*g; if(g<.01) p=vec3(0.,-99.,0.); }
  gl_Position=uLVP*vec4(p,1.);
}`;
const SHADOW_FS = `#version 300 es
precision mediump float; void main(){}`;
// 地形の高さ（テクスチャ）と、細かな模様のためのノイズ
const TERRAIN_GLSL = `
uniform sampler2D uH;
float hAt(vec2 xz){ vec2 uv=(xz/${R.toFixed(1)}+1.)*.5; return texture(uH,uv*${(N / (N + 1)).toFixed(6)}+${(0.5 / (N + 1)).toFixed(6)}).r; }
float hn(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hn(i),hn(i+vec2(1.,0.)),f.x),mix(hn(i+vec2(0.,1.)),hn(i+vec2(1.,1.)),f.x),f.y); }`;
// 明るさのナッジ：代表作・自己紹介などの周りを少し明るく、ほかを少し暗くする（印は付けない）
const SPOT_GLSL = `
uniform vec4 uSpots[${SPOTS}]; uniform int uSpotN; uniform float uNight, uNudge;
float spotAt(vec3 p){
  float s=0.;
  for(int i=0;i<${SPOTS};i++){ if(i>=uSpotN) break; vec4 q=uSpots[i];
    s=max(s,q.w*(1.-smoothstep(q.z*.35,q.z,distance(p.xz,q.xy)))); }
  return s;
}
vec3 nudge(vec3 c,vec3 p){
  float s=spotAt(p);
  float m=mix(1.,mix(.84-.2*uNight,1.1+.32*uNight,s),uNudge);
  return c*m+vec3(1.,.72,.4)*s*uNight*.05*uNudge;
}`;
const LIT_FS = `#version 300 es
precision highp float;
in vec3 vPos, vColS; flat in vec3 vCol; flat in vec2 vInfo; in vec2 vUv;
uniform vec3 uSun, uSunC, uAmb, uMoon, uMoonC, uEye, uFog, uWater, uEntry; uniform vec2 uFogR; uniform float uT, uFocus, uSmooth;
uniform highp sampler2DShadow uShadow; uniform mat4 uLVP; uniform vec4 uShadowP;
${SPOT_GLSL}
${TERRAIN_GLSL}
out vec4 o;
/**
 * 地形の色を、画素ごとに高さと傾きから決める（頂点ごとに決めると、遠くで格子の粗さが見える）。
 * 境目は少しゆらがせて、等高線のような直線にならないようにする
 */
vec3 landCol(vec2 x, float y, float sl){
  vec3 c=mix(vec3(0.294,0.353,0.322),vec3(0.561,0.541,0.416),smoothstep(-1.7,-1.3,y));
  c=mix(c,vec3(0.839,0.769,0.576),smoothstep(-.12,.06,y));
  vec3 g=mix(vec3(0.498,0.643,0.341),vec3(0.576,0.690,0.380),smoothstep(.47,.57,vn(x*.08)*.65+vn(x*.21)*.35));
  c=mix(c,g,smoothstep(.2,.36,y));
  c=mix(c,vec3(0.310,0.478,0.251),smoothstep(2.4,2.8,y+(vn(x*.45)-.5)*.7));
  c=mix(c,vec3(0.541,0.510,0.463),smoothstep(4.,4.4,y+(vn(x*.35)-.5)*.8));
  c=mix(c,vec3(0.933,0.925,0.894),smoothstep(6.7,7.1,y+(vn(x*.6)-.5)*.6));
  return mix(c,vec3(0.541,0.510,0.463),smoothstep(.95,1.3,sl)*smoothstep(.2,.4,y));
}
/** 四角 r（x0, y0, x1, y1）の中なら 1。縁は画素の幅でぼかす（遠くでちらつかないように） */
float bx(vec2 g, vec4 r, vec2 a){ return smoothstep(r.x-a.x,r.x+a.x,g.x)*smoothstep(r.z+a.x,r.z-a.x,g.x)*smoothstep(r.y-a.y,r.y+a.y,g.y)*smoothstep(r.w+a.y,r.w-a.y,g.y); }
/** 影（1 = 日なた）。uShadowP = 使うか, 影の範囲の中心 x, z, 半径。端はぼかして消す */
float shadowAt(vec3 p, vec3 n){
  if(uShadowP.x<.5) return 1.;
  float r=uShadowP.w, tex=2.*r/float(textureSize(uShadow,0).x);
  vec4 l=uLVP*vec4(p+n*tex*1.6,1.); vec3 q=l.xyz/l.w*.5+.5;
  if(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.) return 1.;
  float s=0.; vec2 ts=vec2(1./float(textureSize(uShadow,0).x));
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uShadow,vec3(q.xy+vec2(float(i),float(j))*ts,q.z-.0008));
  s/=9.;
  return mix(s,1.,smoothstep(.75,1.,distance(p.xz,uShadowP.yz)/r));
}
void main(){
  vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
  vec3 base=mix(vCol,vColS,uSmooth);
  float ed=distance(vPos,uEye);
  if(uSmooth>.5){
    // 地形：高さから求めたなめらかな向きを主にし、少しだけ面の角を残す。近くでは土や草のむらを足す
    float e=${((2 * R) / N).toFixed(4)};
    vec2 x=vPos.xz;
    vec3 ns=normalize(vec3(hAt(x-vec2(e,0.))-hAt(x+vec2(e,0.)),2.*e,hAt(x-vec2(0.,e))-hAt(x+vec2(0.,e))));
    // 遠くでは面の角を消して、なめらかに（三角形のざらつきが見えないように）
    n=normalize(mix(n,ns,mix(.78,1.,smoothstep(25.,90.,ed))));
    float sl=length(ns.xz)/max(ns.y,.05);
    base=landCol(x,vPos.y,sl);
    float fw=length(fwidth(x));
    // 起伏の細部：格子（約0.46）より細かい尾根やひだを、ノイズで足す。高い所・急な所ほど荒く。
    // 画面上で画素より細かくなる段は、ちらつかないように消す
    float rug=(.25+.75*smoothstep(1.,5.,vPos.y))*smoothstep(-.1,.4,vPos.y)*(.5+.5*smoothstep(.3,1.2,sl));
    float o1=1.-smoothstep(.25,.9,fw*1.1), o2=1.-smoothstep(.25,.9,fw*2.3), o3=1.-smoothstep(.25,.9,fw*4.8);
    vec2 dx=vec2(.08,0.);
    #define DH(p) (vn((p)*1.1)*.5*o1+vn((p)*2.3+7.)*.27*o2+vn((p)*4.8+13.)*.14*o3)
    float d0=DH(x);
    vec2 gd=vec2(DH(x+dx.xy)-d0,DH(x+dx.yx)-d0)/.08*rug*.42;
    n=normalize(n-vec3(gd.x,0.,gd.y)*n.y);
    // 尾根は明るく、谷は暗く（大きな地形の凹凸を、遠くからでも読めるように）
    float ce=1.4;
    float lap=hAt(x+vec2(ce,0.))+hAt(x-vec2(ce,0.))+hAt(x+vec2(0.,ce))+hAt(x-vec2(0.,ce))-4.*hAt(x);
    base*=clamp(1.-lap*.16*smoothstep(-.2,.3,vPos.y),.7,1.18);
    // 細かなむら：画素より細かい模様はちらつくので、画面上の大きさに合わせて薄める
    float near=1.-smoothstep(6.,40.,ed);
    base*=.92+.16*vn(x*1.3)+.1*(vn(x*4.3)-.5)*(1.-smoothstep(.08,.3,fw))+near*(.16*(vn(x*7.)-.5)+.1*(vn(x*23.)-.5));
  } else {
    // 建物と木：近くでは壁や屋根に わずかなむら。地面に近いところは少し暗く（接地感）
    float near=1.-smoothstep(3.,22.,ed);
    base*=1.+near*.07*(vn(vPos.xz*11.+vPos.y*7.)-.5);
    base*=mix(.68,1.,smoothstep(0.,.32,vPos.y-max(hAt(vPos.xz),0.)));
    // 屋根（建物の斜めの面）：瓦の段の筋
    if(vInfo.y>.5&&vInfo.x<.5&&n.y>.25&&n.y<.97){
      float t=vPos.y*16.; float a=fwidth(t);
      base*=1.-.13*smoothstep(.5-a,.5+a,fract(t))*(1.-smoothstep(.3,1.,a));
    }
  }
  float sh=shadowAt(vPos,n);
  float dif=max(dot(n,uSun),0.)*mix(1.,sh,.72), mdf=max(dot(n,uMoon),0.)*mix(1.,sh,.6);
  // 影の中も真っ黒にしないよう、空の光（環境光）は残す。面の上向きほど空の光を受ける
  vec3 c=base*(uAmb*(.55+.45*n.y)*1.15+uSunC*dif*1.+uMoonC*mdf);
  if(vPos.y<0.) c=mix(c,uWater*.35,clamp(.25-vPos.y*.3,0.,1.));
  // 窓：1 いつも灯る（夜は強く）、2 夜だけ灯る、3 夜は面ごと光る（灯台）
  float e=vInfo.x;
  if(e>.5){
    vec3 warm=vec3(1.,.74,.38);
    if(e>2.5) c=mix(c,warm*1.7,uNight*.9);
    else {
      vec2 gg=vUv*vec2(6.,6.5), g=fract(gg), aa=fwidth(gg)*.7;
      float up=step(.12,vUv.y);
      float w=bx(g,vec4(.3,.28,.7,.72),aa)*up;
      // 階の境目の細い帯と、いちばん下の基礎（壁の高さが分かるように）
      float fb=1.-smoothstep(0.,aa.y+.035,min(g.y,1.-g.y));
      c*=1.-.1*fb*up*(1.-smoothstep(.2,.6,aa.y));
      c*=mix(.8,1.,smoothstep(.09,.1,vUv.y));
      // 窓枠（暗い縁）と、窓の下の窓台（明るい出っ張り）
      float fr=bx(g,vec4(.255,.235,.745,.765),aa)*up-w;
      float sl=bx(g,vec4(.23,.17,.77,.235),aa)*up;
      c=mix(c,c*.55,fr*.85);
      c=mix(c,c*1.18+vec3(.03),sl);
      float fl=.82+.18*sin(uT*1.4+vInfo.y*2.3+floor(vUv.x*6.)*1.9+floor(vUv.y*6.5));
      // 夜だけ灯る窓は、ところどころ消えている。入ろうとしている窓は、夜なら必ず灯っている
      vec2 cell=floor(vUv*vec2(6.,6.5));
      float ent=step(abs(vInfo.y-uEntry.x),.5)*step(abs(cell.x-uEntry.y),.5)*step(abs(cell.y-uEntry.z),.5);
      float on=e<1.5?1.:uNight*max(step(.35,fract(sin(dot(cell+vInfo.y,vec2(12.99,78.23)))*43758.5)),ent);
      // 入ろうとしている窓は揺らがせない（画面を満たす色と ぴったり合わせるため）
      fl=mix(fl,.92,ent);
      // 灯っていない窓はガラスの色（昼の家にも窓が見えるように）
      c=mix(c,c*vec3(.5,.56,.66),w*(1.-on));
      c=mix(c,warm*mix(1.15,1.45,uNight)*fl,w*on*(e<1.5?mix(.75,1.,uNight):1.));
      // 窓の十字の桟
      vec2 m=abs(g-.5); vec2 ma=aa*1.2+.012;
      float mu=max(1.-smoothstep(.014,ma.x+.014,m.x),1.-smoothstep(.014,ma.y+.014,m.y))*w*(1.-smoothstep(.15,.4,max(aa.x,aa.y)));
      c=mix(c,c*.45,mu*.8);
    }
  }
  if(abs(vInfo.y-uFocus)<.5) c+=vec3(.12,.09,.05)*(1.-.5*uNight);
  c=nudge(c,vPos);
  float f=smoothstep(uFogR.x,uFogR.y,distance(vPos,uEye));
  o=vec4(mix(c,uFog,f),1.);
}`;
const WATER_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; out vec3 vP;
void main(){ vP=aPos; gl_Position=uVP*vec4(aPos,1.); }`;
const WATER_FS = `#version 300 es
precision highp float;
in vec3 vP; uniform vec3 uEye, uFog, uWater, uAmb, uSunC; uniform vec2 uFogR; uniform float uT;
${SPOT_GLSL}
${TERRAIN_GLSL}
out vec4 o;
void main(){
  vec3 v=normalize(uEye-vP);
  float a=mix(.55,.9,pow(1.-abs(v.y),2.));
  // 浅いところは明るい青緑で透け、深くなるほど海の色。岸には白い波が寄せては返す
  float dep=max(-hAt(vP.xz),0.);
  float sd=smoothstep(0.,2.,dep);
  vec3 c=mix(uWater*vec3(.85,1.45,1.3)+vec3(.01,.05,.04),uWater,sd);
  a=mix(.3,a,smoothstep(0.,1.4,dep));
  float s=sin(vP.x*1.7+uT*.6)*sin(vP.z*1.9-uT*.5);
  c*=.95+.05*s;
  float ed=distance(vP,uEye);
  float wv=.06+.04*sin(uT*1.1+vP.x*1.3+vP.z*.9)+.03*vn(vP.xz*3.+uT*.2);
  float fm=(1.-smoothstep(wv*.5,wv,dep))*(.55+.45*vn(vP.xz*9.-uT*.4))*(1.-smoothstep(25.,90.,ed));
  c=mix(c,vec3(.95,.97,.97)*(uAmb*1.3+uSunC*.75),fm*.6); a=mix(a,.9,fm*.6);
  // 地形の外（下に何もない所）は、地形の上の海と同じ見た目になるように塗りつぶす
  // 斜めから見ると、海の下の海底は地形の端より外に見えてしまう。端に近づく前に、海を不透明にしておく
  float e=smoothstep(${(R * 0.66).toFixed(1)},${(R * 0.88).toFixed(1)},max(abs(vP.x),abs(vP.z)));
  vec3 pre=mix(c*a,uWater*a+uWater*.35*(1.-a),e); a=mix(a,1.,e); c=pre/a;
  c=nudge(c,vP);
  float f=smoothstep(uFogR.x,uFogR.y,distance(vP,uEye));
  c=mix(c,uFog,f); a=mix(a,1.,f);
  o=vec4(c*a,a);
}`;

function prog(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  const u: Record<string, WebGLUniformLocation | null> = {};
  return { p, u: (n: string) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
}

interface Geo { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] }

function upload(gl: WebGL2RenderingContext, m: Mesh): Geo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const bufs: WebGLBuffer[] = [];
  const attr = (loc: number, data: number[], size: number) => {
    const b = gl.createBuffer()!; bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attr(0, m.pos, 3); attr(1, m.col, 3); attr(2, m.ext, 4); attr(3, m.grp, 4);
  const ib = gl.createBuffer()!; bufs.push(ib);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: m.idx.length, bufs };
}
function uploadRaw(gl: WebGL2RenderingContext, data: Float32Array, layout: [number, number][]): Geo {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const b = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = layout.reduce((s, [, n]) => s + n, 0);
  let off = 0;
  for (const [loc, n] of layout) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); off += n; }
  gl.bindVertexArray(null);
  return { vao, n: data.length / stride, bufs: [b] };
}

const mix1 = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 本体 ----------
export interface IslandUI {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  /** 建物の中（中身を出す面）。.il-room-out（外に出るボタン）、.il-room-h（名前）、.il-room-body（中身）を含む */
  room: HTMLElement;
  onSeed?: (seed: number) => void;
  /** 建物に入ったとき・出たとき（ブラウザの「戻る」で出られるようにするため） */
  onEnter?: (key: string) => void;
  onExit?: (byHistory: boolean) => void;
  /** 地図の上に重なっている案内の枠の大きさ [左から, 上から]（px）。全体を見るときは、島をその外の空いている所の真ん中に置く */
  inset?: () => [number, number];
}

interface Placed { item: Item; spot: Spot; top: number; id: number; t: number; glow: number; col: number[]; win: Win; inD: number; label: HTMLButtonElement; size?: number[] }

export const FOV = 0.7;

export class Island {
  private gl: WebGL2RenderingContext;
  private lit; private water; private shadowP;
  private hTex: WebGLTexture;
  /** 影の深さを描く先。品質を落としたときは作らない */
  private sh: { fb: WebGLFramebuffer; tex: WebGLTexture; size: number } | null = null;
  private lvp: M4 = new Float32Array(16);
  private geo: { terrain?: Geo; props?: Geo; water?: Geo } = {};
  private placed: Placed[] = [];
  private terrain!: Terrain;
  seed = 0;
  // カメラ
  private tx = 0; private tz = 0; private d = 100; private ty = 0;
  private dMax = 100; private readonly dMin = 3.5;
  private vp: M4 = new Float32Array(16); private ivp: M4 = new Float32Array(16);
  private eye = [0, 0, 0];
  private W = 1; private H = 1;
  private grow = new Float32Array(5);
  private landC = [0, 0];
  private spots = new Float32Array(SPOTS * 4); private spotN = 0;
  private sky: Sky = skyAt(new Date());
  // 状態
  private selected: Placed | null = null;
  private focus: Placed | null = null;
  /** いま中にいる建物 */
  private inside: Placed | null = null;
  /**
   * 建物に入る・出るときのカメラの道のり。u = 0 が地図の視点（back）、u = 1 が入口の窓の正面。
   * 入るときは u を 0 → 1、出るときは同じ道を 1 → 0 へたどる。中にいる間も残しておく（出るときに戻る所を覚えておく）
   */
  private cine: { p: Placed; back: number[]; u: number; u0: number; u1: number; t0: number; dur: number } | null = null;
  /** いま描いている視点の距離（地図の d とは別。入る途中は窓までの距離） */
  private vd = 100;
  private veil = 0;
  private cx = 0; private cz = 0;
  private outZoom = 1;
  /** 外に出た直後は、続くスクロールやピンチで また入ってしまわないようにする */
  private noEnter = 0;
  private autoOff = false;
  private fly: { t0: number; dur: number; from: number[]; to: number[] } | null = null;
  private dirty = true; private raf = 0; private visible = true; private lastInput = 0; private lastDraw = 0;
  private t0 = performance.now();
  private room: { el: HTMLElement; out: HTMLButtonElement; h: HTMLElement; body: HTMLElement; endSince: number; push: number; hideT: number; last: number; armed: boolean };

  constructor(private ui: IslandUI, private items: Item[]) {
    const gl = ui.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.lit = prog(gl, LIT_VS, LIT_FS);
    this.water = prog(gl, WATER_VS, WATER_FS);
    this.shadowP = prog(gl, SHADOW_VS, SHADOW_FS);
    this.hTex = gl.createTexture()!;
    this.makeShadow();
    onQuality(() => this.makeShadow());
    const r = ui.room;
    this.room = { el: r, out: r.querySelector('.il-room-out')!, h: r.querySelector('.il-room-h')!, body: r.querySelector('.il-room-body')!, endSince: Infinity, push: 0, hideT: 0, last: 0, armed: false };
    this.bind();
    new ResizeObserver(() => this.resize()).observe(ui.stage);
    new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; this.kick(); }).observe(ui.stage);
    document.addEventListener('visibilitychange', () => this.kick());
    onQuality(() => this.resize());
    onMotion(() => this.kick());
    ui.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.stage.classList.add('is-lost'); });
  }

  /** 島を作る（作り直す） */
  /** intro=false のときは、地球儀から降りてくる位置（島の真上・いちばん遠く）で止めて待つ */
  build(seed: number, intro = true) {
    const gl = this.gl;
    for (const g of Object.values(this.geo)) if (g) { gl.deleteVertexArray(g.vao); g.bufs.forEach((b) => gl.deleteBuffer(b)); }
    if (this.inside) this.closeRoom();
    this.inside = null; this.cine = null;
    this.seed = seed;
    const t = this.terrain = makeTerrain(seed);
    const spots = placeAll(t, this.items.map((i) => ({ tier: i.tier, coast: i.coast })), seed);
    const props = new Mesh();
    this.ui.labels.textContent = '';
    this.placed = this.items.map((item, k) => {
      const id = k + 1;
      const b = building(props, t, spots[k], item.tier, item.style, id, !!item.muted, seed);
      return { item, spot: spots[k], top: b.top, id, t: TIER_NO[item.tier], glow: b.glow, col: b.col, win: b.win, inD: b.win.h / (2 * Math.tan(FOV / 2) * FILL), label: this.label(item, k) };
    });
    trees(props, t, spots, seed);
    let cx = 0, cz = 0, n = 0;
    for (const p of this.placed) if (p.t <= 1) { cx += p.spot.x; cz += p.spot.z; n++; }
    this.landC = n ? [cx / n, cz / n] : [0, 0];
    // 明るくする場所：代表作は強く広く、自己紹介などは少し
    this.spots.fill(0);
    this.spotN = 0;
    for (const p of [...this.placed].sort((a, b) => b.glow - a.glow)) {
      if (!p.glow || this.spotN >= SPOTS) continue;
      this.spots.set([p.spot.x, p.spot.z, p.glow >= 1 ? 7.5 : 6, p.glow], this.spotN * 4);
      this.spotN++;
    }
    this.geo.terrain = upload(gl, terrainMesh(t));
    // 地形の高さをテクスチャにする（地形のなめらかな陰影・浅瀬・波打ち際に使う）
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.hTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, N + 1, N + 1, 0, gl.RED, gl.FLOAT, t.h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    this.geo.props = upload(gl, props);
    const S = R * 12;
    this.geo.water = uploadRaw(gl, new Float32Array([-S, 0, -S, S, 0, -S, S, 0, S, -S, 0, -S, S, 0, S, -S, 0, S]), [[0, 3]]);
    this.selected = null;
    this.setFocus(null);
    this.resize();
    if (intro) this.home(!isMotionOff(), true);
    else { this.fly = null; this.tx = 0; this.tz = 0; this.d = this.dMax; this.touch(); }
    this.ui.onSeed?.(seed);
  }

  /** 影の描き先を作る（品質 2 は 2048、1 は 1024、0 は影なし） */
  private makeShadow() {
    const gl = this.gl;
    const size = perf.quality >= 2 ? 2048 : perf.quality === 1 ? 1024 : 0;
    if (this.sh?.size === size) return;
    if (this.sh) { gl.deleteFramebuffer(this.sh.fb); gl.deleteTexture(this.sh.tex); this.sh = null; }
    if (!size) return;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    if (!ok) { gl.deleteFramebuffer(fb); gl.deleteTexture(tex); return; }
    this.sh = { fb, tex, size };
    this.touch();
  }

  /** 空と光（見ている人の時刻） */
  setSky(s: Sky) { this.sky = s; this.touch(); }

  private label(item: Item, k: number) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `il-lb il-lb--${item.tier}`;
    b.tabIndex = item.tier === 'repo' ? -1 : 0;
    const strong = document.createElement('b');
    strong.textContent = item.title;
    b.append(strong);
    if (item.sub) { const s = document.createElement('small'); s.textContent = item.sub; b.append(s); }
    const hint = document.createElement('i');
    hint.className = 'il-lb-in';
    hint.textContent = 'タップかズームで中へ';
    b.append(hint);
    b.addEventListener('click', () => this.enter(k));
    this.ui.labels.append(b);
    return b;
  }

  // ---------- カメラ ----------
  private zoomT(d = this.d) { return Math.min(1, Math.max(0, (Math.log(d) - Math.log(this.dMin)) / (Math.log(this.dMax) - Math.log(this.dMin)))); }
  /** 遠くは真上から（地図）、近づくほど斜めから（街並み） */
  private pitch(d = this.d) { return 0.72 + 0.8 * sstep(0.15, 0.85, this.zoomT(d)); }
  /** 地図の視点：見る所・見る所からカメラへの向き・距離 */
  private mapCam(tx: number, tz: number, d: number) {
    const p = this.pitch(d);
    const gy = Math.max(0, heightAt(this.terrain, tx, tz));
    return { look: [tx, gy * sstep(40, 12, d), tz], dir: [0, Math.sin(p), Math.cos(p)], dist: d };
  }
  /**
   * 入る道のりの途中（u = 0〜1）の視点。1本の道として、
   * 距離は対数で一様に縮め（地図アプリのズームと同じ感覚）、向きは前半で窓の正面へ回り込み、見る所は早めに窓へ移す
   */
  private cineCam(p: Placed, back: number[], u: number) {
    const A = this.mapCam(back[0], back[1], back[2]);
    const w = p.win;
    const bd = [w.nx, 0.05, w.nz];
    const tu = sstep(0, 0.8, u), lu = sstep(0, 0.6, u);
    const dir = A.dir.map((v, i) => mix1(v, bd[i], tu));
    const dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    return {
      look: [mix1(A.look[0], w.x, lu), mix1(A.look[1], w.y, lu), mix1(A.look[2], w.z, lu)],
      dir: dir.map((v) => v / dl),
      dist: Math.exp(mix1(Math.log(A.dist), Math.log(p.inD), u)),
    };
  }
  /** 入る（出る）のにかける時間：遠くからほど長く。ただし長くなりすぎないように */
  private cineDur(p: Placed, d: number) { return Math.min(2100, Math.max(700, 420 + 210 * Math.log(d / p.inD))); }
  private update() {
    const c = this.cine;
    const v = c ? this.cineCam(c.p, c.back, c.u) : this.mapCam(this.tx, this.tz, this.d);
    const [lx, ly, lz] = v.look;
    this.cx = lx; this.cz = lz; this.ty = ly; this.vd = v.dist;
    const eye = v.look.map((q, i) => q + v.dir[i] * v.dist);
    // 回り込む途中で、地面にもぐらないように
    if (c) eye[1] = Math.max(eye[1], heightAt(this.terrain, eye[0], eye[2]) + 0.12);
    this.eye = eye;
    this.veil = this.inside ? 1 : c ? sstep(Math.log(c.p.inD * 3.2), Math.log(c.p.inD * 1.03), Math.log(v.dist)) : 0;
    const proj = persp(FOV, this.W / this.H, Math.max(0.02, v.dist * 0.03), v.dist * 8 + 200, 0);
    this.vp = mul(proj, lookAt(this.eye, v.look));
    this.ivp = inv(this.vp);
  }
  private clampT() {
    const m = R * 0.9;
    this.tx = Math.min(m, Math.max(-m, this.tx)); this.tz = Math.min(m, Math.max(-m, this.tz));
    this.d = Math.min(this.dMax, Math.max(this.dMin, this.d));
  }
  /** 画面上の点 → 地面（見ている所の高さの面）の点 */
  private ground(sx: number, sy: number) {
    const nx = (sx / this.W) * 2 - 1, ny = 1 - (sy / this.H) * 2;
    const a = xf(this.ivp, nx, ny, -1), b = xf(this.ivp, nx, ny, 1);
    const p0 = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], p1 = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (this.ty - p0[1]) / dy;
    if (t < 0) return null;
    return [p0[0] + (p1[0] - p0[0]) * t, p0[2] + (p1[2] - p0[2]) * t];
  }
  private screen(x: number, y: number, z: number) {
    const c = xf(this.vp, x, y, z);
    if (c[3] <= 0) return null;
    return [((c[0] / c[3]) * 0.5 + 0.5) * this.W, (1 - ((c[1] / c[3]) * 0.5 + 0.5)) * this.H];
  }

  /** 入る途中・中にいる間・出る途中は、地図を動かさない */
  private get busy() { return !!this.cine; }
  /** 入る途中なら、同じ道を引き返す（縮める操作・触ったとき） */
  private turnBack() {
    const c = this.cine;
    if (!c || this.inside || c.u1 !== 1) return;
    this.selected = null;
    this.noEnter = performance.now() + 900;
    c.u0 = c.u; c.u1 = 0; c.t0 = performance.now();
    c.dur = Math.max(350, this.cineDur(c.p, c.back[2]) * 0.8 * c.u);
    this.touch();
  }
  /** 入る・出るを、動かさずにすぐ終える（全体へ戻るときなど） */
  private dropCine() {
    const c = this.cine;
    if (!c) return;
    const was = !!this.inside;
    if (was) this.closeRoom(true);
    this.inside = null; this.cine = null;
    this.tx = c.back[0]; this.tz = c.back[1]; this.d = c.back[2];
    this.clampT();
    if (was) this.ui.onExit?.(false);
  }

  pan(x0: number, y0: number, x1: number, y1: number) {
    if (this.busy) return;
    const a = this.ground(x0, y0), b = this.ground(x1, y1);
    if (!a || !b) return;
    this.tx += a[0] - b[0]; this.tz += a[1] - b[1];
    this.autoOff = false;
    this.clampT(); this.touch();
  }
  zoomAt(sx: number, sy: number, k: number) {
    // 中にいるとき：引く（ピンチを閉じる・Ctrl+ホイールで縮小）と外に出る
    if (this.inside) {
      this.outZoom = k > 1 ? this.outZoom * k : 1;
      if (this.outZoom > 1.6) this.exit();
      return;
    }
    // 入る途中：縮める操作で引き返す（それ以外の操作は待つ）。出る途中は待つ
    if (this.cine) { if (k > 1.02) this.turnBack(); return; }
    // 外に出た直後から続いているスクロール・ピンチの間は、入らない時間を延ばす
    const now = performance.now();
    if (now < this.noEnter) this.noEnter = Math.max(this.noEnter, now + 400);
    const a = this.ground(sx, sy);
    this.d *= k; this.autoOff = false; this.clampT(); this.update();
    const b = this.ground(sx, sy);
    if (a && b) { this.tx += a[0] - b[0]; this.tz += a[1] - b[1]; this.clampT(); }
    this.touch();
    // 十分に近づいたら、指（カーソル）の近くの建物に入る
    if (k < 1) {
      // 建物の根元・真ん中・屋根のどれかが、指（カーソル）か画面の真ん中の近くにあるもの。いちばん近くまで寄ったときは広めに探す
      const md = Math.min(this.W, this.H);
      const atMin = this.d <= this.dMin + 0.01;
      let best = -1, bd = md * (atMin ? 0.5 : 0.3);
      this.placed.forEach((p, i) => {
        if (this.grow[p.t] < 0.9) return;
        for (const y of [p.spot.y, (p.spot.y + p.top) / 2, p.top]) {
          const s = this.screen(p.spot.x, y, p.spot.z);
          if (!s) continue;
          const dd = Math.min(Math.hypot(s[0] - sx, s[1] - sy), Math.hypot(s[0] - this.W / 2, s[1] - this.H / 2) * 1.15);
          if (dd < bd) { bd = dd; best = i; }
        }
      });
      const p = this.placed[best];
      // そこから先は自動で、1本の道のりで窓へ寄って入る（縮めれば引き返せる）
      if (p && (this.d < ENTER[p.t] || atMin) && now > this.noEnter) this.enter(best);
    }
  }
  zoomBy(k: number) { this.fly = null; this.zoomAt(this.W / 2, this.H / 2, k); }

  private flyTo(x: number, z: number, d: number, animate = !isMotionOff(), dur = 1200) {
    this.fly = null;
    if (!animate) { this.tx = x; this.tz = z; this.d = d; this.clampT(); this.touch(); return; }
    this.fly = { t0: performance.now(), dur: dur + Math.min(900, Math.hypot(x - this.tx, z - this.tz) * 12), from: [this.tx, this.tz, this.d], to: [x, z, d] };
    this.touch();
  }
  /** 全体が見える位置へ */
  home(animate = !isMotionOff(), intro = false) {
    this.dropCine();
    this.selected = null;
    let [x, z] = [this.landC[0] * 0.3, this.landC[1] * 0.3];
    const [il, it] = this.ui.inset?.() ?? [0, 0];
    const wpp = (2 * this.dMax * 0.88 * Math.tan(FOV / 2)) / this.H;
    x -= (il / 2) * wpp; z -= (it / 2) * wpp;
    if (intro && animate) { this.tx = x; this.tz = z; this.d = this.dMax; this.fly = { t0: performance.now(), dur: 2000, from: [x, z, this.dMax], to: [x, z, this.dMax * 0.88] }; this.touch(); }
    else this.flyTo(x, z, this.dMax * 0.88, animate);
  }
  /** 地球儀から引き継ぐときの高さ（島の半分の幅を、地球の上で何ラジアンにするか s から求める） */
  handoffAlt(s: number) { return (this.dMax * s) / R; }
  get terrainData() { return this.terrain; }
  get isInside() { return !!this.inside; }
  /** ある種類の場所が全部入るように寄る（例：代表作） */
  fitTier(tier: Tier) {
    this.dropCine();
    const ps = this.placed.filter((p) => p.item.tier === tier);
    if (!ps.length) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of ps) { x0 = Math.min(x0, p.spot.x); x1 = Math.max(x1, p.spot.x); z0 = Math.min(z0, p.spot.z); z1 = Math.max(z1, p.spot.z); }
    const span = Math.max(x1 - x0, (z1 - z0) * (this.W / this.H), 10) + 14;
    const d = span / (2 * Math.tan(FOV / 2) * Math.min(1, this.W / this.H));
    this.selected = null;
    this.flyTo((x0 + x1) / 2, (z0 + z1) / 2, Math.min(LBL[TIER_NO[tier]] * 0.6, Math.max(NEAR[TIER_NO[tier]], d)));
  }
  index(key: string) { return this.items.findIndex((i) => i.key === key); }

  /** その建物へ近づいて、中に入る（タップ・一覧・メニュー・ズームから）。今の視点から窓の正面まで、1本の道のりで寄る */
  enter(k: number) {
    const p = this.placed[k];
    if (!p) return;
    const c = this.cine;
    if (c && c.p === p && c.u1 === 1) return;
    this.selected = p;
    this.autoOff = false;
    this.setFocus(p);
    this.setVeilColor(p);
    // 別の建物の中にいるとき：外へ出ずに、中身だけ入れ替える
    // 出たときは、その建物の近くの地図へ戻る
    if (this.inside && c) { this.closeRoom(true); this.inside = null; this.cine = { ...c, p, back: [p.spot.x, p.spot.z, NEAR[p.t] * 1.3], u: 1, u0: 1, u1: 1 }; this.openRoom(p); return; }
    if (c) this.dropCine();
    this.fly = null;
    const back = [this.tx, this.tz, this.d];
    this.cine = { p, back, u: 0, u0: 0, u1: 1, t0: performance.now(), dur: this.cineDur(p, back[2]) };
    if (isMotionOff()) { this.cine.u = 1; this.openRoom(p); return; }
    this.touch();
  }
  /** 前と同じ名前で呼べるように */
  select(k: number) { this.enter(k); }
  /** 建物から出る：中身が消え、入ってきた道を逆にたどって地図へ引いていく */
  exit(byHistory = false) {
    const c = this.cine;
    if (!c || c.u1 === 0) return;
    if (!this.inside) { this.turnBack(); return; }
    this.inside = null;
    this.selected = null;
    this.autoOff = true;
    this.closeRoom();
    this.noEnter = performance.now() + 1200;
    // ズームで入ったときは入口のすぐ近くから入っているので、出たら少し引いた所まで戻る（続けて また入ってしまわないように）
    c.back[2] = Math.max(c.back[2], NEAR[c.p.t] * 1.3);
    c.u0 = 1; c.u1 = 0; c.t0 = performance.now();
    c.dur = this.cineDur(c.p, c.back[2]) * 1.1;
    if (isMotionOff()) this.endCine();
    this.touch();
    this.ui.stage.focus({ preventScroll: true });
    this.ui.onExit?.(byHistory);
  }
  /** 出きったら、ふつうの地図へ（道のりの始まりは地図の視点そのものなので、見た目は変わらない） */
  private endCine() {
    const c = this.cine;
    if (!c) return;
    this.cine = null;
    this.tx = c.back[0]; this.tz = c.back[1]; this.d = c.back[2];
    this.clampT();
    this.touch();
  }
  deselect() { if (this.cine) { this.exit(); return; } this.autoOff = true; this.selected = null; this.setFocus(null); this.touch(); }
  /** 画面上の点に一番近い場所に入る（まだ見えていない場所は選ばない） */
  pick(sx: number, sy: number) {
    let best = -1, bd = 34;
    this.placed.forEach((p, k) => {
      const g = this.grow[p.t];
      if (g < 0.5) return;
      for (const y of [p.top - 0.05, (p.top + p.spot.y) / 2]) {
        const s = this.screen(p.spot.x, p.spot.y + (y - p.spot.y) * g, p.spot.z);
        if (!s) continue;
        const dd = Math.hypot(s[0] - sx, s[1] - sy) - (p.t <= 1 ? 18 : p.t === 2 ? 8 : 0);
        if (dd < bd) { bd = dd; best = k; }
      }
    });
    if (best >= 0) this.enter(best); else this.deselect();
  }

  // ---------- 建物の中 ----------
  /**
   * 画面を満たす色：入ろうとしている窓が、いま画面に描かれている色そのもの（描いた直後に画面の真ん中を読む）。
   * 読めるまでは、時刻からのおおよその色。中の画面は、その色に建物の屋根の色を混ぜ、文字が読める濃さにしたもの
   */
  private setVeilColor(p: Placed, seen?: number[]) {
    const light = seen ?? WIN_DAY.map((c, i) => mix1(c, WIN_NIGHT[i], this.sky.night));
    const room = light.map((c, i) => mix1(c, p.col[i], 0.6));
    const lum = Math.max(0.2126 * room[0] + 0.7152 * room[1] + 0.0722 * room[2], 1e-3);
    // 中は文字が読めるよう暗く（建物の色味は残す）。上のほうだけ少し明るく、入ってきた窓の名残にする
    const css = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(' ')})`;
    this.room.el.style.setProperty('--veil-c', css(light));
    this.room.el.style.setProperty('--room-c', css(room.map((v) => v * Math.min(1, 0.045 / lum))));
    this.room.el.style.setProperty('--room-hi', css(room.map((v) => v * Math.min(1, 0.11 / lum))));
  }
  private px = new Uint8Array(4);
  /** 窓が画面の真ん中に来ていて、まだ色が満ちはじめる前なら、その色を読んでおく */
  private sampleVeil() {
    const c = this.cine;
    if (!c || this.inside || c.u1 !== 1 || this.veil > 0.12 || this.vd > c.p.inD * 4.5) return;
    const ap = c.p;
    const gl = this.gl;
    // 窓の十字の桟を避けて、ガラスの4分の1の所を読む
    const o = Math.round(gl.drawingBufferHeight * 0.045);
    gl.readPixels((gl.drawingBufferWidth >> 1) + o, (gl.drawingBufferHeight >> 1) + o, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.px);
    this.setVeilColor(ap, [this.px[0] / 255, this.px[1] / 255, this.px[2] / 255]);
  }
  /** 画面を満たす色の濃さを、いまの距離に合わせる */
  private applyVeil() {
    const r = this.room.el, v = this.veil;
    if (v > 0.001 || this.inside) {
      if (r.hidden) { clearTimeout(this.room.hideT); r.hidden = false; }
      r.style.opacity = this.inside ? '1' : v.toFixed(3);
    } else if (!r.hidden && !r.classList.contains('is-open')) { r.hidden = true; r.style.opacity = '0'; }
    // 窓の前へ回り込むころには、名前の札を消しておく（奥の建物の札が壁に重ならないように）
    const u = this.cine ? this.cine.u : 0;
    this.ui.labels.style.opacity = (1 - Math.max(sstep(0.08, 0.3, u), Math.min(1, v * 1.6))).toFixed(3);
  }
  private openRoom(p: Placed) {
    const r = this.room;
    clearTimeout(r.hideT);
    r.h.textContent = p.item.title;
    r.body.textContent = '';
    r.body.append(p.item.card());
    r.el.classList.toggle('is-wide', !!p.item.wide);
    r.el.dataset.tier = p.item.tier;
    r.el.hidden = false;
    r.el.style.opacity = '1';
    r.el.scrollTop = 0;
    r.endSince = this.roomAtEnd() ? performance.now() + 500 : Infinity;
    r.push = 0;
    r.armed = false;
    this.outZoom = 1;
    this.inside = p;
    r.el.classList.add('is-open');
    this.ui.stage.classList.add('is-inside');
    r.out.focus({ preventScroll: true });
    this.ui.onEnter?.(p.item.key);
  }
  private roomAtEnd() { const e = this.room.el; return e.scrollTop + e.clientHeight >= e.scrollHeight - 2; }
  private closeRoom(now = false) {
    const r = this.room;
    r.el.classList.remove('is-open');
    this.ui.stage.classList.remove('is-inside');
    clearTimeout(r.hideT);
    r.hideT = window.setTimeout(() => { if (!this.inside) r.body.textContent = ''; }, now || isMotionOff() ? 0 : 400);
    if (now) { r.el.hidden = true; r.el.style.opacity = '0'; }
  }

  private setFocus(p: Placed | null) {
    if (p === this.focus) return;
    this.focus = p;
    this.placed.forEach((q) => q.label.classList.toggle('is-focus', q === p));
  }

  // ---------- 描画 ----------
  resize() {
    const c = this.ui.canvas;
    // 高精細の画面では、いちばん軽い設定でも等倍まで落とさない（ぼやけて見えるため）
    const dpr = Math.min(devicePixelRatio || 1, perf.quality >= 2 ? 2 : perf.quality === 1 ? 1.6 : 1.25);
    this.W = Math.max(1, c.clientWidth); this.H = Math.max(1, c.clientHeight);
    c.width = Math.round(this.W * dpr); c.height = Math.round(this.H * dpr);
    const asp = this.W / this.H;
    this.dMax = (R * 0.98) / (Math.tan(FOV / 2) * Math.min(asp, 1));
    this.clampT();
    this.touch();
  }
  touch() { this.dirty = true; this.lastInput = performance.now(); this.kick(); }
  kick() { if (!this.raf && this.visible && !document.hidden) this.raf = requestAnimationFrame((n) => this.tick(n)); }

  /** 始まりの地球儀を出している間は、下の地図を描かない（地球儀を なめらかに動かすため） */
  private paused = false;
  pause(on: boolean) { this.paused = on; if (!on) this.touch(); }

  private tick(now: number) {
    this.raf = 0;
    if (!this.visible || document.hidden || this.paused) return;
    const c = this.cine;
    if (c && c.u !== c.u1) {
      const k = Math.min(1, (now - c.t0) / c.dur);
      // ゆっくり動きだし、ゆっくり止まる（途中で速さが急に変わらない）
      c.u = c.u0 + (c.u1 - c.u0) * (0.5 - 0.5 * Math.cos(Math.PI * k));
      this.dirty = true;
      if (k >= 1) { c.u = c.u1; if (c.u1 === 1) this.openRoom(c.p); else this.endCine(); }
    } else if (this.fly) {
      const k = Math.min(1, (now - this.fly.t0) / this.fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const [a, b] = [this.fly.from, this.fly.to];
      this.tx = a[0] + (b[0] - a[0]) * e; this.tz = a[1] + (b[1] - a[1]) * e;
      // 離れた所への移動は、途中で少し引く（地図アプリのように）
      const hop = Math.min(this.dMax, Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.1);
      const ld = Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * e;
      this.d = Math.max(Math.exp(ld), hop * Math.sin(Math.PI * e));
      this.clampT();
      if (k >= 1) this.fly = null;
      this.dirty = true;
    }
    const anim = !isMotionOff();
    const idle = now - this.lastInput > 2000;
    // 中にいる間は地図が見えないので、描き直さない
    if (!this.inside && (this.dirty || (anim && (!idle || now - this.lastDraw > 32)))) {
      const s = performance.now();
      this.draw(now);
      this.lastDraw = now;
      frame(now, performance.now() - s);
      this.dirty = false;
    }
    if ((anim && !this.inside) || this.fly || (this.cine && this.cine.u !== this.cine.u1)) this.kick();
  }

  private draw(now: number) {
    const gl = this.gl;
    const sky = this.sky;
    this.update();
    this.applyVeil();
    for (let i = 0; i < 5; i++) this.grow[i] = sstep(SHOW[i], SHOW[i] * 0.62, this.vd);
    this.layout();
    const t = isMotionOff() ? 0 : (now - this.t0) / 1000;
    const fogR = [this.vd * 1.4, this.vd * 4.5 + 30];
    const F = sky.fog;
    // 影：太陽（夜は月）から見て、いま見ている辺りを箱で囲んで深さを描く
    const sh = this.sh;
    const shR = Math.min(R * 1.25, Math.max(2.5, this.vd * 1.35));
    if (sh) {
      const L = sky.night > 0.5 ? [0.36, 0.78, -0.5] : sky.dir;
      const ll = Math.hypot(L[0], L[1], L[2]);
      // 動かしたときに影の縁がちらつかないよう、中心を影の画素の格子にそろえる
      const step = (2 * shR) / sh.size;
      const c = [Math.round(this.cx / step) * step, this.ty, Math.round(this.cz / step) * step];
      const far = shR * 3 + 30;
      const eye = [c[0] + (L[0] / ll) * far * 0.5, c[1] + (L[1] / ll) * far * 0.5, c[2] + (L[2] / ll) * far * 0.5];
      this.lvp = mul(ortho(-shR, shR, -shR, shR, 0.1, far), lookAt(eye, c));
      // 描き込む先の深さテクスチャを、読む側から外しておく（同時に使うとエラーになる）
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sh.fb);
      gl.viewport(0, 0, sh.size, sh.size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3);
      gl.useProgram(this.shadowP.p);
      gl.uniformMatrix4fv(this.shadowP.u('uLVP'), false, this.lvp);
      gl.uniform1fv(this.shadowP.u('uGrow'), this.grow);
      for (const g of [this.geo.terrain, this.geo.props]) {
        if (!g) continue;
        gl.bindVertexArray(g.vao);
        gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.hTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sh ? sh.tex : null);
    gl.activeTexture(gl.TEXTURE0);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(F[0], F[1], F[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    const common = (pr: ReturnType<typeof prog>) => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u('uVP'), false, this.vp);
      gl.uniform3f(pr.u('uEye'), this.eye[0], this.eye[1], this.eye[2]);
      gl.uniform3fv(pr.u('uFog'), F);
      gl.uniform3fv(pr.u('uWater'), sky.water);
      gl.uniform2f(pr.u('uFogR'), fogR[0], fogR[1]);
      gl.uniform1f(pr.u('uT'), t);
      gl.uniform4fv(pr.u('uSpots'), this.spots);
      gl.uniform1i(pr.u('uSpotN'), this.spotN);
      gl.uniform1f(pr.u('uNight'), sky.night);
      gl.uniform1f(pr.u('uNudge'), 1);
      gl.uniform1i(pr.u('uH'), 1);
      gl.uniform3fv(pr.u('uAmb'), sky.amb);
      gl.uniform3fv(pr.u('uSunC'), sky.sun);
    };
    common(this.lit);
    gl.uniform3fv(this.lit.u('uSun'), sky.dir);
    gl.uniform1i(this.lit.u('uShadow'), 2);
    gl.uniformMatrix4fv(this.lit.u('uLVP'), false, this.lvp);
    gl.uniform4f(this.lit.u('uShadowP'), sh ? 1 : 0, this.cx, this.cz, shR);
    gl.uniform3fv(this.lit.u('uSunC'), sky.sun);
    gl.uniform3fv(this.lit.u('uAmb'), sky.amb);
    gl.uniform3f(this.lit.u('uMoon'), 0.36, 0.78, -0.5);
    gl.uniform3fv(this.lit.u('uMoonC'), sky.moon);
    gl.uniform1f(this.lit.u('uFocus'), this.focus ? this.focus.id : -1);
    const ap = this.cine?.p;
    gl.uniform3f(this.lit.u('uEntry'), ap ? ap.id : -1, ap ? ap.win.cell[0] : -1, ap ? ap.win.cell[1] : -1);
    gl.uniform1fv(this.lit.u('uGrow'), this.grow);
    for (const [g, sm] of [[this.geo.terrain, 1], [this.geo.props, 0]] as const) {
      if (!g) continue;
      // 地形は色を滑らかに（地図らしく）、建物と木は面ごとの色（模型らしく）
      gl.uniform1f(this.lit.u('uSmooth'), sm);
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (this.geo.water) {
      common(this.water);
      gl.bindVertexArray(this.geo.water.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.geo.water.n);
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
    this.sampleVeil();
  }

  /** 名前の札を建物の上に合わせ、見えている建物だけに出す */
  private layout() {
    const z = this.vd;
    this.ui.stage.dataset.zoom = z > LBL[0] * 0.8 ? '0' : z > SHOW[2] * 0.8 ? '1' : '2';
    const c = [this.W / 2, this.H / 2];
    const md = Math.min(this.W, this.H);
    let near: Placed | null = null, nd = md * 0.17;
    // 札が重なったら、優先度の低い方を隠す（選んだ場所 → 代表作 → 自己紹介など → ほかの作品 → 小さな制作物）
    const boxes: number[][] = [];
    const hit = (x0: number, y0: number, x1: number, y1: number) => boxes.some((r) => x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]);
    const order = this.focus ? [this.focus, ...this.placed.filter((q) => q !== this.focus)] : this.placed;
    for (const p of order) {
      const g = this.grow[p.t];
      const s = g > 0 ? this.screen(p.spot.x, p.spot.y + (p.top + 0.1 - p.spot.y) * g, p.spot.z) : null;
      const inView = !!s && s[0] > -40 && s[0] < this.W + 40 && s[1] > -20 && s[1] < this.H + 60;
      // 名前は、近づいてから出す（遠くでは言葉で示さず、建物の大きさと明るさで目が向くようにする）
      let on = inView && g > 0.55 && z < LBL[p.t];
      if (on && p.t === 3 && s) on = Math.hypot(s[0] - c[0], s[1] - c[1]) < md * 0.45;
      if (p === this.focus && s) on = true;
      if (on && s) {
        if (!p.size || p.label.classList.contains('is-focus') !== (p.size[2] === 1)) {
          p.label.classList.add('is-on');
          p.size = [p.label.offsetWidth, p.label.offsetHeight, p.label.classList.contains('is-focus') ? 1 : 0];
        }
        const [w, hh] = p.size;
        let y = s[1];
        for (let k = 0; k < 4 && hit(s[0] - w / 2, y - hh - 8, s[0] + w / 2, y - 8); k++) {
          if (p.t > 1 && p !== this.focus) { on = false; break; }
          y -= hh + 4;
        }
        if (on) {
          boxes.push([s[0] - w / 2 - 2, y - hh - 10, s[0] + w / 2 + 2, y - 6]);
          p.label.style.transform = `translate3d(${s[0].toFixed(1)}px,${y.toFixed(1)}px,0)`;
        }
      }
      p.label.classList.toggle('is-on', on);
      if (s && g > 0.9 && z < AUTO[p.t]) {
        const dd = Math.hypot(s[0] - c[0], s[1] - c[1] - 20);
        if (dd < nd) { nd = dd; near = p; }
      }
    }
    // 近くまで寄ったら、真ん中の建物の札に「中へ」の案内を出し、建物を少し明るくする
    if (this.selected && !this.fly && !this.busy) {
      const sp = this.selected;
      const s = this.screen(sp.spot.x, sp.spot.y, sp.spot.z);
      if (!s || Math.hypot(s[0] - c[0], s[1] - c[1]) > md * 0.48 || z > AUTO[sp.t] * 1.8) this.selected = null;
    }
    this.setFocus(this.selected ?? (this.fly ? this.focus : this.autoOff ? null : near));
  }

  private bind() {
    const cv = this.ui.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0, t: 0, moved: 0 };
    let lastTap = 0;
    const rel = (e: { clientX: number; clientY: number }) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      const p = rel(e);
      pts.set(e.pointerId, p);
      if (pts.size === 1) start = { ...p, t: performance.now(), moved: 0 };
      // 入ろうとしている途中で触ったら、同じ道を引き返す
      this.turnBack();
      this.fly = null;
      this.ui.stage.classList.add('is-drag');
    });
    cv.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const p = rel(e);
      if (pts.size === 1) {
        start.moved += Math.hypot(p.x - prev.x, p.y - prev.y);
        this.pan(prev.x, prev.y, p.x, p.y);
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const other = a === prev ? b : a;
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y);
        if (d0 > 0 && d1 > 0) this.zoomAt((p.x + other.x) / 2, (p.y + other.y) / 2, d0 / d1);
        this.pan((prev.x + other.x) / 2, (prev.y + other.y) / 2, (p.x + other.x) / 2, (p.y + other.y) / 2);
        start.moved += 99;
      }
      pts.set(e.pointerId, p);
    });
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size) return;
      this.ui.stage.classList.remove('is-drag');
      if (e.type !== 'pointerup' || start.moved >= 6 || performance.now() - start.t > 600 || this.busy) return;
      const p = rel(e);
      // ダブルタップ（ダブルクリック）で、その場所へ寄る
      const now = performance.now();
      if (now - lastTap < 320) { lastTap = 0; this.fly = null; this.zoomAt(p.x, p.y, 0.45); return; }
      lastTap = now;
      this.pick(p.x, p.y);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    // サイト全体が地図なので、ホイールとトラックパッドのピンチはいつも地図の拡大縮小にする（ページの拡大にしない）
    const room = this.room;
    this.ui.stage.addEventListener('wheel', (e) => {
      const tg = e.target as HTMLElement;
      // 一覧の上では、その中のスクロールに任せる（ピンチは除く）
      if (tg.closest?.('.il-list') && !e.ctrlKey) return;
      // 建物の中：ふつうは中身のスクロール。いちばん上でさらに上へスクロールし続けると外に出る
      if (this.inside && !e.ctrlKey) {
        // 地図と同じく「下へ＝離れる」。中身のいちばん下で、いったん手を止めてから、さらに下へスクロールし続けると外に出る
        const now = performance.now();
        if (now - room.last > 250) room.armed = this.roomAtEnd() && now > room.endSince;
        room.last = now;
        if (e.deltaY > 0 && room.armed && this.roomAtEnd()) {
          room.push += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
          if (room.push > 260) { room.push = 0; this.exit(); }
        } else room.push = 0;
        return;
      }
      e.preventDefault();
      const p = rel(e);
      const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0018) * (e.deltaMode === 1 ? 16 : 1));
      this.fly = null;
      this.zoomAt(p.x, p.y, k);
    }, { passive: false });
    // スクロールしていちばん上に来た時刻（慣性のスクロールで、うっかり外に出ないように少し待つ）
    // いちばん下に着いた時刻（慣性のスクロールで、うっかり外に出ないように少し待つ）
    room.el.addEventListener('scroll', () => {
      if (!this.roomAtEnd()) room.endSince = Infinity;
      else if (room.endSince === Infinity) room.endSince = performance.now() + 350;
    }, { passive: true });
    room.out.addEventListener('click', () => this.exit());
    // 中の「次の作品へ」：外に出ずに、隣の建物の中へ
    room.body.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-enter]');
      if (b?.dataset.enter) this.enter(this.index(b.dataset.enter));
    });
    // 中でピンチを閉じると外に出る
    let pin = 0;
    const tdist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    room.el.addEventListener('touchstart', (e) => { pin = e.touches.length === 2 ? tdist(e.touches) : 0; }, { passive: true });
    room.el.addEventListener('touchmove', (e) => {
      if (!pin || e.touches.length !== 2) return;
      if (tdist(e.touches) < pin * 0.7) { pin = 0; this.exit(); }
    }, { passive: true });
    // キーボード：矢印で移動、+ / - で拡大縮小、0 で全体
    this.ui.stage.addEventListener('keydown', (e) => {
      if (e.target !== this.ui.stage) return;
      const c = [this.W / 2, this.H / 2];
      const s = 80;
      const map: Record<string, () => void> = {
        ArrowLeft: () => this.pan(c[0], c[1], c[0] + s, c[1]), ArrowRight: () => this.pan(c[0], c[1], c[0] - s, c[1]),
        ArrowUp: () => this.pan(c[0], c[1], c[0], c[1] + s), ArrowDown: () => this.pan(c[0], c[1], c[0], c[1] - s),
        '+': () => this.zoomBy(0.7), '=': () => this.zoomBy(0.7), '-': () => this.zoomBy(1.4), '0': () => this.home(),
        Enter: () => { if (this.focus) this.enter(this.placed.indexOf(this.focus)); },
      };
      const f = map[e.key];
      if (f) { e.preventDefault(); this.fly = null; f(); }
    });
  }
}
