// Editable rules that decide what counts as noise and which category a story belongs to.
// Words are matched as whole words, case-insensitive. Multi-word phrases are allowed.

/** Crime, accidents, tragedy and gossip. A story matching these is dropped,
 *  unless it is covered so widely that it is clearly national news (see config.noiseOverrideSources). */
export const NOISE_WORDS = [
  // crime
  'murder', 'murdered', 'murders', 'killed by', 'hacked to death', 'stabbed', 'stabbing', 'shot dead',
  'rape', 'raped', 'gang-rape', 'gangrape', 'molested', 'molestation', 'sexual assault',
  'robbery', 'robbed', 'theft', 'stealing', 'thief', 'thieves', 'stolen', 'burglary', 'looted', 'chain snatching',
  'kidnap', 'kidnapped', 'kidnapping', 'abducted', 'abduction', 'extortion', 'dowry',
  'lynched', 'lynching', 'honour killing', 'body found', 'bodies found', 'dead body', 'decomposed',
  'seizes', 'seized', 'drug haul', 'narcotics', 'ganja', 'smuggling', 'smuggled', 'graffiti',
  'strangled', 'acid attack', 'gangster', 'goons', 'arrested for killing', 'held for killing',
  // accidents & tragedy
  'accident', 'mishap', 'road crash', 'car crash', 'bus crash', 'truck crash', 'collided', 'collision',
  'overturned', 'drowned', 'drowns', 'drowning', 'electrocuted', 'charred', 'fire breaks out', 'blaze',
  'suicide', 'dies by suicide', 'ends life', 'found dead', 'falls to death', 'run over', 'hit-and-run',
  'spurious liquor', 'hooch', 'die after', 'dies after', 'died after',
  'wall collapse', 'building collapse', 'stray dog', 'dog bite', 'snakebite', 'mauled',
  // gossip & soft news
  'bollywood', 'tollywood', 'celebrity', 'actress', 'actor', 'box office', 'trailer', 'bigg boss',
  'viral video', 'goes viral', 'netizens', 'horoscope', 'astrology', 'zodiac', 'tarot',
  'wardrobe', 'outfit', 'red carpet', 'dating', 'breakup', 'wedding photos', 'birthday bash',
  'web series', 'ott release', 'recipe', 'weight loss', 'quiz', 'photos:', 'watch:', 'in pics',
  // local events and PR: fills section feeds but teaches nothing
  'fest', 'tech fest', 'fair', 'organises', 'organised', 'organizes', 'organized', 'celebrates', 'celebrate',
  'inaugurates', 'inaugurated', 'felicitates', 'felicitated', 'felicitation', 'workshop', 'seminar',
  'walkathon', 'awareness rally', 'awareness programme', 'convocation', 'annual day', 'alumni meet',
  'begins at', 'held at',
  // product reviews
  'Review:', 'unboxing', 'hands-on',
];

/** URL path segments that almost always mean soft or gossip content. */
export const NOISE_URL_PARTS = [
  '/entertainment/', '/bollywood/', '/movies/', '/tv/', '/lifestyle/', '/life-style/', '/astrology/',
  '/horoscope/', '/photos/', '/photogallery/', '/videos/', '/video/', '/web-stories/', '/webstories/',
  '/viral/', '/trending/', '/crime/', '/cities/', '/city/', '/fashion/', '/food/', '/relationships/',
  '/gadgets/', '/reviews/',
];

/** Category keywords. A story goes to the category with the most matches;
 *  ties fall back to the feed's category hint, then 'india'.
 *  A word with any capital letter (e.g. 'US', 'AI', 'Act') matches case-sensitively,
 *  so the pronoun 'us' or the word 'act' in a sentence don't count. */
export const CATEGORY_WORDS = {
  politics: [
    'BJP', 'Congress', 'AAP', 'TMC', 'DMK', 'AIADMK', 'SP', 'BSP', 'shiv sena', 'NCP', 'JDU', 'RJD', 'CPI',
    'opposition', 'election', 'elections', 'poll', 'polls', 'campaign', 'rally', 'chief minister', 'CM',
    'MLA', 'MLAs', 'MP', 'MPs', 'party', 'alliance', 'NDA', 'india bloc', 'by-election', 'bypoll', 'manifesto',
    'rahul gandhi', 'modi', 'amit shah', 'kharge', 'kejriwal', 'mamata', 'yogi', 'stalin',
  ],
  governance: [
    'parliament', 'lok sabha', 'rajya sabha', 'Bill', 'Act', 'ordinance', 'cabinet', 'ministry', 'scheme',
    'policy', 'supreme court', 'high court', 'verdict', 'judgment', 'government', 'centre', 'notification',
    'regulation', 'regulator', 'election commission', 'census', 'reform', 'guidelines', 'president murmu',
  ],
  economy: [
    'GDP', 'inflation', 'RBI', 'repo rate', 'sensex', 'nifty', 'stock', 'stocks', 'market', 'markets', 'rupee',
    'budget', 'tax', 'GST', 'exports', 'imports', 'trade', 'tariff', 'tariffs', 'investment', 'IPO', 'earnings',
    'profit', 'revenue', 'startup', 'startups', 'jobs', 'employment', 'unemployment', 'economy', 'economic',
    'bank', 'banks', 'fiscal', 'crude', 'oil prices', 'SEBI', 'manufacturing', 'FDI',
  ],
  'science-tech': [
    'ISRO', 'NASA', 'space', 'satellite', 'launch', 'rocket', 'AI', 'artificial intelligence', 'chip', 'chips',
    'semiconductor', 'semiconductors', 'technology', 'tech', 'research', 'scientists', 'study', 'quantum',
    'cyber', 'data protection', 'smartphone', 'internet', 'telecom', '5g', 'software', 'google', 'Apple',
    'microsoft', 'openai', 'Meta', 'vaccine', 'DRDO', 'space mission', 'lunar mission', 'Gaganyaan',
    'Chandrayaan', 'Aditya-L1',
  ],
  environment: [
    'climate', 'pollution', 'air quality', 'AQI', 'emissions', 'carbon', 'heatwave', 'monsoon', 'rainfall',
    'forest', 'wildlife', 'tiger', 'biodiversity', 'renewable', 'solar', 'wind energy', 'COP', 'glacier',
    'flood', 'floods', 'cyclone', 'drought', 'water crisis', 'environment', 'environmental',
    'El Niño', 'El Nino', 'La Niña', 'La Nina', 'extreme weather', 'WMO', 'species', 'conservation',
  ],
  health: [
    'health', 'hospital', 'hospitals', 'disease', 'outbreak', 'virus', 'WHO', 'ICMR', 'medicine', 'medical',
    'doctors', 'patients', 'cancer', 'TB', 'malaria', 'dengue', 'nutrition', 'healthcare',
  ],
  education: [
    'education', 'school', 'schools', 'university', 'universities', 'students', 'exam', 'exams', 'NEET', 'JEE',
    'CBSE', 'UGC', 'NEP', 'admission', 'admissions', 'IIT', 'IIM',
  ],
  sports: [
    'cricket', 'BCCI', 'test match', 'ODI', 'T20', 'IPL', 'football', 'hockey', 'olympics', 'olympic', 'tennis',
    'badminton', 'chess', 'world cup', 'medal', 'athletics', 'wrestling', 'kabaddi', 'FIFA', 'ICC',
  ],
  world: [
    'US', 'USA', 'united states', 'china', 'pakistan', 'russia', 'ukraine', 'israel', 'gaza', 'iran', 'UN',
    'united nations', 'NATO', 'EU', 'european union', 'UK', 'britain', 'trump', 'putin', 'xi jinping',
    'bangladesh', 'nepal', 'sri lanka', 'afghanistan', 'G20', 'BRICS', 'summit', 'diplomatic', 'foreign minister',
  ],
};

/** Human-readable labels for the app. */
export const CATEGORY_LABELS = {
  politics: 'Politics',
  governance: 'Policy & Governance',
  economy: 'Economy & Business',
  'science-tech': 'Science & Tech',
  environment: 'Environment',
  health: 'Health',
  education: 'Education',
  sports: 'Sports',
  world: 'World',
  india: 'India',
};
