export const PLAYER_POSITION_GROUPS = [
  {label:'Porteros', positions:['POR']},
  {label:'Defensas', positions:['CAI','LI','DFC','LD','CAD']},
  {label:'Mediocampistas', positions:['MCD','MI','MC','MD','MCO']},
  {label:'Delanteros', positions:['SD','EI','ED','DC']},
  {label:'Otros', positions:[]},
]

const FIFA_POSITION_MAP = {
  GK: 'POR',
  CB: 'DFC',
  LB: 'LI',
  RB: 'LD',
  LWB: 'CAI',
  RWB: 'CAD',
  CDM: 'MCD',
  CM: 'MC',
  CAM: 'MCO',
  LM: 'MI',
  RM: 'MD',
  LW: 'EI',
  RW: 'ED',
  ST: 'DC',
  CF: 'SD',
}

const positionRanks = new Map(
  ['POR','LI','DFC','LD','CAI','CAD','MCD','MC','MCO','MI','MD','EI','ED','SD','DC']
    .map((position, rank) => [position, rank])
)

export function mapFifaPosition(position){
  const code = (position || '').toUpperCase()
  return FIFA_POSITION_MAP[code] || code
}

export function mapAppPositionToFifa(position){
  const appCode = (position || '').toUpperCase()
  return Object.entries(FIFA_POSITION_MAP).find(([, mappedCode]) => mappedCode === appCode)?.[0] || appCode
}

export function sortPlayersByPosition(items, getPlayer = item => item){
  return [...items].sort((a, b) => {
    const playerA = getPlayer(a)
    const playerB = getPlayer(b)
    const rankA = positionRanks.get((playerA.position || '').toUpperCase()) ?? Number.MAX_SAFE_INTEGER
    const rankB = positionRanks.get((playerB.position || '').toUpperCase()) ?? Number.MAX_SAFE_INTEGER
    if(rankA !== rankB) return rankA - rankB
    return (playerA.name || '').localeCompare(playerB.name || '')
  })
}