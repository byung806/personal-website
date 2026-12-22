/*
 * A procedural oil painter, run as a web worker. No image files and no AI image model: every painting is computed here.
 *
 * 1. A scene (S) is built from noise and simple shapes: sky, ridges, water, fields. This is the reference and is never shown.
 * 2. The painter goes over it four times with smaller and smaller brushes. Each pass compares the canvas with the
 *    reference and only puts a stroke where they still differ. Strokes run along the contours, like a hand would.
 * 3. Each stroke is a bundle of bristles with their own colour and height; the height is lit from the top left,
 *    which is what makes the paint look thick.
 *
 * Message in:  { canvas?: OffscreenCanvas, over?: ImageBitmap, scene, seed, live, save }  (canvas: only the first time; live:
 *              show every step and paint over `over`, or the saved painting; save: also return a webp)
 * Message out: { progress: 0..1 }, then { done: true, blob? }
 * The saved paintings in public/paint/*.webp are seed 0, made by scripts/bake-paintings.cjs with this same file.
 */

const W=1600,H=1000;
let K=0; // the painting's seed; 0 is the saved version
function rng(s){s+=K*7919;return()=>{s=(s+0x6d2b79f5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
const P=new Uint8Array(512);{const r=rng(7);for(let i=0;i<256;i++)P[i]=P[i+256]=r()*256}
const shift=()=>K*3.37%97;
const hsh=(x,y)=>P[(P[x&255]+y)&255]/255,sm=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t,cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ss=(a,b,x)=>sm(cl((x-a)/(b-a)));
function n2(x,y){const i=Math.floor(x),j=Math.floor(y),u=sm(x-i),v=sm(y-j);return mix(mix(hsh(i,j),hsh(i+1,j),u),mix(hsh(i,j+1),hsh(i+1,j+1),u),v)}
function fbm(x,y,o=5){let s=0,a=.5;for(let k=0;k<o;k++){s+=a*n2(x,y);x=x*2.03+17;y=y*2.03+9;a*=.5}return s}
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const mc=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
function ramp(st){const s=st.map(([p,c])=>[p,hex(c)]);return t=>{if(t<=s[0][0])return s[0][1];for(let i=1;i<s.length;i++)if(t<=s[i][0])return mc(s[i-1][1],s[i][1],(t-s[i-1][0])/(s[i][0]-s[i-1][0]));return s[s.length-1][1]}}
function px(ctx,f,y0=0,y1=1){const a=Math.floor(y0*H),b=Math.ceil(y1*H),im=ctx.getImageData(0,a,W,b-a),d=im.data;for(let y=a;y<b;y++)for(let x=0;x<W;x++){const c=f(x/W,y/H,x,y);if(!c)continue;const i=((y-a)*W+x)*4,al=c[3]??1;d[i]=mix(d[i],c[0],al);d[i+1]=mix(d[i+1],c[1],al);d[i+2]=mix(d[i+2],c[2],al);d[i+3]=255}ctx.putImageData(im,0,a)}
const sky=(ctx,st,cloud,ca=.8,sc=3,th=.5)=>{const r=ramp(st),c=cloud&&ramp(cloud);px(ctx,(u,v)=>{let k=r(v+(fbm(u*3,v*5)-.5)*.06);if(c){const o=shift(),f=fbm(u*sc+3+o,v*sc*2.6+1,6),g=fbm(u*sc+3.05+o,v*sc*2.6+1.12,6);const m=ss(th,th+.2,f)*ca;k=mc(k,c(cl(.5+(f-g)*5)),m)}return k})};
const ridge=(ctx,base,amp,fr,seed,col,col2,rough=5)=>{seed+=shift();const top=ramp(col);px(ctx,(u,v)=>{const y=base-amp*(fbm(u*fr+seed,seed,rough)-.35);if(v<y)return null;const t=cl((v-y)/(col2||.3));const k=top(cl(t+(fbm(u*9+seed,v*22)-.5)*.5));return[...k,ss(0,.003,v-y)]})};
const glow=(ctx,x,y,r,c,a=1)=>{const g=ctx.createRadialGradient(x*W,y*H,0,x*W,y*H,r*W);g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00');ctx.globalAlpha=a;ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1};
const reflect=(ctx,y,dark,al=.8)=>{const src=ctx.getImageData(0,0,W,H),s=src.data;px(ctx,(u,v,x,yy)=>{if(v<y)return null;const d=(v-y);const sy=Math.floor((y-d*1.0+(n2(u*7,v*90)-.5)*.03*(1+d*4))*H),sx=cl(Math.floor(x+(n2(u*14,v*70)-.5)*70*(d+.05)*4),0,W-1);const i=(cl(sy,0,H-1)*W+sx)*4;return[...mc([s[i],s[i+1],s[i+2]],hex(dark),.25+d*.6),al]})};
const dabs=(ctx,n,seed,f)=>{const r=rng(seed);for(let i=0;i<n;i++){const o=f(r,i);if(!o)continue;ctx.fillStyle=o.c;ctx.beginPath();ctx.ellipse(o.x*W,o.y*H,o.w,o.h??o.w,o.a??0,0,7);ctx.fill()}};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const pine=(ctx,x,y,h,c,r)=>{for(let k=0;k<9;k++){const t=k/9,w=h*.24*(t+.12);ctx.fillStyle=pick(r,c);ctx.beginPath();ctx.moveTo(x,y-h+h*t*.92);ctx.lineTo(x+w,y-h+h*(t*.92+.17));ctx.lineTo(x-w,y-h+h*(t*.92+.17));ctx.fill()}};
const S={
 stripe(c){sky(c,[[0,'#86aee6'],[.3,'#bccdf0'],[.46,'#ffd9bf'],[.52,'#ffe9cd']],[[0,'#b7a5dd'],[.5,'#ffd9d0'],[1,'#fff6ea']],.9,2.6,.47);glow(c,.72,.42,.3,'#fff3cf',.9);ridge(c,.47,.12,3,2,[[0,'#8f97d6'],[1,'#a9a6e0']],.2);ridge(c,.52,.09,4,5,[[0,'#6f79bd'],[1,'#8279cf']],.15);
  px(c,(u,v)=>{const y=.54+(fbm(u*3,4)-.5)*.03;if(v<y)return null;const d=(v-y)/(1-y),z=1/(d+.06),x=(u-.62)*z,w=Math.sin(x*9+fbm(u*3,v*3)*1.2),k=ramp([[0,'#35237e'],[.35,'#5a3fd0'],[.7,'#8d74f0'],[1,'#cdb8ff']])(cl(.5+w*.45+(fbm(u*40,v*40)-.5)*.6));return mc([168,150,226],k,ss(0,.25,d))});
  dabs(c,5200,3,r=>{const d=r()**.6;return{x:r(),y:.6+d*.4,w:1.5+d*7,h:2.5+d*13,a:(r()-.5)*.5,c:pick(r,['#6a4df5','#533afd','#a48dff','#d9c7ff','#3d2a9e','#f0b9e6','#7f9a6b'])}})},
 minion(c){sky(c,[[0,'#2f86d6'],[.35,'#7cc0ee'],[.55,'#d8eef5']],[[0,'#9dbbd9'],[.5,'#f3f6f5'],[1,'#fffdf4']],1,2.3,.46);ridge(c,.58,.1,3,8,[[0,'#6fa3a0'],[1,'#7fb08d']],.1);ridge(c,.61,.05,6,3,[[0,'#3f7a55'],[1,'#6a9b4e']],.08);
  px(c,(u,v)=>{const y=.6+(fbm(u*2.5,9)-.5)*.05;if(v<y)return null;const d=(v-y)/(1-y);return ramp([[0,'#c88a12'],[.4,'#f2b61c'],[.75,'#ffd83a'],[1,'#fff08a']])(cl(.55+(fbm(u*8/(d+.3),v*26)-.5)*1.7))});
  dabs(c,6500,5,r=>{const d=r()**.55;return{x:r(),y:.62+d*.38,w:1.5+d*9,h:1.5+d*8,a:r()*3,c:pick(r,['#ffdf3d','#ffcf1f','#fff3a0','#f0a90f','#5f8f34','#3f7030','#ffe76b'])}})},
 troopwebhost(c){sky(c,[[0,'#5f9fd0'],[.4,'#b9dbe6'],[.55,'#f7ead0']],[[0,'#b9c8d8'],[1,'#fffaf0']],.95,2.2,.48);ridge(c,.45,.3,2.6,12,[[0,'#7fa0b8'],[1,'#a5c0c4']],.3);ridge(c,.54,.14,3.4,21,[[0,'#4c7f78'],[1,'#6fa07c']],.2);const r=rng(4);for(let i=0;i<120;i++){const x=r()*W;pine(c,x,(.62+r()*.04)*H,90+r()*110,['#1f4d3c','#2c6347','#3d7a50','#18402f'],r)}reflect(c,.64,'#2c6a6e',.92);
  px(c,(u,v)=>{const y=.86-.17*ss(.42,0,u)-.13*ss(.62,1,u)+(fbm(u*7,2)-.5)*.03;if(v<y)return null;return ramp([[0,'#3f6f2c'],[.5,'#7ba63c'],[1,'#c9d765']])(cl(.5+(fbm(u*16,v*34)-.5)*1.6))});
  c.fillStyle='#e8843a';c.beginPath();c.moveTo(1360,690);c.lineTo(1270,820);c.lineTo(1470,820);c.fill();c.fillStyle='#b9552a';c.beginPath();c.moveTo(1360,690);c.lineTo(1470,820);c.lineTo(1530,790);c.fill();c.fillStyle='#4a2418';c.beginPath();c.moveTo(1358,725);c.lineTo(1332,820);c.lineTo(1388,820);c.fill();
  dabs(c,1500,8,r=>{const x=r(),e=.86-.17*ss(.42,0,x)-.13*ss(.62,1,x);const y=e+.03+r()*(1-e);return{x,y,w:2+r()*5,c:pick(r,['#fff6d8','#f6c945','#e9643e','#dfe88a','#3c6a2a','#ffffff'])}})},
 '3d-renderer'(c){sky(c,[[0,'#0b2f78'],[.3,'#1d5fc0'],[.5,'#6f9fe0'],[.6,'#ffc79a'],[.66,'#ffdcae']],[[0,'#234a9a'],[.5,'#5b80cc'],[1,'#ffc4b0']],.75,2.4,.5);ridge(c,.66,.12,3,14,[[0,'#1f4794'],[1,'#2a55a5']],.2);const r=rng(12);
  const tower=(x,w,h,col)=>{c.fillStyle=col;c.fillRect(x,.7*H-h,w,h);for(let y=.7*H-h+10;y<.69*H;y+=13)for(let q=x+5;q<x+w-5;q+=10)if(r()<.45){c.fillStyle=pick(r,['#ffd78a','#ffe9b8','#ffb765']);c.fillRect(q,y,5,7)}};
  for(let i=0;i<46;i++)tower(r()*W,34+r()*60,60+r()*190,pick(r,['#123067','#183d80','#0f2858','#244c96']));
  const X=1120;[[170,250],[128,360],[92,450],[58,520]].forEach(([w,h])=>tower(X-w/2,w,h,'#142f66'));c.fillStyle='#1b3c7c';c.beginPath();c.moveTo(X-29,180);c.lineTo(X,90);c.lineTo(X+29,180);c.fill();
  reflect(c,.7,'#0c2f73',.95);c.strokeStyle='#f3c443';c.lineWidth=9;c.beginPath();c.moveTo(-20,690);for(let x=0;x<=620;x+=20)c.lineTo(x,690-110*Math.sin(x/620*Math.PI));c.stroke();c.lineWidth=5;for(let x=40;x<620;x+=48){c.beginPath();c.moveTo(x,690-110*Math.sin(x/620*Math.PI));c.lineTo(x,690);c.stroke()}c.lineWidth=12;c.beginPath();c.moveTo(-10,692);c.lineTo(640,692);c.stroke()},
 runway(c){sky(c,[[0,'#160a35'],[.4,'#3a1a5e'],[.62,'#7a3a86']],null);px(c,(u,v)=>{let k=[0,0,0],a=0;for(let i=0;i<3;i++){const y=.5-.09*i+.12*Math.sin(u*4+i*1.7+fbm(u*3+i*5+shift(),i)*3),d=(y-v);const h=d>0?Math.exp(-d*5.5):Math.exp(d*50);const s=h*(.35+.65*n2(u*46+i*30,i*4+v*1.5))*.85;a=a+s*(1-a);k=mc(k,ramp([[0,'#76f0a4'],[.5,'#4fd6b8'],[1,'#c06bff']])(cl(d*2.6)),s/(a+.001))}return[...k,cl(a)*.92]},0,.7);dabs(c,260,6,r=>({x:r(),y:r()*.5,w:1+r()*2.4,c:'#f4e9ff'}));ridge(c,.6,.36,3.2,31,[[0,'#d5bdf2'],[.45,'#8f62bd'],[1,'#4b2674']],.28);ridge(c,.72,.16,4,44,[[0,'#6e3f9c'],[1,'#2b1248']],.16);reflect(c,.77,'#1d0c38',.95);const r=rng(9);for(let i=0;i<60;i++){const x=r()<.5?r()*.3:.7+r()*.3;pine(c,x*W,(.88+r()*.14)*H,130+r()*150,['#150828','#1f0d38','#2a1448'],r)}},
 'first-light'(c){sky(c,[[0,'#0b1030'],[.35,'#1b2360'],[.58,'#5a3f8c'],[.68,'#e08a78'],[.72,'#ffc58c']],[[0,'#1a1d4e'],[.6,'#3b3278'],[1,'#a45f86']],.7,2.2,.5);const b=(x,y,R,cs,s)=>{const r=rng(s);glow(c,x,y,R*1.5,cs[0],.35);for(let i=0;i<120;i++){const a=r()*6.283,q=Math.sqrt(r());c.strokeStyle=pick(r,cs);c.lineWidth=2.5+r()*3;c.globalAlpha=.9;c.beginPath();c.moveTo(x*W+Math.cos(a)*R*W*q*.55,y*H+Math.sin(a)*R*W*q*.55);c.lineTo(x*W+Math.cos(a)*R*W*q,y*H+Math.sin(a)*R*W*q+q*q*12);c.stroke()}c.globalAlpha=1};
  b(.2,.27,.12,['#ff8f5a','#ffd27a','#fff2c9'],1);b(.82,.2,.14,['#6fb4ff','#bfe0ff','#ffffff'],2);b(.6,.42,.07,['#ff6fa8','#ffc2dd','#fff'],3);ridge(c,.72,.1,3,55,[[0,'#241d52'],[1,'#191440']],.1);reflect(c,.74,'#12143e',.97);const r=rng(5);dabs(c,60,3,r=>({x:r(),y:.735+r()*.012,w:3,c:'#ffd694'}))},
 echo(c){sky(c,[[0,'#07070d'],[.5,'#141420'],[.75,'#241f2a']],[[0,'#0c0c15'],[1,'#2c2734']],.8,3,.45);const r=rng(3);for(let i=0;i<26;i++){const w=90+r()*170,h=260+r()*380,x=r()*W;c.fillStyle=pick(r,['#0d0d16','#13131f','#191826','#101019']);c.fillRect(x,.78*H-h,w,h);for(let y=.78*H-h+20;y<.74*H;y+=34)for(let q=x+12;q<x+w-20;q+=28)if(r()<.11){c.fillStyle=pick(r,['#d99a45','#f2c36b','#8a5a8f']);c.fillRect(q,y,12,18)}}
  px(c,(u,v)=>v<.78?null:mc([30,26,36],[12,11,18],(v-.78)*4.5));[[.15,.3],[.5,.24],[.86,.3]].forEach(([x,y])=>{c.fillStyle='#08080c';c.fillRect(x*W-4,y*H,8,(.8-y)*H);const g=c.createLinearGradient(0,y*H,0,.86*H);g.addColorStop(0,'rgba(255,205,110,.85)');g.addColorStop(1,'rgba(255,170,70,.12)');c.fillStyle=g;c.beginPath();c.moveTo(x*W-14,y*H);c.lineTo(x*W+14,y*H);c.lineTo(x*W+190,.85*H);c.lineTo(x*W-190,.85*H);c.fill();glow(c,x,y,.09,'#ffe3a0',1);c.fillStyle='#fff5d6';c.beginPath();c.ellipse(x*W,y*H,20,10,0,0,7);c.fill()});reflect(c,.82,'#100e16',.85)},
 'eeg-classification'(c){sky(c,[[0,'#8fb9c9'],[.3,'#cfdcd9'],[.5,'#fbd9c8'],[.62,'#f7b9a8']],[[0,'#c3b4c4'],[1,'#fff3ea']],.8,2.4,.5);glow(c,.3,.47,.2,'#fff4d8',1);for(let i=0;i<13;i++){const y0=.5+i*.042,t=i/12;const top=ramp([[0,'#e6a9a8'],[.35,'#8fb0b6'],[.7,'#33788c'],[1,'#123f59']])(t);px(c,(u,v)=>{const e=Math.exp(-Math.pow((u-.52-.1*Math.sin(i*1.9))*3.1,2)),y=y0-(.012+.1*e*n2(u*17+i*7+shift(),i*3.3)+.05*e*n2(u*44+i*3+shift(),i))-.008*Math.sin(u*9+i);if(v<y)return null;const d=v-y;return mc(d<.007?[255,246,234]:top,mc(top,[14,50,74],.35),cl(d*9+(n2(u*30,v*60)-.5)*.4))},.3,1)}},
 reels(c){sky(c,[[0,'#3f6f9a'],[.3,'#e6a57e'],[.5,'#ffcf94'],[.58,'#ffe6b8']],[[0,'#b86a5c'],[1,'#ffe9c6']],.85,2.2,.48);glow(c,.68,.46,.26,'#fff4cf',1);c.fillStyle='#fffbe6';c.beginPath();c.arc(.68*W,.46*H,46,0,7);c.fill();for(let i=0;i<6;i++){const t=i/5,L=ramp([[0,'#eba877'],[1,'#a85a3a']])(t),D=ramp([[0,'#b9745c'],[1,'#4e2620']])(t);px(c,(u,v)=>{const q=u*(1.6-.12*i)+i*1.37+shift()*.31,y=.54+i*.085-.085*Math.abs(Math.sin(q*2.3))**1.4;if(v<y)return null;const sh=ss(-.12,.12,Math.sin(q*4.6+.4)*.12+(v-y)*.8-.03);return mc(L,D,cl(sh+(n2(u*9,v*120)-.5)*.25))},.4,1)}}
};

// Safari has no canvas filters, so there the two that are needed are worked out by hand
const FILTERS='filter' in OffscreenCanvasRenderingContext2D.prototype;
function blurred(src,sd){ // three box blurs each way come out as a gaussian
  if(FILTERS){const c=surface();c.filter=`blur(${sd}px)`;c.drawImage(src,0,0);return c.getImageData(0,0,W,H).data}
  const d=src.getContext('2d').getImageData(0,0,W,H).data,r=Math.max(1,Math.round((Math.sqrt(4*sd*sd+1)-1)/2)),line=new Uint8ClampedArray(W);
  const run=(at,n,step)=>{for(let i=0,p=at;i<n;i++,p+=step)line[i]=d[p];let s=0;for(let i=-r;i<=r;i++)s+=line[cl(i,0,n-1)];for(let i=0,p=at;i<n;i++,p+=step){d[p]=s/(2*r+1);s+=line[Math.min(i+r+1,n-1)]-line[Math.max(i-r,0)]}};
  for(let k=0;k<3;k++)for(let ch=0;ch<3;ch++){for(let y=0;y<H;y++)run(y*W*4+ch,W,4);for(let x=0;x<W;x++)run(x*4+ch,H,W*4)}
  return d}
function recolour(ctx,deg,sat,bright){ // the same sums as CSS hue-rotate(), saturate() and brightness()
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),l=[.213,.715,.072];
  const hue=[[.213+c*.787-s*.213,.715-c*.715-s*.715,.072-c*.072+s*.928],[.213-c*.213+s*.143,.715+c*.285+s*.14,.072-c*.072-s*.283],[.213-c*.213-s*.787,.715-c*.715+s*.715,.072+c*.928+s*.072]];
  const im=ctx.getImageData(0,0,W,H),d=im.data;
  for(let i=0;i<d.length;i+=4){const [r,g,b]=hue.map(m=>cl(m[0]*d[i]+m[1]*d[i+1]+m[2]*d[i+2],0,255)),y=(l[0]*r+l[1]*g+l[2]*b)*(1-sat);d[i]=(y+r*sat)*bright;d[i+1]=(y+g*sat)*bright;d[i+2]=(y+b*sat)*bright}
  ctx.putImageData(im,0,0)}

const surface=()=>new OffscreenCanvas(W,H).getContext('2d',{willReadFrequently:true});
let canvas,o,hc;
async function paint({canvas:given,over,scene,seed=0,live=false,save=false}){
  if(given){canvas=given;o=surface();hc=surface();o.fillStyle='#8a7a70';o.fillRect(0,0,W,H);hc.fillStyle='#808080';hc.fillRect(0,0,W,H);
    if(live)o.drawImage(over??await createImageBitmap(await(await fetch(scene+'.webp')).blob()),0,0)}
  K=seed;const r=rng(91),show=canvas.getContext('2d');
  let rc=surface();S[scene](rc);
  if(seed){ // another day: the light shifts, and half the time the view is mirrored
    const g=surface(),q=rng(5);q();const look=[(q()-.5)*44,.85+q()*.4,.9+q()*.22];if(FILTERS)g.filter=`hue-rotate(${look[0]}deg) saturate(${look[1]}) brightness(${look[2]})`;else recolour(rc,...look);
    if(q()<.5){g.translate(W,0);g.scale(-1,1)}g.drawImage(rc.canvas,0,0);rc=g}
  const ref=rc.canvas;
  o.lineCap=hc.lineCap='round';o.lineJoin='round';
  // Light the paint's height from the top left and put the result on the visible canvas
  const light=()=>{const im=o.getImageData(0,0,W,H),a=im.data,h=hc.getImageData(0,0,W,H).data;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=(y*W+x)*4,e=(h[i+4+W*4]-h[i-4-W*4])*.17;a[i]-=e;a[i+1]-=e;a[i+2]-=e}show.putImageData(im,0,0)};
  const brushes=[34,17,9,5],share=[.16,.24,.28,.32];let before=0;
  for(let b0=0;b0<4;b0++){const R=brushes[b0];
    const d=blurred(ref,R*.45),cur=o.getImageData(0,0,W,H).data;
  const L=(x,y)=>{const i=(cl(y|0,0,H-1)*W+cl(x|0,0,W-1))*4;return d[i]*.3+d[i+1]*.59+d[i+2]*.11};const g=R*.72,pts=[];for(let y=0;y<H;y+=g)for(let x=0;x<W;x+=g)pts.push([x+(r()-.5)*g,y+(r()-.5)*g]);for(let i=pts.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[pts[i],pts[j]]=[pts[j],pts[i]]}
  const T=R>30?0:R>12?14:R>7?24:32;
  let n=0,t0=performance.now();for(const[x0,y0]of pts){n++;if((n&63)==0&&performance.now()-t0>(live?45:400)){if(live)light();postMessage({progress:before+share[b0]*n/pts.length});await new Promise(f=>setTimeout(f,0));t0=performance.now()}const i=(cl(y0|0,0,H-1)*W+cl(x0|0,0,W-1))*4,C=[d[i],d[i+1],d[i+2]];if(T&&Math.abs(C[0]-cur[i])+Math.abs(C[1]-cur[i+1])+Math.abs(C[2]-cur[i+2])<T*(1+r()))continue;
   let x=x0,y=y0,px0=0,py0=0;const path=[[x,y]],mx=4+Math.floor(r()*5),st=R*.95;for(let k=0;k<mx;k++){const e=R*.6,gx=L(x+e,y)-L(x-e,y),gy=L(x,y+e)-L(x,y-e),m=Math.hypot(gx,gy);let dx,dy;if(m<3){const a=(fbm(x/W*3,y/H*3,2)-.5)*3;dx=Math.cos(a);dy=Math.sin(a)}else{dx=-gy/m;dy=gx/m}if(dx*px0+dy*py0<0){dx=-dx;dy=-dy}if(k){dx=dx*.6+px0*.4;dy=dy*.6+py0*.4;const q=Math.hypot(dx,dy)||1;dx/=q;dy/=q}x+=dx*st;y+=dy*st;const j=(cl(y|0,0,H-1)*W+cl(x|0,0,W-1))*4;if(k>1&&Math.abs(d[j]-C[0])+Math.abs(d[j+1]-C[1])+Math.abs(d[j+2]-C[2])>58)break;path.push([x,y]);px0=dx;py0=dy}
   if(path.length<2)continue;const jit=(r()-.5)*(R>12?20:26),hue=(r()-.5)*12,nb=R>12?9:R>7?6:4;
   for(let b=0;b<nb;b++){const off=(b/(nb-1)-.5)*R*1.5,v=jit+(r()-.5)*20;const col=`rgba(${cl(C[0]+v+hue,0,255)|0},${cl(C[1]+v,0,255)|0},${cl(C[2]+v-hue,0,255)|0},${.72+r()*.28})`;const p=new Path2D();const cut=r()<.3?1:0;path.slice(0,path.length-(path.length>3?cut:0)).forEach(([a,b2],k,A)=>{const q=A[Math.min(k+1,A.length-1)],q0=A[Math.max(k-1,0)],tx=q[0]-q0[0],ty=q[1]-q0[1],l=Math.hypot(tx,ty)||1,X=a-ty/l*off,Y=b2+tx/l*off;k?p.lineTo(X,Y):p.moveTo(X,Y)});const lw=R*1.5/nb*(1+r()*.7);o.strokeStyle=col;o.lineWidth=lw;o.stroke(p);const h=(110+r()*70)|0;hc.strokeStyle=`rgba(${h},${h},${h},.8)`;hc.lineWidth=lw*.8;hc.stroke(p)}}
    before+=share[b0];
  }
  light();postMessage({done:true,blob:save?await canvas.convertToBlob({type:'image/webp',quality:.82}):undefined});
}
onmessage=e=>paint(e.data);
