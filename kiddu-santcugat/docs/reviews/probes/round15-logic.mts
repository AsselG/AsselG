// Round 15: the change logic alone, made-up map objects. No network, no store.
// From kiddu-santcugat/: npx tsx --conditions=react-server docs/reviews/probes/round15-logic.mts
import fs from 'node:fs';
import { ChangeReader, applyChanges, adoptIds, followed, answerWith } from '../../../scripts/osm-changes.ts';
import { osmPlaces } from '../../../pipeline/osm.ts';
const T=(t:any)=>Object.entries(t).map(([k,v])=>`<tag k="${k}" v="${v}"/>`).join('');
const way=(id:number,v:number,t:any,cs=9)=>`<way id="${id}" version="${v}" changeset="${cs}">${T(t)}</way>`;
const rel=(id:number,v:number,t:any,m:number[],cs=9)=>`<relation id="${id}" version="${v}" changeset="${cs}">${m.map(x=>`<member type="way" ref="${x}" role="outer"/>`).join('')}${T(t)}</relation>`;
const day=(c:any,b:string)=>{const r=new ChangeReader(followed(c));r.push(`<osmChange>${b}</osmChange>`);r.end();return r;};
const el=(id:number,tags:any,o:any={})=>({type:'way',id,tags,center:{lat:41.47,lon:2.08+id/100},bounds:{minlat:41.469,maxlat:41.471,minlon:2.079+id/100,maxlon:2.081+id/100},...o});
const base:any={credit:'',area:'sant-cugat',date:'2026-12-31',elements:[el(1,{leisure:'playground',name:'Parc U'}),el(2,{leisure:'park',name:'Parc Dos'}),el(3,{leisure:'playground'})]};
const names=(c:any)=>osmPlaces(c.elements,{now:'2027-01-06',town:'Sant Cugat'}).map(x=>`${x.v.item.title.ca} -> ${x.v.item.sourceUrl}`);
const show=(n:string,c:any)=>console.log(n,JSON.stringify(c.elements.map((e:any)=>[e.id,e.now??null,e.tags])),JSON.stringify(names(c)));
const redraw=`<delete>${way(1,5,{},100)}</delete><create>${rel(50,1,{leisure:'playground',name:'Parc U'},[1],100)}</create>`;
let c=applyChanges(base,[day(base,redraw),day(base,`<delete>${rel(50,2,{},[],101)}</delete>`)],'2027-01-06'); show('S1 redrawn day1, new drawing DELETED day3, same week:',c);
c=applyChanges(c,[day(c,'')],'2027-01-12'); show('S1 a week later:',c);
c=applyChanges(base,[day(base,redraw),day(base,`<modify>${rel(50,2,{leisure:'playground',name:'Parc U',access:'private'},[1],101)}</modify>`)],'x'); show('S2 redrawn then made private:',c);
c=applyChanges(base,[day(base,redraw),day(base,`<modify>${rel(50,2,{'disused:leisure':'playground',name:'Parc U'},[1],101)}</modify>`)],'x'); show('S3 redrawn then disused:',c);
c=applyChanges(base,[day(base,redraw)],'x'); let c2=applyChanges(c,[day(c,`<delete>${rel(50,2,{},[],101)}</delete>`)],'y'); show('S4 control, deletion in the NEXT refresh:',c2);
c=applyChanges(base,[day(base,`<delete>${way(1,5,{},100)}</delete>`)],'x'); c2=applyChanges(c,[day(c,`<modify>${way(1,6,{leisure:'playground',name:'Parc U'},101)}</modify>`)],'y'); show('S5 deleted by mistake, restored next week:',c2);
c=applyChanges(base,[day(base,`<modify>${way(1,5,{leisure:'playground',name:'Parc U',disused:'yes'})}</modify>`)],'x'); show('S7 disused=yes:',c);
c=applyChanges(base,[day(base,redraw)],'x'); console.log('S8 link of a redrawn place:',names(c));
const kept={...base,date:'2027-03-08'},built={...base,date:'2027-02-20',elements:[...base.elements,el(9,{leisure:'playground',name:'Parc Nou'})]};
const chosen=kept.date>=built.date?kept:adoptIds(built,kept); console.log('S9 new copy deployed 10 March, data of 20 Feb, store copy of 8 March:',names(chosen));
const real=JSON.parse(fs.readFileSync('data/osm-extract.json','utf8'));
const titles=(x:any)=>osmPlaces(x.elements,{now:'2027-01-06',town:'Sant Cugat'}).map(p=>p.v.item.title.ca); const all=titles(real); let single=0, ex='';
for(const e of real.elements.filter((e:any)=>e.tags.leisure==='playground'&&!e.tags.name)){ const r=new ChangeReader(followed(real));
 r.push(`<osmChange><delete><${e.type} id="${e.id}" version="99" changeset="5"/></delete><create><way id="777" version="1" changeset="5"><tag k="leisure" v="playground"/></way></create></osmChange>`); r.end();
 const left=titles(applyChanges(real,[r],'x')); const lost=all.filter(n=>!left.includes(n)); if(lost.length){single++;ex=lost[0]!;} }
console.log('S6 places',all.length,'| unnamed playgrounds whose redrawing takes a place off:',single,'e.g.',ex);
