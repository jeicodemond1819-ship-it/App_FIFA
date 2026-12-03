export const HONOR_THRESHOLDS = {
  bronce:50,
  plata:150,
  oro:300,
}

const emptyPlayerCareerStats = () => ({
  matches:0,
  goals:0,
  assists:0,
  cleanSheets:0,
  averageRating:null,
})

const normalizeCount = value => {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(parsed)))
    : 0
}

export function getHonorTier(partidosConElClub){
  const parsedMatches = Number(partidosConElClub)
  if(!Number.isFinite(parsedMatches) || parsedMatches < 0) return null
  const matches = Math.floor(parsedMatches)
  if(matches >= HONOR_THRESHOLDS.oro) return 'oro'
  if(matches >= HONOR_THRESHOLDS.plata) return 'plata'
  if(matches >= HONOR_THRESHOLDS.bronce) return 'bronce'
  return null
}

export function getPlayerCareerStatsByPlayer(seasons){
  const statsByPlayer = new Map()
  for(const season of seasons || []){
    for(const [playerId, competitions] of Object.entries(season?.playerCompetitionStats || {})){
      for(const [competitionName, stats] of Object.entries(competitions || {})){
        if(competitionName.trim().toLocaleLowerCase() === 'registro anterior') continue
        const matches = normalizeCount(stats?.matches)
        const goals = normalizeCount(stats?.goals)
        const assists = normalizeCount(stats?.assists)
        const cleanSheets = Math.min(matches, normalizeCount(stats?.cleanSheets))
        const rating = Number(stats?.averageRating)
        const hasRating = matches > 0 && Number.isFinite(rating) && rating > 0
        const accumulated = statsByPlayer.get(playerId) || {
          ...emptyPlayerCareerStats(),
          weightedRating:0,
          ratedMatches:0,
        }
        accumulated.matches += matches
        accumulated.goals += goals
        accumulated.assists += assists
        accumulated.cleanSheets += cleanSheets
        if(hasRating){
          const normalizedRating = Math.max(0, Math.min(10, rating))
          accumulated.weightedRating += normalizedRating * matches
          accumulated.ratedMatches += matches
        }
        accumulated.averageRating = accumulated.ratedMatches
          ? accumulated.weightedRating / accumulated.ratedMatches
          : null
        statsByPlayer.set(playerId, accumulated)
      }
    }
  }
  for(const stats of statsByPlayer.values()){
    delete stats.weightedRating
    delete stats.ratedMatches
  }
  return statsByPlayer
}

export function getPlayerCareerStats(seasons, playerId){
  return getPlayerCareerStatsByPlayer(seasons).get(String(playerId)) || emptyPlayerCareerStats()
}

export function getHonorMatchesByPlayer(seasons){
  return new Map([...getPlayerCareerStatsByPlayer(seasons)]
    .map(([playerId, stats]) => [playerId, stats.matches]))
}
