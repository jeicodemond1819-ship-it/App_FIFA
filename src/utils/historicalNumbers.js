function normalizedNumber(value){
  const raw = String(value ?? '').trim()
  if(!/^\d+$/.test(raw)) return null
  const number = Number(raw)
  return Number.isInteger(number) && number >= 1 && number <= 99 ? number : null
}

function seasonTimestamp(season){
  const startedAt = season?.startedAt
  if(typeof startedAt === 'number' && Number.isFinite(startedAt)) return startedAt
  if(typeof startedAt === 'string' && startedAt.trim()){
    const parsedDate = Date.parse(startedAt)
    if(Number.isFinite(parsedDate)) return parsedDate
  }
  const seasonYear = /^(\d{4})/.exec(String(season?.name || ''))
  return seasonYear ? new Date(Number(seasonYear[1]), 0, 1).getTime() : null
}

export function sortSeasonsChronologically(seasons){
  return (Array.isArray(seasons) ? seasons : [])
    .map((season, index) => ({season, index, timestamp:seasonTimestamp(season)}))
    .sort((first, second) => {
      if(first.timestamp !== null && second.timestamp !== null &&
        first.timestamp !== second.timestamp){
        return first.timestamp - second.timestamp
      }
      if(first.timestamp !== null && second.timestamp === null) return -1
      if(first.timestamp === null && second.timestamp !== null) return 1
      return first.index - second.index
    })
    .map(({season}) => season)
}

export function validateHistoricalNumber(value, existingNumbers = []){
  const raw = String(value ?? '').trim()
  if(!/^\d+$/.test(raw)){
    return {valid:false, message:'Introduce un número entero entre 1 y 99.'}
  }
  const number = Number(raw)
  if(!Number.isInteger(number) || number < 1 || number > 99){
    return {valid:false, message:'El dorsal debe ser un número entero entre 1 y 99.'}
  }
  if((Array.isArray(existingNumbers) ? existingNumbers : [])
    .some(existing => normalizedNumber(existing) === number)){
    return {valid:false, message:`El dorsal ${number} ya está agregado.`}
  }
  return {valid:true, number, message:''}
}

