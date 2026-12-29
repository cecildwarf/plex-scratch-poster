'use strict';
// Demo library seeded when PLEX_ADMIN_TOKEN is unset, so the board,
// roulette and scratch can be playtested with no keys at all.
// Titles/scores are illustrative demo data, clearly labelled in the UI.
// [title, year, genres, contentRating, imdb, rtCritic]
const DEMO_MOVIES = [
  ['The Shawshank Redemption',1994,['Drama'],'R',9.3,9.1],['The Godfather',1972,['Crime','Drama'],'R',9.2,9.7],
  ['The Dark Knight',2008,['Action','Crime'],'PG-13',9.0,9.4],['Pulp Fiction',1994,['Crime'],'R',8.9,9.2],
  ['The Lord of the Rings: The Return of the King',2003,['Adventure','Fantasy'],'PG-13',9.0,9.3],
  ['Forrest Gump',1994,['Drama','Romance'],'PG-13',8.8,7.1],['Inception',2010,['Sci-Fi','Action'],'PG-13',8.8,8.7],
  ['Fight Club',1999,['Drama'],'R',8.8,7.9],['The Matrix',1999,['Sci-Fi','Action'],'R',8.7,8.3],
  ['Goodfellas',1990,['Crime','Drama'],'R',8.7,9.5],['Interstellar',2014,['Sci-Fi','Drama'],'PG-13',8.7,7.3],
  ['Spirited Away',2001,['Animation','Family','Fantasy'],'PG',8.6,9.7],['Parasite',2019,['Thriller','Drama'],'R',8.5,9.9],
  ['The Green Mile',1999,['Drama','Fantasy'],'R',8.6,7.9],['Whiplash',2014,['Drama'],'R',8.5,9.4],
  ['The Prestige',2006,['Drama','Mystery'],'PG-13',8.5,7.6],['Gladiator',2000,['Action','Drama'],'R',8.5,7.7],
  ['Coco',2017,['Animation','Family'],'PG',8.4,9.7],['Avengers: Endgame',2019,['Action','Adventure'],'PG-13',8.4,9.4],
  ['Toy Story',1995,['Animation','Family','Comedy'],'G',8.3,10.0],['Up',2009,['Animation','Family'],'PG',8.3,9.8],
  ['WALL-E',2008,['Animation','Family','Sci-Fi'],'G',8.4,9.5],['Amélie',2001,['Comedy','Romance'],'R',8.3,8.9],
  ['Back to the Future',1985,['Adventure','Comedy','Sci-Fi'],'PG',8.5,9.3],['The Lion King',1994,['Animation','Family'],'G',8.5,9.3],
  ['Jurassic Park',1993,['Adventure','Sci-Fi'],'PG-13',8.2,9.1],['The Terminator',1984,['Action','Sci-Fi'],'R',8.1,10.0],
  ['Alien',1979,['Horror','Sci-Fi'],'R',8.5,9.3],['The Shining',1980,['Horror'],'R',8.4,8.3],
  ['Psycho',1960,['Horror','Thriller'],'R',8.5,9.6],['Jaws',1975,['Thriller','Adventure'],'PG',8.1,9.7],
  ['Raiders of the Lost Ark',1981,['Adventure','Action'],'PG',8.4,9.3],['Star Wars',1977,['Sci-Fi','Adventure'],'PG',8.6,9.3],
  ['The Empire Strikes Back',1980,['Sci-Fi','Adventure'],'PG',8.7,9.4],['Casablanca',1942,['Drama','Romance'],'PG',8.5,9.9],
  ['It\'s a Wonderful Life',1946,['Drama','Family'],'PG',8.6,9.4],['Singin\' in the Rain',1952,['Comedy','Romance'],'G',8.3,10.0],
  ['Groundhog Day',1993,['Comedy','Fantasy'],'PG',8.0,9.4],['The Princess Bride',1987,['Adventure','Comedy','Fantasy'],'PG',8.0,9.8],
  ['Monty Python and the Holy Grail',1975,['Comedy','Fantasy'],'PG',8.2,9.7],['Clue',1985,['Comedy','Mystery'],'PG',7.3,6.2],
  ['What\'s Up, Doc?',1972,['Comedy'],'G',7.7,8.8],['Noises Off',1992,['Comedy'],'PG-13',7.4,7.1],
  ['Paddington 2',2017,['Family','Comedy'],'PG',7.8,9.9],['Spider-Man: Into the Spider-Verse',2018,['Animation','Action'],'PG',8.4,9.7],
  ['Mad Max: Fury Road',2015,['Action','Sci-Fi'],'R',8.1,9.7],['La La Land',2016,['Romance','Drama','Comedy'],'PG-13',8.0,9.1],
  ['The Grand Budapest Hotel',2014,['Comedy','Drama'],'R',8.1,9.2],['Knives Out',2019,['Comedy','Mystery'],'PG-13',7.8,9.7],
  ['Dune: Part Two',2024,['Sci-Fi','Adventure'],'PG-13',8.5,9.2],['Oppenheimer',2023,['Drama'],'R',8.3,9.3],
  ['Top Gun: Maverick',2022,['Action'],'PG-13',8.2,9.6],['Everything Everywhere All at Once',2022,['Action','Comedy','Sci-Fi'],'R',7.8,9.4],
  ['The Batman',2022,['Crime','Action'],'PG-13',7.8,8.5],['Soul',2020,['Animation','Family'],'PG',8.0,9.5],
  ['Hamilton',2020,['Drama'],'PG-13',8.3,9.8],['Little Women',2019,['Drama','Romance'],'PG',7.8,9.5],
  ['1917',2019,['Drama','Action'],'R',8.2,8.8],['Joker',2019,['Crime','Drama'],'R',8.4,6.9],
  ['Get Out',2017,['Horror','Thriller'],'R',7.8,9.8],['A Quiet Place',2018,['Horror','Thriller'],'PG-13',7.5,9.6],
  ['The Shape of Water',2017,['Fantasy','Romance'],'R',7.3,9.2],['Moonlight',2016,['Drama'],'R',7.4,9.8],
  ['Arrival',2016,['Sci-Fi','Drama'],'PG-13',7.9,9.4],['Spotlight',2015,['Drama'],'R',8.1,9.7],
  ['Inside Out',2015,['Animation','Family'],'PG',8.1,9.8],['Birdman',2014,['Comedy','Drama'],'R',7.7,9.1],
  ['The Wolf of Wall Street',2013,['Comedy','Crime'],'R',8.2,7.9],['Her',2013,['Romance','Sci-Fi','Drama'],'R',8.0,9.4],
  ['Django Unchained',2012,['Western','Drama'],'R',8.5,8.7],['The Avengers',2012,['Action','Adventure'],'PG-13',8.0,9.1],
  ['Hugo',2011,['Adventure','Family'],'PG',7.5,9.3],['The Social Network',2010,['Drama'],'PG-13',7.8,9.6],
  ['Black Swan',2010,['Drama','Thriller'],'R',8.0,8.5],['Inglourious Basterds',2009,['War','Drama'],'R',8.4,8.9],
  ['Slumdog Millionaire',2008,['Drama','Romance'],'R',8.0,9.1],['No Country for Old Men',2007,['Crime','Thriller'],'R',8.2,9.3],
  ['Ratatouille',2007,['Animation','Family','Comedy'],'G',8.1,9.6],['The Departed',2006,['Crime','Drama'],'R',8.5,9.1],
  ['Pan\'s Labyrinth',2006,['Fantasy','Drama'],'R',8.2,9.5],['Brokeback Mountain',2005,['Drama','Romance'],'R',7.7,8.8],
  ['Eternal Sunshine of the Spotless Mind',2004,['Romance','Sci-Fi'],'R',8.3,9.2],['Finding Nemo',2003,['Animation','Family'],'G',8.2,9.9],
  ['The Incredibles',2004,['Animation','Family','Action'],'PG',8.0,9.7],['Oldboy',2003,['Thriller','Drama'],'R',8.4,8.2],
  ['Amadeus',1984,['Drama'],'PG',8.4,9.0],['Grave of the Fireflies',1988,['Animation','Drama'],'PG',8.5,10.0],
  ['Cinema Paradiso',1988,['Drama','Romance'],'PG',8.5,9.0],['Die Hard',1988,['Action'],'R',8.2,9.4],
  ['The Breakfast Club',1985,['Comedy','Drama'],'R',7.8,8.9],['Ferris Bueller\'s Day Off',1986,['Comedy'],'PG-13',7.8,8.0],
  ['Ghostbusters',1984,['Comedy','Fantasy'],'PG',7.8,9.5],['The Karate Kid',1984,['Drama','Family'],'PG',7.3,8.9],
  ['E.T. the Extra-Terrestrial',1982,['Family','Sci-Fi'],'PG',7.9,9.9],['Blade Runner',1982,['Sci-Fi','Drama'],'R',8.1,8.9],
  ['The Thing',1982,['Horror','Sci-Fi'],'R',8.2,8.5],['Airplane!',1980,['Comedy'],'PG',7.7,9.7],
  ['The Muppet Movie',1979,['Family','Comedy'],'G',7.6,8.9],['Superman',1978,['Action','Adventure'],'PG',7.4,9.4],
  ['Rocky',1976,['Drama'],'PG',8.1,9.3],['One Flew Over the Cuckoo\'s Nest',1975,['Drama'],'R',8.7,9.3],
  ['Chinatown',1974,['Crime','Mystery'],'R',8.2,9.8],['The Sting',1973,['Comedy','Crime'],'PG',8.3,9.3],
  ['The French Connection',1971,['Crime','Action'],'R',7.7,9.7],['Butch Cassidy and the Sundance Kid',1969,['Western','Comedy'],'PG',8.0,8.9],
  ['2001: A Space Odyssey',1968,['Sci-Fi'],'G',8.3,9.2],['The Sound of Music',1965,['Family','Romance'],'G',8.1,8.3],
  ['Mary Poppins',1964,['Family','Fantasy','Comedy'],'G',7.8,9.8],['Lawrence of Arabia',1962,['Adventure','Drama'],'PG',8.3,9.3],
  ['To Kill a Mockingbird',1962,['Drama'],'PG',8.3,9.3],['The Apartment',1960,['Comedy','Romance'],'PG',8.3,9.4],
  ['Some Like It Hot',1959,['Comedy','Romance'],'PG',8.2,9.4],['Vertigo',1958,['Mystery','Romance'],'PG',8.3,9.3],
  ['12 Angry Men',1957,['Drama'],'PG',9.0,10.0],['The Bridge on the River Kwai',1957,['War','Drama'],'PG',8.1,9.6],
  ['Seven Samurai',1954,['Action','Drama'],'PG',8.6,10.0],['Rear Window',1954,['Mystery','Thriller'],'PG',8.5,10.0],
  ['The Wizard of Oz',1939,['Family','Fantasy'],'G',8.1,9.8],['Gone with the Wind',1939,['Drama','Romance'],'G',8.2,9.0],
  ['Modern Times',1936,['Comedy','Family'],'G',8.5,10.0],['City Lights',1931,['Comedy','Romance'],'G',8.5,9.8],
  ['The General',1926,['Comedy','Action'],'G',8.1,9.3],['Metropolis',1927,['Sci-Fi','Drama'],'PG',8.3,9.7],
];
// [title, year, genres, contentRating, imdb, rtCritic, s1Episodes]
const DEMO_SHOWS = [
  ['Breaking Bad',2008,['Crime','Drama'],'TV-MA',9.5,9.6,7],['The Office',2005,['Comedy'],'TV-14',9.0,8.1,6],
  ['Parks and Recreation',2009,['Comedy'],'TV-PG',8.6,9.3,6],['Community',2009,['Comedy'],'TV-PG',8.5,8.8,25],
  ['Avatar: The Last Airbender',2005,['Animation','Family','Adventure'],'TV-Y7',9.3,10.0,20],
  ['Bluey',2018,['Animation','Family'],'TV-Y',8.9,10.0,52],['Ted Lasso',2020,['Comedy','Drama'],'TV-MA',8.8,9.2,10],
  ['The Mandalorian',2019,['Sci-Fi','Adventure'],'TV-14',8.4,9.0,8],['Severance',2022,['Sci-Fi','Thriller'],'TV-MA',8.7,9.7,9],
  ['Firefly',2002,['Sci-Fi','Western'],'TV-14',9.0,7.7,14],['Frasier',1993,['Comedy'],'TV-PG',8.2,9.5,24],
  ['Doctor Who',2005,['Sci-Fi','Adventure'],'TV-PG',8.5,9.3,13],['Sherlock',2010,['Crime','Drama'],'TV-14',9.1,8.0,3],
  ['The Great British Bake Off',2010,['Reality','Family'],'TV-PG',8.6,9.0,6],
  ['Gravity Falls',2012,['Animation','Family','Comedy'],'TV-Y7',8.9,10.0,20],
];

function demoItems() {
  const items = [];
  DEMO_MOVIES.forEach((m, i) => items.push({
    guid: `demo://movie/${i + 1}`, ratingKey: `demo-m${i + 1}`, type: 'movie',
    title: m[0], year: m[1], genres: m[2], contentRating: m[3],
    thumb: null, art: null, tmdbId: null, imdbId: null, tvdbId: null,
    imdb: m[4], rtCritic: m[5], rtAudience: null, tmdbScore: null, addedAt: 1700000000 + i,
  }));
  DEMO_SHOWS.forEach((s, i) => items.push({
    guid: `demo://show/${i + 1}`, ratingKey: `demo-s${i + 1}`, type: 'show',
    title: s[0], year: s[1], genres: s[2], contentRating: s[3],
    thumb: null, art: null, tmdbId: null, imdbId: null, tvdbId: null,
    imdb: s[4], rtCritic: s[5], rtAudience: null, tmdbScore: null, addedAt: 1700001000 + i,
    s1Episodes: s[6],
  }));
  return items;
}

module.exports = { demoItems, DEMO_MOVIES, DEMO_SHOWS };
