// Free "did you know" fact per film from Wikipedia (no key, no cost).
// Picks the most trivia-flavoured sentence from the article, avoiding
// plot and box-office gross reporting. Cached by caller in SQLite.
const KEYWORDS = [
  ['won',3],['academy award',4],['oscar',4],['award',2],['first',2],
  ['only',2],['originally',3],['dedicated',3],['based on a true',4],
  ['based on the true',4],['inspired',2],['improvis',4],['refused',3],
  ['record',2],['highest',2],['filmed in',2],['shot in',2],['years to',2],
  ['notable',1],['famous',1],['iconic',2],['cult',2],['sequel',1],
];
const AVOID = ['grossed','box office','opening weekend','rotten tomatoes',
  'metacritic','tells the story','follows','plot','stars as','directed by'];

function pickFact(extract) {
  if (!extract) return null;
  const sentences = extract.replace(/\s+/g,' ')
    .split(/(?<=[.!?])\s+/)
    .filter(s => s.length >= 60 && s.length <= 230)
    .filter(s => /^[A-Z"“]/.test(s) && !/^\d/.test(s) && !s.includes('=='));
  let best = null, bestScore = 0;
  for (const s of sentences) {
    const low = s.toLowerCase();
    if (AVOID.some(a => low.includes(a))) continue;
    let score = 0;
    for (const [k,w] of KEYWORDS) if (low.includes(k)) score += w;
    if (/\d/.test(s)) score += 1;
    if (score > bestScore) { bestScore = score; best = s.trim(); }
  }
  return bestScore >= 3 ? best : null;
}

async function fetchTrivia(title, year) {
  const headers = { 'User-Agent': 'TheGildedHundred/1.0 (personal Plex poster)' };
  const search = new URLSearchParams({ action:'query', list:'search',
    srsearch:`${title} ${year || ''} film`, srlimit:'3', format:'json' });
  const sr = await (await fetch(`https://en.wikipedia.org/w/api.php?${search}`,{headers})).json();
  const hits = sr?.query?.search || [];
  const norm = t => t.toLowerCase().replace(/[^a-z0-9]/g,'');
  const hit = hits.find(h => norm(h.title).startsWith(norm(title))) || hits[0];
  if (!hit) return null;
  const params = new URLSearchParams({ action:'query', prop:'extracts',
    explaintext:'1', titles:hit.title, format:'json', redirects:'1' });
  const data = await (await fetch(`https://en.wikipedia.org/w/api.php?${params}`,{headers})).json();
  const page = Object.values(data?.query?.pages || {})[0];
  const fact = pickFact(page?.extract);
  if (!fact) return null;
  return { fact, source:`https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g,'_'))}` };
}
module.exports = { fetchTrivia, pickFact };
