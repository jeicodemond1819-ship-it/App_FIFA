import React, { createContext, useContext, useEffect, useState } from 'react'
import { loadAllCareers, saveAllCareers, saveAllCareersOrThrow } from '../utils/storage'
import { normalize } from '../../Bases de dato/catalogService'
import { findCountry, findLeague, getClubCompetitions } from '../utils/leagueCatalog'
import { isSameTrophyCompetition, isTrophyForCompetition } from '../utils/trophyCatalog'
import { getLeagueSeasonDecision } from '../utils/leagueMovement'
import {
  getEuropeanQualificationDetails,
  getSeasonQualifiedCompetitions,
  closeTeamCompetition,
  freezeSeason,
  hasCompetitionStats,
  migrateInternationalCupCompetition,
  normalizeCompetitionStats,
  normalizeTeamCompetition,
  updateTeamCompetition,
} from '../utils/performanceStats'
import { MAX_ACADEMY_PLAYERS, MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'

const CareerContext = createContext()

const captainSlots = ['first', 'second', 'third', 'fourth']
const PLAYER_EXIT_REASONS = ['Contrato terminado', 'Liberado', 'Retirado']

function normalizeCaptains(career){
  const captains = career?.captains || {}
  return captainSlots.reduce((result, slot) => {
    const playerId = captains[slot] || null
    result[slot] = (career?.players || []).some(player => player.id === playerId) ? playerId : null
    return result
  }, {})
}

function normalizeNationalTeam(team){
  if(!team) return null
  const lineups = Array.isArray(team.lineups) && team.lineups.length
    ? team.lineups
    : [{id: `national-lineup-${Date.now()}`, name: 'XI', players: []}]
  const captains = captainSlots.reduce((result, slot) => {
    const playerId = team?.captains?.[slot] || null
    result[slot] = (team?.players || []).some(player => player.id === playerId) ? playerId : null
    return result
  }, {})
  return {
    name: String(team.name || '').trim(),
    nationId: team.nationId ?? null,
    logo: team.logo || null,
    players: Array.isArray(team.players) ? team.players : [],
    selectablePlayers: Array.isArray(team.selectablePlayers) ? team.selectablePlayers : [],
    lineups,
    activeLineupId: team.activeLineupId || lineups[0].id,
    captains,
    trophies: Array.isArray(team.trophies) ? team.trophies : [],
  }
}

function removePlayerReferences(career, playerId){
  const players = (career.players || []).filter(player => player.id !== playerId)
  const lineups = (career.lineups || []).map(lineup => ({
    ...lineup,
    players: (lineup.players || []).filter(entry => entry.playerId !== playerId),
  }))
  const captains = captainSlots.reduce((result, slot) => {
    result[slot] = career.captains?.[slot] === playerId ? null : career.captains?.[slot] || null
    return result
  }, {})
  let nationalTeam = career.nationalTeam
  if(nationalTeam){
    const removedEntries = [...(nationalTeam.players || []), ...(nationalTeam.selectablePlayers || [])]
      .filter(entry => entry.sourcePlayerId === playerId || entry.player?.id === playerId)
    const removedEntryIds = new Set(removedEntries.map(entry => entry.id))
    const nationalCaptains = captainSlots.reduce((result, slot) => {
      const captainId = nationalTeam.captains?.[slot] || null
      result[slot] = removedEntryIds.has(captainId) ? null : captainId
      return result
    }, {})
    nationalTeam = {
      ...nationalTeam,
      players: (nationalTeam.players || []).filter(entry => !removedEntryIds.has(entry.id)),
      selectablePlayers: (nationalTeam.selectablePlayers || []).filter(entry => !removedEntryIds.has(entry.id)),
      lineups: (nationalTeam.lineups || []).map(lineup => ({
        ...lineup,
        players: (lineup.players || []).filter(entry => !removedEntryIds.has(entry.playerId)),
      })),
      captains: nationalCaptains,
    }
  }
  return {players, lineups, captains, nationalTeam}
}

function getNationalActiveLineupIds(team){
  const activeLineup = (team?.lineups || []).find(lineup => lineup.id === team?.activeLineupId) || (team?.lineups || [])[0]
  return new Set((activeLineup?.players || []).map(entry => entry.playerId))
}

function moveNationalPlayerCategory(team, playerId, category){
  if(!team) return team
  const playersList = [...(team.players || [])]
  const player = playersList.find(item => item.id === playerId)
  if(!player) return team
  const activeLineupIds = getNationalActiveLineupIds(team)
  const currentStartingCount = playersList.filter(item => item.category === 'starting').length
  const benchCount = playersList.filter(item => item.category === 'bench' && !activeLineupIds.has(item.id)).length

  if(category === 'starting' && currentStartingCount >= 11 && player.category !== 'starting') return team
  if(category === 'bench' && benchCount >= 7 && player.category !== 'bench') return team

  const players = playersList.map(item => {
    if(item.id !== playerId) return item
    const next = { ...item, category }
    if(category === 'starting') {
      next.positionCoords = item.positionCoords || getDefaultStartingCoords(currentStartingCount)
    } else {
      next.positionCoords = null
    }
    return next
  })

  const lineups = category === 'bench' || category === 'reserves'
    ? (team.lineups || []).map(lineup => lineup.id === team.activeLineupId
      ? {...lineup, players: (lineup.players || []).filter(entry => entry.playerId !== playerId)}
      : lineup)
    : team.lineups
  return { ...team, players, lineups }
}

function moveNationalPlayerCategoryAt(team, playerId, category, index){
  if(!team) return team
  const playersList = [...(team.players || [])]
  const playerIndex = playersList.findIndex(item => item.id === playerId)
  if(playerIndex === -1) return team
  const player = playersList[playerIndex]
  const activeLineupIds = getNationalActiveLineupIds(team)
  const startingCount = playersList.filter(item => item.category === 'starting').length
  const benchCount = playersList.filter(item => item.category === 'bench' && !activeLineupIds.has(item.id)).length

  if(category === 'starting' && startingCount >= 11 && player.category !== 'starting') return team
  if(category === 'bench' && benchCount >= 7 && player.category !== 'bench') return team

  const updatedPlayer = { ...player, category }
  if(category === 'starting') {
    updatedPlayer.positionCoords = player.positionCoords || getDefaultStartingCoords(startingCount)
  } else {
    updatedPlayer.positionCoords = null
  }

  const withoutPlayer = playersList.filter(item => item.id !== playerId)
  const sameCategory = withoutPlayer.filter(item => item.category === category)
  let insertIndex = withoutPlayer.length
  if(index != null && index >= 0 && index <= sameCategory.length){
    const target = sameCategory[index]
    insertIndex = target ? withoutPlayer.findIndex(item => item.id === target.id) : withoutPlayer.length
  }
  const reordered = [...withoutPlayer]
  reordered.splice(insertIndex, 0, updatedPlayer)
  const lineups = category === 'bench' || category === 'reserves'
    ? (team.lineups || []).map(lineup => lineup.id === team.activeLineupId
      ? {...lineup, players: (lineup.players || []).filter(entry => entry.playerId !== playerId)}
      : lineup)
    : team.lineups
  return { ...team, players: reordered, lineups }
}

function swapNationalPlayersCategories(team, playerAId, playerBId){
  if(!team) return team
  const players = [...(team.players || [])]
  const aIndex = players.findIndex(item => item.id === playerAId)
  const bIndex = players.findIndex(item => item.id === playerBId)
  if(aIndex === -1 || bIndex === -1) return team

  const a = players[aIndex]
  const b = players[bIndex]
  players[aIndex] = {
    ...a,
    category: b.category,
    positionCoords: b.category === 'starting' ? b.positionCoords : null,
  }
  players[bIndex] = {
    ...b,
    category: a.category,
    positionCoords: a.category === 'starting' ? a.positionCoords : null,
  }
  return { ...team, players }
}

function clearNationalStartingPlayers(team){
  if(!team) return team
  const players = (team.players || []).map(player =>
    player.category === 'starting' ? { ...player, category: 'reserves', positionCoords: null } : player
  )
  return { ...team, players }
}

function migrateSeasonCompetitionStats(season, fallbackPlayers = []){
  const savedStats = season.playerCompetitionStats && typeof season.playerCompetitionStats === 'object'
    ? season.playerCompetitionStats
    : {}
  const playerCompetitionStats = Object.fromEntries(Object.entries(savedStats).map(([playerId, competitions]) => [
    playerId,
    Object.fromEntries(Object.entries(competitions || {}).map(([competition, stats]) => [
      competition,
      normalizeCompetitionStats(stats),
    ])),
  ]))
  const sourcePlayers = season.players?.length ? season.players : fallbackPlayers
  sourcePlayers.forEach(player => {
    if(!player?.id || Object.prototype.hasOwnProperty.call(playerCompetitionStats, player.id)) return
    if(hasCompetitionStats(player.performance)){
      playerCompetitionStats[player.id] = {'Registro anterior':normalizeCompetitionStats(player.performance)}
    }
  })
  return playerCompetitionStats
}

function normalizeAcademyPlayer(player){
  const trainingMonths = Number(player.trainingMonths ?? player.reportsCount ?? 0)
  const reportsCount = Number(player.reportsCount ?? player.trainingMonths ?? 0)
  const rating = Number(player.rating)
  const potentialMin = Number(player.potentialMin)
  const shouldRepairReversedValues = !player.academyRatingPotentialOrderFixed &&
    trainingMonths === 0 &&
    reportsCount === 0 &&
    Number.isFinite(rating) &&
    Number.isFinite(potentialMin) &&
    rating > potentialMin

  return {
    ...player,
    ...(shouldRepairReversedValues ? {rating:potentialMin, potentialMin:rating} : {}),
    trainingMonths,
    reportsCount,
    academyRatingPotentialOrderFixed:true,
  }
}

function normalizeCareer(career){
  if(!career) return career
  const activeSeasonId = career.activeSeasonId || null
  const players = (career.players || []).map(player => ({
    ...(player.origin ? player : {...player, origin: 'original'}),
    ...(activeSeasonId ? {initialRating:Number(player.initialRating ?? player.rating ?? 0)} : {}),
  }))
  const interests = (career.interests || []).map(player => player.origin ? player : {...player, origin: 'original'})
  const longTermInterests = (career.longTermInterests || []).map(player => player.origin ? player : {...player, origin: 'original'})
  const academyPlayers = (career.academyPlayers || []).map(normalizeAcademyPlayer)
  const nationalTrophies = Array.isArray(career.nationalTrophies)
    ? career.nationalTrophies
    : (career.nationalTeam?.trophies || []).map(trophy => ({
      ...trophy,
      selectionName: trophy.selectionName || career.nationalTeam?.name || '',
      selectionLogo: trophy.selectionLogo || career.nationalTeam?.logo || '',
    }))
  const seasons = (Array.isArray(career.seasons) ? career.seasons : []).map(season => ({
    ...season,
    completed: season.id === activeSeasonId ? false : true,
    playerCompetitionStats: migrateSeasonCompetitionStats(
      season,
      season.id === activeSeasonId ? players : []
    ),
    teamCompetitions: Object.fromEntries(Object.entries(season.teamCompetitions || {}).map(([name, competition]) => [
      name,
      normalizeTeamCompetition(
        name === 'Copa Internacional Europea'
          ? migrateInternationalCupCompetition(competition)
          : competition,
        competition?.type
      ),
    ])),
  }))
  const transfers = (Array.isArray(career.transfers) ? career.transfers : []).map(transfer => ({
    ...transfer,
    seasonId: transfer.seasonId || activeSeasonId,
  }))
  if(Array.isArray(career.lineups) && career.lineups.length > 0){
    return {
      ...career,
      players,
      interests,
      longTermInterests,
      academyPlayers,
      nationalTrophies,
      transfers,
      playerExitHistory: Array.isArray(career.playerExitHistory) ? career.playerExitHistory : [],
      historicalPlayers: Array.isArray(career.historicalPlayers) ? career.historicalPlayers : [],
      seasons,
      trophies: Array.isArray(career.trophies) ? career.trophies : [],
      captains: normalizeCaptains(career),
      nationalTeam: normalizeNationalTeam(career.nationalTeam),
    }
  }

  const legacyPlayers = (career.players || [])
    .filter(player => player.category === 'starting' || (player.positionCoords && !player.category))
    .map(player => ({
      playerId: player.id,
      positionCoords: player.positionCoords || null,
    }))

  return {
    ...career,
    players,
    interests,
    longTermInterests,
    academyPlayers,
    nationalTrophies,
    transfers,
    playerExitHistory: Array.isArray(career.playerExitHistory) ? career.playerExitHistory : [],
    historicalPlayers: Array.isArray(career.historicalPlayers) ? career.historicalPlayers : [],
    lineups: [{ id: 'lineup-1', name: 'XI-1', players: legacyPlayers }],
    activeLineupId: 'lineup-1',
    seasons,
    trophies: Array.isArray(career.trophies) ? career.trophies : [],
    captains: normalizeCaptains(career),
    nationalTeam: normalizeNationalTeam(career.nationalTeam),
  }
}

function nextSeasonName(name){
  const match = String(name || '').match(/^(\d{4})\/(\d{2}|\d{4})$/)
  if(!match) return name
  const startYear = Number(match[1]) + 1
  const endYear = startYear + 1
  return `${startYear}/${String(endYear).slice(-2)}`
}

function normalizeCareers(careers){
  return Object.fromEntries(Object.entries(careers || {}).map(([id, career]) => [id, normalizeCareer(career)]))
}

function normalizeSquadNumber(value){
  if(value === '' || value === null || value === undefined) return ''
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null
}

function samePlayerIdentity(first, second){
  if(!first || !second) return false
  if(first.catalogId != null && second.catalogId != null && Number(first.catalogId) === Number(second.catalogId)) return true
  return Boolean(first.name && second.name && normalize(first.name) === normalize(second.name))
}

function resolveNationalPlayer(entry, clubPlayers){
  return entry?.sourcePlayerId
    ? clubPlayers.find(player => player.id === entry.sourcePlayerId) || null
    : entry?.player || null
}

function firstAvailableSquadNumber(players, excludedPlayerIds = [], reservedNumbers = []){
  const excludedIds = new Set(Array.isArray(excludedPlayerIds) ? excludedPlayerIds : [excludedPlayerIds].filter(Boolean))
  const used = new Set((players || [])
    .filter(player => !excludedIds.has(player.id))
    .map(player => normalizeSquadNumber(player.number))
    .filter(Boolean))
  reservedNumbers.forEach(number => {
    const normalized = normalizeSquadNumber(number)
    if(normalized) used.add(normalized)
  })
  for(let number = 1; number <= 99; number += 1){
    if(!used.has(number)) return number
  }
  return null
}

const sampleCareer = () => ({
  id: Date.now().toString(),
  name: 'Nuevo Club',
  manager: 'Manager',
  budget: 50000000,
  logo: null,
  players: [],
  // academy: name per career and academy players list
  academyName: 'Cantera',
  academyPlayers: [],
  // records of promotions (history)
  promotionRecords: [],
  playerExitHistory: [],
  historicalPlayers: [],
  interests: [],
  longTermInterests: [],
  transfers: [],
  lineups: [{ id: 'lineup-1', name: 'XI-1', players: [] }],
  activeLineupId: 'lineup-1',
  seasons: [],
  activeSeasonId: null,
  clubCountry: '',
  clubLeague: '',
  clubType: 'created',
  catalogClubId: null,
  trophies: [],
  captains: { first: null, second: null, third: null, fourth: null },
  // default percentage received on sales (80% -> 0.8)
  salePercent: 0.8,
  nationalTeam: null,
})

export function CareerProvider({children}){
  const [careers, setCareers] = useState(() => normalizeCareers(loadAllCareers()))
  // Do not auto-select a career on startup; start with no current selection
  const [currentId, setCurrentId] = useState(() => null)

  // autosave to localStorage whenever careers change
  useEffect(() => {
    saveAllCareers(careers)
  }, [careers])

  function createCareer(name){
    const c = sampleCareer()
    c.name = name || c.name
    // use functional set to avoid stale closures
    setCareers(prev => {
      const next = {...prev, [c.id]: c}
      try{ saveAllCareers(next) }catch(e){}
      console.log('[CareerContext] createCareer', c.id, c.name)
      return next
    })
    setCurrentId(c.id)
  }

  function genId(){
    return Date.now().toString() + '-' + Math.random().toString(36).slice(2,8)
  }

  function isOutgoingLoan(player){
    return player?.loanType === 'to' || (player?.loaned && player?.available === false)
  }

  function deleteCareer(id){
    setCareers(prev => {
      const next = {...prev}
      delete next[id]
      return next
    })
    setCurrentId(null)
  }

  function updateCareer(id, patch){
    setCareers(prev => {
      const career = prev[id]
      if(!career) return prev
      const nextPatch = typeof patch === 'function' ? patch(career) : patch
      return {...prev, [id]: {...career, ...nextPatch}}
    })
  }

  function updateSeasonCompetition(id, seasonId, competitionName, patch){
    const career = careers[id]
    const season = (career?.seasons || []).find(item => item.id === seasonId)
    if(!career || !season || season.completed || career.activeSeasonId !== seasonId ||
      (season.playoff && season.playoff.competitionName !== competitionName) ||
      season.teamCompetitions?.[competitionName]?.closed) return false
    setCareers(prev => {
      const currentCareer = prev[id]
      const currentSeason = (currentCareer?.seasons || []).find(item => item.id === seasonId)
      if(!currentCareer || !currentSeason || currentSeason.completed ||
        currentCareer.activeSeasonId !== seasonId ||
        (currentSeason.playoff && currentSeason.playoff.competitionName !== competitionName) ||
        currentSeason.teamCompetitions?.[competitionName]?.closed) return prev
      const updatedSeason = updateTeamCompetition(currentSeason, competitionName, patch)
      if(!updatedSeason) return prev
      return {...prev, [id]: {
        ...currentCareer,
        seasons: currentCareer.seasons.map(item => item.id === seasonId ? updatedSeason : item),
      }}
    })
    return true
  }

  function finishCompetition(id, seasonId, competitionName, result){
    const career = careers[id]
    const season = (career?.seasons || []).find(item => item.id === seasonId)
    if(!career || !season || season.completed || career.activeSeasonId !== seasonId ||
      (season.playoff && season.playoff.competitionName !== competitionName) ||
      season.teamCompetitions?.[competitionName]?.closed) return false
    setCareers(prev => {
      const currentCareer = prev[id]
      const currentSeason = (currentCareer?.seasons || []).find(item => item.id === seasonId)
      if(!currentCareer || !currentSeason || currentSeason.completed ||
        currentCareer.activeSeasonId !== seasonId ||
        (currentSeason.playoff && currentSeason.playoff.competitionName !== competitionName) ||
        currentSeason.teamCompetitions?.[competitionName]?.closed) return prev
      const updatedSeason = closeTeamCompetition(currentSeason, competitionName, result)
      if(!updatedSeason) return prev
      return {...prev, [id]: {
        ...currentCareer,
        seasons: currentCareer.seasons.map(item => item.id === seasonId ? updatedSeason : item),
      }}
    })
    return true
  }

  function startSeason(id, name, clubCountry, clubLeague){
    const league = findLeague(clubCountry, clubLeague)
    if(!league || !String(name || '').trim() || careers[id]?.activeSeasonId) return false
    setCareers(prev => {
      const c = prev[id]
      if(!c || c.activeSeasonId) return prev
      const season = {
        id: genId(),
        name: String(name).trim(),
        country: clubCountry,
        league: clubLeague,
        startedAt: Date.now(),
        completed: false,
        players: [],
        playerCompetitionStats: Object.fromEntries((c.players || [])
          .filter(player => hasCompetitionStats(player.performance))
          .map(player => [player.id, {'Registro anterior':normalizeCompetitionStats(player.performance)}])),
      }
      return {...prev, [id]: {
        ...c,
        clubCountry,
        clubLeague,
        activeSeasonId: season.id,
        seasons: [...(c.seasons || []), season],
        players: (c.players || []).map(player => ({
          ...player,
          initialRating: Number(player.rating || 0),
          performance: {matches:0, goals:0, assists:0, cleanSheets:0, averageRating:0},
        })),
      }}
    })
    return true
  }

  function finishSeason(id, seasonId){
    const career = careers[id]
    const liveSeason = (career?.seasons || []).find(item => item.id === seasonId)
    if(!career || !liveSeason || liveSeason.completed || career.activeSeasonId !== seasonId) return false
    const position = liveSeason.teamCompetitions?.[liveSeason.league]?.standings?.position
    const decision = getLeagueSeasonDecision({
      country:liveSeason.country,
      league:liveSeason.league,
      position,
    })

    if(decision.type === 'playoff' && !liveSeason.playoff){
      setCareers(prev => {
        const c = prev[id]
        const season = (c?.seasons || []).find(item => item.id === seasonId)
        if(!c || !season || season.completed || c.activeSeasonId !== seasonId || season.playoff) return prev
        const phaseName = decision.playoff.format === 'four-team-promotion' ? 'Semifinal' : 'Eliminatoria'
        return {...prev, [id]: {
          ...c,
          seasons:c.seasons.map(item => item.id === seasonId ? {
            ...item,
            playoff:decision.playoff,
            teamCompetitions:{
              ...(item.teamCompetitions || {}),
              [decision.playoff.competitionName]:{
                type:'cup',
                closed:false,
                matches:[],
                stageIndex:0,
                stageMatchIndex:0,
                currentStage:'playing',
                currentRound:phaseName,
                result:null,
              },
            },
          } : item),
        }}
      })
      return 'playoff_started'
    }

    if(liveSeason.playoff &&
      !liveSeason.teamCompetitions?.[liveSeason.playoff.competitionName]?.closed){
      return 'playoff_pending'
    }

    const nextLeague = liveSeason.playoff
      ? liveSeason.teamCompetitions[liveSeason.playoff.competitionName].result?.champion
        ? liveSeason.playoff.winLeague
        : liveSeason.playoff.lossLeague
      : decision.nextLeague
    const currentTier = findLeague(liveSeason.country, liveSeason.league)?.tier
    const nextTier = findLeague(liveSeason.country, nextLeague)?.tier
    const selectedOutcome = nextTier < currentTier
      ? 'promotion'
      : nextTier > currentTier ? 'relegation' : 'stay'

    setCareers(prev => {
      const c = prev[id]
      const seasons = c?.seasons || []
      const season = seasons.find(item => item.id === seasonId)
      if(!c || !season || season.completed || c.activeSeasonId !== seasonId) return prev
      const nextId = genId()
      const qualification = getEuropeanQualificationDetails({
        country:season.country,
        league:season.league,
        position:season.teamCompetitions?.[season.league]?.standings?.position,
        competitions:season.teamCompetitions,
        trophies:(c.trophies || []).filter(trophy => trophy.seasonId === season.id),
      })
      const nextSeason = {
        id: nextId,
        name: nextSeasonName(season.name),
        country: season.country,
        league: nextLeague,
        startedAt: Date.now(),
        completed: false,
        players: [],
        qualifiedEuropeanCompetition:qualification.competition,
        qualifiedCompetitionPhases:qualification.competition ? {
          [qualification.competition]:qualification.phaseIndex,
        } : {},
        qualifiedCompetitions:[...new Set([
          qualification.competition,
          ...qualification.additionalCompetitions,
        ].filter(Boolean))],
        teamCompetitions:{},
      }
      return {...prev, [id]: {
        ...c,
        clubLeague: nextLeague,
        activeSeasonId: nextId,
        seasons: seasons.map(item => item.id === seasonId ? freezeSeason(item, {
          completedAt: Date.now(),
          outcome: selectedOutcome,
          playerCompetitionStats: migrateSeasonCompetitionStats(
            season,
            c.players || []
          ),
          players: (c.players || []).map(player => {
            const {performance, ...snapshotPlayer} = player
            return {...snapshotPlayer, secondaryPositions:[...(player.secondaryPositions || [])]}
          }),
        }) : item).concat(nextSeason),
        promotionRecords: (c.promotionRecords || []).map(record => {
          const promotedPlayer = (c.players || []).find(player => player.id === record.playerId)
          return promotedPlayer ? {...record, latestRating:Number(promotedPlayer.rating || 0)} : record
        }),
        players: (c.players || []).map(player => {
          const nextPlayer = {...player}
          if(nextPlayer.newArrivalSeasonId === seasonId) delete nextPlayer.newArrivalSeasonId
          return {
            ...nextPlayer,
            initialRating: Number(player.rating || 0),
            performance: {matches:0, goals:0, assists:0, cleanSheets:0, averageRating:0},
          }
        }),
      }}
    })
    return 'finished'
  }

  function saveCareer(id, data){
    setCareers(prev => ({...prev, [id]: normalizeCareer(data)}))
  }

  function addTrophy(id, trophy){
    const career = careers[id]
    const season = (career?.seasons || []).find(item => item.id === trophy.seasonId)
    const performanceCompetition = Object.entries(season?.teamCompetitions || {})
      .find(([name, state]) => isSameTrophyCompetition(name, trophy.name) && state?.closed)
    if(!career || !season || !performanceCompetition) return null
    const [competitionName, competitionState] = performanceCompetition
    if(competitionState.type && competitionState.type !== trophy.type) return null
    if(typeof competitionState.result?.champion === 'boolean' && !competitionState.result.champion) return null
    if(competitionState.eliminated || competitionState.result?.eliminated) return null
    if(trophy.type === 'league'){
      const position = competitionState.result?.finalPosition ?? competitionState.standings?.position
      const parsedPosition = Number.parseInt(String(position || '').match(/\d+/)?.[0] || '', 10)
      if(Number.isInteger(parsedPosition) && parsedPosition > 1) return null
    }
    if((career.trophies || []).some(item =>
      item.seasonId === season.id && isTrophyForCompetition(item, competitionName)
    )) return null

    const added = {...trophy, name:competitionName, id: genId(), createdAt: Date.now()}
    const next = {
      ...careers,
      [id]:{...career, trophies:[...(career.trophies || []), added]},
    }
    saveAllCareersOrThrow(next)
    setCareers(next)
    return added
  }

  function updateTrophy(id, trophyId, patch){
    setCareers(prev => {
      const c = prev[id]
      const existing = (c?.trophies || []).find(trophy => trophy.id === trophyId)
      const season = (c?.seasons || []).find(item => item.id === (patch.seasonId || existing?.seasonId))
      const qualifiedCompetitions = season
        ? getSeasonQualifiedCompetitions(season, c?.seasons || [], c?.trophies || [])
        : []
      const competition = season && getClubCompetitions(season.country, season.league, [
        ...qualifiedCompetitions,
        existing?.name,
      ])
        .find(item => item.name === (patch.name || existing?.name) && item.type === (patch.type || existing?.type))
      if(!c || !existing || !season || season.completed || c.activeSeasonId !== season.id || !competition) return prev
      const trophies = (c.trophies||[]).map(trophy => trophy.id === trophyId ? {...trophy, ...patch} : trophy)
      return {...prev, [id]: {...c, trophies}}
    })
  }

  function deleteTrophy(id, trophyId){
    setCareers(prev => {
      const c = prev[id]
      const trophy = (c?.trophies || []).find(item => item.id === trophyId)
      const season = (c?.seasons || []).find(item => item.id === trophy?.seasonId)
      if(!c || !season || season.completed || c.activeSeasonId !== season.id) return prev
      return {...prev, [id]: {...c, trophies: (c.trophies||[]).filter(trophy => trophy.id !== trophyId)}}
    })
  }

  function clearAllCareers(){
    setCareers({})
    setCurrentId(null)
  }

  function setCaptain(id, slot, playerId){
    setCareers(prev => {
      const c = prev[id]
      if(!c || !captainSlots.includes(slot)) return prev
      const eligible = !playerId || (c.players||[]).some(player => player.id === playerId)
      if(!eligible) return prev
      const captains = {...normalizeCaptains(c), [slot]: playerId}
      const duplicate = captainSlots.some(otherSlot => otherSlot !== slot && captains[otherSlot] === playerId && playerId)
      if(duplicate) return prev
      return {...prev, [id]: {...c, captains}}
    })
  }

  function setCaptains(id, nextCaptains){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const captains = captainSlots.reduce((result, slot) => {
        result[slot] = nextCaptains?.[slot] || null
        return result
      }, {})
      const playerIds = Object.values(captains).filter(Boolean)
      const validPlayers = playerIds.every(playerId => (c.players||[]).some(player => player.id === playerId))
      const uniquePlayers = new Set(playerIds).size === playerIds.length
      if(!validPlayers || !uniquePlayers) return prev
      return {...prev, [id]: {...c, captains}}
    })
  }

  // Player & transfer operations
  function addPlayer(id, player, forceReassign = false){
    let result = {reassignedPlayer: null, newNumber: null}
    const currentCareer = careers[id]
    if((currentCareer?.players || []).length >= MAX_SQUAD_PLAYERS){
      return {reassignedPlayer: null, newNumber: null, limitReached: true}
    }
    const requestedNumber = normalizeSquadNumber(player.number)
    const currentOccupant = requestedNumber && (currentCareer?.players||[]).find(existing => normalizeSquadNumber(existing.number) === requestedNumber)
    if(currentOccupant && !forceReassign) return {reassignedPlayer: null, newNumber: null, conflict: currentOccupant}
    if(currentOccupant){
      result = {
        reassignedPlayer: currentOccupant,
        newNumber: firstAvailableSquadNumber(currentCareer.players, currentOccupant.id, [requestedNumber]),
      }
    }
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      if((c.players || []).length >= MAX_SQUAD_PLAYERS) return prev
      const nextPlayer = {...player, number: requestedNumber === null ? '' : requestedNumber}
      const occupant = requestedNumber && (c.players||[]).find(existing => normalizeSquadNumber(existing.number) === requestedNumber)
      let players = [...(c.players||[])]
      if(occupant && forceReassign){
        const replacementNumber = firstAvailableSquadNumber(players, occupant.id, [requestedNumber])
        if(!replacementNumber) return prev
        players = players.map(existing => existing.id === occupant.id ? {...existing, number: replacementNumber} : existing)
        result = {reassignedPlayer: occupant, newNumber: replacementNumber}
      }
      const nextPlayers = [...players, nextPlayer]
      return {...prev, [id]: {...c, players: nextPlayers}}
    })
    return result
  }

  // Academy operations
  function addAcademyPlayer(id, player){
    let added = false
    setCareers(prev => {
      const c = prev[id]
      if(!c || (c.academyPlayers||[]).length >= MAX_ACADEMY_PLAYERS) return prev
      const age = Number(player.age)
      if(!Number.isInteger(age) || age < 15 || age > 20) return prev
      const academyInitialOverall = Number(player.academyInitialOverall ?? player.rating ?? 0)
      const academyPlayer = {
        ...player,
        age,
        academyInitialOverall,
        trainingMonths: Number(player.trainingMonths || 0),
        reportsCount: Number(player.reportsCount || 0),
        academyRatingPotentialOrderFixed:true,
      }
      const academyPlayers = [...(c.academyPlayers||[]), academyPlayer]
      added = true
      return {...prev, [id]: {...c, academyPlayers}}
    })
    return added
  }

  function editAcademyPlayer(id, playerId, patch){
    setCareers(prev => {
      const c = prev[id]
      const age = patch.age === undefined ? undefined : Number(patch.age)
      if(age !== undefined && (!Number.isInteger(age) || age < 15 || age > 20)) return prev
      const academyPlayers = (c.academyPlayers||[]).map(p => p.id===playerId? {...p, ...patch, ...(age === undefined ? {} : {age})}: p)
      return {...prev, [id]: {...c, academyPlayers}}
    })
  }

  function saveAcademyReport(id, updates){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const updateById = new Map((updates || []).map(update => [update.id, update]))
      const academyPlayers = (c.academyPlayers||[]).map(player => {
        const update = updateById.get(player.id)
        if(!update) return player
        const reportsCount = Number(player.reportsCount || player.trainingMonths || 0) + 1
        return {
          ...player,
          age: Number(update.age),
          rating: Number(update.rating),
          potentialMin: Number(update.potentialMin),
          potentialMax: Number(update.potentialMax),
          position: update.position,
          secondaryPositions: Array.isArray(update.secondaryPositions) ? update.secondaryPositions : [],
          trainingMonths: Number(player.trainingMonths || 0) + 1,
          reportsCount,
        }
      })
      return {...prev, [id]: {...c, academyPlayers}}
    })
  }

  function releaseAcademyPlayer(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      const academyPlayers = (c.academyPlayers||[]).filter(p => p.id!==playerId)
      return {...prev, [id]: {...c, academyPlayers}}
    })
  }

  function promoteAcademyPlayer(id, playerId, promotionData){
    // promotionData: { number, secondaryPositions, value, foot? }
    setCareers(prev => {
      const c = prev[id]
      const academyPlayers = (c.academyPlayers||[])
      const p = academyPlayers.find(x=>x.id===playerId)
      if(!p) return prev
      if(Number(p.age) < 16) return prev
      if((c.players || []).length >= MAX_SQUAD_PLAYERS) return prev
      // prevent promoting if player already exists in main players
      if((c.players||[]).some(x=>x.id===playerId)) return prev
      // remove from academy list
      const newAcademy = academyPlayers.filter(x=>x.id!==playerId)
      let players = [...(c.players||[])]
      const freeNumber = firstAvailableSquadNumber(players)
      // build promoted player object reusing same id
      const promotedAt = Date.now()
      const academyInitialOverall = Number(p.academyInitialOverall ?? p.initialRating ?? p.rating ?? 0)
      const newPlayer = {
        ...p,
        ...promotionData,
        number: freeNumber || '',
        initialRating: Number(p.rating || 0),
        newArrivalSeasonId: c.activeSeasonId || null,
        potential: `${p.potentialMin}-${p.potentialMax}`,
        performance: {
          matches: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          averageRating: 0,
        },
        // ensure fields expected by main players
        loaned: false,
        available: true,
        category: null,
        positionCoords: null,
        // academy metadata
        academy: { promoted: true, promotedRating: p.rating, academyInitialOverall, promotedAt },
        academyTrainingMonths: Number(p.trainingMonths || p.reportsCount || 0),
        academyReportsCount: Number(p.reportsCount || p.trainingMonths || 0),
        mediaAlPromover: p.rating,
      }
      players = [...players, newPlayer]
      const promotionRecords = [...(c.promotionRecords||[]), { playerId: p.id, promotedRating: p.rating, latestRating:p.rating, academyInitialOverall, promotedAt, snapshot: { name: p.name, age: p.age, nationality: p.nationality, position: p.position, potentialMin: p.potentialMin, potentialMax: p.potentialMax, trainingMonths: p.trainingMonths || 0, reportsCount: p.reportsCount || 0 } }]
      return {...prev, [id]: {...c, academyPlayers: newAcademy, players, promotionRecords}}
    })
  }

  function editPlayerBasic(id, playerId, patch){
    let result = {reassignedPlayer: null, newNumber: null}
    const currentCareer = careers[id]
    const requestedNumber = Object.prototype.hasOwnProperty.call(patch, 'number')
      ? normalizeSquadNumber(patch.number)
      : undefined
    const currentOccupant = requestedNumber && (currentCareer?.players||[]).find(player => player.id !== playerId && normalizeSquadNumber(player.number) === requestedNumber)
    if(currentOccupant){
      result = {
        reassignedPlayer: currentOccupant,
        newNumber: firstAvailableSquadNumber(currentCareer.players, [currentOccupant.id, playerId], [requestedNumber]),
      }
    }
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      if(requestedNumber === null) return prev
      let players = [...(c.players||[])]
      if(requestedNumber && players.some(player => player.id === playerId && normalizeSquadNumber(player.number) === requestedNumber)){
        return {...prev, [id]: {...c, players: players.map(player => player.id===playerId ? {...player, ...patch, number: requestedNumber} : player)}}
      }
      const occupant = requestedNumber && players.find(player => player.id !== playerId && normalizeSquadNumber(player.number) === requestedNumber)
      if(occupant){
        const replacementNumber = firstAvailableSquadNumber(players, [occupant.id, playerId], [requestedNumber])
        if(!replacementNumber) return prev
        players = players.map(player => player.id === occupant.id ? {...player, number: replacementNumber} : player)
        result = {reassignedPlayer: occupant, newNumber: replacementNumber}
      }
      players = players.map(player => player.id===playerId
        ? {...player, ...patch, ...(requestedNumber !== undefined ? {number: requestedNumber || ''} : {})}
        : player)
      return {...prev, [id]: {...c, players}}
    })
    return result
  }

  function removePlayerFromCareer(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const interests = (c.interests||[]).filter(p => p.id!==playerId)
      const longTermInterests = (c.longTermInterests||[]).filter(p => p.id!==playerId)
      const removed = removePlayerReferences(c, playerId)
      return {...prev, [id]: {...c, ...removed, interests, longTermInterests}}
    })
  }

  function removePlayerFromAllLineups(career, playerId){
    return (career.lineups||[]).map(lineup => ({
      ...lineup,
      players: (lineup.players||[]).filter(entry => entry.playerId !== playerId)
    }))
  }

  function removeCaptain(career, playerId){
    return captainSlots.reduce((result, slot) => {
      result[slot] = career.captains?.[slot] === playerId ? null : career.captains?.[slot] || null
      return result
    }, {})
  }

  function getDefaultStartingCoords(startingIndex = 0){
    const slots = [
      {x: 18, y: 28},
      {x: 30, y: 20},
      {x: 46, y: 24},
      {x: 62, y: 20},
      {x: 78, y: 28},
      {x: 18, y: 62},
      {x: 30, y: 72},
      {x: 46, y: 70},
      {x: 62, y: 72},
      {x: 78, y: 62},
      {x: 50, y: 46},
    ]
    return slots[startingIndex % slots.length]
  }

  function createLineup(id){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const lineups = c.lineups || []
      const lineup = { id: genId(), name: `XI-${lineups.length + 1}`, players: [] }
      return {...prev, [id]: {...c, lineups: [...lineups, lineup], activeLineupId: lineup.id}}
    })
  }

  function selectLineup(id, lineupId){
    setCareers(prev => {
      const c = prev[id]
      if(!c || !(c.lineups||[]).some(lineup => lineup.id === lineupId)) return prev
      return {...prev, [id]: {...c, activeLineupId: lineupId}}
    })
  }

  function renameLineup(id, lineupId, name){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const lineups = (c.lineups||[]).map(lineup => lineup.id === lineupId
        ? {...lineup, name: name.trim() || lineup.name}
        : lineup)
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function deleteLineup(id, lineupId){
    setCareers(prev => {
      const c = prev[id]
      const lineups = c?.lineups || []
      if(!c || lineups.length <= 1) return prev
      const nextLineups = lineups.filter(lineup => lineup.id !== lineupId)
      if(nextLineups.length === lineups.length) return prev
      const activeLineupId = c.activeLineupId === lineupId ? nextLineups[0].id : c.activeLineupId
      return {...prev, [id]: {...c, lineups: nextLineups, activeLineupId}}
    })
  }

  function updateLineupPlayer(id, lineupId, playerId, positionCoords){
    setCareers(prev => {
      const c = prev[id]
      if(!c || !(c.players||[]).some(player => player.id === playerId)) return prev
      const lineups = (c.lineups||[]).map(lineup => {
        if(lineup.id !== lineupId) return lineup
        const players = (lineup.players||[]).map(entry => entry.playerId === playerId
          ? {...entry, positionCoords}
          : entry)
        return {...lineup, players}
      })
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function addPlayerToLineup(id, lineupId, playerId, positionCoords){
    setCareers(prev => {
      const c = prev[id]
      const player = (c?.players||[]).find(item => item.id === playerId)
      const lineup = (c?.lineups||[]).find(item => item.id === lineupId)
      if(!c || !player || !lineup || lineup.players.some(entry => entry.playerId === playerId)) return prev
      if(lineup.players.length >= 11 || isOutgoingLoan(player)) return prev
      const coords = positionCoords || getDefaultStartingCoords(lineup.players.length)
      const lineups = c.lineups.map(item => item.id === lineupId
        ? {...item, players: [...item.players, {playerId, positionCoords: coords}]}
        : item)
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function removePlayerFromLineup(id, lineupId, playerId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const lineups = (c.lineups||[]).map(lineup => lineup.id === lineupId
        ? {...lineup, players: lineup.players.filter(entry => entry.playerId !== playerId)}
        : lineup)
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function swapLineupPlayers(id, lineupId, playerAId, playerBId){
    setCareers(prev => {
      const c = prev[id]
      const lineup = (c?.lineups||[]).find(item => item.id === lineupId)
      if(!c || !lineup) return prev
      const aIndex = lineup.players.findIndex(entry => entry.playerId === playerAId)
      const bIndex = lineup.players.findIndex(entry => entry.playerId === playerBId)
      if(aIndex === -1 || bIndex === -1) return prev
      const players = [...lineup.players]
      const a = players[aIndex]
      players[aIndex] = {...players[aIndex], positionCoords: players[bIndex].positionCoords}
      players[bIndex] = {...players[bIndex], positionCoords: a.positionCoords}
      const lineups = c.lineups.map(item => item.id === lineupId ? {...item, players} : item)
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function replaceLineupPlayer(id, lineupId, incomingPlayerId, outgoingPlayerId){
    setCareers(prev => {
      const c = prev[id]
      const lineup = (c?.lineups||[]).find(item => item.id === lineupId)
      if(!c || !lineup || !(c.players||[]).some(player => player.id === incomingPlayerId)) return prev
      const outgoing = lineup.players.find(entry => entry.playerId === outgoingPlayerId)
      if(!outgoing || lineup.players.some(entry => entry.playerId === incomingPlayerId)) return prev
      const players = lineup.players.map(entry => entry.playerId === outgoingPlayerId
        ? {playerId: incomingPlayerId, positionCoords: outgoing.positionCoords}
        : entry)
      const lineups = c.lineups.map(item => item.id === lineupId ? {...item, players} : item)
      return {...prev, [id]: {...c, lineups}}
    })
  }

  function clearLineup(id, lineupId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const selected = (c.lineups||[]).find(lineup => lineup.id === lineupId)
      if(!selected) return prev
      const otherLineupIds = new Set((c.lineups||[])
        .filter(lineup => lineup.id !== lineupId)
        .flatMap(lineup => (lineup.players||[]).map(entry => entry.playerId)))
      const selectedIds = new Set((selected.players||[]).map(entry => entry.playerId))
      const players = (c.players||[]).map(player => {
        if(!selectedIds.has(player.id) || otherLineupIds.has(player.id)) return player
        return {...player, category: 'reserves', positionCoords: null}
      })
      const lineups = (c.lineups||[]).map(lineup => lineup.id === lineupId
        ? {...lineup, players: []}
        : lineup)
      return {...prev, [id]: {...c, players, lineups}}
    })
  }

  function movePlayerCategory(id, playerId, category){
    // category: 'starting','bench','reserves' or null
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const playersList = [...(c.players||[])]
      const player = playersList.find(p => p.id === playerId)
      if(!player) return prev
      if(isOutgoingLoan(player) && (category==='starting' || category==='bench' || category==='reserves')) return prev

      const activeLineup = (c.lineups || []).find(lineup => lineup.id === c.activeLineupId)
      const activeLineupIds = new Set((activeLineup?.players || []).map(entry => entry.playerId))
      const currentStartingCount = playersList.filter(p => p.category === 'starting').length
      const benchCount = playersList.filter(p => p.category === 'bench' && !activeLineupIds.has(p.id)).length

      if(category === 'starting' && currentStartingCount >= 11 && player.category !== 'starting') return prev
      if(category === 'bench' && benchCount >= 7 && player.category !== 'bench') return prev

      const players = playersList.map(p => {
        if(p.id !== playerId) return p

        const next = { ...p, category }
        if(category === 'starting') {
          next.positionCoords = p.positionCoords || getDefaultStartingCoords(currentStartingCount)
        } else {
          next.positionCoords = null
        }
        return next
      })

      return {...prev, [id]: {...c, players}}
    })
  }

  function movePlayerCategoryAt(id, playerId, category, index){
    // move player into category and place at a specific index among that category's players
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const playersList = [...(c.players||[])]
      const playerIndex = playersList.findIndex(p => p.id === playerId)
      if(playerIndex === -1) return prev
      const player = playersList[playerIndex]
      if(isOutgoingLoan(player) && (category==='starting' || category==='bench' || category==='reserves')) return prev

      const activeLineup = (c.lineups || []).find(lineup => lineup.id === c.activeLineupId)
      const activeLineupIds = new Set((activeLineup?.players || []).map(entry => entry.playerId))
      const startingCount = playersList.filter(p => p.category === 'starting').length
      const benchCount = playersList.filter(p => p.category === 'bench' && !activeLineupIds.has(p.id)).length
      if(category === 'starting' && startingCount >= 11 && player.category !== 'starting') return prev
      if(category === 'bench' && benchCount >= 7 && player.category !== 'bench') return prev

      const updatedPlayer = { ...player, category }
      const withoutPlayer = playersList.filter(p => p.id !== playerId)

      if(category === 'starting') {
        updatedPlayer.positionCoords = player.positionCoords || getDefaultStartingCoords(startingCount)
      } else {
        updatedPlayer.positionCoords = null
      }

      let insertIndex = withoutPlayer.length
      const sameCategory = withoutPlayer.filter(p => p.category === category)
      if(index != null && index >= 0 && index <= sameCategory.length){
        const target = sameCategory[index]
        if(target){
          insertIndex = withoutPlayer.findIndex(p => p.id === target.id)
        } else {
          insertIndex = withoutPlayer.length
        }
      }

      const reordered = [...withoutPlayer]
      reordered.splice(insertIndex, 0, updatedPlayer)
      return {...prev, [id]: {...c, players: reordered}}
    })
  }

  function swapPlayersCategories(id, playerAId, playerBId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev

      const players = [...(c.players||[])]
      const aIdx = players.findIndex(p => p.id === playerAId)
      const bIdx = players.findIndex(p => p.id === playerBId)

      if(aIdx === -1 || bIdx === -1) return prev

      const a = players[aIdx]
      const b = players[bIdx]
      const aCat = a.category
      const bCat = b.category
      const aPos = a.positionCoords
      const bPos = b.positionCoords

      players[aIdx] = {
        ...a,
        category: bCat,
        positionCoords: bCat === 'starting' ? bPos : null
      }

      players[bIdx] = {
        ...b,
        category: aCat,
        positionCoords: aCat === 'starting' ? aPos : null
      }

      return { ...prev, [id]: { ...c, players } }
    })
  }

  function setPlayerPosition(id, playerId, coords){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const players = (c.players||[]).map(p => {
        if(p.id!==playerId) return p
        if(isOutgoingLoan(p)) return p
        return { ...p, positionCoords: coords }
      })
      return {...prev, [id]: {...c, players}}
    })
  }

  function clearStartingPlayers(id){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const players = (c.players||[]).map(p => {
        if(p.category !== 'starting') return p
        return { ...p, category: 'reserves', positionCoords: null }
      })
      return {...prev, [id]: {...c, players}}
    })
  }

  function addInterest(id, player){
    setCareers(prev => {
      const c = prev[id]
      if(!c || !player) return prev
      const exists = [...(c.interests||[]), ...(c.longTermInterests||[])].some(p=>p.id===player.id)
      if(exists) return prev
      const interests = [...(c.interests||[]), { ...player, currentClub: player.currentClub || player.club || player.originClub || '' }]
      return {...prev, [id]: {...c, interests}}
    })
  }

  function moveInterestToLongTerm(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      const player = (c?.interests || []).find(item => item.id === playerId)
      if(!c || !player) return prev
      return {...prev, [id]: {
        ...c,
        interests: c.interests.filter(item => item.id !== playerId),
        longTermInterests: [...(c.longTermInterests || []), player],
      }}
    })
  }

  function restoreLongTermInterest(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      const player = (c?.longTermInterests || []).find(item => item.id === playerId)
      if(!c || !player) return prev
      return {...prev, [id]: {
        ...c,
        longTermInterests: c.longTermInterests.filter(item => item.id !== playerId),
        interests: [...(c.interests || []), player],
      }}
    })
  }

  function removeInterest(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      return {...prev, [id]: {
        ...c,
        interests: (c.interests||[]).filter(p => p.id !== playerId),
        longTermInterests: (c.longTermInterests||[]).filter(p => p.id !== playerId),
      }}
    })
  }

  function addPendingTransfer(id, transfer){
    let created = false
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const playerIds = [transfer.playerId, transfer.outgoingPlayerId].filter(Boolean)
      const alreadyPending = (c.transfers || []).some(item =>
        item.pending && [item.playerId, item.outgoingPlayerId].some(playerId => playerIds.includes(playerId))
      )
      if(alreadyPending) return prev
      created = true
      return {...prev, [id]: {
        ...c,
        transfers: [...(c.transfers || []), {
          ...transfer,
          id:genId(),
          pending:true,
          date:Date.now(),
          seasonId:c.activeSeasonId || null,
        }],
      }}
    })
    return created
  }

  function buyInterest(id, playerId, price){
    // return boolean success
    let success = false
    setCareers(prev => {
      const c = prev[id]
      const player = [...(c.interests||[]), ...(c.longTermInterests||[])].find(p=>p.id===playerId)
      if(!player) return prev
      // prevent duplicate players
      if((c.players||[]).some(p=>p.id===playerId)) return prev
      const priceNum = Number(price||0)
      if(!Number.isFinite(priceNum) || priceNum < 0) return prev
      // prevent negative budget
      if(priceNum > Number(c.budget||0)) return prev
      let players = [...(c.players||[])]
      const freeNumber = firstAvailableSquadNumber(players)
      const newPlayer = {
        ...player,
        number: freeNumber || '',
        initialRating: Number(player.rating || 0),
        currentClub: player.currentClub || player.club || player.originClub || '',
        originClub: player.currentClub || player.club || player.originClub || '',
        newArrivalSeasonId: c.activeSeasonId || null,
      }
      players = [...players, newPlayer]
      const interests = (c.interests||[]).filter(p=>p.id!==playerId)
      const longTermInterests = (c.longTermInterests||[]).filter(p=>p.id!==playerId)
      const budget = Number(c.budget||0) - priceNum
      const transfers = [...(c.transfers||[]), {id: genId(), type:'buy', player:newPlayer, price:priceNum, date:Date.now(), seasonId:c.activeSeasonId || null}]
      success = true
      return {...prev, [id]: {...c, players, interests, longTermInterests, budget, transfers}}
    })
    return success
  }

  function loanInterest(id, playerId, price, club, options={}){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      const player = [...(c.interests||[]), ...(c.longTermInterests||[])].find(p=>p.id===playerId)
      if(!player) return prev
      const priceNum = Number(price||0)
      if(!Number.isFinite(priceNum) || priceNum < 0) return prev
      if(priceNum > Number(c.budget||0)) return prev
      const optionPrice = Number(options.purchaseOptionPrice || 0)
      if(options.loanWithOption && (!Number.isFinite(optionPrice) || optionPrice <= 0)) return prev
      let players = [...(c.players||[])]
      const freeNumber = firstAvailableSquadNumber(players)
      const newPlayer = {
        ...player,
        number: freeNumber || '',
        initialRating: Number(player.rating || 0),
        currentClub: player.currentClub || player.club || player.originClub || '',
        originClub: player.currentClub || player.club || player.originClub || '',
        loaned: true,
        loanType: 'from',
        loanClub: club,
        loanFromClub: club,
        loanToClub: null,
        loanDuration: options.duration || null,
        available: true,
        category: null,
        positionCoords: null,
        purchaseOptionPrice: optionPrice || null,
        loanWithOption: Boolean(options.loanWithOption)
      }
      players = [...players, newPlayer]
      const interests = (c.interests||[]).filter(p=>p.id!==playerId)
      const longTermInterests = (c.longTermInterests||[]).filter(p=>p.id!==playerId)
      const budget = Number(c.budget||0) - priceNum
      const transfers = [...(c.transfers||[]), {id: genId(), type:'loan_in', player:newPlayer, price:priceNum, club, duration:options.duration || null, loanWithOption:Boolean(options.loanWithOption), purchaseOptionPrice:optionPrice, date:Date.now(), loanType: 'from', seasonId:c.activeSeasonId || null}]
      success = true
      return {...prev, [id]: {...c, players, interests, longTermInterests, budget, transfers}}
    })
    return success
  }

  function buyPlayerFromLoan(id, playerId, agreedPrice=null){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      const player = (c.players||[]).find(p => p.id === playerId && p.loaned && p.loanType === 'from')
      if(!player) return prev
      const optionPrice = Number(agreedPrice ?? player.purchaseOptionPrice ?? 0)
      if(!Number.isFinite(optionPrice) || optionPrice <= 0) return prev
      if(optionPrice > Number(c.budget||0)) return prev
      const players = (c.players||[]).map(p => p.id===playerId ? {
        ...p,
        initialRating: Number(p.rating || 0),
        newArrivalSeasonId: c.activeSeasonId || null,
        loaned: false,
        loanType: null,
        loanClub: null,
        loanFromClub: null,
        loanToClub: null,
        purchaseOptionPrice: null,
        loanWithOption: false,
        available: true,
        category: p.category || null,
        positionCoords: p.positionCoords || null,
      } : p)
      const budget = Number(c.budget||0) - optionPrice
      const transferredPlayer = players.find(p => p.id === playerId)
      const transfers = [...(c.transfers||[]), {id: genId(), type:'buy_option', playerId, player:transferredPlayer || player, price: optionPrice, date: Date.now(), seasonId:c.activeSeasonId || null}]
      success = true
      const lineups = removePlayerFromAllLineups(c, playerId)
      return {...prev, [id]: {...c, players, budget, transfers, lineups}}
    })
    return success
  }

  function cancelLoan(id, playerId){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      const players = (c.players||[])
      const currentPlayer = players.find(p => p.id === playerId)
      if(!currentPlayer) return prev

      if(currentPlayer.loanType === 'from'){
        const nextPlayers = players.filter(p => p.id !== playerId)
        const transfers = [...(c.transfers||[]), {id: genId(), type:'loan_cancelled_in', playerId, player: currentPlayer, date: Date.now(), seasonId:c.activeSeasonId || null}]
        const lineups = removePlayerFromAllLineups(c, playerId)
        const captains = removeCaptain(c, playerId)
        success = true
        return {...prev, [id]: {...c, players: nextPlayers, transfers, lineups, captains}}
      }

      const freeNumber = firstAvailableSquadNumber(players, playerId)
      const nextPlayers = players.map(p => {
        if(p.id !== playerId) return p
        return {
          ...p,
          number: freeNumber || '',
          loaned: false,
          loanType: null,
          loanClub: null,
          loanFromClub: null,
          loanToClub: null,
          loanDuration: null,
          purchaseOptionPrice: null,
          loanWithOption: false,
          available: true,
          category: p.category || null,
          positionCoords: p.positionCoords || null,
        }
      })
      const transfers = [...(c.transfers||[]), {id: genId(), type:'loan_cancelled_out', playerId, player: currentPlayer, date: Date.now(), seasonId:c.activeSeasonId || null}]
      success = true
      return {...prev, [id]: {...c, players: nextPlayers, transfers}}
    })
    return success
  }

  function sellPlayer(id, playerId, buyerClub, price, percentReceived=null){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const pct = percentReceived!=null? Number(percentReceived): Number(c.salePercent||0.8)
      const percent = Math.max(0, Math.min(1, pct))
      const priceNum = Number(price||0)
      if(!Number.isFinite(priceNum) || priceNum < 0 || !Number.isFinite(percent)) return prev
      const amount = Math.round(priceNum * percent)
      const playerSnapshot = (c.players||[]).find(p=>p.id===playerId) || null
      if(!playerSnapshot) return prev
      success = true
      const removed = removePlayerReferences(c, playerId)
      const budget = Number(c.budget||0) + amount
      const transfers = [...(c.transfers||[]), {id: genId(), type:'sell', playerId, playerSnapshot, buyerClub, price:priceNum, percent, amount, date:Date.now(), seasonId:c.activeSeasonId || null}]
      return {...prev, [id]: {...c, ...removed, budget, transfers}}
    })
    return success
  }

  function releasePlayer(id, playerId, reason){
    const career = careers[id]
    const player = (career?.players || []).find(item => item.id === playerId)
    if(!career || !player || !PLAYER_EXIT_REASONS.includes(reason)) return false
    setCareers(prev => {
      const c = prev[id]
      if(!c || !(c.players || []).some(item => item.id === playerId)) return prev
      const removed = removePlayerReferences(c, playerId)
      const exitRecord = {
        id: genId(),
        playerId,
        seasonId:c.activeSeasonId || null,
        name: player.name || '',
        age: Number.isFinite(Number(player.age)) && Number(player.age) > 0 ? Number(player.age) : null,
        rating: Number.isFinite(Number(player.rating)) ? Number(player.rating) : null,
        position: player.position || '',
        snapshot:{...player, secondaryPositions:[...(player.secondaryPositions || [])]},
        reason,
        date: new Date().toISOString().slice(0, 10),
      }
      return {...prev, [id]: {
        ...c,
        ...removed,
        playerExitHistory: [...(c.playerExitHistory || []), exitRecord],
      }}
    })
    return true
  }

  function loanPlayer(id, playerId, club, fee, duration){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      if(!c || !(c.players || []).some(player => player.id === playerId)) return prev
      const feeNum = Number(fee || 0)
      if(!Number.isFinite(feeNum) || feeNum < 0) return prev
      success = true
      const players = (c.players||[]).map(p => p.id===playerId ? {
        ...p,
        number: '',
        loaned: true,
        loanType: 'to',
        loanClub: club,
        loanFromClub: null,
        loanToClub: club,
        loanDuration: duration || null,
        available: false,
        category: null,
        positionCoords: null,
      } : p)
      const budget = Number(c.budget||0) + feeNum
      const playerSnapshot = (c.players||[]).find(p=>p.id===playerId) || null
      const transfers = [...(c.transfers||[]), {id: genId(), type:'loan_out', playerId, playerSnapshot, club, fee, duration, date:Date.now(), loanType: 'to', seasonId:c.activeSeasonId || null}]
      const lineups = removePlayerFromAllLineups(c, playerId)
      return {...prev, [id]: {...c, players, budget, transfers, lineups}}
    })
    return success
  }

  function tradePlayer(id, incomingPlayerId, outgoingPlayerId, extraCash = 0){
    let success = false
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const incomingPlayer = [...(c.interests||[]), ...(c.longTermInterests||[])].find(p => p.id === incomingPlayerId)
      const outgoingPlayer = (c.players||[]).find(p => p.id === outgoingPlayerId)
      if(!incomingPlayer || !outgoingPlayer || isOutgoingLoan(outgoingPlayer)) return prev
      const extraCashNum = Number(extraCash || 0)
      if(!Number.isFinite(extraCashNum) || extraCashNum < 0 || extraCashNum > Number(c.budget||0)) return prev
      success = true
      const budget = Number(c.budget||0) - extraCashNum
      const nextPlayers = (c.players||[]).filter(p => p.id !== outgoingPlayerId)
      const incomingWithOwnership = {
        ...incomingPlayer,
        initialRating: Number(incomingPlayer.rating || 0),
        currentClub: incomingPlayer.currentClub || incomingPlayer.club || incomingPlayer.originClub || '',
        originClub: incomingPlayer.currentClub || incomingPlayer.club || incomingPlayer.originClub || '',
        available: true,
        category: null,
        positionCoords: null,
        loaned: false,
        loanType: null,
        loanClub: null,
        loanFromClub: null,
        loanToClub: null,
        purchaseOptionPrice: null,
        loanWithOption: false,
      }
      const players = [...nextPlayers, incomingWithOwnership]
      const lineups = removePlayerFromAllLineups(c, outgoingPlayerId)
      const transfers = [...(c.transfers||[]), {
        id: genId(),
        type: 'trade',
        player: incomingWithOwnership,
        outgoingPlayerId,
        outgoingPlayer,
        price: extraCashNum,
        date: Date.now(),
        seasonId:c.activeSeasonId || null,
      }]
      const captains = removeCaptain(c, outgoingPlayerId)
      const interests = (c.interests||[]).filter(p => p.id !== incomingPlayerId)
      const longTermInterests = (c.longTermInterests||[]).filter(p => p.id !== incomingPlayerId)
      return {...prev, [id]: {...c, players, interests, longTermInterests, budget, transfers, lineups, captains}}
    })
    return success
  }

  function confirmPendingTransfer(id, transferId){
    const pending = (careers[id]?.transfers || []).find(item => item.id === transferId && item.pending)
    if(!pending) return false
    let completed = false
    if(pending.type === 'buy'){
      completed = buyInterest(id, pending.playerId, pending.price)
    }else if(pending.type === 'loan_in'){
      completed = loanInterest(id, pending.playerId, pending.price, pending.club, {
        duration:pending.duration,
        loanWithOption:pending.loanWithOption,
        purchaseOptionPrice:pending.purchaseOptionPrice,
      })
    }else if(pending.type === 'sell'){
      completed = sellPlayer(id, pending.playerId, pending.buyerClub, pending.price, pending.percent)
    }else if(pending.type === 'loan_out'){
      completed = loanPlayer(id, pending.playerId, pending.club, pending.fee, pending.duration)
    }else if(pending.type === 'buy_option'){
      completed = buyPlayerFromLoan(id, pending.playerId, pending.price)
    }else if(pending.type === 'trade'){
      completed = tradePlayer(id, pending.playerId, pending.outgoingPlayerId, pending.price)
    }
    if(!completed) return false
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      return {...prev, [id]: {
        ...c,
        transfers:(c.transfers || []).filter(item => item.id !== transferId),
      }}
    })
    return true
  }

  function deleteTransferRecord(id, transferId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      return {...prev, [id]: {...c, transfers: (c.transfers||[]).filter(item => item.id !== transferId)}}
    })
  }

  function updateTransferRecord(id, transferId, patch){
    setCareers(prev => {
      const c = prev[id]
      if(!c || !(c.transfers || []).some(item => item.id === transferId)) return prev
      return {...prev, [id]: {
        ...c,
        transfers: c.transfers.map(item => item.id === transferId ? {
          ...item,
          ...patch,
          ...(item.pending ? {} : {undoSnapshot:item.undoSnapshot || {...item}}),
        } : item),
      }}
    })
  }

  function clearTransferHistory(id){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const playerExitHistory = (c.playerExitHistory || []).filter(
        entry => entry.reason !== 'Contrato terminado' && entry.reason !== 'Retirado'
      )
      return {...prev, [id]: {...c, transfers: [], playerExitHistory}}
    })
  }

  function undoTransfer(id, transferId){
    let ok = false
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const transfers = (c.transfers||[])
      const record = transfers.find(x=>x.id===transferId)
      if(!record) return prev
      const t = record.undoSnapshot || record
      let players = [...(c.players||[])]
      let budget = Number(c.budget||0)
      // handle types
      if(t.type==='buy'){
        // remove player and refund price
        const pid = t.player?.id
        players = players.filter(p=>p.id!==pid)
        budget = budget + Number(t.price||0)
        // add back to interests
        const interests = [...(c.interests||[]), t.player].filter(Boolean)
        ok = true
        const newTransfers = transfers.filter(x=>x.id!==transferId)
        return {...prev, [id]: {...c, players, budget, interests, transfers: newTransfers}}
      }
      if(t.type==='loan_in'){
        // remove loaned player and refund price
        const pid = t.player?.id
        players = players.filter(p=>p.id!==pid)
        budget = budget + Number(t.price||0)
        const interests = [...(c.interests||[]), t.player].filter(Boolean)
        ok = true
        const newTransfers = transfers.filter(x=>x.id!==transferId)
        return {...prev, [id]: {...c, players, budget, interests, transfers: newTransfers}}
      }
      if(t.type==='sell'){
        // revert sale: need budget to subtract amount
        const amount = Number(t.amount||0)
        if(budget < amount) return prev
        budget = budget - amount
        // restore player snapshot
        if(t.playerSnapshot) players = [...players, t.playerSnapshot]
        ok = true
        const newTransfers = transfers.filter(x=>x.id!==transferId)
        return {...prev, [id]: {...c, players, budget, transfers: newTransfers}}
      }
      if(t.type==='loan_out'){
        // revert loan out: restore player snapshot if present
        const freeNumber = firstAvailableSquadNumber(players, t.playerId)
        if(t.playerSnapshot){
          // replace player in list if exists, else add
          const exists = players.some(p=>p.id===t.playerSnapshot.id)
          if(exists){
            players = players.map(p=>p.id===t.playerSnapshot.id? {...p, ...t.playerSnapshot, number: freeNumber || '', loaned:false, loanType:null, loanClub:null, loanFromClub:null, loanToClub:null, loanDuration:null, available:true}: p)
          }else{
            players = [...players, {...t.playerSnapshot, number: freeNumber || '', loaned:false, loanType:null, loanClub:null, loanFromClub:null, loanToClub:null, loanDuration:null, available:true}]
          }
        } else {
          // if no snapshot, try to find by id and clear loan flags
          players = players.map(p=>p.id===t.playerId? {...p, number: freeNumber || '', loaned:false, loanType:null, loanClub:null, loanFromClub:null, loanToClub:null, loanDuration:null, available:true}: p)
        }
        const fee = Number(t.fee||0)
        if(budget < fee) return prev
        budget = budget - fee
        ok = true
        const newTransfers = transfers.filter(x=>x.id!==transferId)
        return {...prev, [id]: {...c, players, budget, transfers: newTransfers}}
      }
      return prev
    })
    return ok
  }

  // National team operations. Entries reference club players instead of copying them.
  function configureNationalTeam(id, selection){
    const cleanName = String(typeof selection === 'string' ? selection : selection?.name || '').trim()
    if(!cleanName) return false
    const nationId = typeof selection === 'string' ? null : selection?.nationId ?? null
    setCareers(prev => {
      const c = prev[id]
      if(!c || c.nationalTeam) return prev
      return {...prev, [id]: {...c, nationalTeam: normalizeNationalTeam({name: cleanName, nationId})}}
    })
    return true
  }

  function updateNationalTeam(id, patch){
    setCareers(prev => {
      const c = prev[id]
      if(!c?.nationalTeam) return prev
      return {...prev, [id]: {...c, nationalTeam: {...normalizeNationalTeam(c.nationalTeam), ...patch}}}
    })
  }

  function resignNationalTeam(id){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      return {...prev, [id]: {...c, nationalTeam: null}}
    })
  }

  function addNationalPlayer(id, player, sourcePlayerId = null, number = ''){
    let added = false
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!c || !team || team.players.length >= 23) return prev
      const allEntries = [...team.players, ...team.selectablePlayers]
      const exists = allEntries.some(entry => {
        if(sourcePlayerId && entry.sourcePlayerId === sourcePlayerId) return true
        return samePlayerIdentity(resolveNationalPlayer(entry, c.players || []), player)
      })
      if(exists) return prev
      const normalizedNumber = normalizeSquadNumber(number)
      if(normalizedNumber && team.players.some(item => normalizeSquadNumber(item.number) === normalizedNumber)) return prev
      const entry = sourcePlayerId
        ? {id: genId(), sourcePlayerId, number: normalizedNumber || ''}
        : {id: genId(), sourcePlayerId: null, number: normalizedNumber || '', player: {...player, origin: player.origin || 'original', nationality: team.name}}
      const selectablePlayers = team.selectablePlayers.filter(item =>
        !(sourcePlayerId && item.sourcePlayerId === sourcePlayerId) &&
        !samePlayerIdentity(resolveNationalPlayer(item, c.players || []), player)
      )
      added = true
      return {...prev, [id]: {...c, nationalTeam: {...team, players: [...team.players, entry], selectablePlayers}}}
    })
    return added
  }

  function addNationalPlayerToSelectable(id, player, sourcePlayerId = null){
    let added = false
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!c || !team) return prev
      const allEntries = [...team.players, ...team.selectablePlayers]
      const exists = allEntries.some(entry => {
        if(sourcePlayerId && entry.sourcePlayerId === sourcePlayerId) return true
        return samePlayerIdentity(resolveNationalPlayer(entry, c.players || []), player)
      })
      if(exists) return prev
      const entry = sourcePlayerId
        ? {id: genId(), sourcePlayerId, number: ''}
        : {id: genId(), sourcePlayerId: null, number: '', player: {...player, origin: player.origin || 'original', nationality: team.name}}
      added = true
      return {...prev, [id]: {...c, nationalTeam: {...team, selectablePlayers: [...team.selectablePlayers, entry]}}}
    })
    return added
  }

  function exchangeNationalPlayers(id, incomingId, outgoingId, number){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team || (team.players.length >= 23 && !outgoingId)) return prev
      const incoming = team.selectablePlayers.find(item => item.id === incomingId)
      const outgoing = outgoingId ? team.players.find(item => item.id === outgoingId) : null
      if(!incoming || (outgoingId && !outgoing)) return prev
      const nextIncoming = {...incoming, number: normalizeSquadNumber(number) || '', category: null, positionCoords: null}
      const incomingNumber = normalizeSquadNumber(number)
      if(!incomingNumber || team.players.some(item => item.id !== outgoingId && normalizeSquadNumber(item.number) === incomingNumber)) return prev
      nextIncoming.number = incomingNumber
      const nextOutgoing = outgoing ? {...outgoing, number: '', category: null, positionCoords: null, overrides: {}} : null
      const captains = outgoing ? removeCaptain({captains: team.captains}, outgoingId) : team.captains
      const lineups = team.lineups.map(lineup => ({
        ...lineup,
        players: lineup.players.filter(entry => entry.playerId !== incomingId && entry.playerId !== outgoingId),
      }))
      return {...prev, [id]: {...c, nationalTeam: {...team,
        players: outgoing ? team.players.map(item => item.id === outgoingId ? nextIncoming : item) : [...team.players, nextIncoming],
        selectablePlayers: team.selectablePlayers.filter(item => item.id !== incomingId).concat(nextOutgoing || []),
        lineups,
        captains,
      }}}
    })
  }

  function editNationalPlayer(id, entryId, patch){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team) return prev
      const allowed = {number: patch.number, age: patch.age, rating: patch.rating}
      const players = team.players.map(entry => entry.id !== entryId ? entry : {
        ...entry,
        number: normalizeSquadNumber(allowed.number) || '',
        overrides: { ...(entry.overrides || {}), age: Number(allowed.age), rating: Number(allowed.rating) },
      })
      return {...prev, [id]: {...c, nationalTeam: {...team, players}}}
    })
  }

  function removeNationalPlayer(id, entryId){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team) return prev
      const outgoing = team.players.find(entry => entry.id === entryId)
      if(!outgoing) return prev
      const captains = removeCaptain({captains: team.captains}, entryId)
      return {...prev, [id]: {...c, nationalTeam: {...team,
        players: team.players.filter(entry => entry.id !== entryId),
        selectablePlayers: [...team.selectablePlayers, {...outgoing, number: '', category: null, positionCoords: null, overrides: {}}],
        lineups: team.lineups.map(lineup => ({...lineup, players: lineup.players.filter(entry => entry.playerId !== entryId)})),
        captains,
      }}}
    })
  }

  function updateNationalLineup(id, lineupId, playerId, positionCoords){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team || !team.players.some(player => player.id === playerId)) return prev
      const lineups = team.lineups.map(lineup => lineup.id === lineupId
        ? {...lineup, players: (lineup.players || []).some(entry => entry.playerId === playerId)
          ? lineup.players.map(entry => entry.playerId === playerId ? {...entry, positionCoords} : entry)
          : lineup.players.length >= 11 ? lineup.players : [...lineup.players, {playerId, positionCoords}]}
        : lineup)
      return {...prev, [id]: {...c, nationalTeam: {...team, lineups}}}
    })
  }

  function setNationalCaptain(id, playerId){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team || (playerId && !team.players.some(player => player.id === playerId))) return prev
      return {...prev, [id]: {...c, nationalTeam: {...team, captains: {...team.captains, first: playerId || null}}}}
    })
  }

  function setNationalCaptains(id, nextCaptains){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team) return prev
      const values = captainSlots.reduce((result, slot) => ({...result, [slot]: nextCaptains?.[slot] || null}), {})
      if(Object.values(values).filter(Boolean).some(playerId => !team.players.some(player => player.id === playerId))) return prev
      if(new Set(Object.values(values).filter(Boolean)).size !== Object.values(values).filter(Boolean).length) return prev
      return {...prev, [id]: {...c, nationalTeam: {...team, captains: values}}}
    })
  }

  function addNationalTrophy(id, trophy){
    setCareers(prev => {
      const c = prev[id]
      if(!c?.nationalTeam || !String(trophy.name || '').trim()) return prev
      const next = {
        ...trophy,
        selectionName: c.nationalTeam.name,
        selectionLogo: trophy.selectionLogo || c.nationalTeam.logo || '',
        id: genId(),
        year: Number(trophy.year),
        createdAt: Date.now(),
      }
      return {...prev, [id]: {...c, nationalTrophies: [...(c.nationalTrophies || []), next]}}
    })
  }

  function updateNationalTrophy(id, trophyId, patch){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      const nationalTrophies = (c.nationalTrophies || []).map(trophy => trophy.id === trophyId
        ? {...trophy, ...patch, year: Number(patch.year ?? trophy.year)}
        : trophy)
      return {...prev, [id]: {...c, nationalTrophies}}
    })
  }

  function deleteNationalTrophy(id, trophyId){
    setCareers(prev => {
      const c = prev[id]
      if(!c) return prev
      return {...prev, [id]: {...c, nationalTrophies: (c.nationalTrophies || []).filter(trophy => trophy.id !== trophyId)}}
    })
  }

  function nationalPitchAction(id, action, ...args){
    setCareers(prev => {
      const c = prev[id]
      const team = c?.nationalTeam
      if(!team) return prev
      let players = [...team.players]
      let lineups = team.lineups.map(lineup => ({...lineup, players: [...(lineup.players || [])]}))
      const lineupId = args[0]
      const lineup = lineups.find(item => item.id === lineupId)
      if(['update', 'add', 'remove', 'replace', 'clear'].includes(action) && !lineup) return prev
      if(action === 'update'){
        const [, playerId, coords] = args
        lineups = lineups.map(item => item.id !== lineupId ? item : {...item, players: item.players.map(entry => entry.playerId === playerId ? {...entry, positionCoords: coords} : entry)})
      }else if(action === 'add'){
        const [, playerId, coords] = args
        if(!team.players.some(player => player.id === playerId) || lineup.players.length >= 11 || lineup.players.some(entry => entry.playerId === playerId)) return prev
        lineups = lineups.map(item => item.id === lineupId ? {...item, players: [...item.players, {playerId, positionCoords: coords}]} : item)
        players = players.map(player => player.id === playerId ? {...player, category: 'starting'} : player)
      }else if(action === 'remove'){
        const [, playerId] = args
        lineups = lineups.map(item => item.id === lineupId ? {...item, players: item.players.filter(entry => entry.playerId !== playerId)} : item)
      }else if(action === 'replace'){
        const [, incomingId, outgoingId] = args
        const outgoing = lineup.players.find(entry => entry.playerId === outgoingId)
        if(!team.players.some(player => player.id === incomingId) || !outgoing || lineup.players.some(entry => entry.playerId === incomingId)) return prev
        lineups = lineups.map(item => item.id === lineupId ? {...item, players: item.players.map(entry => entry.playerId === outgoingId ? {playerId: incomingId, positionCoords: outgoing.positionCoords} : entry)} : item)
        players = players.map(player => player.id === incomingId ? {...player, category: 'starting'} : player)
      }else if(action === 'clear'){
        const selected = lineup || lineups.find(item => item.id === lineupId)
        if(!selected) return prev
        const otherLineupIds = new Set((lineups || [])
          .filter(item => item.id !== lineupId)
          .flatMap(item => (item.players || []).map(entry => entry.playerId)))
        const selectedIds = new Set((selected.players || []).map(entry => entry.playerId))
        players = players.map(player => {
          if(!selectedIds.has(player.id) || otherLineupIds.has(player.id)) return player
          return {...player, category: 'reserves', positionCoords: null}
        })
        lineups = lineups.map(item => item.id === lineupId ? {...item, players: []} : item)
      }else if(action === 'create'){
        const next = {id: genId(), name: `XI-${lineups.length + 1}`, players: []}
        return {...prev, [id]: {...c, nationalTeam: {...team, lineups: [...lineups, next], activeLineupId: next.id}}}
      }else if(action === 'select'){
        if(!lineups.some(item => item.id === args[0])) return prev
        return {...prev, [id]: {...c, nationalTeam: {...team, activeLineupId: args[0]}}}
      }else if(action === 'rename'){
        lineups = lineups.map(item => item.id === args[0] ? {...item, name: String(args[1] || '').trim() || item.name} : item)
      }else if(action === 'delete'){
        if(lineups.length <= 1 || !lineups.some(item => item.id === args[0])) return prev
        const next = lineups.filter(item => item.id !== args[0])
        return {...prev, [id]: {...c, nationalTeam: {...team, lineups: next, activeLineupId: team.activeLineupId === args[0] ? next[0].id : team.activeLineupId}}}
      }else if(action === 'category'){
        const [playerId, category] = args
        const activeLineupIds = getNationalActiveLineupIds(team)
        const nextTeam = moveNationalPlayerCategory(team, playerId, category === null && activeLineupIds.has(playerId) ? 'starting' : category)
        return {...prev, [id]: {...c, nationalTeam: nextTeam}}
      }else if(action === 'categoryAt'){
        const [playerId, category, index] = args
        const nextTeam = moveNationalPlayerCategoryAt(team, playerId, category, index)
        return {...prev, [id]: {...c, nationalTeam: nextTeam}}
      }else if(action === 'swapCategories'){
        const [firstId, secondId] = args
        const nextTeam = swapNationalPlayersCategories(team, firstId, secondId)
        return {...prev, [id]: {...c, nationalTeam: nextTeam}}
      }
      return {...prev, [id]: {...c, nationalTeam: {...team, players, lineups}}}
    })
  }

  const current = currentId ? careers[currentId] : null

  return (
    <CareerContext.Provider value={{
      careers,
      currentId,
      current,
      createCareer,
      deleteCareer,
      updateCareer,
      saveCareer,
      addTrophy,
      updateTrophy,
      deleteTrophy,
      setCaptain,
      setCaptains,
      clearAllCareers,
      setCurrentId,
      startSeason,
      finishSeason,
      updateSeasonCompetition,
      finishCompetition,
      createLineup,
      selectLineup,
      renameLineup,
      deleteLineup,
      updateLineupPlayer,
      addPlayerToLineup,
      removePlayerFromLineup,
      swapLineupPlayers,
      replaceLineupPlayer,
      clearLineup,
      // operations
      addPlayer,
      editPlayerBasic,
      removePlayerFromCareer,
      movePlayerCategory,
      movePlayerCategoryAt,
      swapPlayersCategories,
      setPlayerPosition,
      clearStartingPlayers,
      addInterest,
      moveInterestToLongTerm,
      restoreLongTermInterest,
      removeInterest,
      buyInterest,
      loanInterest,
      addPendingTransfer,
      confirmPendingTransfer,
      buyPlayerFromLoan,
      cancelLoan,
      sellPlayer,
      releasePlayer,
      loanPlayer,
      tradePlayer,
      deleteTransferRecord,
      updateTransferRecord,
      clearTransferHistory,
      undoTransfer,
      // academy
      addAcademyPlayer,
      editAcademyPlayer,
      saveAcademyReport,
      releaseAcademyPlayer,
      promoteAcademyPlayer,
      configureNationalTeam,
      updateNationalTeam,
      resignNationalTeam,
      addNationalPlayer,
      addNationalPlayerToSelectable,
      exchangeNationalPlayers,
      editNationalPlayer,
      removeNationalPlayer,
      updateNationalLineup,
      setNationalCaptain,
      setNationalCaptains,
      addNationalTrophy,
      updateNationalTrophy,
      deleteNationalTrophy,
      nationalPitchAction,
    }}>
      {children}
    </CareerContext.Provider>
  )
}

export function useCareer(){
  return useContext(CareerContext)
}
