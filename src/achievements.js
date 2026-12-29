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
  s=>cnt(s.scratched.some(i=>i.scratchedAt&&[0,6].includes(new Date(i.scratchedAt*1000).getDay()))?1:0,1));
add('weekday','Weekday Watcher','Scratch a tile on a weekday','💼',
  s=>cnt(s.scratched.some(i=>i.scratchedAt&&![0,6].includes(new Date(i.scratchedAt*1000).getDay()))?1:0,1));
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

function buildStats({ charts, items, spins }) {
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
    const d=new Date(i.scratchedAt*1000).toDateString();
    days.set(d,(days.get(d)||0)+1);
  }
  return {
    charts, scratched, spins,
    finishedCharts, finishedTvCharts,
    unlocked: items.filter(i=>i.state!=='locked').length,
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
const ICONS={"scratch-1": "🪙", "scratch-5": "🥉", "scratch-10": "🥈", "scratch-25": "🌟", "scratch-50": "💰", "scratch-75": "🔮", "scratch-100": "💯", "scratch-150": "🔱", "scratch-200": "🏰", "scratch-300": "🌋", "scratch-500": "🛰️", "scratch-750": "🌌", "scratch-1000": "♾️", "charts-1": "🗂️", "charts-2": "🗃️", "charts-3": "📋", "charts-5": "🗄️", "charts-10": "🏛️", "finished-1": "🏆", "finished-2": "🎗️", "finished-3": "🏵️", "finished-5": "⚜️", "top-10": "🔟", "top-25": "🎯", "top-50": "🎪", "top-75": "🎠", "decade-1930": "📻", "decade-1940": "🎙️", "decade-1950": "🚗", "decade-1960": "🌼", "decade-1970": "🪩", "decade-1980": "📼", "decade-1990": "💾", "decade-2000": "📀", "decade-2010": "📱", "decade-2020": "🤖", "decades-3": "🕰️", "decades-5": "⏳", "decades-8": "⌛", "genre-action": "💥", "genre-comedy": "😂", "genre-drama": "🎭", "genre-family": "👨\u200d👩\u200d👧\u200d👦", "genre-animation": "🎨", "genre-adventure": "🧭", "genre-science-fiction": "🛸", "genre-fantasy": "🐉", "genre-romance": "💘", "genre-mystery": "🔎", "genre-thriller": "😱", "genre-documentary": "🦁", "genres-5": "🌈", "genres-10": "🦚", "rating-g": "🧸", "rating-pg": "🎟️", "rating-pg-13": "🎫", "spin-1": "🎡", "spin-10": "🎰", "spin-25": "🎲", "spin-50": "🃏", "spin-100": "🍀", "ready-1": "🔓", "ready-10": "🗝️", "ready-50": "🔑", "tv-1": "📡", "tv-5": "🛋️", "tv-10": "📺", "tv-chart": "🎬", "movies-10": "🍿", "movies-50": "🥤", "movies-100": "🎥", "distinct-10": "📚", "distinct-25": "📖", "distinct-50": "📕", "distinct-75": "📗", "distinct-100": "📘", "day-3": "🔥", "day-5": "⚡", "day-10": "🌪️", "days-3": "📅", "days-7": "🗓️", "days-30": "🌗"};
for (const a of A) if (ICONS[a.id]) a.icon=ICONS[a.id];
module.exports = { ACHIEVEMENTS: A, buildStats };
