// WebGL2 shaders of the 3D city: buildings, small objects (instanced boxes) and trees (instanced crowns).
import { ITEM, KIND } from './constants';
import { UV_UNIT, XY_UNIT, Z_UNIT } from './buffers';
import { FLOOR_HEIGHT, SEEDS } from './look';

const f = (n: number) => n.toFixed(4);

/** Lighting shared by all three: sun with shadows found by walking through a height map, sky light, haze. */
const LIGHT = `
uniform vec3 uSun; uniform vec3 uShift; uniform float uReach; uniform float uFog; uniform highp sampler2D uH; uniform float uShadows;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float sunlit(vec3 p, vec3 n){
  if(dot(n,uSun)<=0.0) return 0.0; if(uShadows<0.5) return 1.0;
  p+=uShift+n*1.1; if(max(abs(p.x),abs(p.y))>uReach) return 1.0;
  float s=1.0, t=1.4;
  for(int i=0;i<24;i++){ vec3 q=p+uSun*t; s=min(s,clamp(1.0+(q.z-texture(uH,q.xy/uReach*0.5+0.5).r)/(0.05*t+0.5),0.0,1.0)); if(s<=0.01||q.z>uShift.z+400.0) break; t*=1.18; }
  return s; }
vec3 light(vec3 col, vec3 p, vec3 n, float ao, float spec, float depth){
  float sun=sunlit(p,n), nl=max(dot(n,uSun),0.0), sky=0.5+0.5*n.z;
  vec3 lit=col*(vec3(.42,.48,.60)*(0.55+0.55*sky)*ao+vec3(1.0,.91,.76)*1.04*nl*sun+vec3(.11,.09,.07)*ao)+spec*vec3(.75,.85,1.0)*(0.25+0.75*sun);
  lit=lit*1.12/(1.0+lit*0.28);
  float fog=1.0-exp(-pow(max(depth*uFog-1.2,0.0)*0.36,1.4));
  return mix(lit,vec3(.72,.81,.90),clamp(fog,0.0,0.7)); }`;

/** Passes of the building program. */
export const PASS = { colour: 0, heights: 1, pick: 2 } as const;

export const BUILDING_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in float aId; layout(location=2) in vec3 aNor; layout(location=3) in float aKind;
layout(location=4) in vec2 aUv; layout(location=5) in vec2 aDim; layout(location=6) in vec4 aCol;
uniform mat4 uM; uniform highp int uPass; uniform vec3 uShift; uniform float uReach;
out vec3 vP; out vec2 vUv; out float vW; flat out vec3 vN; flat out vec2 vDim; flat out vec4 vCol; flat out float vKind; flat out float vId;
void main(){
  vP=aPos*vec3(${f(XY_UNIT)},${f(XY_UNIT)},${f(Z_UNIT)}); vN=aNor; vUv=aUv*${f(UV_UNIT)}; vDim=aDim*${f(UV_UNIT)}; vCol=aCol; vKind=aKind; vId=aId;
  if(uPass==${PASS.heights}){ vec3 q=vP+uShift; gl_Position=vec4(q.xy/uReach,-q.z/4000.0,1.0); vP.z=q.z; }
  else gl_Position=uM*vec4(vP,1.0);
  vW=gl_Position.w; }`;

export const BUILDING_FS = `#version 300 es
precision highp float;
in vec3 vP; in vec2 vUv; in float vW; flat in vec3 vN; flat in vec2 vDim; flat in vec4 vCol; flat in float vKind; flat in float vId;
uniform highp int uPass; uniform vec3 uCam; uniform float uSel; uniform float uTile;
out vec4 c;
${LIGHT}
float box(vec2 p, vec2 lo, vec2 hi, vec2 w){ vec2 a=smoothstep(lo-w,lo+w,p)*(1.0-smoothstep(hi-w,hi+w,p)); return a.x*a.y; }
void main(){
  if(uPass==${PASS.heights}){ c=vec4(vP.z,0,0,1); return; }
  if(uPass==${PASS.pick}){ c=vec4(mod(vId,256.0),floor(vId/256.0),uTile,255.0)/255.0; return; }
  int kind=int(vKind+0.5); float bits=floor(vCol.a*255.0+0.5), seedN=floor(bits/4.0), seed=seedN/${f(SEEDS - 1)};
  vec3 base=vCol.rgb, col=base, n=normalize(vN); float spec=0.0, ao=1.0;
  if(kind<=${KIND.glass} && dot(n,uCam-vP)<0.0){ n=-n; kind=${KIND.blank}; } // the inside of a parapet
  vec2 fw=max(fwidth(vUv),vec2(1e-4)); float far=clamp(max(fw.x,fw.y)/0.55,0.0,1.0), H=vDim.y;
  bool wall=kind<=${KIND.glass};
  if(wall) ao=mix(0.60,1.0,smoothstep(-1.0,9.0,vUv.y));
  float grain=hash(floor(vUv*3.0)+seedN), streak=hash(vec2(floor(vUv.x*1.7),seedN));
  if(kind==${KIND.wall}||kind==${KIND.shop}){
    float fl=max(1.0,floor(H/${f(FLOOR_HEIGHT)}+0.5)), fh=H/fl, bays=max(1.0,floor(vDim.x/(2.6+0.9*seed)));
    float usable=step(1.9,vDim.x)*step(2.3,H); vec2 g=vec2(vUv.x/vDim.x*bays,vUv.y/fh), id=floor(g), q=fract(g), w=fw*vec2(bays/vDim.x,1.0/fh)*0.7;
    float above=step(0.0,g.y)*step(g.y,fl), ground=1.0-step(1.0,g.y), shop=kind==${KIND.shop}?ground:0.0, r=hash(id+seedN*1.7);
    float wide=step(.62,fract(seedN*.37)), half_=mix(.21,.33,wide)*(0.9+0.2*hash(vec2(id.x,seedN)));
    vec2 lo=mix(vec2(.5-half_,.30),vec2(.05,.04),shop), hi=mix(vec2(.5+half_,.80),vec2(.95,.76),shop);
    // walls: slightly stained plaster, a darker plinth, a line at every floor
    col*=0.95+0.05*streak+0.03*grain*(1.0-far); col*=mix(0.80,1.0,smoothstep(.55,.65,vUv.y+shop*2.0));
    float line=(1.0-smoothstep(.03,.03+w.y,q.y))*above*step(0.5,g.y); vec3 det=mix(col,col*0.82,line*0.7);
    // window: surround, frame, glass set back in the wall (so its top and sunny side are in shadow), curtains
    float edge=box(q,lo-vec2(.05,.03),hi+vec2(.05,.03),w)*above*usable, win=box(q,lo,hi,w)*above*usable;
    float sill=box(q,vec2(lo.x-.06,lo.y-.045),vec2(hi.x+.06,lo.y-.01),w)*above*usable*(1.0-shop);
    vec2 t=(q-lo)/(hi-lo); float mull=min(smoothstep(.0,w.x*2.0+.001,abs(t.x-.5)-.025),smoothstep(.0,w.y*2.0+.001,min(t.x,1.0-t.x)*2.0-.07)); mull=mix(mull,smoothstep(.0,w.x*2.0+.001,abs(fract(t.x*2.0)-.5)*-1.0+.47),shop);
    vec3 view=normalize(vP-uCam), ref=reflect(view,n); vec3 sky=mix(vec3(.30,.33,.36),vec3(.62,.76,.92),smoothstep(-.1,.5,ref.z));
    float fres=0.12+0.55*pow(1.0-abs(dot(view,n)),3.0); vec3 room=mix(vec3(.07,.08,.10),vec3(.62,.57,.50),step(.60,r)*0.55*step(t.x,.3+r)); room=mix(room,vec3(.86,.70,.44)*(0.45+0.4*hash(id+9.0)),shop*0.75);
    vec3 glass=mix(room,sky,fres); float recess=max(smoothstep(.80,1.0,t.y),smoothstep(.90,1.0,t.x)); glass*=1.0-0.55*recess;
    float shutter=step(.86,fract(r*7.3))*(1.0-shop)*step(1.0-.75*fract(r*3.1),t.y); glass=mix(glass,vec3(.78,.77,.74)*(0.85+0.15*step(.5,fract(t.y*9.0))),shutter);
    vec3 trim=mix(vec3(.93),mix(vec3(.45,.30,.20),vec3(.25,.26,.28),step(.5,fract(seedN*.71))),step(.7,fract(seedN*.53)));
    det=mix(det,min(det*1.10+.03,vec3(1.0)),edge*0.8); det=mix(det,vec3(.80,.79,.76),sill); det=mix(det,mix(trim*0.85,glass,mull),win); spec=win*mull*0.10*(1.0-far);
    if(kind==${KIND.shop}){ // sign and awning over the shop window, each shop its own colour
      float who=hash(vec2(floor(id.x*.5),seedN+3.0)); vec3 sign=who<.2?vec3(.68,.13,.12):who<.36?vec3(.12,.32,.50):who<.5?vec3(.13,.38,.26):who<.64?vec3(.85,.62,.16):who<.8?vec3(.20,.20,.22):vec3(.90,.88,.84);
      float band=ground*box(q,vec2(.0,.79),vec2(1.0,.97),w); vec3 text=mix(sign,sign.g>.6?vec3(.1):vec3(.97),step(.45,hash(floor(vec2(vUv.x*5.0,1.0))+seedN))*box(q,vec2(.15,.85),vec2(.85,.92),w)*(1.0-far)); det=mix(det,text,band); }
    else if(vUv.y<2.3&&vUv.y>0.0&&fl>1.0&&usable>0.0){ float mid=floor(bays*.5); if(id.x==mid){ float d=box(vec2((q.x-.5)*vDim.x/bays,vUv.y),vec2(-.65,0.0),vec2(.65,2.2),fw); det=mix(det,mix(vec3(.24,.18,.14),vec3(.18,.22,.26),fract(seedN*.29))*(0.8+0.3*step(.1,abs(q.x-.5))),d); } }
    float cor=smoothstep(H-.42,H-.36,vUv.y); det=mix(det,base*1.08,cor);
    vec3 avg=mix(col,vec3(.30,.33,.37),mix(.22,.34,wide)*usable*above); col=mix(det,avg,smoothstep(.45,1.0,far));
  } else if(kind==${KIND.blank}){ col*=0.90+0.06*streak+0.05*grain*(1.0-far); }
  else if(kind==${KIND.stone}){
    float row=fract(vUv.y/0.55), stone=hash(floor(vec2(vUv.x/1.1+0.5*mod(floor(vUv.y/0.55),2.0),vUv.y/0.55)));
    col*=mix(1.0,0.92+0.13*stone-0.12*(1.0-smoothstep(.0,.1,row)),1.0-far);
    if(vDim.x>4.0&&H>5.0){ float bays=max(1.0,floor(vDim.x/4.2)), lev=max(1.0,floor(H/6.0)); vec2 q=(fract(vec2(vUv.x/vDim.x*bays,vUv.y/H*lev))-.5)*vec2(vDim.x/bays,H/lev);
      float a=q.y<0.6?abs(q.x):length(vec2(q.x,q.y-0.6)), on=step(0.0,vUv.y)*step(vUv.y,H);
      float hole=(1.0-smoothstep(.62,.62+fw.x,a))*smoothstep(-1.5-fw.y,-1.5,q.y)*on, rim=(1.0-smoothstep(.85,.85+fw.x,a))*smoothstep(-1.7-fw.y,-1.7,q.y)*on;
      col=mix(col,col*1.12,rim*(1.0-far)); col=mix(col,vec3(.15,.17,.20),hole*(1.0-0.6*far)); }
    col=mix(col,col*1.12,smoothstep(H-.5,H-.4,vUv.y));
  } else if(kind==${KIND.industrial}){
    float rib=abs(fract(vUv.x/0.9)-.5); col=mix(base,vec3(.72,.75,.77),.55)*(1.0-0.13*smoothstep(.40,.47,rib)*(1.0-far));
    vec2 q=vec2(fract(vUv.x/9.0)*9.0,vUv.y); float door=box(q,vec2(2.5,0.0),vec2(6.0,min(4.2,H*.7)),fw)*step(9.0,vDim.x), band=box(vec2(.5,vUv.y),vec2(0.0,H*.78),vec2(1.0,H*.88),fw);
    col=mix(col,vec3(.35,.42,.48)*(0.9+0.15*step(.5,fract(vUv.y*2.0))),door); col=mix(col,vec3(.42,.52,.60),band*.8);
  } else if(kind==${KIND.glass}){
    vec2 g=vec2(vUv.x/1.6,vUv.y/3.4), q=fract(g); float r=hash(floor(g)+seedN); vec3 ref=reflect(normalize(vP-uCam),n);
    vec3 sky=mix(vec3(.22,.28,.33),vec3(.55,.72,.90),smoothstep(-.2,.7,ref.z)); vec3 pane=sky*(0.72+0.22*r)*mix(vec3(1.0),base*1.1,.35);
    float bar=1.0-box(q,vec2(.04,.10),vec2(.96,.98),fw*vec2(1.0/1.6,1.0/3.4)); col=mix(mix(pane,vec3(.62,.65,.67),bar),sky*.8,smoothstep(.4,1.0,far)); spec=.07;
  } else if(kind==${KIND.flatRoof}){
    // membrane roof: strips, old water stains, patches
    float stain=hash(floor(vUv*.35)+seedN)*.5+hash(floor(vUv*.9)+seedN)*.3+hash(floor(vUv*3.0))*.2; float seam=1.0-smoothstep(.02,.02+fw.x,abs(fract(vUv.x/2.4+vUv.y*.0)-.5)*2.4-1.17+.02);
    col*=0.90+0.16*mix(stain,.5,far); col*=1.0-0.06*(1.0-seam)*(1.0-far);
  } else if(kind==${KIND.tiles}){
    float fx=smoothstep(.10,.45,fw.x/0.30), fy=smoothstep(.10,.45,fw.y/0.38); float rib=0.5+0.5*sin(vUv.x*6.2832/0.30), course=fract(vUv.y/0.38);
    float each=hash(floor(vec2(vUv.x/0.30,vUv.y/0.38))+seedN); col*=mix(0.78+0.30*rib,.95,fx)*mix(0.84+0.18*course,.95,fy)*mix(0.90+0.18*each,1.0,max(fx,fy)); col*=0.94+0.10*hash(floor(vUv*.5)+seedN);
  } else if(kind==${KIND.lead}){
    float rib=abs(fract(vUv.x)-.5); col*=mix(1.0-0.20*smoothstep(.42,.5,rib),0.97,smoothstep(.1,.5,fwidth(vUv.x))); spec=.10;
  } else { // gateway: a dark arch with a stone rim
    float hw=vDim.x*.5, r=hw-.22, x=abs(vUv.x-hw), top=H-.22-r, a=vUv.y<top?x:length(vec2(x,vUv.y-top)), o=vUv.y<top?x:length(vec2(x,vUv.y-top))-.0;
    if(o>hw) discard; col=mix(base*1.15,vec3(.055,.05,.05)+.10*smoothstep(2.5,-.5,vUv.y),1.0-smoothstep(r,r+.02+fw.x,a)); }
  if(vId==uSel) col=mix(col,vec3(.35,.68,1.0),0.5);
  c=vec4(light(col,vP,n,ao,spec,vW),1.0); }`;

export const ITEM_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aBox; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aAt; layout(location=3) in vec3 aSize; layout(location=4) in vec4 aCol;
uniform mat4 uM; out vec3 vP; out vec3 vQ; out float vW; flat out vec3 vN; flat out vec3 vL; flat out vec3 vS; flat out vec4 vC;
void main(){
  vS=aSize*0.01; float a=aAt.w/32767.0*3.14159265, s=sin(a), k=cos(a); vec3 q=aBox*vS, n=aNor;
  if(int(aCol.a*255.0+0.5)==${ITEM.panel}){ q.z*=0.25+0.75*(aBox.y+0.5); if(aNor.z>0.5) n=normalize(vec3(0.0,-0.75*vS.z,vS.y)); }
  vQ=q; vL=aNor; vC=aCol; vN=vec3(k*n.x-s*n.y,s*n.x+k*n.y,n.z);
  vP=aAt.xyz*vec3(${f(XY_UNIT)},${f(XY_UNIT)},${f(Z_UNIT)})+vec3(k*q.x-s*q.y,s*q.x+k*q.y,q.z); gl_Position=uM*vec4(vP,1.0); vW=gl_Position.w; }`;

export const ITEM_FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vQ; in float vW; flat in vec3 vN; flat in vec3 vL; flat in vec3 vS; flat in vec4 vC;
out vec4 c;
${LIGHT}
void main(){
  int kind=int(vC.a*255.0+0.5); vec3 col=vC.rgb; float spec=0.0, ao=1.0;
  if(kind==${ITEM.balcony}){
    if(vL.z>0.5){ vec2 e=vS.xy*.5-abs(vQ.xy); if(min(e.x,e.y)>.10){ col*=.42; ao=.7; } } // looking down into it
    else if(vL.z<-0.5) col*=.8;
    else { float u=abs(vL.x)>.5?vQ.y:vQ.x, w=fwidth(u), slab=1.0-smoothstep(.16,.18,vQ.z), rail=smoothstep(vS.z-.08,vS.z-.06,vQ.z); // slab, railing or solid front, handrail
      if(col.r>.85&&col.b>.80){ float bar=smoothstep(.25,.30,abs(fract(u/.14)-.5)); vec3 open=mix(vec3(.30,.32,.35),vec3(.86),mix(bar,.4,smoothstep(.04,.12,w))); col=mix(open,vec3(.88),max(slab,rail)); }
      else col*=mix(0.96,1.08,max(slab,rail)); }
  } else if(kind==${ITEM.panel}){ if(vN.z>.3){ vec2 q=abs(fract(vQ.xy/vec2(.5,.65))-.5); col=mix(col,vec3(.62,.66,.70),step(.47,max(q.x,q.y))*.6); spec=.12; } else col=vec3(.55,.57,.58); }
  else if(kind==${ITEM.tank}) spec=.06;
  else if(kind==${ITEM.cooler}){ if(vL.z>.5){ float d=length(fract(vQ.xy/1.2)-.5); col*=mix(.35,1.0,smoothstep(.36,.40,d)); } else col*=.86+.14*step(.5,fract(vQ.z*7.0)); }
  else if(kind==${ITEM.hut}&&vL.z<.5&&vL.y<-.5&&abs(vQ.x)<.45&&vQ.z<2.0) col=vec3(.34,.32,.30);
  c=vec4(light(col,vP,normalize(vN),ao,spec,vW),1.0); }`;

export const TREE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aBall; layout(location=1) in vec3 aAt; layout(location=2) in vec2 aSize; layout(location=3) in vec4 aCol;
uniform mat4 uM; out vec3 vP; out vec3 vN; out vec3 vB; out float vW; flat out vec4 vC; flat out float vTrunk;
void main(){
  float h=aSize.x*0.1, r=aSize.y*0.05, s=aCol.a*6.2832; vC=aCol; vTrunk=aBall.w; vB=aBall.xyz; vec3 q;
  if(aBall.w>0.5){ q=vec3(aBall.xy*r*.09,aBall.z*h*.55); vN=vec3(aBall.xy,0.0); }
  else { float lump=1.0+0.12*sin(aBall.x*4.1+s)*sin(aBall.y*3.7+s*2.0)+0.08*sin(aBall.z*6.0+s*3.0+aBall.x*3.0); q=vec3(aBall.xy*r*lump,h*.66+aBall.z*h*.32*lump); vN=normalize(vec3(aBall.xy/r,aBall.z/(h*.32))); }
  float k=cos(s), i=sin(s); q.xy=vec2(k*q.x-i*q.y,i*q.x+k*q.y); vN.xy=vec2(k*vN.x-i*vN.y,i*vN.x+k*vN.y);
  vP=aAt*vec3(${f(XY_UNIT)},${f(XY_UNIT)},${f(Z_UNIT)})+q; gl_Position=uM*vec4(vP,1.0); vW=gl_Position.w; }`;

export const TREE_FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vB; in float vW; flat in vec4 vC; flat in float vTrunk;
out vec4 c;
${LIGHT}
void main(){
  vec3 n=normalize(vN), col=vec3(.33,.26,.20); float ao=.8;
  if(vTrunk<0.5){ vec3 g=floor(vP*4.5); float leaf=hash(g.xy+g.z*7.7), far=clamp(fwidth(vP.x)*3.0,0.0,1.0);
    n=normalize(n+(vec3(leaf,hash(g.yz+3.1),hash(g.zx+8.3))-.5)*1.1*(1.0-far)); col=vC.rgb*mix(.72+.56*leaf,1.0,far); ao=.45+.55*smoothstep(-.9,.6,vB.z); }
  c=vec4(light(col,vP,n,ao,0.0,vW),1.0); }`;
