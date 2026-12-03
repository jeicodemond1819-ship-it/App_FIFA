import { getNationalSuperCup } from './leagueCatalog'

const excludedCompetitionNames = new Set([
  'amistosos',
  'copa internacional europea',
])

export function isOfficialCompetition(name){
  const normalizedName = String(name || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
  return Boolean(normalizedName) && !excludedCompetitionNames.has(normalizedName)
}

const normalizeCompetitionName = value => String(value || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLocaleLowerCase()

const continentalCompetitionOrder = [
  'UEFA Champions League',
  'UEFA Europa League',
  'UEFA Europa Conference League',
]

const competitionOrderByCountry = {
  alemania: {
    'bundesliga': ['Supercup', 'UEFA Super Cup', 'DFB-Pokal', 'Bundesliga', ...continentalCompetitionOrder],
    'bundesliga 2': ['Supercup', 'UEFA Super Cup', 'Bundesliga 2', 'DFB-Pokal', ...continentalCompetitionOrder],
    '3. liga': ['3. Liga', 'DFB-Pokal', ...continentalCompetitionOrder],
  },
  argentina: {default:['LPF', 'CONMEBOL Recopa', 'CONMEBOL Libertadores', 'CONMEBOL Sudamericana']},
  australia: {default:['A-League']},
  austria: {default:['UEFA Super Cup', 'Österreich-Pokal', 'Ö. Bundesliga', ...continentalCompetitionOrder]},
  belgica: {default:['UEFA Super Cup', '1A Pro League', ...continentalCompetitionOrder, 'Croky Cup']},
  brasil: {default:['Liga do Brasil', 'CONMEBOL Recopa', 'CONMEBOL Libertadores', 'CONMEBOL Sudamericana']},
  dinamarca: {default:['UEFA Super Cup', '3F Superliga', 'Sydbank Pokalen', ...continentalCompetitionOrder]},
  'ee.uu': {default:['MLS', 'U.S. Open Cup']},
  escocia: {default:['UEFA Super Cup', 'Cinsh Prem', ...continentalCompetitionOrder, 'Scottish Cup']},
  espana: {
    'laliga santander': ['UEFA Super Cup', 'LaLiga Santander', ...continentalCompetitionOrder, 'Copa de España'],
    'laliga smartbank': ['UEFA Super Cup', 'LaLiga SmartBank', ...continentalCompetitionOrder, 'Copa de España'],
  },
  francia: {
    'ligue 1 uber eats': ['UEFA Super Cup', 'Ligue 1 Uber Eats', ...continentalCompetitionOrder, 'Coupe Nationale'],
    'ligue 2 bkt': ['UEFA Super Cup', 'Ligue 2 BKT', ...continentalCompetitionOrder, 'Coupe Nationale'],
  },
  inglaterra: {
    'premier league': ['Community Shield', 'UEFA Super Cup', 'Premier League', 'Carabao Cup', ...continentalCompetitionOrder, 'Emirates FA Cup'],
    'efl championship': ['Community Shield', 'UEFA Super Cup', 'EFL Championship', 'Carabao Cup', ...continentalCompetitionOrder, 'Emirates FA Cup'],
    'efl league one': ['Community Shield', 'UEFA Super Cup', 'EFL League One', 'Carabao Cup', 'Papa John’s Trophy', ...continentalCompetitionOrder, 'Emirates FA Cup'],
    'efl league two': ['Community Shield', 'UEFA Super Cup', 'EFL League Two', 'Carabao Cup', 'Papa John’s Trophy', ...continentalCompetitionOrder, 'Emirates FA Cup'],
  },
  india: {default:['Hero ISL']},
  italia: {
    'serie a tim': ['UEFA Super Cup', 'Coppa Italia', 'Serie A TIM', ...continentalCompetitionOrder],
  },
  japon: {default:['Meiji Yasuda J1', 'Levain Cup']},
  mexico: {default:['Liga MX Apertura', 'Liga MX Clausura']},
  noruega: {default:['UEFA Super Cup', 'Eliteserien', 'NM', ...continentalCompetitionOrder]},
  'paises bajos': {default:['UEFA Super Cup', 'Eredivisien', ...continentalCompetitionOrder, 'Oranje Beker']},
  polonia: {default:['UEFA Super Cup', 'PKO Ekstraklasa', ...continentalCompetitionOrder, 'Puchar Kraju']},
  portugal: {default:['UEFA Super Cup', 'Liga Portugal', ...continentalCompetitionOrder, 'Taça Portuguesa']},
  'republica de corea': {default:['K League 1']},
  'republica de irlanda': {default:['UEFA Super Cup', 'SSE Airtricity PD', 'EA SPORTS Cup', ...continentalCompetitionOrder]},
  'rp china': {default:['CSL']},
  rumania: {default:['UEFA Super Cup', 'Liga I', ...continentalCompetitionOrder, 'Cupa Națională']},
  suecia: {default:['UEFA Super Cup', 'Sveriges Cup', 'Allsvenskan', ...continentalCompetitionOrder]},
  suiza: {default:['UEFA Super Cup', 'CSSL', 'Schweizer Pokal', ...continentalCompetitionOrder]},
  turquia: {default:['UEFA Super Cup', 'Süper Lig', ...continentalCompetitionOrder, 'Türk Cupasi']},
}

export function sortCompetitionsForPerformance(competitions, country, league){
  const countryOrder = competitionOrderByCountry[normalizeCompetitionName(country)]
  const order = countryOrder?.[normalizeCompetitionName(league)] || countryOrder?.default || []
  const rankByName = new Map(order.map((name, index) => [normalizeCompetitionName(name), index]))
  return (competitions || []).map((competition, index) => ({
    competition,
    index,
    rank:normalizeCompetitionName(competition?.name) === normalizeCompetitionName(league)
      ? -1
      : normalizeCompetitionName(competition?.name) === 'copa internacional europea'
        ? Number.MAX_SAFE_INTEGER
        : rankByName.get(normalizeCompetitionName(competition?.name)) ?? Number.MAX_SAFE_INTEGER - 1,
  })).sort((first, second) => first.rank - second.rank || first.index - second.index)
    .map(item => item.competition)
}

export function normalizeCompetitionStats(stats){
  const normalizeCount = value => {
    const number = Number(value || 0)
    return Number.isFinite(number)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(number)))
      : 0
  }
  const value = Number(stats?.averageRating || 0)
  const normalizeRank = rank => {
    const number = Number(rank)
    return Number.isInteger(number) && number > 0 ? number : null
  }
  const matches = normalizeCount(stats?.matches)
  return {
    matches,
    goals: normalizeCount(stats?.goals),
    assists: normalizeCount(stats?.assists),
    cleanSheets: Math.min(matches, normalizeCount(stats?.cleanSheets)),
    averageRating: Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : 0,
    goalRank:normalizeRank(stats?.goalRank),
    assistRank:normalizeRank(stats?.assistRank),
    cleanSheetRank:normalizeRank(stats?.cleanSheetRank),
  }
}

export function hasCompetitionStats(stats){
  const normalized = normalizeCompetitionStats(stats)
  return normalized.matches > 0 || normalized.goals > 0 || normalized.assists > 0 ||
    normalized.cleanSheets > 0 || (normalized.matches > 0 && normalized.averageRating > 0)
}

export function getPlayerCompetitionStats(season, playerId){
  const stats = season?.playerCompetitionStats?.[playerId]
  return stats && typeof stats === 'object' ? stats : {}
}

export function aggregateCompetitionStats(competitionStats){
  const total = {matches:0, goals:0, assists:0, cleanSheets:0, averageRating:0}
  let weightedRating = 0
  for(const [competitionName, stats] of Object.entries(competitionStats || {})){
    if(!isOfficialCompetition(competitionName)) continue
    const normalized = normalizeCompetitionStats(stats)
    total.matches += normalized.matches
    total.goals += normalized.goals
    total.assists += normalized.assists
    total.cleanSheets += normalized.cleanSheets
    weightedRating += normalized.averageRating * normalized.matches
  }
  total.averageRating = total.matches ? weightedRating / total.matches : 0
  return total
}

export function aggregatePlayerSeasonStats(season, playerId){
  return aggregateCompetitionStats(getPlayerCompetitionStats(season, playerId))
}

export function normalizeTeamCompetition(competition, type){
  const source = competition && typeof competition === 'object' ? competition : {}
  const standings = source.standings && typeof source.standings === 'object' ? source.standings : {}
  const played = normalizeCount(standings.played)
  const won = Math.min(played, normalizeCount(standings.won))
  const drawn = Math.min(played - won, normalizeCount(standings.drawn))
  const lost = Math.min(played - won - drawn, normalizeCount(standings.lost))
  return {
    ...source,
    type: source.type || type || 'cup',
    closed: Boolean(source.closed),
    matches: Array.isArray(source.matches) ? source.matches : [],
    currentStage: source.currentStage || '',
    standings: {
      ...standings,
      position: standings.position ?? '',
      played,
      won,
      drawn,
      lost,
      goalsAgainst: normalizeCount(standings.goalsAgainst),
      goalsForExtra: normalizeCount(standings.goalsForExtra),
    },
    result: source.result && typeof source.result === 'object' ? source.result : null,
  }
}

export function migrateInternationalCupCompetition(competition){
  const source = competition && typeof competition === 'object' ? competition : {}
  if(Number(source.formatVersion) >= 2) return {...source, formatVersion:2}
  return {
    ...source,
    formatVersion:2,
    closed:false,
    closedAt:undefined,
    matches:[],
    currentRound:'',
    currentStage:'groups',
    eliminated:false,
    groupPosition:'',
    result:null,
  }
}

export function appendInternationalCupMatch(competition, match){
  const state = normalizeTeamCompetition(competition, 'cup')
  if(state.closed || ['eliminated','complete','group-placement'].includes(state.currentStage)) return null
  const stage = state.currentStage || 'groups'
  const groupMatches = state.matches.filter(item => item.stage === 'groups')
  if(stage === 'groups' && groupMatches.length >= 3) return null
  const storedMatch = {...match, stage}
  const matches = [...state.matches, storedMatch]
  if(stage === 'groups'){
    const finishedGroups = groupMatches.length + 1
    return {
      ...state,
      matches,
      currentStage:finishedGroups === 3 ? 'group-placement' : 'groups',
      currentRound:'Fase de grupos',
    }
  }

  const won = getMatchWinner(storedMatch)
  if(won === null) return null
  if(won === null) return null
  if(stage === 'semi-final'){
    return {
      ...state,
      matches,
      currentStage:won ? 'final' : 'eliminated',
      currentRound:'Semifinal',
      eliminated:!won,
    }
  }
  if(stage === 'final'){
    return {
      ...state,
      matches,
      currentStage:'complete',
      currentRound:'Final',
      eliminated:!won,
      result:{champion:won, round:'Final', lastMatch:storedMatch},
    }
  }
  return null
}

export function advanceInternationalCupFromGroups(competition, position){
  const state = normalizeTeamCompetition(competition, 'cup')
  const groupMatches = state.matches.filter(item => item.stage === 'groups')
  const groupPosition = Number(position)
  if(state.closed || state.currentStage !== 'group-placement' || groupMatches.length !== 3 ||
    !Number.isInteger(groupPosition) || groupPosition < 1 || groupPosition > 4) return null
  const qualifies = groupPosition <= 2
  return {
    ...state,
    groupPosition,
    currentStage:qualifies ? 'semi-final' : 'eliminated',
    currentRound:qualifies ? 'Semifinal' : 'Fase de grupos',
    eliminated:!qualifies,
  }
}

export function updateTeamCompetition(season, competitionName, patch){
  if(!season || season.completed || season.teamCompetitions?.[competitionName]?.closed) return null
  const competition = normalizeTeamCompetition(
    season.teamCompetitions?.[competitionName],
    patch?.type
  )
  const updatedCompetition = normalizeTeamCompetition({...competition, ...patch}, patch?.type)
  return {
    ...season,
    teamCompetitions:{
      ...(season.teamCompetitions || {}),
      [competitionName]:updatedCompetition,
    },
  }
}

export function closeTeamCompetition(season, competitionName, result, closedAt = Date.now()){
  if(!season || season.completed || season.teamCompetitions?.[competitionName]?.closed) return null
  const competition = normalizeTeamCompetition(season.teamCompetitions?.[competitionName])
  return {
    ...season,
    teamCompetitions:{
      ...(season.teamCompetitions || {}),
      [competitionName]:{...competition, closed:true, closedAt, result},
    },
  }
}

export function getMatchWinner(match){
  if(!match) return null
  const goalsFor = Number(match.goalsFor || 0)
  const goalsAgainst = Number(match.goalsAgainst || 0)
  if(goalsFor !== goalsAgainst){
    return goalsFor > goalsAgainst
  }
  if(match?.duration === 'penalties'){
    return Number(match.penaltiesFor) > Number(match.penaltiesAgainst)
  }
  return null
}

export function appendCompetitionMatch(competition, match){
  const state = normalizeTeamCompetition(competition, competition?.type)
  if(state.closed || state.eliminated) return null
  const winner = getMatchWinner(match)
  return {
    ...state,
    matches:[...state.matches, match],
    currentRound:match.round,
    eliminated:Boolean(match.knockout && winner === false),
  }
}

export function freezeSeason(season, changes){
  return {...season, ...changes, completed:true}
}

function normalizeCount(value){
  const number = Number(value || 0)
  return Number.isFinite(number)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(number)))
    : 0
}

export function getTeamCompetitionSummary(competition, playerCompetitionStats){
  const state = normalizeTeamCompetition(competition, competition?.type)
  const standings = state.standings
  const playerGoals = Object.values(playerCompetitionStats || {}).reduce((total, statsByCompetition) =>
    total + normalizeCompetitionStats(statsByCompetition?.[competition?.name]).goals, 0)
  const goalsFor = playerGoals + standings.goalsForExtra
  return {
    ...standings,
    goalsFor,
    goalDifference: goalsFor - standings.goalsAgainst,
    points: (standings.won * 3) + standings.drawn,
  }
}

export function getCompetitionLeaders(players, season, competitionName){
  const playerStats = (players || []).map(player => ({
    player,
    stats: normalizeCompetitionStats(getPlayerCompetitionStats(season, player.id)[competitionName]),
  }))
  const rankBy = (field, rankField, predicate = () => true) => playerStats
    .filter(item => predicate(item.player) && item.stats[field] > 0)
    .sort((first, second) => second.stats[field] - first.stats[field] ||
      (first.player.name || '').localeCompare(second.player.name || ''))
    .map((item, index) => ({...item, teamRank:index + 1, competitionRank:item.stats[rankField]}))
  return {
    goals:rankBy('goals','goalRank')[0] || null,
    assists:rankBy('assists','assistRank')[0] || null,
    cleanSheets:rankBy('cleanSheets','cleanSheetRank', player =>
      String(player.position || '').trim().toUpperCase() === 'POR'
    )[0] || null,
  }
}

export function getEuropeanQualificationDetails({country, league, position, competitions, trophies = []}){
  const normalizedCountry = String(country || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
  const finalPosition = Number(position)
  const hasFinalPosition = Number.isInteger(finalPosition) && finalPosition >= 1
  const normalizedLeague = String(league || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
  const lowerDivision = [
    'efl championship','efl league one','efl league two',
    'laliga smartbank','bundesliga 2','2. bundesliga','3. liga',
    'ligue 2 bkt','ligue 2',
  ].includes(normalizedLeague)

  const competitionEntries = Object.entries(competitions || {})
  const wonCompetition = name => competitionEntries.some(([competitionName, entry]) =>
    competitionName === name && entry?.closed && entry?.result?.champion
  ) || trophies.some(trophy => trophy?.type === 'cup' && trophy.name === name)
  const championsLeagueWinner = wonCompetition('UEFA Champions League')
  const europaLeagueWinner = wonCompetition('UEFA Europa League')
  const conferenceLeagueWinner = wonCompetition('UEFA Europa Conference League')
  const libertadoresWinner = wonCompetition('CONMEBOL Libertadores')
  const sudamericanaWinner = wonCompetition('CONMEBOL Sudamericana')
  const candidates = []
  const add = (competition, phaseIndex) => candidates.push({competition, phaseIndex})
  if(hasFinalPosition && !lowerDivision){
    if(['inglaterra','espana','italia','alemania'].includes(normalizedCountry)){
      if(finalPosition <= 4) add('UEFA Champions League',1)
      else if(finalPosition === 5) add('UEFA Europa League',1)
      if(normalizedCountry === 'inglaterra' && finalPosition === 6 &&
        wonCompetition('Emirates FA Cup')) add('UEFA Europa League',1)
      if(normalizedCountry === 'inglaterra' && finalPosition === 7 &&
        wonCompetition('Carabao Cup')) add('UEFA Europa Conference League',1)
    }else if(normalizedCountry === 'francia'){
      if(finalPosition <= 2) add('UEFA Champions League',1)
      else if(finalPosition === 3) add('UEFA Champions League',0)
      else if(finalPosition === 4) add('UEFA Europa League',1)
      else if(finalPosition === 5) add('UEFA Europa Conference League',0)
    }else if(['portugal','paises bajos'].includes(normalizedCountry)){
      if(finalPosition === 1) add('UEFA Champions League',1)
      else if(finalPosition === 2) add('UEFA Champions League',0)
      else if(finalPosition === 3) add('UEFA Europa League',0)
      else if(finalPosition === 4) add('UEFA Europa Conference League',0)
    }else if(['belgica','austria','escocia'].includes(normalizedCountry)){
      if(finalPosition === 1) add('UEFA Champions League',1)
      else if(finalPosition === 2) add('UEFA Champions League',0)
      else if(finalPosition === 3) add('UEFA Europa League',0)
      else if(finalPosition === 4) add('UEFA Europa Conference League',0)
    }else if(['dinamarca','suiza','turquia'].includes(normalizedCountry)){
      if(finalPosition === 1) add('UEFA Champions League',0)
      else if(finalPosition <= 3) add('UEFA Europa Conference League',0)
    }else if(['noruega','suecia','polonia','rumania','republica de irlanda'].includes(normalizedCountry)){
      if(finalPosition === 1) add('UEFA Champions League',0)
      else if(finalPosition === 2) add('UEFA Europa Conference League',0)
    }else if(normalizedCountry === 'brasil'){
      if(finalPosition <= 6) add('CONMEBOL Libertadores',0)
      else if(finalPosition <= 12) add('CONMEBOL Sudamericana',0)
    }else if(normalizedCountry === 'argentina'){
      if(finalPosition <= 5) add('CONMEBOL Libertadores',0)
      else if(finalPosition <= 11) add('CONMEBOL Sudamericana',0)
    }
  }

  if(normalizedCountry === 'inglaterra'){
    if(wonCompetition('Emirates FA Cup')) add('UEFA Europa League',1)
    if(wonCompetition('Carabao Cup')) add('UEFA Europa Conference League',1)
  }else if(['espana','italia','alemania','francia'].includes(normalizedCountry)){
    const nationalCup = ({
      espana:'Copa de España',
      italia:'Coppa Italia',
      alemania:'DFB-Pokal',
      francia:'Coupe Nationale',
    })[normalizedCountry]
    if(wonCompetition(nationalCup)) add('UEFA Europa League',1)
  }else if(['portugal','paises bajos','belgica','austria','escocia'].includes(normalizedCountry)){
    const nationalCup = ({
      portugal:'Taça Portuguesa',
      'paises bajos':'Oranje Beker',
      belgica:'Croky Cup',
      austria:'Österreich-Pokal',
      escocia:'Scottish Cup',
    })[normalizedCountry]
    if(wonCompetition(nationalCup)) add('UEFA Europa League',0)
  }else if(['dinamarca','suiza','turquia','noruega','suecia','polonia','rumania','republica de irlanda'].includes(normalizedCountry)){
    const nationalCup = ({
      dinamarca:'Sydbank Pokalen',
      suiza:'Schweizer Pokal',
      turquia:'Türk Cupasi',
      noruega:'NM',
      suecia:'Sveriges Cup',
      polonia:'Puchar Kraju',
      rumania:'Cupa Națională',
      'republica de irlanda':'EA SPORTS Cup',
    })[normalizedCountry]
    if(wonCompetition(nationalCup)) add('UEFA Europa Conference League',0)
  }

  if(championsLeagueWinner || europaLeagueWinner) add('UEFA Champions League',1)
  else if(conferenceLeagueWinner) add('UEFA Europa League',1)
  if(libertadoresWinner || sudamericanaWinner) add('CONMEBOL Libertadores',0)

  candidates.sort((first, second) =>
    qualificationRank(second.competition) - qualificationRank(first.competition) ||
    second.phaseIndex - first.phaseIndex
  )
  const qualification = candidates[0] || {competition:'',phaseIndex:null}
  const additionalCompetitions = []
  if(championsLeagueWinner || europaLeagueWinner) additionalCompetitions.push('UEFA Super Cup')
  if(libertadoresWinner || sudamericanaWinner) additionalCompetitions.push('CONMEBOL Recopa')
  const nationalSuperCup = getNationalSuperCup(country)
  if(nationalSuperCup){
    const normalizeName = value => String(value || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
    const leagueChampion = normalizeName(league) === normalizeName(nationalSuperCup.firstDivision) && (
      (hasFinalPosition && finalPosition === 1) ||
      trophies.some(trophy =>
        trophy?.type === 'league' &&
        normalizeName(trophy.name) === normalizeName(nationalSuperCup.firstDivision) &&
        Number.parseInt(String(trophy.finalPosition || '').match(/\d+/)?.[0] || '', 10) === 1
      )
    )
    if(leagueChampion || wonCompetition(nationalSuperCup.nationalCup)){
      additionalCompetitions.push(nationalSuperCup.name)
    }
  }
  return {...qualification, additionalCompetitions}
}

export function getEuropeanQualification(options){
  return getEuropeanQualificationDetails(options).competition
}

export function getSeasonQualifiedCompetitions(season, seasons = [], trophies = []){
  const qualified = new Set(season?.qualifiedCompetitions || [])
  if(!season) return []
  const seasonIndex = seasons.findIndex(item => item.id === season.id)
  const previousSeason = seasonIndex > 0 ? seasons[seasonIndex - 1] : null
  const normalizeName = value => String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
  if(previousSeason?.completed && normalizeName(previousSeason.country) === normalizeName(season.country)){
    const qualification = getEuropeanQualificationDetails({
      country:previousSeason.country,
      league:previousSeason.league,
      position:previousSeason.teamCompetitions?.[previousSeason.league]?.standings?.position,
      competitions:previousSeason.teamCompetitions,
      trophies:trophies.filter(trophy => trophy.seasonId === previousSeason.id),
    })
    qualification.additionalCompetitions.forEach(name => qualified.add(name))
  }
  return [...qualified]
}

function qualificationRank(name){
  return ({
    'UEFA Champions League':6,
    'UEFA Europa League':5,
    'UEFA Europa Conference League':4,
    'CONMEBOL Libertadores':3,
    'CONMEBOL Sudamericana':2,
  })[name] || 0
}
