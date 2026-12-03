const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/'
const URL_CATALOG = `${BASE}catalog/fifa22-catalog.json`

export const normalize = value =>
  (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

let dataPromise = null

function prepare(raw){
  const columns = Object.fromEntries(raw.cols.map((key, index) => [key, index]))
  const nations = raw.nations.map(([, name]) => name)
  const leagues = raw.leagues.map(([, name]) => name)
  const clubs = raw.clubs.map(([, name, leagueIndex]) => ({
    name,
    league: leagues[leagueIndex],
  }))
  const byId = new Map()
  const index = raw.players.map(row => {
    const club = row[columns.club] >= 0 ? clubs[row[columns.club]] : null
    const positions = row[columns.positions] ? row[columns.positions].split(',') : []
    const player = {
      id: row[columns.id],
      name: row[columns.name],
      age: row[columns.age],
      ovr: row[columns.ovr],
      pot: row[columns.pot],
      positions,
      club: club?.name || (row[columns.freeAgent] ? 'Agente libre' : ''),
      nationality: nations[row[columns.nation]] || '',
      searchText: normalize([row[columns.name], row[columns.longName], club?.name].filter(Boolean).join(' ')),
    }
    byId.set(player.id, {row, club, positions})
    return player
  })
  return {raw, columns, nations, byId, index}
}

export function loadCatalog(){
  if(!dataPromise){
    dataPromise = fetch(URL_CATALOG)
      .then(response => {
        if(!response.ok) throw new Error('No se pudo cargar el catálogo de jugadores')
        return response.json()
      })
      .then(prepare)
      .catch(error => {
        dataPromise = null
        throw error
      })
  }
  return dataPromise
}

export async function getCatalogPlayer(id){
  const {raw, columns, nations, byId} = await loadCatalog()
  const entry = byId.get(Number(id))
  if(!entry) return null
  const {row, club, positions} = entry
  const attributes = Object.fromEntries(raw.attrKeys.map((key, index) => [key, row[columns.attrs][index]]))
  return {
    id: row[columns.id],
    name: row[columns.name],
    age: row[columns.age],
    nationality: nations[row[columns.nation]] || '',
    positions: [...positions],
    position: positions[0] || '',
    ovr: row[columns.ovr],
    pot: row[columns.pot],
    club: club ? {...club, jerseyNumber: row[columns.jersey]} : null,
    attributes,
    marketValue: null,
  }
}

export async function searchCatalog(query, limit = 8){
  const normalized = normalize(query)
  if(normalized.length < 2) return []
  const words = normalized.split(/\s+/)
  const {index} = await loadCatalog()
  return index
    .filter(player => words.every(word => player.searchText.includes(word)))
    .map(player => ({
      player,
      score: (normalize(player.name) === normalized ? 3000 : normalize(player.name).startsWith(normalized) ? 2000 : 1000) + player.ovr,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(result => result.player)
}
