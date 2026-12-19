export function normalize(x) {return String(x).normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')}
export function distance(a,b) {
 let r=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=0;i<a.length;i++){const n=[i+1];for(let j=0;j<b.length;j++)n.push(Math.min(n[j]+1,r[j+1]+1,r[j]+(a[i]!==b[j])));r=n}
 return r[b.length];
}
export function accuracy(expected,actual) {
 const e=normalize(expected),a=normalize(actual);const ew=e?e.split(' '):[],aw=a?a.split(' '):[];
 return {cer:e?distance([...e],[...a])/[...e].length:null,wer:ew.length?distance(ew,aw)/ew.length:null};
}
export function parseTsv(output) {
 const lines=new Map();
 for(const row of output.split(/\r?\n/).slice(1)){
  const [level,page,block,para,line,,left,top,width,height,conf,...parts]=row.split('\t');
  const text=parts.join('\t').trim();
  const box=[left,top,width,height].map(Number);
  if(level!=='5'||!text||!box.every(Number.isFinite)||!Number.isFinite(Number(conf)))continue;
  const id=[page,block,para,line].join(':');const prev=lines.get(id)??[];
  prev.push({text,box,confidence:Number(conf)});lines.set(id,prev);
 }
 return Array.from(lines.values(),words=>{const x=Math.min(...words.map(w=>w.box[0])),y=Math.min(...words.map(w=>w.box[1]));
 const r=Math.max(...words.map(w=>w.box[0]+w.box[2])),b=Math.max(...words.map(w=>w.box[1]+w.box[3]));
 return {text:words.map(w=>w.text).join(' '),box:[x,y,r-x,b-y]};});
}
export function targetScore(lines,target) {
 if(!target)return {status:'not_applicable',errorPx:null,inside:null};
 const match=lines.filter(x=>normalize(x.text).includes(normalize(target.text)));
 if(match.length!==1||!match[0].box)return {status:match.length>1?'ambiguous':'not_found',errorPx:null,inside:null};
 const [x,y,w,h]=match[0].box,[a,b,c,d]=target.box,px=x+w/2,py=y+h/2;
 return {status:'measured',errorPx:Math.hypot(px-(a+c/2),py-(b+d/2)),inside:px>=a&&px<=a+c&&py>=b&&py<=b+d};
}
