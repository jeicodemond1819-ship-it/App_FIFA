const countryData = [
  {name:'Alemania', leagues:['Bundesliga','Bundesliga 2','3. Liga'], cups:[{name:'DFB-Pokal'}], nationalSuperCup:{name:'Supercup', firstDivision:'Bundesliga', nationalCup:'DFB-Pokal'}},
  {name:'Arabia Saudí', leagues:['MBS Pro League'], aliases:['Saudi Pro League'], cups:[]},
  {name:'Argentina', leagues:['LPF'], aliases:['Liga Profesional de Fútbol'], cups:[]},
  {name:'Australia', leagues:['A-League'], cups:[]},
  {name:'Austria', leagues:['Ö. Bundesliga'], aliases:['Bundesliga (Austria)'], cups:[{name:'Österreich-Pokal'}]},
  {name:'Bélgica', leagues:['1A Pro League'], aliases:['Pro League (Bélgica)'], cups:[{name:'Croky Cup'}], nationalSuperCup:{name:'Belgian Super Cup', firstDivision:'1A Pro League', nationalCup:'Croky Cup'}},
  {name:'Brasil', leagues:['Liga do Brasil'], aliases:['Brasileirão Série A'], cups:[]},
  {name:'Dinamarca', leagues:['3F Superliga'], aliases:['Superliga (Dinamarca)'], cups:[{name:'Sydbank Pokalen'}]},
  {name:'EE.UU', leagues:['MLS'], cups:[{name:'U.S. Open Cup'}]},
  {name:'Escocia', leagues:['Cinsh Prem'], aliases:['Scottish Premiership'], cups:[{name:'Scottish Cup'}]},
  {name:'España', leagues:['LaLiga Santander','LaLiga SmartBank'], cups:[{name:'Copa de España'}], nationalSuperCup:{name:'Supercopa de España', firstDivision:'LaLiga Santander', nationalCup:'Copa de España'}},
  {name:'Francia', leagues:['Ligue 1 Uber Eats','Ligue 2 BKT'], aliases:['Ligue 1','Ligue 2'], cups:[{name:'Coupe Nationale'}], nationalSuperCup:{name:'Trophée des Champions', firstDivision:'Ligue 1 Uber Eats', nationalCup:'Coupe Nationale'}},
  {name:'India', leagues:['Hero ISL'], aliases:['Indian Super League'], cups:[]},
  {name:'Inglaterra', leagues:['Premier League','EFL Championship','EFL League One','EFL League Two'], cups:[
    {name:'Emirates FA Cup'},
    {name:'Carabao Cup'},
    {name:'Papa John’s Trophy', leagueIndexes:[2,3]},
  ], nationalSuperCup:{name:'Community Shield', firstDivision:'Premier League', nationalCup:'Emirates FA Cup'}},
  {name:'Italia', leagues:['Serie A TIM'], aliases:['Serie A'], cups:[{name:'Coppa Italia'}], nationalSuperCup:{name:'Supercoppa Italiana', firstDivision:'Serie A TIM', nationalCup:'Coppa Italia'}},
  {name:'Japón', leagues:['Meiji Yasuda J1'], aliases:['J1 League'], cups:[{name:'Levain Cup'}]},
  {name:'México', leagues:['Liga MX Apertura','Liga MX Clausura'], leagueTiers:[1,1], aliases:['Liga MX'], cups:[]},
  {name:'Noruega', leagues:['Eliteserien'], cups:[{name:'NM'}]},
  {name:'Países Bajos', leagues:['Eredivisien'], aliases:['Eredivisie'], cups:[{name:'Oranje Beker'}], nationalSuperCup:{name:'Johan Cruyff Shield', firstDivision:'Eredivisien', nationalCup:'Oranje Beker'}},
  {name:'Polonia', leagues:['PKO Ekstraklasa'], aliases:['Ekstraklasa'], cups:[{name:'Puchar Kraju'}], nationalSuperCup:{name:'Superpuchar Polski', firstDivision:'PKO Ekstraklasa', nationalCup:'Puchar Kraju'}},
  {name:'Portugal', leagues:['Liga Portugal'], aliases:['Liga Portugal'], cups:[{name:'Taça Portuguesa'}], nationalSuperCup:{name:'Supertaça Cândido de Oliveira', firstDivision:'Liga Portugal', nationalCup:'Taça Portuguesa'}},
  {name:'República de Corea', leagues:['K League 1'], aliases:['K League 1'], cups:[]},
  {name:'República de Irlanda', leagues:['SSE Airtricity PD'], aliases:['League of Ireland'], cups:[{name:'EA SPORTS Cup'}]},
  {name:'RP China', leagues:['CSL'], aliases:['Superliga China'], cups:[]},
  {name:'Rumania', leagues:['Liga I'], aliases:['Liga I (Rumanía)'], cups:[{name:'Cupa Națională'}], nationalSuperCup:{name:'Supercupa României', firstDivision:'Liga I', nationalCup:'Cupa Națională'}},
  {name:'Suecia', leagues:['Allsvenskan'], cups:[{name:'Sveriges Cup'}]},
  {name:'Suiza', leagues:['CSSL'], aliases:['Super League (Suiza)'], cups:[{name:'Schweizer Pokal'}]},
  {name:'Turquía', leagues:['Süper Lig'], aliases:['Süper Lig'], cups:[{name:'Türk Cupasi'}], nationalSuperCup:{name:'Turkish Super Cup', firstDivision:'Süper Lig', nationalCup:'Türk Cupasi'}},
]

export const leagueCountries = countryData.map(country => ({
  ...country,
  leagues: country.leagues.map((name, index) => ({name, tier:country.leagueTiers?.[index] || index + 1})),
}))

const normalize = value => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

const catalogLeagueCountries = new Map()
leagueCountries.forEach(country => {
  country.leagues.forEach((league, index) => {
    ;[league.name, ...(country.aliases || []).filter(alias => normalize(alias) === normalize(league.name))].forEach(name => {
      catalogLeagueCountries.set(normalize(name), {country, league})
    })
  })
  ;(country.aliases || []).forEach(alias => {
    const league = country.leagues.find(item => normalize(item.name) === normalize(alias))
    if(league) catalogLeagueCountries.set(normalize(alias), {country, league})
  })
})

const knownCatalogAliases = [
  ['Alemania','Bundesliga 2','2. Bundesliga'],
  ['Arabia Saudí','MBS Pro League','Saudi Pro League'],
  ['Arabia Saudí','MBS Pro League','Liga Saudí'],
  ['Argentina','LPF','Liga Profesional de Fútbol'],
  ['Argentina','LPF','Liga Profesional (Argentina)'],
  ['Austria','Ö. Bundesliga','Bundesliga (Austria)'],
  ['Bélgica','1A Pro League','Pro League (Bélgica)'],
  ['Brasil','Liga do Brasil','Brasileirão Série A'],
  ['Dinamarca','3F Superliga','Superliga (Dinamarca)'],
  ['Escocia','Cinsh Prem','Scottish Premiership'],
  ['Francia','Ligue 1 Uber Eats','Ligue 1'],
  ['Francia','Ligue 2 BKT','Ligue 2'],
  ['India','Hero ISL','Indian Super League'],
  ['Italia','Serie A TIM','Serie A'],
  ['Japón','Meiji Yasuda J1','J1 League'],
  ['México','Liga MX Apertura','Liga MX'],
  ['Países Bajos','Eredivisien','Eredivisie'],
  ['Polonia','PKO Ekstraklasa','Ekstraklasa'],
  ['República de Irlanda','SSE Airtricity PD','League of Ireland'],
  ['RP China','CSL','Superliga China'],
  ['Rumania','Liga I','Liga I (Rumanía)'],
  ['Suiza','CSSL','Super League (Suiza)'],
]
knownCatalogAliases.forEach(([countryName, leagueName, catalogName]) => {
  const country = leagueCountries.find(item => item.name === countryName)
  const league = country?.leagues.find(item => item.name === leagueName)
  if(country && league) catalogLeagueCountries.set(normalize(catalogName), {country, league})
})

export function findCatalogLeague(leagueName){
  return catalogLeagueCountries.get(normalize(leagueName)) || null
}

export function findCountry(countryName){
  return leagueCountries.find(country => normalize(country.name) === normalize(countryName)) || null
}

export function findLeague(countryName, leagueName){
  const country = findCountry(countryName)
  return country?.leagues.find(league => normalize(league.name) === normalize(leagueName)) || null
}

export function getNationalSuperCup(countryName){
  return findCountry(countryName)?.nationalSuperCup || null
}

export function getClubCompetitions(countryName, leagueName, qualifiedCompetitions = []){
  const country = findCountry(countryName)
  const league = findLeague(countryName, leagueName)
  if(!country || !league) return []
  const competitions = [{name:league.name, type:'league'}]
  competitions.push({
    name:'Copa Internacional Europea',
    type:'cup',
    requirement:'Torneo opcional de pretemporada, disponible para cualquier club y temporada.',
    excludedFromAchievement:true,
  })
  ;(country.cups || []).forEach(cup => {
    if(!cup.leagueIndexes || cup.leagueIndexes.includes(league.tier - 1)){
      competitions.push({name:cup.name, type:'cup'})
    }
  })
  const nationalSuperCup = country.nationalSuperCup
  if(nationalSuperCup && qualifiedCompetitions.includes(nationalSuperCup.name)){
    competitions.push({
      name:nationalSuperCup.name,
      type:'cup',
      requirement:`Se habilita si el club ganó ${nationalSuperCup.firstDivision} o ${nationalSuperCup.nationalCup} en la temporada anterior.`,
    })
  }
  const normalizedCountry = normalize(country.name)
  const europeanCountries = ['alemania','austria','belgica','dinamarca','escocia','espana','francia','inglaterra','italia','noruega','paises bajos','polonia','portugal','republica de irlanda','rumania','suecia','suiza','turquia']
  if(europeanCountries.includes(normalizedCountry) && league.tier === 1){
    competitions.push(
      {name:'UEFA Champions League', type:'cup', requirement:'Clasificación UEFA según la posición final de liga.'},
      {name:'UEFA Europa League', type:'cup', requirement:'Clasificación UEFA según la posición final de liga.'},
      {name:'UEFA Europa Conference League', type:'cup', requirement:'Clasificación UEFA según la posición final de liga.'},
      {name:'UEFA Super Cup', type:'cup', requirement:'Solo para clubes campeones de competiciones UEFA.'},
    )
  }
  if(['argentina','brasil'].includes(normalizedCountry) && league.tier === 1){
    competitions.push(
      {name:'CONMEBOL Libertadores', type:'cup', requirement:'Clasificación CONMEBOL según la posición final de liga.'},
      {name:'CONMEBOL Sudamericana', type:'cup', requirement:'Clasificación CONMEBOL según la posición final de liga.'},
      {name:'CONMEBOL Recopa', type:'cup', requirement:'Solo para clubes campeones de competiciones CONMEBOL.'},
    )
  }
  return competitions
}
