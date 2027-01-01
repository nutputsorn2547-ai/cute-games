'use strict';
// แสงจากด้านหลัง: วาดตัวละครเสร็จแล้วค่อยแต่งทั้งภาพ
// 1) ภาพแบน: แดง=ใบหน้า เขียว=หัวและผม น้ำเงิน=แขน ใช้หาขอบของแต่ละส่วน  2) เบลอสองระดับ  3) รวมขอบแสง เงา ฉาก ลำแสง และละออง
(() => {
const VT = window.VT, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
VT.LIGHT = { on: false, preset: '', kind: 'rim', x: 0.5, y: 0.6, color: '#ffb45e', color2: '#ff6f91', two: false, power: 0.8, size: 0.5, deep: 0, inner: true, face: true, auto: true, paint: 0.8, shade: 0.35, shadeColor: '#5a3b6e', move: '' };
VT.SCENE = { on: false, preset: '', mode: 'scene', x: 0.5, y: 0.6, color: '#ffb45e', color2: '#ff6f91', two: false, sky1: '#ffb98a', sky2: '#8a5a8c', glow: 0.6, rays: 1, rayPower: 0.6, motes: 1, moteCount: 0.5, front: true, move: '' };
VT.lightOf = (s) => {
  // ไฟล์จากรุ่นแรกที่แสงกับฉากรวมกันอยู่: แยกออกจากกัน
  const old = s.light;
  if (old?.back) {
    if (old.back !== 'none' && old.on && !s.scene?.preset) s.scene = { ...Object.fromEntries(Object.keys(VT.SCENE).filter((k) => k in old).map((k) => [k, old[k]])), mode: old.back };
    s.light = Object.fromEntries(Object.keys(VT.LIGHT).filter((k) => k in old).map((k) => [k, old[k]]));
  }
  return { ...VT.LIGHT, ...s.light };
};
// จุดกลางของฉากเป็นสัดส่วนของจอ จำไว้ตอนเลือกฉาก แล้วไม่ขยับตามตัวละครอีก
VT.sceneSpot = (rig, view, W, H) => ({ x: (rig.head.cx * view.scale + view.x) / W, y: (rig.head.cy * view.scale + view.y) / H, r: (rig.head.r * view.scale) / H });
VT.sceneOf = (s) => { VT.lightOf(s); return { ...VT.SCENE, ...s.scene }; };
const QUAD = 'attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }';
const BLUR = 'precision highp float; varying vec2 v; uniform sampler2D s; uniform vec2 d; void main(){ vec4 c=texture2D(s,v)*.1633; c+=(texture2D(s,v+d)+texture2D(s,v-d))*.1531; c+=(texture2D(s,v+d*2.)+texture2D(s,v-d*2.))*.1225; c+=(texture2D(s,v+d*3.)+texture2D(s,v-d*3.))*.0837; c+=(texture2D(s,v+d*4.)+texture2D(s,v-d*4.))*.0591; gl_FragColor=c; }';
// รอยต่อ: สองฝั่งเป็นผ้าหรือผมผืนเดียวกันไหม · x,z = ต่างกันแค่ไหน × น้ำหนัก  y,w = น้ำหนัก (เอาไปเบลอก่อน แล้วค่อยหาร เส้นแสงจะได้ไม่ขาดเป็นจุด)
const HEADS = 'precision highp float; varying vec2 v; uniform sampler2D img, flat0, near0, wide0; uniform vec2 res, L; uniform float R, size, deep, two, candle; float sm(float a,float b,float x){ return smoothstep(a,b,x); }';
const SEAM = HEADS + `
vec3 tone(vec2 p, vec2 t){ vec4 s=texture2D(img,p)+texture2D(img,p+t)+texture2D(img,p-t)+texture2D(img,p+t*2.)+texture2D(img,p-t*2.); return s.a>.01 ? s.rgb/s.a : vec3(0.); }
float differ(vec2 dir){
  float len=length(dir); if(len<.001) return 1.; vec2 u=dir/len, t=vec2(-u.y,u.x)*.07*R/res; float lo=9.;
  vec3 here=tone(v-u*.035*R/res,t);
  for(int i=0;i<3;i++) lo=min(lo,distance(here,tone(v+u*(.08+float(i)*.07)*R/res,t)));
  return sm(.13,.3,lo);
}
vec2 seam(vec2 dir, vec4 m){
  vec2 o = dir*mix(.05,.16,size)*R/res; vec4 a=texture2D(near0,v+o), t=texture2D(near0,v+o*.45);
  float w=max(m.g*max(sm(.35,.95,1.-a.g),sm(.5,.85,1.-t.g)), m.b*sm(.35,.95,1.-a.b));
  return w>.004 ? vec2(w*differ(dir),w) : vec2(0.);
}
void main(){ vec4 m=texture2D(flat0,v); gl_FragColor=vec4(seam(L,m), two>.5 ? seam(vec2(-L.x,L.y*.35),m) : vec2(0.)); }`;
// x,y = ใส่แสงที่รอยต่อของดวงที่ 1, 2 ได้แค่ไหน  z,w = แสงที่ไล่ลึกเข้ามาของดวงที่ 1, 2
const PACK = HEADS + `
uniform sampler2D seam0;
float inward(vec2 dir){
  float len=length(dir), s=0., n=0., side=clamp(len*1.6,0.,1.); vec2 u = len>.001 ? dir/len : vec2(0.,1.);
  for(int i=0;i<20;i++){
    float an=float(i)*.314159; vec2 k=vec2(cos(an),sin(an)); float h=max(dot(k,u),0.), g=mix(1.,h*h*h,side);
    vec2 e=k*mix(.2,1.5,deep)*R/res;
    s+=g*((1.-texture2D(wide0,v+e*.2).a)*.27+(1.-texture2D(wide0,v+e*.4).a)*.25+(1.-texture2D(wide0,v+e*.6).a)*.2+(1.-texture2D(wide0,v+e*.8).a)*.16+(1.-texture2D(wide0,v+e).a)*.12); n+=g;
  }
  return sm(.06,.92,s/max(n,.001));
}
void main(){
  vec4 s=texture2D(seam0,v); vec2 k=vec2(sm(.2,.75,s.x/max(s.y,.004)), sm(.2,.75,s.z/max(s.w,.004))), z=vec2(0.);
  if(deep>.01 || candle>.5) z=vec2(inward(candle>.5?vec2(0.):L), two>.5 && candle<.5 ? inward(vec2(-L.x,L.y*.35)) : 0.);
  gl_FragColor=vec4(k,z);
}`;
const FINAL = `precision highp float; varying vec2 v;
uniform sampler2D img, flat0, near0, wide0, pack0; uniform vec2 res, head, L, B, spot; uniform float spotR; uniform sampler2D mark0; uniform float mark, auto0, paint, candle; uniform float lite, R, T, deep, inner, face, two, bTwo, front, power, size, shade, back, glow, rayPower, moteCount; uniform int rays, motes;
uniform vec3 c1, c2, b1, b2, shadeC, sky1, sky2;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float sm(float a,float b,float x){ return smoothstep(a,b,x); }
vec3 screen(vec3 a, vec3 b){ return 1.-(1.-a)*(1.-clamp(b,0.,1.)); }
// x = เส้นขอบสว่าง  y = แสงฟุ้งข้างขอบ  z = แสงที่ไล่ลึกเข้ามา
vec3 rim(vec2 dir, vec4 m, float k, float z){
  float w = mix(.05,.16,size), len = length(dir); vec2 o = dir*w*R/res, o2 = dir*(.2+.4*size)*R/res;
  vec4 a = texture2D(near0, v+o), b = texture2D(wide0, v+o2), t = texture2D(near0, v+o*.45);
  float edge = sm(.25,.9,1.-a.a), core = sm(.42,.8,1.-t.a);
  if(inner>.5){ edge=max(edge, max(m.g*sm(.35,.95,1.-a.g)*.75, m.b*sm(.35,.95,1.-a.b)*.6)*k); core=max(core, m.g*sm(.5,.85,1.-t.g)*.5*k); }
  return vec3((edge*.65+core*.6)*mix(1.9,1.,clamp(len*1.7,0.,1.)), sm(.15,1.,1.-b.a), z);
}
vec3 cRay(vec2 q, vec2 sp){
  float d = length(q-sp);
  if(rays==1){ float a=atan(q.y-sp.y,q.x-sp.x); float n=.5+.5*sin(a*11.+sin(a*5.+T*.22)*2.1+T*.13); n*=.55+.45*sin(a*23.-T*.19+sin(a*3.)*3.); return b1*max(n,0.)*exp(-d*.3)*1.3*sm(.25,1.9,d); }
  if(rays==2){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ float f=float(i); vec2 o=vec2(-4.2+f*2.8,5.2); float an=(f-1.5)*-.33+sin(T*.45+f*1.9)*.2; vec2 k=q-o; float y=-k.y*cos(an)+k.x*sin(an), x=k.x*cos(an)+k.y*sin(an); float w=.1+y*.17; s+=mix(b1,b2,mod(f,2.))*sm(w,w*.15,abs(x))*sm(0.,.4,y)*exp(-y*.13)*.75; } return s; }
  if(rays==3){ vec3 s=vec3(0.); for(int i=0;i<3;i++){ float f=float(i); float y0=.2+f*1.0+sin(q.x*.55+T*.25+f*2.)*.65+sin(q.x*1.5-T*.18+f)*.22; float k=q.y-y0; float n=.6+.4*sin(q.x*7.+sin(q.x*2.3+f)*3.+T*.8); s+=mix(b1,b2,clamp(k*.45+f*.15,0.,1.))*sm(-.3,.45,k)*exp(-max(k,0.)*.85)*n*.75; } return s; }
  if(rays==4){ float k=d-1.62; float a=atan(q.y-sp.y,q.x-sp.x); float n=.75+.25*sin(a*9.+sin(a*4.+T*.3)*2.); return mix(b1,vec3(1.),.45)*exp(-k*k*110.)*1.3 + b1*sm(-.02,.06,k)*exp(-max(k,0.)*1.15)*n; }
  if(rays==5){ vec2 p=q*1.25; float s=0.; for(int i=0;i<3;i++){ float f=float(i); p+=vec2(sin(p.y*1.4+T*.5+f*1.7),cos(p.x*1.2-T*.42+f))*.55; s+=1./(.35+abs(sin(p.x*1.3+p.y)+cos(p.y*1.6-p.x*.5))*5.); } float sh=.5+.5*sin(q.x*1.4+q.y*.35+sin(T*.25)*.6); return b1*(s*.16*sm(-3.5,3.5,q.y)+pow(sh,3.)*.45*sm(-2.5,4.,q.y)); }
  if(rays==6){ vec2 n=normalize(B+vec2(.001,.001)); float s=dot(q-sp,vec2(-n.y,n.x)), g=dot(q-sp,-n); float b=sm(.25,.6,.5+.5*sin(s*2.1))*sm(3.1,2.2,abs(s)); return b1*b*exp(-max(g,0.)*.16)*.8; }
  return vec3(0.);
}
// ละอองแสง: rgb = สี, a = ความทึบ
vec4 mote(float i){
  float z = 1.+i*.55, big = motes==2 ? .55 : motes==5 ? .8 : 1.; vec2 p = (v*vec2(res.x/res.y,1.))*(3.6+i*1.7)*big, dr = vec2(sin(T*.12+i)*.25, -T*.09);
  if(motes==2) dr = vec2(T*.02,T*.012); if(motes==3) dr = vec2(T*.006,-T*.004); if(motes==4) dr = vec2(sin(T*.5+i)*.16,-T*.42); if(motes==5) dr = vec2(-T*.2,T*.26); if(motes==6) dr = vec2(sin(T*.4+i)*.07,-T*.22); if(motes==7) dr = vec2(sin(T*.3+i)*.3,T*.2);
  p += dr*(.7+i*.2)+i*17.3; vec2 id=floor(p), f=fract(p)-.5; float h=hash(id), h2=hash(id+7.7), h3=hash(id+3.1); if(h>.22+moteCount*.7) return vec4(0.);
  f -= (vec2(h2,h3)-.5)*.5; float d=length(f), tw=.55+.45*sin(T*(1.+h2*2.)+h3*40.), a=0.; vec3 c=mix(b1,b2,step(.6,h3));
  if(motes==1) a=exp(-d*d*(900.+h2*1400.))*tw + exp(-d*d*120.)*.16*tw;
  else if(motes==2){ float r=.1+h2*.13; a=sm(r,r-.025,d)*(.2+.35*sm(r*.55,r,d))*tw; }
  else if(motes==3){ float s=.5+h2; a=(exp(-abs(f.x)*abs(f.y)*9000./s)*exp(-d*d*210./s)+exp(-d*d*1800.))*tw*tw; c=mix(c,vec3(1.),.5); }
  else if(motes==4) a=(exp(-(f.x*f.x*3200.+f.y*f.y*900.))+exp(-d*d*180.)*.28)*tw;
  else if(motes==5){ float an=T*(.5+h2)+h3*6.; vec2 g=mat2(cos(an),-sin(an),sin(an),cos(an))*f; g.y*=1.3+1.1*abs(sin(T*.9+h*9.)); float r=.045+.03*h2; a=sm(r,r-.014,length(g+vec2(g.y*g.y*6.,0.)))*.92; c=mix(mix(b1,vec3(1.),.35),b1,h3); }
  else if(motes==6){ float r=.05+h2*.08; a=sm(r,r-.014,d)*(.12+.75*sm(r*.72,r,d))+exp(-dot(f+vec2(r*.35,-r*.35),f+vec2(r*.35,-r*.35))*5000.)*.8; c=mix(c,vec3(1.),.45); }
  else if(motes==7){ a=exp(-d*d*(700.+h2*900.))*.9; c=mix(c,vec3(1.),.6); }
  return vec4(c, clamp(a,0.,1.));
}
vec4 over(vec4 a, vec4 b){ return a+b*(1.-a.a); }
void main(){
  vec4 c=texture2D(img,v), m=texture2D(flat0,v), w=texture2D(wide0,v); vec2 q=(v*res-head)/R, qb=(v*res-spot)/spotR, sp=B*2.3+vec2(0.,.1);
  vec3 ray = back>.5 ? cRay(qb,sp)*rayPower*1.5 : vec3(0.); float d=length(qb-sp), sun=exp(-d*d*.16)*.75+exp(-d*d*1.1)*(rays==1?.55+.6*rayPower:.45);
  vec3 x = c.a>.001 ? c.rgb/c.a : vec3(0.); float lum=dot(x,vec3(.3,.59,.11));
  vec4 pk=texture2D(pack0,v); vec3 r1=rim(L,m,pk.x,pk.z), r2 = two>.5 ? rim(vec2(-L.x,L.y*.35),m,pk.y,pk.w) : vec3(0.);
  float keep = face>.5 ? 1. : 1.-m.r/max(m.a,.01)*.999; // ใบหน้าไม่โดนย้อม
  // ปากกา: k.x เติม k.y ลบ
  vec3 k = vec3(0.), art = x;
  if(mark>.5){ // เฉลี่ยกับจุดรอบ ๆ เส้นขอบบาง ๆ จะได้โดนลบด้วย
    vec2 e=2.2/res; vec4 t=texture2D(mark0,v)*4.+texture2D(mark0,v+vec2(e.x,0.))+texture2D(mark0,v-vec2(e.x,0.))+texture2D(mark0,v+vec2(0.,e.y))+texture2D(mark0,v-vec2(0.,e.y));
    k=t.a>.004 ? clamp(t.rgb/t.a,0.,1.) : vec3(0.);
  }
  k.y=sm(.02,.9,k.y); k.z=sm(.02,.9,k.z); if(auto0<.5) k.y=1.;
  float add=k.x*paint*min(power,1.2);
  if(candle>.5){
    // แสงใกล้ตัว: ดวงไฟอยู่ข้างหน้า สว่างกลางตัวแล้วมืดลงจนถึงขอบ
    float far=length((q-L*1.9)*vec2(1.,.85)), reach=mix(.55,2.4,deep), g=exp(-far*far/(2.*reach*reach));
    float lit=clamp(max(g*(1.-.95*pk.z)*(1.-k.y), add),0.,1.);
    x *= mix(vec3(1.), shadeC, shade*(1.-sm(0.,.85,lit)));
    x = mix(x, screen(x*mix(vec3(1.),c1,.45), c1*(.18+.44*lum)), lit*clamp(power*.85,0.,1.));
    x = screen(x, c1*lit*lit*max(power-.4,0.)*.3);
    r1=r2=vec3(0.); add=0.; k.xy=vec2(0.);
  }
  r1*=1.-k.y; r2*=1.-k.y;
  float side = two>.5 ? sm(-.45,.45,dot(q,normalize(L+vec2(.001)))) : 1.;
  float lay=sm(0.,.3,deep), d1=clamp(max(r1.z*power*.8*keep*lay, add*side),0.,1.), d2=clamp(max(r2.z*power*.65*keep*lay, add*(1.-side)),0.,1.);
  if(candle<.5){
    float lift=clamp(r1.y*.7+r2.y*.35+(d1+d2)*.8,0.,1.);
    x *= mix(vec3(1.), shadeC, shade*mix(.35,1.,keep)*(1.-.6*lift)); // เงาด้านใน
    x += x*(c1*r1.y+c2*r2.y)*power*.55*mix(.35,1.,keep);
  }
  // ย้อมด้วยสีแสงแล้วค่อยเติมความสว่าง ชุดสีขาวจะได้เห็นสีแสงด้วย
  x = mix(x, screen(x*mix(vec3(1.),c1,.55), c1*(.3+.4*lum)), d1);
  x = mix(x, screen(x*mix(vec3(1.),c2,.55), c2*(.3+.4*lum)), d2);
  float solid=sm(.25,.85,c.a), grain=(.85+lum*.55)*solid;
  x = screen(x, (c1*side+c2*(1.-side))*add*.22);
  x = screen(x, mix(c1,vec3(1.),r1.x*r1.x*.35)*r1.x*grain*power);
  x = screen(x, mix(c2,vec3(1.),r2.x*r2.x*.3)*r2.x*grain*power*.9);
  x = mix(x, art, k.z);
  vec4 o = vec4(x*c.a, c.a), b = vec4(0.);
  if(back>.5){
    vec3 g = (b1*sun*1.2 + vec3(.55)*exp(-d*d*2.6)*(rays==1?1.:0.))*glow + (bTwo>.5 ? b2*exp(-pow(length(qb-vec2(-sp.x,sp.y*.35)),2.)*.2)*.7*glow : vec3(0.)) + ray;
    if(back>1.5){
      float y=clamp(v.y+.06*sin(v.x*3.),0.,1.); vec3 s=mix(sky2,sky1,y*y*(3.-2.*y)); vec2 e=v-.5; s*=1.-dot(e,e)*.75;
      if(rays==4) s*=1.-.72*sm(1.64,1.58,d);
      s+=(hash(v*res+fract(T))-.5)*.012; b=vec4(clamp(screen(s,g),0.,1.),1.);
    } else { g=1.-exp(-g); float k=clamp(max(g.r,max(g.g,g.b)),0.,1.); b=vec4(g,k); }
    if(motes>0){ for(int i=0;i<2;i++){ if(lite>.5) break; vec4 t=mote(float(i)+2.); float k=t.a*.8; b = back>1.5 ? vec4(screen(b.rgb,t.rgb*k),1.) : over(vec4(t.rgb*k,k),b); } }
  }
  o = over(o,b);
  if(back>.5 && motes>0 && front>.5) for(int i=0;i<2;i++){ if(lite>.5 && i>0) break; vec4 t=mote(float(i)); float k=t.a*(motes==2?.3:motes==5?.95:.85); if(motes==5) o=over(vec4(t.rgb*k,k),o); else o=vec4(mix(o.rgb,1.-(1.-o.rgb)*(1.-t.rgb*k),1.),max(o.a,k)); }
  o.rgb+=(hash(v*res)-.5)*.007*o.a; // เกลี่ยสีไม่ให้เป็นชั้น
  gl_FragColor=vec4(clamp(o.rgb,0.,o.a),o.a);
}`;
// รอยปากกาแสง เก็บแยกในแต่ละเลเยอร์ตามพิกัดของภาพ: แดง = เติมแสง เขียว = ไม่ให้โดนแสง น้ำเงิน = สีเดิม (ไม่มีทั้งแสงและเงา) ดำ = ตามแบบที่เลือก
const MARK_V = 'attribute vec2 p, t; uniform vec4 view; varying vec2 v; void main(){ v=t; gl_Position=vec4(p.x*view.x+view.z, p.y*view.y+view.w, 0., 1.); }';
const MARK_F = 'precision highp float; varying vec2 v; uniform sampler2D s, map; uniform float alpha, has; void main(){ float a=texture2D(s,v).a*alpha; if(a<.004) discard; vec4 k=has>.5?texture2D(map,clamp(v,0.,1.)):vec4(0.); gl_FragColor=vec4(k.rgb*a,a); }';
const maps = new WeakMap(); // เลเยอร์ → { text, canvas, version, hold }
let stamp = 0;
VT.lightMap = {
  state: (l) => maps.get(l) || (maps.set(l, { text: '', canvas: null, version: 0, hold: false, loading: '' }), maps.get(l)),
  touch: (m) => { m.version = ++stamp; },
  of(l) {
    const text = l.lightMap || '', m = maps.get(l);
    if (m?.hold) return m; // กำลังระบายอยู่
    if (!text) return null;
    const t = m || VT.lightMap.state(l);
    if (t.text === text) return t.canvas ? t : null;
    if (t.loading !== text) {
      t.loading = text;
      const i = new Image();
      i.onload = () => { if (t.loading !== text || t.hold) return; const c = VT.makeCanvas(i.naturalWidth, i.naturalHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0); Object.assign(t, { text, canvas: c, loading: '', version: ++stamp }); };
      i.onerror = () => Object.assign(t, { loading: '', text, canvas: null });
      i.src = text;
    }
    return t.canvas ? t : null;
  },
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
// หมุนสีไปรอบวง (แสงเปลี่ยนสีเอง)
const spin = (c, a) => { const k = Math.cos(a), s = Math.sin(a), n = (1 - k) / 3, t = Math.sqrt(1 / 3) * s, [r, g, b] = c; return [(k + n) * r + (n - t) * g + (n + t) * b, (n + t) * r + (k + n) * g + (n - t) * b, (n - t) * r + (n + t) * g + (k + n) * b].map((v) => clamp(v, 0, 1)); };
const HEAD = /^(head|eye|mouth|hair)$/, ARM = /^(upperarm|forearm|hand|finger)$/;

const proto = VT.Renderer.prototype, setup = proto.setup, draw = proto.draw;
proto.setup = function () { this.fx = null; setup.call(this); };
proto.fxSetup = function () {
  const gl = this.gl, make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const link = (fs, names) => { const prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, QUAD)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); return { prog, ...Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) }; };
  const marker = () => { const prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, MARK_V)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, MARK_F)); ['p', 't'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); return { prog, ...Object.fromEntries(['view', 's', 'map', 'alpha', 'has'].map((n) => [n, gl.getUniformLocation(prog, n)])) }; };
  const tex = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const AUX = ['img', 'flat0', 'near0', 'wide0', 'res', 'L', 'R', 'size', 'deep', 'two', 'candle'], half = (d) => ({ t: tex(), f: gl.createFramebuffer(), d }), quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  this.fx = { blur: link(BLUR, ['s', 'd']), seam: link(SEAM, AUX), pack: link(PACK, [...AUX, 'seam0']), last: link(FINAL, ['pack0', 'img', 'flat0', 'near0', 'wide0', 'res', 'head', 'spot', 'spotR', 'L', 'B', 'R', 'T', 'mark0', 'mark', 'auto0', 'paint', 'candle', 'deep', 'inner', 'face', 'two', 'bTwo', 'front', 'lite', 'power', 'size', 'shade', 'back', 'glow', 'rayPower', 'moteCount', 'rays', 'motes', 'c1', 'c2', 'b1', 'b2', 'shadeC', 'sky1', 'sky2']), quad, marker: marker(), maps: new Map(), newTex: tex, s0: half(4), s1: half(4), pk: half(4), mark: { t: tex(), f: gl.createFramebuffer(), d: 2 }, img: tex(), flat: { t: tex(), f: gl.createFramebuffer(), d: 2 }, n0: { t: tex(), f: gl.createFramebuffer(), d: 4 }, n1: { t: tex(), f: gl.createFramebuffer(), d: 4 }, w0: { t: tex(), f: gl.createFramebuffer(), d: 16 }, w1: { t: tex(), f: gl.createFramebuffer(), d: 16 }, size: '' };
  gl.activeTexture(gl.TEXTURE0);
};
proto.draw = function (rig, view, highlight) {
  draw.call(this, rig, view, highlight);
  if (this.lost || !rig || highlight || this.dark) return;
  const o = VT.lightOf(rig.model.settings), b = VT.sceneOf(rig.model.settings);
  if (this.noScene) b.on = false;
  if (!o.on && !b.on) return;
  try { this.shine(rig, view, o, b); } catch (err) { this.dark = true; this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); this.gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.gl.enable(this.gl.BLEND); console.error(err); VT.app?.status('เครื่องนี้วาดโหมดแสงไม่ได้ ส่วนอื่นยังใช้ได้ปกติ', 8000); }
};
// จังหวะการขยับของแสงหนึ่งดวง
function alive(o, T) {
  let c1 = rgb(o.color), c2 = rgb(o.color2), { x, y } = o, k = 1;
  if (o.move === 'breathe') k = 0.8 + 0.2 * Math.sin(T * 1.5);
  if (o.move === 'fire') k = 0.84 + 0.1 * Math.sin(T * 9.1) * Math.sin(T * 3.7) + 0.08 * Math.sin(T * 17.3 + Math.sin(T * 5));
  if (o.move === 'orbit') { const r = Math.max(0.55, Math.hypot(x, y)); x = Math.cos(T * 0.55) * r; y = Math.sin(T * 0.55) * r; }
  if (o.move === 'hue') { c1 = spin(c1, T * 0.5); c2 = spin(c2, T * 0.5); }
  return { c1, c2, x, y, k };
}
proto.shine = function (rig, view, o, bg) {
  if (!this.fx) this.fxSetup();
  const gl = this.gl, X = this.fx, { width: W, height: H } = this.canvas, on = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const sizeOf = (b) => [Math.max(1, Math.ceil(W / b.d)), Math.max(1, Math.ceil(H / b.d))];
  X.flat.d = X.mark.d = (devicePixelRatio || 1) < 1.5 && !VT.eco?.fx ? 1 : 2; // จอความละเอียดปกติใช้ภาพแบนเต็มขนาด ขอบแสงจะได้ไม่เป็นขั้น
  const size = `${W}x${H}/${X.flat.d}`;
  if (X.size !== size) {
    for (const b of [X.s0, X.s1, X.pk, X.flat, X.mark, X.n0, X.n1, X.w0, X.w1]) { on(3, b.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ...sizeOf(b), 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.t, 0); }
    X.size = size;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  on(3, X.img); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, W, H, 0);
  // ภาพแบนแยกส่วน ชิ้นที่อยู่หน้ากว่าบังชิ้นหลังเสมอ
  for (const u of [3, 4, 5, 6, 7]) on(u, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, X.flat.f); gl.viewport(0, 0, ...sizeOf(X.flat)); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0);
  const plan = this.planFor(rig);
  this.maskOn = 0;
  const shown = [];
  for (const it of rig.items) {
    const l = it.layer, a = it.alpha * l.opacity;
    if (it.virtual || it.solid || plan.skip.has(it) || l.clip || !l.visible || a <= 0.05 || ['eye', 'mouth'].includes(it.def.group) || (l.blend && l.blend !== 'normal')) continue;
    if (!this.screenBox(it, view, W, H)) continue;
    this.tint = ARM.test(l.part) ? [0, 0, 1] : /^(face|nose|blush)$/.test(l.part) ? [1, 1, 0] : HEAD.test(it.def.group) && l.part !== 'hair_back' ? [0, 1, 0] : [0, 0, 0];
    this.drawItem(it, a, 0.004, 1, null, null, plan.clips.get(it));
    shown.push([it, a]);
  }
  // รอยปากกา วาดตามชิ้น ชิ้นหน้าบังรอยของชิ้นหลัง
  const marked = o.on ? new Map(shown.map(([it]) => [it, VT.lightMap.of(it.layer)]).filter(([, m]) => m)) : new Map(), map = marked.size > 0;
  if (X.mapsFor !== rig.model) { for (const t of X.maps.values()) gl.deleteTexture(t.tex); X.maps.clear(); X.mapsFor = rig.model; }
  if (map) {
    for (const m of marked.values()) {
      let t = X.maps.get(m); if (!t) X.maps.set(m, (t = { tex: X.newTex(), at: -1 }));
      if (t.at !== m.version) { on(3, t.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m.canvas); t.at = m.version; }
    }
    on(3, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, X.mark.f); gl.clear(gl.COLOR_BUFFER_BIT);
    const K = X.marker; this.use(K); gl.uniform1i(K.s, 0); gl.uniform1i(K.map, 3);
    gl.uniform4f(K.view, (2 * view.scale) / W, (-2 * view.scale) / H, (2 * view.x) / W - 1, 1 - (2 * view.y) / H);
    for (const [it, a] of shown) {
      const q = this.res(it.mesh, it.layer), m = marked.get(it); if (!q.count) continue;
      if (m) on(3, X.maps.get(m).tex);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture(it.layer, plan.clips.get(it))); gl.uniform1f(K.alpha, a); gl.uniform1f(K.has, m ? 1 : 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf); gl.bufferData(gl.ARRAY_BUFFER, it.mesh.pos, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, q.uv); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.idx); gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_SHORT, 0);
    }
  }
  // เบลอ
  gl.disable(gl.BLEND);
  gl.bindBuffer(gl.ARRAY_BUFFER, X.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
  const R = rig.head.r * view.scale, pass = (from, to, dx, dy) => { on(3, from.t); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, ...sizeOf(to)); gl.uniform2f(X.blur.d, dx / W, dy / H); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  this.use(X.blur); gl.uniform1i(X.blur.s, 3);
  const a = R * (0.014 + 0.016 * o.size), b = R * 0.13;
  pass(X.flat, X.n1, a, 0); pass(X.n1, X.n0, 0, a); pass(X.n0, X.w1, b, 0); pass(X.w1, X.w0, 0, b); pass(X.w0, X.w1, b * 0.45, 0); pass(X.w1, X.w0, 0, b * 0.45);
  const T = (performance.now() / 1000) % 3600, u = X.last, V = (n, c) => gl.uniform3fv(u[n], c);
  const A = alive(o, T), G = alive(bg, T);
  // รอยต่อ แล้วเบลอ แล้วรวมกับแสงที่ไล่ลึก
  if (o.on) {
    const aux = (K, to) => {
      this.use(K); on(3, X.img); on(4, X.flat.t); on(5, X.n0.t); on(6, X.w0.t); gl.uniform1i(K.img, 3); gl.uniform1i(K.flat0, 4); gl.uniform1i(K.near0, 5); gl.uniform1i(K.wide0, 6);
      gl.uniform2f(K.res, W, H); gl.uniform2f(K.L, A.x, A.y); gl.uniform1f(K.R, Math.max(1, R)); gl.uniform1f(K.size, o.size); gl.uniform1f(K.deep, o.deep); gl.uniform1f(K.two, o.two ? 1 : 0); gl.uniform1f(K.candle, o.auto && o.kind === 'near' ? 1 : 0);
      if (K.seam0) { on(0, X.s0.t); gl.uniform1i(K.seam0, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, ...sizeOf(to)); gl.drawArrays(gl.TRIANGLES, 0, 3); on(0, null);
    };
    aux(X.seam, X.s0);
    this.use(X.blur); const c = R * 0.05; for (const k of [1, 0.45]) { pass(X.s0, X.s1, c * k, 0); pass(X.s1, X.s0, 0, c * k); }
    aux(X.pack, X.pk);
  }
  // รวมภาพ
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
  this.use(u);
  on(3, X.img); on(4, X.flat.t); on(5, X.n0.t); on(6, X.w0.t); on(7, X.mark.t); gl.uniform1i(u.mark0, 7); gl.uniform1f(u.mark, map ? 1 : 0); gl.uniform1f(u.paint, o.paint); gl.uniform1f(u.auto0, o.auto ? 1 : 0); gl.uniform1f(u.candle, o.on && o.auto && o.kind === 'near' ? 1 : 0);
  on(0, X.pk.t); gl.uniform1i(u.pack0, 0);
  gl.uniform1i(u.img, 3); gl.uniform1i(u.flat0, 4); gl.uniform1i(u.near0, 5); gl.uniform1i(u.wide0, 6);
  gl.uniform2f(u.res, W, H); gl.uniform2f(u.head, rig.head.cx * view.scale + view.x, H - rig.head.cy * view.scale - view.y); gl.uniform2f(u.L, A.x, A.y);
  const spot = bg.at || VT.sceneSpot(rig, view, W, H); gl.uniform2f(u.spot, spot.x * W, (1 - spot.y) * H); gl.uniform1f(u.spotR, Math.max(1, spot.r * H)); gl.uniform2f(u.B, G.x, G.y);
  gl.uniform1f(u.lite, VT.eco?.fx ? 1 : 0); gl.uniform1f(u.R, Math.max(1, R)); gl.uniform1f(u.T, T); gl.uniform1f(u.two, o.two ? 1 : 0); gl.uniform1f(u.bTwo, bg.two ? 1 : 0); gl.uniform1f(u.front, bg.front ? 1 : 0);
  gl.uniform1f(u.power, o.on ? o.power * A.k * 1.25 : 0); gl.uniform1f(u.shade, o.on && o.auto ? o.shade : 0); gl.uniform1f(u.size, o.size); gl.uniform1f(u.deep, o.deep); gl.uniform1f(u.inner, o.inner ? 1 : 0); gl.uniform1f(u.face, o.face ? 1 : 0);
  gl.uniform1f(u.back, !bg.on ? 0 : bg.mode === 'glow' ? 1 : 2); gl.uniform1f(u.moteCount, bg.moteCount);
  gl.uniform1f(u.glow, bg.glow * G.k); gl.uniform1f(u.rayPower, bg.rayPower * G.k); gl.uniform1i(u.rays, bg.rays); gl.uniform1i(u.motes, bg.motes);
  V('c1', A.c1); V('c2', A.c2); V('b1', G.c1); V('b2', G.c2); V('shadeC', rgb(o.shadeColor)); V('sky1', rgb(bg.sky1)); V('sky2', rgb(bg.sky2));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  for (const n of [0, 3, 4, 5, 6, 7]) on(n, null);
  gl.activeTexture(gl.TEXTURE0); gl.enable(gl.BLEND);
};
})();
