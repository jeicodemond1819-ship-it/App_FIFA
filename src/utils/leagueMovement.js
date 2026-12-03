import { findCountry, findLeague } from './leagueCatalog'

const normalize = value => String(value || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()

const leagueRules = [
  ['alemania','bundesliga',{relegation:[17,18],playoff:{position:16,type:'survival',opponentLeague:'Bundesliga 2',opponentPosition:3}}],
  ['alemania','bundesliga 2',{promotion:[1,2],relegation:[17,18],playoff:[
    {position:3,type:'promotion',opponentLeague:'Bundesliga',opponentPosition:16},
    {position:16,type:'survival',opponentLeague:'3. Liga',opponentPosition:3},
  ]}],
  ['alemania','3. liga',{promotion:[1,2],playoff:{position:3,type:'promotion',opponentLeague:'Bundesliga 2',opponentPosition:16}}],
  ['espana','laliga santander',{relegation:[18,20]}],
  ['espana','laliga smartbank',{promotion:[1,2],playoff:{positions:[3,6],type:'promotion'}}],
  ['francia','ligue 1 uber eats',{relegation:[17,20]}],
  ['francia','ligue 2 bkt',{promotion:[1,2],relegation:[17,20]}],
  ['inglaterra','premier league',{relegation:[18,20]}],
  ['inglaterra','efl championship',{promotion:[1,2],playoff:{positions:[3,6],type:'promotion'},relegation:[22,24]}],
  ['inglaterra','efl league one',{promotion:[1,2],playoff:{positions:[3,6],type:'promotion'},relegation:[21,24]}],
  ['inglaterra','efl league two',{promotion:[1,3],playoff:{positions:[4,7],type:'promotion'}}],
]

function isInRange(position, range){
  return Array.isArray(range) && position >= range[0] && position <= range[1]
}

function leagueAtTier(country, league, tierOffset){
  const current = findLeague(country, league)
  const nextTier = current?.tier + tierOffset
  if(!Number.isInteger(nextTier)) return null
  return findCountry(country)?.leagues.find(item => item.tier === nextTier)?.name || null
}

function createPlayoff(country, league, position, rule){
  const current = findLeague(country, league)
  const side = rule.type
  const isFourTeamPlayoff = Array.isArray(rule.positions)
  const opponentPosition = isFourTeamPlayoff
    ? rule.positions[0] + rule.positions[1] - position
    : rule.opponentPosition
  const opponentLeague = isFourTeamPlayoff ? league : rule.opponentLeague
  const winLeague = side === 'promotion'
    ? isFourTeamPlayoff
      ? leagueAtTier(country, league, -1)
      : opponentLeague
    : league
  const lossLeague = side === 'survival'
    ? leagueAtTier(country, league, 1)
    : league
  if(!current || !opponentLeague || !winLeague || !lossLeague) return null

  return {
    competitionName:`Playoff de ${side === 'promotion' ? 'ascenso' : 'permanencia'} (${league})`,
    type:side,
    format:isFourTeamPlayoff ? 'four-team-promotion' : 'two-leg-survival',
    position,
    opponentLeague,
    opponentPosition,
    winLeague,
    lossLeague,
    clubHigherSeed:isFourTeamPlayoff && position < opponentPosition,
    returnLegHome:isFourTeamPlayoff
      ? position < opponentPosition
      : current.tier < (findLeague(country, opponentLeague)?.tier || current.tier),
    tieBreak:normalize(country) === 'espana' ? 'higher-seed' : 'penalties',
  }
}

export function getLeagueSeasonDecision({country, league, position}){
  const finalPosition = Number(position)
  if(!Number.isInteger(finalPosition) || finalPosition < 1){
    return {type:'stay', nextLeague:league, outcome:'stay'}
  }

  const rule = leagueRules.find(([ruleCountry, ruleLeague]) =>
    ruleCountry === normalize(country) && ruleLeague === normalize(league)
  )?.[2]
  if(!rule) return {type:'stay', nextLeague:league, outcome:'stay'}

  const playoffs = Array.isArray(rule.playoff) ? rule.playoff : rule.playoff ? [rule.playoff] : []
  const playoffRule = playoffs.find(item =>
    item.position === finalPosition || isInRange(finalPosition, item.positions)
  )
  if(playoffRule){
    const playoff = createPlayoff(country, league, finalPosition, playoffRule)
    return playoff ? {type:'playoff', playoff} : {type:'stay', nextLeague:league, outcome:'stay'}
  }

  if(isInRange(finalPosition, rule.promotion)){
    const nextLeague = leagueAtTier(country, league, -1)
    return nextLeague
      ? {type:'movement', nextLeague, outcome:'promotion'}
      : {type:'stay', nextLeague:league, outcome:'stay'}
  }
  if(isInRange(finalPosition, rule.relegation)){
    const nextLeague = leagueAtTier(country, league, 1)
    return nextLeague
      ? {type:'movement', nextLeague, outcome:'relegation'}
      : {type:'stay', nextLeague:league, outcome:'stay'}
  }
  return {type:'stay', nextLeague:league, outcome:'stay'}
}
