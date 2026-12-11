// Builds public/data/big.json from Wikidata (CC0) using tools/big-specs.txt.
// Run: node --experimental-strip-types tools/gen-big.mjs   (results cached in tools/cache/big/)
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {keyOf,estimateFromLangs} from '../src/core/rarity.ts';
import {ALL_PROMPTS} from '../src/data/index.ts';
const UA={'user-agent':'outlier-word-game-datagen/1.0',accept:'application/json'},C='tools/cache/big/';mkdirSync(C,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u){for(let t=0;t<5;t++){try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(65000)});
 if(r.status===429||r.status===503){await sleep(1000*(+r.headers.get('retry-after')||20));continue}
 if(!r.ok)return null;return await r.json()}catch(e){if(e.name==='TimeoutError')return null;await sleep(5000)}}return null}
const sparql=async(rel,q,min)=>{const w=rel==='p'?`?i wdt:P106 wd:${q}.`:rel==='t'?`?i wdt:P171+ wd:${q}.`:`?i (wdt:P31|wdt:P279)/wdt:P279* wd:${q}.`;
 const j=await get('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(`SELECT DISTINCT ?l ?n WHERE{${w}?i wikibase:sitelinks ?n.FILTER(?n>${min})?i rdfs:label ?l.FILTER(LANG(?l)="en")}ORDER BY DESC(?n) LIMIT 1600`));
 await sleep(1200);return j?j.results.bindings.map(b=>[b.l.value,+b.n.value]):null};
// same ground as a hand-written topic
const SKIP=new Set(['cheese','dog-breed-from-anywhere-in-the-world','cat-breed-from-anywhere-in-the-world','mineral-species','weather-phenomenon','musical-instrument-from-anywhere','programming-language-of-any-era','sport-of-any-kind','board-game-from-anywhere','martial-art-style','philosopher-of-any-era','mountain-range-of-the-world','mixed-drink'].map(x=>'w-'+x));
const have=new Set(ALL_PROMPTS.map(p=>p.text.toLowerCase()));
const ICON={Food:'Soup',Animals:'PawPrint',Nature:'Trees',Places:'Landmark',People:'PersonStanding',Pop:'PartyPopper',Stuff:'Puzzle',Words:'Feather',Body:'Thermometer',Sport:'Trophy'};
// the extra name wins; a generated duplicate of it is dropped
function addExtra(p,x){const keys=new Set(x.split(/[;|]/).map(s=>keyOf(s.trim())));const keep=s=>s.split('; ').filter(e=>!e.split(/[=]/)[0].split('|').some(n=>keys.has(keyOf(n))));
 const top=keep(p.answers),rest=keep(p.tail);p.answers=top.join('; ');p.tail=[...rest,...x.split('; ')].join('; ')}
const prompts=[],fame={},dropped=[];let cat,rel;
for(const line of readFileSync('tools/big-specs.txt','utf8').split(/\r?\n/)){if(!line.trim())continue;
 if(line[0]==='@'){[cat,rel]=line.slice(1).split(' ');continue}
 const [phrase,term]=line.split(';');
 const text=`Name ${/^(?!uni)[aeiou]/i.test(phrase)?'an':'a'} ${phrase}`,id='w-'+phrase.toLowerCase().replace(/[^a-z0-9]+/g,'-');
 if(SKIP.has(id)||have.has(text.toLowerCase()))continue;
 const f=C+id+'.json';let rows=existsSync(f)?JSON.parse(readFileSync(f)):null;
 if(!rows){const s=await get('https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=4&search='+encodeURIComponent(term));
  rows=[];let q='';for(const c of s?.search??[]){if(/scientific article|disambiguation|family name|film by|album|song by/i.test(c.description??''))continue;
   let r=await sparql(rel,c.id,rel==='p'?20:3);if(r===null)r=await sparql(rel,c.id,rel==='p'?45:20);
   if(r&&r.length>rows.length){rows=r;q=c.id}if(rows.length>=80)break}
  writeFileSync(f,JSON.stringify(rows));console.log(id,q,rows.length)}
 if(/festival|award/.test(id))rows=rows.filter(([l])=>!/\b(19|20)\d\d\b/.test(l));
 const seen=new Set(),items=[];
 for(const [l,n] of rows){const name=l.replace(/\s*\(.*?\)/g,'').toLowerCase().trim(),k=keyOf(name);
  if(!k||seen.has(k)||name.length>48||name.length<2||/[;|=,:]|^q\d+$|^list of/.test(name)||!/^[\p{Script=Latin}\d .'&\-!]+$/u.test(name))continue;seen.add(k);items.push([name,n,k])}
 if(items.length<60){dropped.push(id);continue}
 if(rel==='p'){const last={};for(const it of items){const w=it[0].split(' ').pop();last[w]=(last[w]??0)+1}
  for(const it of items){const w=it[0].split(' ').pop();if(it[0].includes(' ')&&last[w]===1&&w.length>3&&!seen.has(keyOf(w))){it[3]=w;seen.add(keyOf(w))}}}
 const nm=i=>i[3]?i[0]+'|'+i[3]:i[0];
 const top=items.slice(0,40),sum=top.reduce((s,_,i)=>s+1/(i+3),0);
 const answers=top.map((it,i)=>`${nm(it)}=${Math.max(1,Math.round(1000/(i+3)/sum))}`).join('; ');
 const tail=items.slice(40);
 fame[id]=tail.map(i=>[i[2],estimateFromLangs(i[1])]).filter(x=>x[1]!==1).map(x=>x[0]+':'+x[1]).join(',');
 prompts.push({id,text,cat,icon:ICON[cat],answers,tail:tail.map(nm).join('; ')});}
// hand additions where Wikidata is thin
const extra=JSON.parse(readFileSync('tools/big-extra.json'));for(const p of prompts)if(extra[p.id])addExtra(p,extra[p.id]);
writeFileSync('public/data/big.json',JSON.stringify({prompts,fame}));
console.log('DONE prompts',prompts.length,'answers',prompts.reduce((s,p)=>s+p.answers.split(';').length+p.tail.split(';').length,0),'dropped',dropped.length,dropped.join(' '));
