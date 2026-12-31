const SPORT_KEYS=[
 {key:"basketball_nba",pattern:/\b(?:nba|basketball)\b/i},
 {key:"americanfootball_nfl",pattern:/\b(?:nfl|american football)\b/i},
 {key:"baseball_mlb",pattern:/\b(?:mlb|baseball)\b/i},
 {key:"icehockey_nhl",pattern:/\b(?:nhl|ice hockey)\b/i},
 {key:"soccer_epl",pattern:/\b(?:epl|premier league)\b/i},
 {key:"soccer_usa_mls",pattern:/\b(?:mls|major league soccer)\b/i}
];

export function detectLiveDataIntent(message=""){
 const text=String(message).slice(0,12000);
 const marketIntent=/\b(?:live|current|latest|quote|stock price|share price|market price)\b/i.test(text);
 const dollarTicker=/\$([A-Za-z]{1,5})\b/.exec(text);
 const labeledTicker=/\b([A-Z]{1,5})\s+(?:stock|quote|price|shares)\b/.exec(text);
 const marketSymbol=marketIntent?(dollarTicker?.[1]?.toUpperCase()||labeledTicker?.[1]||null):null;
 const sport=SPORT_KEYS.find(item=>item.pattern.test(text));
 const oddsIntent=/\b(?:odds|moneyline|spread|spreads|over.under|bookmaker)\b/i.test(text);
 const scoreIntent=/\b(?:score|scores|result|results|live game|game status)\b/i.test(text);
 return {
  marketIntent,
  marketSymbol,
  marketRequested:marketIntent&&Boolean(marketSymbol),
  sportsKey:sport?.key||null,
  sportsDataRequested:oddsIntent||scoreIntent,
  oddsRequested:Boolean(sport&&oddsIntent),
  scoresRequested:Boolean(sport&&scoreIntent)
 };
}
