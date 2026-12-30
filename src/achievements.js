'use strict';
// 100 achievements. Each: id, name, desc, icon, check(stats) ->
// {progress, target, notable?} notable = a chart item worth showing on reveal.
const A = [];
const add = (id, name, desc, icon, check) => A.push({ id, name, desc, icon, check });
const cnt = (n, target, notable) => ({ progress: Math.min(n, target), target, notable });

// Scratch milestones
for (const n of [1,5,10,25,50,75,100,150,200,300,500,750,1000])
  add(`scratch-${n}`, n===1?'First Scratch':`${n} Scratched`,
    `Scratch ${n} tile${n>1?'s':''}`, '🪙',
    s => cnt(s.scratched.length, n, s.scratched[n-1]));
// Charts created
for (const n of [1,2,3,5,10])
  add(`charts-${n}`, n===1?'Chart Maker':`${n} Charts`,
    `Create ${n} chart${n>1?'s':''}`, '🗂️', s => cnt(s.charts.length, n));
// Charts finished
for (const n of [1,2,3,5])
  add(`finished-${n}`, n===1?'First Chart Finished':`${n} Charts Finished`,
    `Fully scratch ${n} chart${n>1?'s':''}`, '🏆', s => cnt(s.finishedCharts, n));
// Sections completed within one chart
for (const n of [10,25,50,75])
  add(`top-${n}`, `Top ${n} Completed`, `Scratch every tile in a Top ${n}`, '👑',
    s => cnt(s.bestSection(n), n));
// Rank feats
add('rank-1','Number One','Scratch a #1 tile','🥇',
  s => cnt(s.scratched.some(i=>i.rank===1)?1:0,1,s.scratched.find(i=>i.rank===1)));
add('rank-top3','Podium','Scratch ranks 1–3 on one chart','🏅',
  s => cnt(s.bestRankRun(3),3));
add('rank-top5','Top Five','Scratch ranks 1–5 on one chart','🎖️',
  s => cnt(s.bestRankRun(5),5));
add('rank-100','The Last Tile','Scratch a #100 tile','🔚',
  s => cnt(s.scratched.some(i=>i.rank===100)?1:0,1,s.scratched.find(i=>i.rank===100)));
// Decades
for (let d=1930; d<=2020; d+=10)
  add(`decade-${d}`,`${d}s`,`Scratch a film from the ${d}s`,'📽️',
    s => { const it=s.scratched.find(i=>i.year>=d&&i.year<d+10);
           return cnt(it?1:0,1,it); });
for (const n of [3,5,8])
  add(`decades-${n}`,`${n} Decades`,`Scratch films from ${n} different decades`,'🕰️',
    s => cnt(s.decades.size,n));
// Genres
for (const g of ['Action','Comedy','Drama','Family','Animation','Adventure',
                 'Science Fiction','Fantasy','Romance','Mystery','Thriller','Documentary'])
  add(`genre-${g.toLowerCase().replace(/[^a-z]+/g,'-')}`,g,
    `Scratch a ${g} title`,'🎭',
    s => { const it=s.scratched.find(i=>i.genres.includes(g));
           return cnt(it?1:0,1,it); });
for (const n of [5,10])
  add(`genres-${n}`,`${n} Genres`,`Scratch titles from ${n} different genres`,'🌈',
    s => cnt(s.genres.size,n));
// Ratings
for (const r of ['G','PG','PG-13'])
  add(`rating-${r.toLowerCase()}`,`Rated ${r}`,`Scratch a ${r} title`,'🎟️',
    s => { const it=s.scratched.find(i=>i.contentRating===r);
           return cnt(it?1:0,1,it); });
add('rating-unrated','Unrated','Scratch an unrated title','❔',
  s => { const it=s.scratched.find(i=>!i.contentRating); return cnt(it?1:0,1,it); });
// Spins
for (const n of [1,10,25,50,100])
  add(`spin-${n}`,n===1?'First Spin':`${n} Spins`,`Use Spin a random pick ${n} time${n>1?'s':''}`,'🎡',
    s => cnt(s.spins,n));
// Unlocks waiting
for (const n of [1,10,50])
  add(`ready-${n}`,n===1?'First Unlock':`${n} Unlocks`,`Unlock ${n} tile${n>1?'s':''} by watching`,'🔓',
    s => cnt(s.unlocked,n));
// TV
for (const n of [1,5,10])
  add(`tv-${n}`,n===1?'Season One Done':`${n} Shows`,
    `Scratch ${n} TV show${n>1?'s':''}`,'📺',
    s => cnt(s.scratched.filter(i=>i.type==='show').length,n,
             s.scratched.find(i=>i.type==='show')));
// Movies
for (const n of [10,50,100])
  add(`movies-${n}`,`${n} Movies`,`Scratch ${n} movies`,'🍿',
    s => cnt(s.scratched.filter(i=>i.type==='movie').length,n));
// Distinct titles
for (const n of [10,25,50,75,100])
  add(`distinct-${n}`,`${n} Different Titles`,`Scratch ${n} different titles`,'📚',
    s => cnt(s.distinct,n));
// Chart habits
add('favourite','Favourite','Star a chart','⭐', s=>cnt(s.charts.some(c=>c.favourite)?1:0,1));
add('shared','Shared','Share a chart with other users','🤝',
  s=>cnt(s.charts.some(c=>c.visibility==='users')?1:0,1));
// Scratch days
for (const n of [3,5,10])
  add(`day-${n}`,`${n} in a Day`,`Scratch ${n} tiles in one day`,'🔥',
    s=>cnt(s.bestDay,n));
for (const n of [3,7,30])
  add(`days-${n}`,`${n} Scratch Days`,`Scratch on ${n} different days`,'📅',
    s=>cnt(s.scratchDays,n));
add('weekend','Weekend Watcher','Scratch a tile on a weekend','🌤️',
  s=>cnt(s.scratched.some(i=>{const p=parts(i.scratchedAt);return p&&(p.weekday==='Sat'||p.weekday==='Sun');})?1:0,1));
add('weekday','Weekday Watcher','Scratch a tile on a weekday','💼',
  s=>cnt(s.scratched.some(i=>{const p=parts(i.scratchedAt);return p&&p.weekday!=='Sat'&&p.weekday!=='Sun';})?1:0,1));
// Eras
add('pre-1950','Golden Age','Scratch a film from before 1950','🎞️',
  s=>{const it=s.scratched.find(i=>i.year&&i.year<1950);return cnt(it?1:0,1,it);});
add('pre-1940','Silver Screen','Scratch a film from before 1940','🌙',
  s=>{const it=s.scratched.find(i=>i.year&&i.year<1940);return cnt(it?1:0,1,it);});
add('this-year','Fresh Release','Scratch a film from this year','✨',
  s=>{const y=new Date().getFullYear();const it=s.scratched.find(i=>i.year===y);return cnt(it?1:0,1,it);});
add('future','From the Future','Scratch a film dated next year or later','🚀',
  s=>{const y=new Date().getFullYear();const it=s.scratched.find(i=>i.year>y);return cnt(it?1:0,1,it);});
// Scores
add('score-9','Nine Plus','Scratch a tile scoring 9.0 or higher','💎',
  s=>{const it=s.scratched.find(i=>i.score>=9);return cnt(it?1:0,1,it);});
add('score-95','Near Perfect','Scratch a tile scoring 9.5 or higher','👑',
  s=>{const it=s.scratched.find(i=>i.score>=9.5);return cnt(it?1:0,1,it);});
add('score-low','Hidden Gem','Scratch a tile scoring under 7.0','🪨',
  s=>{const it=s.scratched.find(i=>i.score&&i.score<7);return cnt(it?1:0,1,it);});
add('boosted','Server Favourite','Scratch a tile boosted by server ratings','❤️',
  s=>{const it=s.scratched.find(i=>i.boost>0);return cnt(it?1:0,1,it);});
add('boosted-10','Crowd Pleaser','Scratch 10 boosted tiles','🎉',
  s=>cnt(s.scratched.filter(i=>i.boost>0).length,10));
add('tv-chart','Mixed Chart','Finish a chart that includes TV shows','📺',
  s=>cnt(s.finishedTvCharts,1));

function buildStats({ charts, items, spins, library, birthday, ledger }) {
  const scratched = items.filter(i=>i.state==='scratched')
    .sort((a,b)=>(a.scratchedAt||0)-(b.scratchedAt||0));
  const byChart = new Map();
  for (const i of items) {
    if (!byChart.has(i.chartId)) byChart.set(i.chartId,[]);
    byChart.get(i.chartId).push(i);
  }
  let finishedCharts=0, finishedTvCharts=0;
  for (const list of byChart.values()) {
    if (list.length && list.every(i=>i.state==='scratched')) {
      finishedCharts++;
      if (list.some(i=>i.type==='show')) finishedTvCharts++;
    }
  }
  const days = new Map();
  for (const i of scratched) if (i.scratchedAt) {
    const d=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Denver'}).format(new Date(i.scratchedAt*1000));
    days.set(d,(days.get(d)||0)+1);
  }
  const L=ledger||{};
  return {
    charts: [...charts,
      ...Array.from({length:Math.max(0,(L.charts||0)-charts.length)},()=>({favourite:0,visibility:'private'})),
      ...(L.favourite&&!charts.some(c=>c.favourite)?[{favourite:1,visibility:'private'}]:[]),
      ...(L.shared&&!charts.some(c=>c.visibility==='users')?[{favourite:0,visibility:'users'}]:[])],
    scratched, spins: Math.max(spins||0,L.spins||0), library: library||[], birthday: birthday||null,
    finishedCharts: Math.max(finishedCharts,L.finished||0),
    finishedTvCharts: Math.max(finishedTvCharts,L.finishedTv||0),
    unlocked: Math.max(items.filter(i=>i.state!=='locked').length,L.unlocked||0),
    distinct: new Set(scratched.map(i=>i.guid)).size,
    decades: new Set(scratched.filter(i=>i.year).map(i=>Math.floor(i.year/10)*10)),
    genres: new Set(scratched.flatMap(i=>i.genres||[])),
    bestDay: Math.max(0,...days.values()),
    scratchDays: days.size,
    bestSection(n){ let best=0;
      for (const list of byChart.values())
        best=Math.max(best,list.filter(i=>i.rank<=n&&i.state==='scratched').length);
      return best; },
    bestRankRun(n){ let best=0;
      for (const list of byChart.values()) {
        let run=0;
        for (let r=1;r<=n;r++)
          if (list.some(i=>i.rank===r&&i.state==='scratched')) run++;
        best=Math.max(best,run);
      } return best; },
  };
}

/* ---- unique challenges replacing dull number-climbers ---- */
const TZ='America/Denver';
const parts = sec => { if(!sec) return null;
  const p={}; for(const x of new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour:'numeric',hourCycle:'h23',month:'numeric',day:'numeric',weekday:'short'}).formatToParts(new Date(sec*1000))) p[x.type]=x.value;
  return {hour:+p.hour%24, month:+p.month, day:+p.day, weekday:p.weekday}; };
const watchedAt = i => i.lastViewedAt || i.unlockedAt || i.scratchedAt;
const atHour = (lo,hi) => s => { const it=s.scratched.find(i=>{const p=parts(watchedAt(i));return p&&p.hour>=lo&&p.hour<hi;});
  return cnt(it?1:0,1,it); };
const titleSet = (re) => s => { const all=(s.library||[]).filter(l=>re.test(l.title));
  const done=all.filter(l=>l.watched);
  return {progress:done.length,target:Math.max(all.length,1),
    list:all.map(l=>({title:l.title,year:l.year||null,watched:!!l.watched}))
      .sort((a,b)=>(a.watched-b.watched)||a.title.localeCompare(b.title)),
    notable:done.length?{guid:done[done.length-1].guid,title:done[done.length-1].title}:null}; };
const inMonth = (month, pred) => s => { const it=s.scratched.find(i=>{const p=parts(watchedAt(i));return p&&p.month===month&&pred(i);});
  return cnt(it?1:0,1,it); };
const UNIQUE = [
 ['night-owl','Night Owl','Finish a film after midnight','🦉',atHour(0,4)],
 ['early-bird','Early Bird','Finish a film before 7am','🐓',atHour(4,7)],
 ['lunch-break','Lunch Break','Finish a film between 11am and 1pm','🥪',atHour(11,13)],
 ['prime-time','Prime Time','Finish a film between 7pm and 9pm','📺',atHour(19,21)],
 ['sprinter','Sprinter','Scratch 3 tiles within 7 days','👟',s=>{
   const t=s.scratched.map(i=>i.scratchedAt).filter(Boolean).sort((a,b)=>a-b); let best=0;
   for(let i=0;i<t.length;i++) best=Math.max(best,t.filter(x=>x>=t[i]&&x<t[i]+7*86400).length);
   return cnt(best,3);}],
 ['double-feature','Double Feature','Scratch 2 tiles in one day','🎞️',s=>cnt(s.bestDay,2)],
 ['marathon','Marathon','Scratch 4 tiles in one day','🏃',s=>cnt(s.bestDay,4)],
 ['weekend-warrior','Weekend Warrior','Scratch 3 tiles across one weekend','🌤️',s=>{
   const byWeekend={};
   for(const i of s.scratched){ if(!i.scratchedAt) continue;
     const d=new Date(i.scratchedAt*1000);
     const key=new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(d);
     const p=parts(i.scratchedAt);
     if(p.weekday==='Sat') byWeekend[key]=(byWeekend[key]||0)+1;
     if(p.weekday==='Sun'){ const sat=new Date(d.getTime()-86400000);
       const k=new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(sat);
       byWeekend[k]=(byWeekend[k]||0)+1; } }
   return cnt(Math.max(0,...Object.values(byWeekend)),3);}],
 ['dinosaurs','Befriend the Dinosaurs','Watch every dinosaur film on the server','🦕',
   titleSet(/jurassic|dinosaur|land before time|good dinosaur|\bdino\b|prehistoric/i)],
 ['dragons','Dragon Friend','Watch every dragon film on the server','🐉',
   titleSet(/dragon|how to train your dragon|ete|pete.s dragon/i)],
 ['space-cadet','Space Cadet','Watch every space film on the server','👨‍🚀',
   titleSet(/star wars|star trek|space|galaxy|planet|mars|moon|apollo|gravity|interstellar/i)],
 ['royal-court','Royal Court','Watch every royal film on the server','👑',
   titleSet(/\b(king|queen|prince|princess|royal|crown)\b/i)],
 ['christmas-july','Christmas in July','Watch a Christmas film in July','🎄',
   inMonth(7,i=>/christmas|santa|elf|grinch|holiday/i.test(i.title))],
 ['valentine','Valentine','Watch a romance in February','💘',
   inMonth(2,i=>i.genres.includes('Romance'))],
 ['spooky-season','Spooky Season','Watch a mystery or thriller in October','🎃',
   inMonth(10,i=>i.genres.includes('Mystery')||i.genres.includes('Thriller'))],
 ['alphabet-soup','Alphabet Soup','Scratch titles starting with 15 different letters','🔤',s=>
   cnt(new Set(s.scratched.map(i=>(i.title||'').replace(/^the /i,'')[0]?.toUpperCase()).filter(c=>/[A-Z]/.test(c||''))).size,15)],
 ['century-apart','Century Apart','Scratch two films 100+ years apart','🕰️',s=>{
   const y=s.scratched.map(i=>i.year).filter(Boolean);
   const span=y.length?Math.max(...y)-Math.min(...y):0;
   return cnt(span>=100?2:Math.min(y.length,1),2);}],
 ['time-twins','Time Twins','Scratch two films from the same year','⏳',s=>{
   const seen={}; let dup=0; for(const i of s.scratched){ if(i.year&&seen[i.year])dup=1; seen[i.year]=1; }
   return cnt(dup?2:Math.min(s.scratched.filter(i=>i.year).length,1),2);}],
 ['palindrome','Palindrome','Scratch a film from a palindrome year','🪞',s=>{
   const it=s.scratched.find(i=>i.year&&String(i.year)===String(i.year).split('').reverse().join(''));
   return cnt(it?1:0,1,it);}],
 ['sequel-season','Sequel Season','Scratch a sequel','2️⃣',s=>{
   const it=s.scratched.find(i=>/(\b(2|3|4|5|ii|iii|iv|v)\b|part (two|three|2|3)|chapter (two|2))/i.test(i.title));
   return cnt(it?1:0,1,it);}],
 ['one-word','One-Word Wonder','Scratch a one-word title','💬',s=>{
   const it=s.scratched.find(i=>i.title&&!/\s/.test(i.title.trim()));
   return cnt(it?1:0,1,it);}],
 ['long-title','Long Title','Scratch a title 35+ characters long','📜',s=>{
   const it=s.scratched.find(i=>(i.title||'').length>=35);
   return cnt(it?1:0,1,it);}],
 ['remake','Remake','Scratch the same title from two different years','🎭',s=>{
   const by={}; let found=null;
   for(const i of s.scratched){ const k=(i.title||'').toLowerCase();
     if(by[k]&&by[k]!==i.year) found=i; by[k]=i.year; }
   return cnt(found?2:Math.min(s.scratched.length,1),2,found);}],
 ['number-title','Number in the Title','Scratch a title containing a number','🔢',s=>{
   const it=s.scratched.find(i=>/\d/.test(i.title||''));
   return cnt(it?1:0,1,it);}],
];
const REPLACE = ['scratch-150','scratch-200','scratch-300','scratch-500','scratch-750','scratch-1000',
 'charts-3','charts-5','charts-10','finished-3','finished-5','top-75','decades-8','genres-10',
 'spin-50','spin-100','ready-50','tv-10','movies-100','distinct-50','distinct-75','distinct-100',
 'day-10','days-30'];
REPLACE.forEach((oldId,idx)=>{ const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=UNIQUE[idx];
  if(pos>=0) A[pos]={id,name,desc,icon,check}; });


/* ---- specific film, specific day ---- */
const onDay=(month,day,pred)=>s=>{const it=s.scratched.find(i=>{const p=parts(watchedAt(i));
  return p&&p.month===month&&p.day===day&&pred(i);});return cnt(it?1:0,1,it);};
const titleIs=re=>i=>re.test(i.title||'');
const DATED=[
 ['groundhog-day','Groundhog Day','Watch Groundhog Day on February 2','🦫',onDay(2,2,titleIs(/groundhog day/i))],
 ['may-fourth','May the Fourth','Watch a Star Wars film on May 4','⚔️',onDay(5,4,titleIs(/star wars/i))],
 ['pi-day','Pi Day','Watch Life of Pi on March 14','🥧',onDay(3,14,titleIs(/life of pi/i))],
 ['independence-day','Independence Day','Watch Independence Day on July 4','🎆',onDay(7,4,titleIs(/independence day/i))],
 ['directors-chair',"Director's Chair",'Watch 5 films by the same director','🎬',s=>{
   const counts=new Map();
   for(const f of (s.library||[]).filter(l=>l.watched&&l.type!=='show'))
     for(const d of f.directors||[])counts.set(d,(counts.get(d)||0)+1);
   const best=[...counts.entries()].sort((a,b)=>b[1]-a[1])[0];
   return {progress:Math.min(best?best[1]:0,5),target:5,
     list:best?[{title:`${best[0]} — ${best[1]} film${best[1]===1?'':'s'}`,year:null,watched:true}]:[],
     notable:null};}],
 ['halloween-night','Halloween Night','Watch a mystery or thriller on October 31','🎃',onDay(10,31,i=>i.genres.includes('Mystery')||i.genres.includes('Thriller'))],
 ['christmas-eve','Christmas Eve','Watch a Christmas film on December 24','🎄',onDay(12,24,titleIs(/christmas|santa|elf|grinch/i))],
 ['new-years-eve','New Year\'s Eve','Finish a film on December 31','🥂',onDay(12,31,()=>true)],
 ['april-fools','April Fools','Watch a comedy on April 1','🃏',onDay(4,1,i=>i.genres.includes('Comedy'))],
 ['pirate-day','Talk Like a Pirate','Watch a pirate film on September 19','🏴‍☠️',onDay(9,19,titleIs(/pirate|treasure island|hook/i))],
 ['leap-day','Leap Day','Watch Leap Year or Leap! on February 29','🐸',onDay(2,29,titleIs(/^leap year$|^leap!$/i))],
 ['friday-13th','Friday the 13th','Watch a mystery or thriller on Friday the 13th','🐈‍⬛',s=>{
   const it=s.scratched.find(i=>{const p=parts(watchedAt(i));
     return p&&p.weekday==='Fri'&&p.day===13&&(i.genres.includes('Mystery')||i.genres.includes('Thriller'));});
   return cnt(it?1:0,1,it);}],
];
const REPLACE2=['charts-2','finished-2','top-25','top-50','decades-3','decades-5','genres-5',
 'spin-25','ready-10','movies-50','distinct-25','days-7'];
REPLACE2.forEach((oldId,idx)=>{const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=DATED[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


const posN=A.findIndex(a=>a.id==='scratch-75');
if(posN>=0)A[posN]={id:'nightmare-halfway',name:'Halfway to Christmas',
 desc:'Watch The Nightmare Before Christmas on November 27 or 28, halfway between Halloween and Christmas',
 icon:'🎃',check:s=>{const it=s.scratched.find(i=>{const p=parts(watchedAt(i));
   return p&&p.month===11&&(p.day===27||p.day===28)&&/nightmare before christmas/i.test(i.title||'');});
   return cnt(it?1:0,1,it);}};


/* ---- story chains: three specific films, one story ---- */
const chain = steps => s => {
  const list = steps.map(([label, re]) => {
    const hit = (s.library||[]).find(l => re.test(l.title));
    return { title: label, year: null, watched: !!(hit && hit.watched) };
  });
  const done = list.filter(l => l.watched).length;
  return { progress: done, target: steps.length, list, notable: null };
};
const CHAINS = [
 ['space-race','Space Race','October Sky, then Apollo 13, then The Martian','🚀', chain([
   ['October Sky — build the rocket', /^october sky$/i],
   ['Apollo 13 — reach the Moon', /^apollo 13$/i],
   ['The Martian — survive Mars', /^the martian$/i]])],
 ['live-a-life','Live a Life','Date, marry, raise the kids','💍', chain([
   ['Legally Blonde — dating', /^legally blonde$/i],
   ['Father of the Bride — marriage', /^father of the bride$/i],
   ['Cheaper by the Dozen — raising kids', /^cheaper by the dozen$/i]])],
 ['question-everything','Question Everything','Watch a film with a question mark in the title','❓',s=>{
   const done=(s.library||[]).filter(l=>l.watched&&l.type!=='show'&&/\?/.test(l.title||''));
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:f.title,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['wizards-path',"Wizard's Path",'Apprentice, school, master','🧙', chain([
   ['The Sword in the Stone — the apprentice', /^the sword in the stone$/i],
   ["Harry Potter and the Sorcerer's Stone — the school", /harry potter and the (sorcerer|philosopher)/i],
   ["The Sorcerer's Apprentice — the master", /^the sorcerer's apprentice$/i]])],
];
['spin-10','movies-10','distinct-10','days-3'].forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=CHAINS[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


/* ---- library history ---- */
const LIBRARY_ACH = [
 ['first-addition','First Addition','Watch the first film ever added to the server','🏺',s=>{
   const films=(s.library||[]).filter(l=>l.addedAt>0&&l.type!=='show').sort((a,b)=>a.addedAt-b.addedAt);
   const first=films[0];
   return {progress:first&&first.watched?1:0,target:1,
     list:first?[{title:`${first.title} — first on the server`,year:null,watched:!!first.watched}]:null,
     notable:first&&first.watched?{guid:first.guid,title:first.title}:null};}],
 ['fresh-arrival','Fresh Arrival','Watch a film within a week of it being added','🔥',s=>{
   const hit=(s.library||[]).find(l=>l.watched&&l.type!=='show'&&l.addedAt>0&&l.lastViewedAt>=l.addedAt&&l.lastViewedAt-l.addedAt<=7*86400);
   return cnt(hit?1:0,1,hit?{guid:hit.guid,title:hit.title}:null);}],
];
['day-3','day-5'].forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=LIBRARY_ACH[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


/* ---- triple threat ---- */
const TRIPLE = [['triple-threat','Triple Threat',
  'Watch one person direct a film, act in another, and voice an animated film','🎭',s=>{
  const films=(s.library||[]).filter(l=>l.type!=='show');
  const people=new Map();
  const slot=(name,kind,film)=>{ if(!people.has(name))people.set(name,{});
    const p=people.get(name);
    if(!p[kind]||(film.watched&&!p[kind].watched))p[kind]=film; };
  for(const f of films){
    for(const d of f.directors||[])slot(d,'directed',f);
    const animated=(f.genres||[]).includes('Animation');
    for(const c of f.cast||[])slot(c,animated?'voiced':'acted',f);
  }
  let best=null;
  for(const [name,p] of people){
    if(!p.directed||!p.acted||!p.voiced)continue;
    if(new Set([p.directed.guid,p.acted.guid,p.voiced.guid]).size<3)continue;
    const roles=(p.directed.watched?1:0)+(p.acted.watched?1:0)+(p.voiced.watched?1:0);
    if(!best||roles>best.roles)best={name,p,roles};
  }
  if(!best)return cnt(0,3);
  const row=(label,film)=>({title:`${best.name} ${label}${film?': '+film.title:''}`,year:null,watched:!!film?.watched});
  return {progress:best.roles,target:3,
    list:[row('directed',best.p.directed),row('acted in',best.p.acted),row('voiced',best.p.voiced)]
      .filter(r=>r.watched),
    notable:best.roles>=3?{guid:best.p.voiced.guid,title:best.p.voiced.title}:null};}]];
['tv-5'].forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=TRIPLE[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


/* ---- story setting years (curated) ---- */
const SETTING_YEARS = [
 [/^65$/i,-65000000],[/ice age/i,-20000],[/the croods/i,-500000],[/the good dinosaur/i,-65000000],
 [/land before time/i,-80000000],[/10,?000 bc/i,-10000],[/the flintstones/i,-10000],
 [/exodus: gods and kings/i,-1300],[/the ten commandments/i,-1300],[/the prince of egypt/i,-1300],
 [/ben-hur/i,26],[/gladiator/i,180],[/king arthur/i,467],[/braveheart/i,1297],
 [/robin hood/i,1194],[/the sword in the stone/i,500],[/mulan/i,500],[/hercules/i,-1200],
 [/troy/i,-1184],[/clash of the titans/i,-1200],[/the hunger games/i,2300],
 [/pirates of the caribbean/i,1728],[/treasure island/i,1750],[/pride (and|&) prejudice/i,1797],
 [/sherlock holmes/i,1890],[/the great mouse detective/i,1897],[/tarzan/i,1880],
 [/the jungle book/i,1890],[/around the world in 80 days/i,1872],
 [/back to the future part ii/i,2015],[/back to the future part iii/i,1885],
 [/star trek/i,2266],[/star wars/i,0],[/avatar/i,2154],[/the fifth element/i,2263],
 [/wall-e/i,2805],[/after earth/i,3072],[/planet of the apes/i,3978],
 [/dune/i,10191],[/passengers/i,2343],[/interstellar/i,2067],[/the martian/i,2035],
 [/treasure planet/i,3000],[/titan a\.e\./i,3043],[/oblivion/i,2077],
 [/ready player one/i,2045],[/alita/i,2563],[/valerian/i,2740],
];
const MILLENNIUM = [['millennium-apart','Millennium Apart',
  'Watch two films set 1,000+ years apart in their stories','🦖',s=>{
  const matched=[];
  for(const f of (s.library||[]).filter(l=>l.watched&&l.type!=='show')){
    const hit=SETTING_YEARS.find(([re])=>re.test(f.title||''));
    if(hit)matched.push({...f,settingYear:hit[1]});
  }
  if(!matched.length)return cnt(0,2);
  matched.sort((a,b)=>a.settingYear-b.settingYear);
  const lo=matched[0],hi=matched[matched.length-1];
  const fmt=y=>y<0?`${Math.abs(y).toLocaleString()} BC`:`AD ${y.toLocaleString()}`;
  const done=hi.settingYear-lo.settingYear>=1000;
  return {progress:done?2:1,target:2,
    list:[{title:`Earliest: ${lo.title} (set ${fmt(lo.settingYear)})`,year:null,watched:true},
          {title:`Latest: ${hi.title} (set ${fmt(hi.settingYear)})`,year:null,watched:done}],
    notable:done?{guid:hi.guid,title:hi.title}:null};}]];
['boosted-10'].forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=MILLENNIUM[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


/* ---- silent era ---- */
const SILENT_TITLES=/steamboat bill|the general|city lights|modern times|the kid|the gold rush|sherlock jr|the cameraman|the navigator|seven chances|the circus|sunrise|metropolis|nosferatu|the phantom of the opera|the hunchback of notre dame|wings|the big parade|the wind|show people|the artist/i;
const SILENT=[['silent-era','Silent Era','Watch a silent film','🎩',s=>{
  const all=(s.library||[]).filter(l=>l.type!=='show'&&(SILENT_TITLES.test(l.title||'')||(l.year&&l.year<=1929)));
  const done=all.filter(l=>l.watched);
  return {progress:done.length?1:0,target:1,
    list:all.map(l=>({title:l.title,year:l.year||null,watched:!!l.watched}))
      .sort((a,b)=>(a.watched-b.watched)||(a.year||9999)-(b.year||9999)),
    notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}]];
['long-title'].forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=SILENT[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});


/* ---- Cecil's picks round 2 ---- */
const CONTINENTS=[
 ['North America',/home alone|national treasure|the sandlot|free willy|field of dreams/i],
 ['South America',/up\b|rio\b|the emperor.s new groove|paddington in peru|dora and the lost city/i],
 ['Europe',/paddington|ratatouille|the sound of music|mamma mia|brave\b|the princess bride|stardust/i],
 ['Africa',/the lion king|madagascar|black panther|the gods must be crazy|out of africa/i],
 ['Asia',/mulan|kung fu panda|crazy rich asians|the karate kid|big hero 6|spirited away/i],
 ['Oceania',/moana|finding nemo|finding dory|the rescuers down under|happy feet/i],
 ['Antarctica',/march of the penguins|happy feet|eight below|the thing/i]];
const TRUE_STORY=/apollo 13|hidden figures|the blind side|remember the titans|sully|the imitation game|a beautiful mind|the king.s speech|12 years a slave|schindler|the social network|moneyball|the pursuit of happyness|catch me if you can|the theory of everything|the greatest showman|hacksaw ridge|dunkirk|darkest hour|bohemian rhapsody|rocketman|elvis|oppenheimer|ford v ferrari|the irishman|american sniper|captain phillips|argo|zero dark thirty|the big short|spotlight|the blind side|invictus|soul surfer|the rookie|42\b|42:|race\b|eddie the eagle|the walk|everest|127 hours|into the wild|the founder|jobs|steve jobs|the disaster artist|i, tonya|battle of the sexes|on the basis of sex|just mercy|harriet|the aeronauts|the courier|the last duel|king richard|the eyes of tammy faye|respect|spencer|the united states vs|tick, tick|being the ricardos|licorice pizza/i;
const assignUnique=(criteria,films,match)=>{
  const used=new Set(),out=new Map();
  const order=criteria.map((c,i)=>[films.filter(f=>match(c,f)).length,i,c]).sort((a,b)=>a[0]-b[0]);
  for(const [,,c] of order){
    const f=films.find(x=>!used.has(x.guid)&&match(c,x));
    if(f){used.add(f.guid);out.set(c,f);}
  }
  return out;};
const watchedLib=s=>(s.library||[]).filter(l=>l.watched&&l.type!=='show');
const PICKS2=[
 ['colour-wheel','Colour Wheel','Watch films with 6 different colours in the title','🎨',s=>{
   const colours=['red','orange','yellow','green','blue','purple','pink','black','white','gold','silver','brown','grey','gray'];
   const found=assignUnique(colours,watchedLib(s),
     (c,f)=>new RegExp('\\b'+c+'\\b','i').test(f.title));
   return {progress:Math.min(found.size,6),target:6,
     list:[...found.entries()].map(([c,f])=>({title:`${c}: ${f.title}`,year:null,watched:true})),
     notable:null};}],
 ['around-world','Around the World','Watch films set on 5 different continents','🌍',s=>{
   const assigned=assignUnique(CONTINENTS.map(c=>c[0]),watchedLib(s),
     (name,f)=>CONTINENTS.find(c=>c[0]===name)[1].test(f.title));
   const rows=CONTINENTS.map(([name])=>({name,f:assigned.get(name)}));
   const done=rows.filter(r=>r.f);
   return {progress:Math.min(done.length,5),target:5,
     list:rows.filter(r=>r.f).map(r=>({title:`${r.name}: ${r.f.title}`,year:null,watched:true})),
     notable:done.length>=5?{guid:done[4].f.guid,title:done[4].f.title}:null};}],
 ['true-story','Based on a True Story','Watch 5 films based on true stories','📖',s=>{
   const seen=new Set();
   const done=watchedLib(s).filter(f=>TRUE_STORY.test(f.title)
     &&!seen.has(f.title.toLowerCase())&&seen.add(f.title.toLowerCase()));
   return {progress:Math.min(done.length,5),target:5,
     list:done.slice(0,12).map(f=>({title:f.title,year:f.year||null,watched:true})),
     notable:done.length>=5?{guid:done[4].guid,title:done[4].title}:null};}],
 ['rewatch-5','Rewatch','Watch the same film 5 times','🔁',s=>{
   const best=watchedLib(s).sort((a,b)=>(b.viewCount||0)-(a.viewCount||0))[0];
   return {progress:Math.min(best?.viewCount||0,5),target:5,
     list:best?[{title:`${best.title} — ${best.viewCount||0} watches`,year:null,watched:(best.viewCount||0)>=5}]:null,
     notable:best&&(best.viewCount||0)>=5?{guid:best.guid,title:best.title}:null};}],
 ['oldest-server','Oldest on the Server','Watch the oldest film on the server','🏺',s=>{
   const films=(s.library||[]).filter(l=>l.type!=='show'&&l.year).sort((a,b)=>a.year-b.year);
   const first=films[0];
   return {progress:first&&first.watched?1:0,target:1,
     list:first?[{title:`${first.title} (${first.year})`,year:null,watched:!!first.watched}]:null,
     notable:first&&first.watched?{guid:first.guid,title:first.title}:null};}],
 ['streak-7','Streak','Watch something 7 days in a row','🔥',s=>{
   const days=new Set();
   for(const f of watchedLib(s))if(f.lastViewedAt)
     days.add(new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date(f.lastViewedAt*1000)));
   for(const i of s.scratched)if(i.scratchedAt)
     days.add(new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date(i.scratchedAt*1000)));
   const sorted=[...days].sort();let best=0,run=0,prev=null;
   for(const d of sorted){const t=Date.parse(d);
     run=prev&&t-prev===86400000?run+1:1;best=Math.max(best,run);prev=t;}
   return cnt(best,7);}],
 ['birthday-watch','Birthday Watch','Watch a film released in your birth year','🎂',s=>{
   if(!s.birthday)return {progress:0,target:1,list:[{title:'Set your birthday in Settings',year:null,watched:false}],notable:null};
   const y=+String(s.birthday).slice(0,4);
   const f=watchedLib(s).find(x=>x.year===y);
   return {progress:f?1:0,target:1,
     list:[{title:`Born ${y}${f?': '+f.title:''}`,year:null,watched:!!f}],
     notable:f?{guid:f.guid,title:f.title}:null};}],
 ['solstice','Solstice','Watch a film on the summer or winter solstice','🌞',s=>{
   const it=s.scratched.find(i=>{const p=parts(watchedAt(i));
     return p&&((p.month===6&&p.day===21)||(p.month===12&&p.day===21));});
   return cnt(it?1:0,1,it);}],
 ['half-birthday','Half Birthday','Watch a film on your half birthday','🌗',s=>{
   if(!s.birthday)return {progress:0,target:1,list:[{title:'Set your birthday in Settings',year:null,watched:false}],notable:null};
   const [,m,d]=String(s.birthday).split('-').map(Number);
   const hm=((m+5)%12)+1;
   const it=s.scratched.find(i=>{const p=parts(watchedAt(i));return p&&p.month===hm&&p.day===d;});
   return cnt(it?1:0,1,it);}],
];
['decade-2020','genre-documentary','rating-unrated','one-word','number-title','weekday','this-year','future','boosted']
 .forEach((oldId,idx)=>{
  const pos=A.findIndex(a=>a.id===oldId);
  const [id,name,desc,icon,check]=PICKS2[idx];
  if(pos>=0)A[pos]={id,name,desc,icon,check};});

// Tiered achievements + freed-spot picks (Cecil 2026-12-29)
function tiered(tiers, value, notable){
  let level=0; tiers.forEach((t,i)=>{ if(value>=t[1]) level=i+1; });
  const next=tiers[level]||null;
  return { progress: next?Math.min(value,next[1]):tiers[tiers.length-1][1],
    target: next?next[1]:tiers[tiers.length-1][1],
    level, maxLevel:tiers.length,
    tierLabel: level?tiers[level-1][0]:null,
    nextLabel: next?next[0]:null, maxed:!next, notable:notable||null };
}
const wf2=s=>(s.library||[]).filter(l=>l.watched&&l.type!=='show');
const countBy=(films,key)=>{const m=new Map();
  for(const f of films)for(const v of f[key]||[])m.set(v,(m.get(v)||0)+1);
  return [...m.entries()].sort((a,b)=>b[1]-a[1])[0];};
const TIERS=[
 ['scratch-1','Scratcher','Scratch tiles: Copper 1 · Bronze 5 · Silver 10 · Gold 25 · Platinum 50 · Diamond 100','🪙',
  s=>tiered([['Copper',1],['Bronze',5],['Silver',10],['Gold',25],['Platinum',50],['Diamond',100]],s.scratched.length,s.scratched[0])],
 ['scratch-5','Familiar Face','Watch 10 films with the same actor','🎭',s=>{
   const best=countBy(wf2(s),'cast');
   return {progress:Math.min(best?best[1]:0,10),target:10,
     list:best?[{title:`${best[0]} — ${best[1]} film${best[1]===1?'':'s'}`,year:null,watched:true}]:[]};}],
 ['scratch-10','Double Duty','Watch a film where the director also stars','🎬',s=>{
   const done=wf2(s).filter(f=>(f.directors||[]).some(d=>(f.cast||[]).includes(d)));
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:`${f.directors.find(d=>(f.cast||[]).includes(d))} — ${f.title}`,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['scratch-25','Voice You Know','Hear the same voice actor in 5 animated films','🎙️',s=>{
   const best=countBy(wf2(s).filter(f=>(f.genres||[]).includes('Animation')),'cast');
   return {progress:Math.min(best?best[1]:0,5),target:5,
     list:best?[{title:`${best[0]} — ${best[1]} film${best[1]===1?'':'s'}`,year:null,watched:true}]:[]};}],
 ['scratch-50','Family Business','Watch a film with two actors sharing a surname','👨‍👩‍👧',s=>{
   const done=wf2(s).filter(f=>{const seen=new Set();
     return (f.cast||[]).some(n=>{const last=n.trim().split(/\s+/).pop().toLowerCase();
       if(seen.has(last))return true; seen.add(last); return false;});});
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:f.title,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['scratch-100','Exclamation!','Watch a film with ! in the title','❗',s=>{
   const done=wf2(s).filter(f=>/!/.test(f.title||''));
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:f.title,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['rank-1','Top of the Chart','Scratch a top tile: Copper top 5 · Silver top 3 · Gold #1','🥇',s=>{
   const ranks=s.scratched.map(i=>i.rank);
   const value=ranks.includes(1)?3:ranks.some(r=>r<=3)?2:ranks.some(r=>r<=5)?1:0;
   return tiered([['Copper',1],['Silver',2],['Gold',3]],value,s.scratched.find(i=>i.rank===1));}],
 ['rank-top3','The The','Watch a film whose title starts with "The The"','📖',s=>{
   const done=wf2(s).filter(f=>/^the the\b/i.test(f.title||''));
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:f.title,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['rank-top5','Same Name, Different Film','Watch two films with the same title from different years','👯',s=>{
   const byTitle=new Map();
   for(const f of wf2(s)){const k=(f.title||'').toLowerCase();
     if(!byTitle.has(k))byTitle.set(k,new Set()); byTitle.get(k).add(f.year);}
   const best=Math.max(0,...[...byTitle.values()].map(v=>v.size));
   return {progress:Math.min(best,2),target:2};}],
 ['pre-1950','Golden Age','Scratch an old film: Silver before 1950 · Gold before 1940','🏛️',s=>{
   const years=s.scratched.map(i=>i.year).filter(Boolean);
   const value=years.length?1950-Math.min(...years):0;
   return tiered([['Silver',1],['Gold',11]],value,s.scratched.find(i=>i.year&&i.year<1940));}],
 ['pre-1940','Short and Sweet','Watch a film under 80 minutes','🍬',s=>{
   const done=wf2(s).filter(f=>f.durationMin&&f.durationMin<80);
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:`${f.title} — ${f.durationMin} min`,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
 ['score-9','Nine Plus','Scratch a high scorer: Silver 9.0 · Gold 9.5','💎',s=>{
   const value=Math.max(0,...s.scratched.map(i=>i.score||0));
   return tiered([['Silver',9],['Gold',9.5]],value,s.scratched.find(i=>(i.score||0)>=9.5));}],
 ['score-95','Long Haul','Watch a film over 3 hours','🐘',s=>{
   const done=wf2(s).filter(f=>f.durationMin&&f.durationMin>180);
   return {progress:done.length?1:0,target:1,
     list:done.slice(0,1).map(f=>({title:`${f.title} — ${f.durationMin} min`,year:f.year||null,watched:true})),
     notable:done.length?{guid:done[0].guid,title:done[0].title}:null};}],
];
for(const [oldId,name,desc,icon,check] of TIERS){
  const i=A.findIndex(a=>a.id===oldId);
  if(i>=0) A[i]={id:oldId==='scratch-1'?'scratcher':oldId==='rank-1'?'top-of-chart':oldId,name,desc,icon,check};
}

const ICONS={"scratch-1": "🪙", "scratch-5": "🥉", "scratch-10": "🥈", "scratch-25": "🌟", "scratch-50": "💰", "scratch-75": "🔮", "scratch-100": "💯", "scratch-150": "🔱", "scratch-200": "🏰", "scratch-300": "🌋", "scratch-500": "🛰️", "scratch-750": "🌌", "scratch-1000": "♾️", "charts-1": "🗂️", "charts-2": "🗃️", "charts-3": "📋", "charts-5": "🗄️", "charts-10": "🏛️", "finished-1": "🏆", "finished-2": "🎗️", "finished-3": "🏵️", "finished-5": "⚜️", "top-10": "🔟", "top-25": "🎯", "top-50": "🎪", "top-75": "🎠", "decade-1930": "📻", "decade-1940": "🎙️", "decade-1950": "🚗", "decade-1960": "🌼", "decade-1970": "🪩", "decade-1980": "📼", "decade-1990": "💾", "decade-2000": "📀", "decade-2010": "📱", "decade-2020": "🤖", "decades-3": "🕰️", "decades-5": "⏳", "decades-8": "⌛", "genre-action": "💥", "genre-comedy": "😂", "genre-drama": "🎭", "genre-family": "👨\u200d👩\u200d👧\u200d👦", "genre-animation": "🎨", "genre-adventure": "🧭", "genre-science-fiction": "🛸", "genre-fantasy": "🐉", "genre-romance": "💘", "genre-mystery": "🔎", "genre-thriller": "😱", "genre-documentary": "🦁", "genres-5": "🌈", "genres-10": "🦚", "rating-g": "🧸", "rating-pg": "🎟️", "rating-pg-13": "🎫", "spin-1": "🎡", "spin-10": "🎰", "spin-25": "🎲", "spin-50": "🃏", "spin-100": "🍀", "ready-1": "🔓", "ready-10": "🗝️", "ready-50": "🔑", "tv-1": "📡", "tv-5": "🛋️", "tv-10": "📺", "tv-chart": "🎬", "movies-10": "🍿", "movies-50": "🥤", "movies-100": "🎥", "distinct-10": "📚", "distinct-25": "📖", "distinct-50": "📕", "distinct-75": "📗", "distinct-100": "📘", "day-3": "🔥", "day-5": "⚡", "day-10": "🌪️", "days-3": "📅", "days-7": "🗓️", "days-30": "🌗"};
for (const a of A) if (ICONS[a.id]) a.icon=ICONS[a.id];

/* ---- achievability verification against current library ---- */
function possibleCheck(id,s){
  const lib=(s.library||[]).filter(l=>l.type!=='show');
  const shows=(s.library||[]).filter(l=>l.type==='show');
  const has=re=>lib.some(l=>re.test(l.title||''));
  const genre=g=>lib.some(l=>(l.genres||[]).includes(g));
  const years=lib.map(l=>l.year).filter(Boolean);
  const no=why=>({possible:false,why});
  const yes={possible:true,why:null};
  const need=(cond,why)=>cond?yes:no(why);
  const titleNeed=(re,name)=>need(has(re),`${name} is not on the server`);
  if(id.startsWith('decade-')){const d=+id.slice(7);return need(years.some(y=>y>=d&&y<d+10),`No ${d}s film on the server`);}
  if(id.startsWith('genre-')){const g={action:'Action',comedy:'Comedy',drama:'Drama',family:'Family',animation:'Animation',adventure:'Adventure','science-fiction':'Science Fiction',fantasy:'Fantasy',romance:'Romance',mystery:'Mystery',thriller:'Thriller'}[id.slice(6)];
    return need(genre(g),`No ${g} film on the server`);}
  if(id.startsWith('rating-')){const r=id.slice(7).toUpperCase().replace('PG-13','PG-13');
    return need(lib.some(l=>(l.contentRating||'').toUpperCase()===r),`No ${r} film on the server`);}
  switch(id){
    case 'nightmare-halfway':return titleNeed(/nightmare before christmas/i,'The Nightmare Before Christmas');
    case 'groundhog-day':return titleNeed(/^groundhog day$/i,'Groundhog Day');
    case 'may-fourth':return titleNeed(/star wars/i,'A Star Wars film');
    case 'pi-day':return titleNeed(/life of pi/i,'Life of Pi');
    case 'independence-day':return titleNeed(/^independence day$/i,'Independence Day');
    case 'directors-chair':{const counts=new Map();
      for(const f of lib)for(const d of f.directors||[])counts.set(d,(counts.get(d)||0)+1);
      return need([...counts.values()].some(n=>n>=5),'No director with 5 films on the server');}
    case 'question-everything':return titleNeed(/\?/,'A film with ? in the title');
    case 'leap-day':return titleNeed(/^leap year$|^leap!$/i,'Leap Year or Leap!');
    case 'halloween-night': case 'spooky-season': case 'friday-13th':
      return need(genre('Mystery')||genre('Thriller'),'No mystery or thriller on the server');
    case 'christmas-july': case 'christmas-eve':return titleNeed(/christmas/i,'A Christmas film');
    case 'valentine':return need(genre('Romance'),'No romance on the server');
    case 'april-fools':return need(genre('Comedy'),'No comedy on the server');
    case 'pirate-day':return titleNeed(/pirate|treasure island/i,'A pirate film');
    case 'dinosaurs':return titleNeed(/jurassic|dinosaur|land before time|good dinosaur|prehistoric/i,'A dinosaur film');
    case 'dragons':return titleNeed(/dragon/i,'A dragon film');
    case 'space-cadet':return titleNeed(/space|star/i,'A space film');
    case 'royal-court':return titleNeed(/king|queen|prince|princess|royal|crown/i,'A royal film');
    case 'space-race':return need(has(/^october sky$/i)&&has(/^apollo 13$/i)&&has(/^the martian$/i),
      'Missing '+[!has(/^october sky$/i)&&'October Sky',!has(/^apollo 13$/i)&&'Apollo 13',!has(/^the martian$/i)&&'The Martian'].filter(Boolean).join(', '));
    case 'live-a-life':return need(has(/^legally blonde$/i)&&has(/^father of the bride$/i)&&has(/^cheaper by the dozen$/i),
      'Missing '+[!has(/^legally blonde$/i)&&'Legally Blonde',!has(/^father of the bride$/i)&&'Father of the Bride',!has(/^cheaper by the dozen$/i)&&'Cheaper by the Dozen'].filter(Boolean).join(', '));
    case 'wizards-path':return need(has(/^the sword in the stone$/i)&&has(/harry potter and the (sorcerer|philosopher)/i)&&has(/^the sorcerer'?s apprentice$/i),
      'Missing '+[!has(/^the sword in the stone$/i)&&'The Sword in the Stone',!has(/harry potter and the (sorcerer|philosopher)/i)&&"Harry Potter and the Sorcerer's Stone",!has(/^the sorcerer'?s apprentice$/i)&&"The Sorcerer's Apprentice"].filter(Boolean).join(', '));
    case 'colour-wheel':{const cols=['red','orange','yellow','green','blue','purple','pink','black','white','gold','silver','brown','grey','gray'];
      const got=assignUnique(cols,lib,(c,f)=>new RegExp('\\b'+c+'\\b','i').test(f.title||''));
      return need(got.size>=6,`Only ${got.size} title colours on the server`);}
    case 'around-world':{const got=assignUnique(CONTINENTS,lib,(c,f)=>c[1].test(f.title||''));
      return need(got.size>=5,`Only ${got.size} continents covered by known titles`);}
    case 'true-story':{const n=new Set(lib.filter(l=>TRUE_STORY.test(l.title||'')).map(l=>l.title.toLowerCase())).size;
      return need(n>=5,`Only ${n} known true-story films on the server`);}
    case 'triple-threat':{const people=new Map();
      for(const f of lib){for(const d of f.directors||[]){if(!people.has(d))people.set(d,{});people.get(d).d=f;}
        const an=(f.genres||[]).includes('Animation');
        for(const c of f.cast||[]){if(!people.has(c))people.set(c,{});people.get(c)[an?'v':'a']=f;}}
      return need([...people.values()].some(p=>p.d&&p.a&&p.v&&new Set([p.d.guid,p.a.guid,p.v.guid]).size===3),
        'Nobody on the server has directed, acted, and voiced three different films');}
    case 'millennium-apart':{const ys=lib.map(f=>{const h=SETTING_YEARS.find(([re])=>re.test(f.title||''));return h?h[1]:null;}).filter(y=>y!=null);
      return need(ys.length&&Math.max(...ys)-Math.min(...ys)>=1000,'No two known setting years 1,000+ apart');}
    case 'silent-era':return need(lib.some(l=>SILENT_TITLES.test(l.title||'')||(l.year&&l.year<=1929)),'No silent film on the server');
    case 'century-apart':return need(years.length&&Math.max(...years)-Math.min(...years)>=100,'No two films 100+ years apart');
    case 'pre-1950':return need(years.some(y=>y<1950),'No pre-1950 film on the server');
    case 'pre-1940':return need(years.some(y=>y<1940),'No pre-1940 film on the server');
    case 'palindrome':return need(years.some(y=>String(y)===String(y).split('').reverse().join('')),'No palindrome-year film on the server');
    case 'time-twins':return need(new Set(years).size<years.length,'No two films from the same year');
    case 'remake':{const seen=new Map();let ok=false;
      for(const l of lib){const t=(l.title||'').toLowerCase();if(seen.has(t)&&seen.get(t)!==l.year)ok=true;seen.set(t,l.year);}
      return need(ok,'No same-title pair from different years');}
    case 'sequel-season':return titleNeed(/\b(2|3|4|ii|iii|iv|part)\b/i,'A sequel');
    case 'alphabet-soup':return need(new Set(lib.map(l=>(l.title||'').replace(/^the /i,'')[0]?.toUpperCase()).filter(Boolean)).size>=15,'Fewer than 15 starting letters');
    case 'tv-1': case 'tv-chart':return need(shows.length>0,'No TV shows on the server');
    case 'birthday-watch':{if(!s.birthday)return no('Birthday not set in Settings');
      return need(years.includes(+s.birthday.slice(0,4)),`No film from ${s.birthday.slice(0,4)} on the server`);}
    case 'half-birthday':return need(!!s.birthday,'Birthday not set in Settings');
    case 'first-addition': case 'oldest-server': case 'fresh-arrival': case 'rewatch-5':
      return need(lib.length>0,'No films on the server');
    default:return yes;
  }
}

module.exports = { ACHIEVEMENTS: A, buildStats, possibleCheck };
