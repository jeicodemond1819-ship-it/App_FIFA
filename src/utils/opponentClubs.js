function normalize(value){
  return String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim()
}

export function filterOpponentClubs(clubs, {country, global = false, query = '', limit = 12} = {}){
  const search = normalize(query)
  if(search.length < 2) return []
  const normalizedCountry = normalize(country)
  return (clubs || [])
    .filter(club =>
      (global || normalize(club.country) === normalizedCountry) &&
      normalize(`${club.name} ${club.league}`).includes(search)
    )
    .sort((first, second) =>
      Number(!normalize(first.name).startsWith(search)) -
        Number(!normalize(second.name).startsWith(search)) ||
      first.name.localeCompare(second.name)
    )
    .slice(0, limit)
}
