import fs from 'fs'; import {PNG} from 'pngjs';
const src=PNG.sync.read(fs.readFileSync('/home/claude/gsg/public/data/provinces.png'));
const w=JSON.parse(fs.readFileSync('/home/claude/gsg/public/data/world.json'));
const W=src.width,H=src.height; const [x0,y0,x1,y1]=(process.argv[2]||`0,0,${W},${H}`).split(',').map(Number);
const sc=+(process.argv[3]||0.5); const ow=Math.round((x1-x0)*sc), oh=Math.round((y1-y0)*sc);
const out=new PNG({width:ow,height:oh});
const col={}; const nat=Object.fromEntries(w.nations.map(n=>[n.tag,n.color]));
const hsl=(s)=>{const m=s.match(/hsl\((\d+),(\d+)%,(\d+)%\)/);if(!m){const h=s.replace('#','');return [0,2,4].map(i=>parseInt(h.substr(i,2),16))}let [h,S,L]=m.slice(1).map(Number);S/=100;L/=100;const k=n=>(n+h/30)%12,a=S*Math.min(L,1-L),f=n=>L-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return [f(0)*255,f(8)*255,f(4)*255]};
for(const p of w.provinces){let c; if(p.k==='s')c=[40,70,110]; else if(p.k==='w')c=[90,85,80]; else if(p.own)c=hsl(nat[p.own]); else {const h=(p.id*2654435761)>>>0; c=[120+h%60,110+(h>>8)%50,90+(h>>16)%40];} col[p.id]=c;}
for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){const sx=Math.floor(x0+x/sc),sy=Math.floor(y0+y/sc);const i=(sy*W+sx)*4;const l=src.data[i]|(src.data[i+1]<<8);
 const r=((sy*W+Math.min(W-1,sx+1))*4), d=(Math.min(H-1,sy+1)*W+sx)*4; const lr=src.data[r]|(src.data[r+1]<<8), ld=src.data[d]|(src.data[d+1]<<8);
 let c=col[l]||[0,0,0]; if(lr!==l||ld!==l) c=c.map(v=>v*0.55); const o=(y*ow+x)*4; out.data[o]=c[0];out.data[o+1]=c[1];out.data[o+2]=c[2];out.data[o+3]=255;}
fs.writeFileSync(process.argv[4]||'/tmp/map.png',PNG.sync.write(out));
