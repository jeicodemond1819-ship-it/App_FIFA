const normalize = value => String(value || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLocaleLowerCase()

const imageModules = import.meta.glob('../../Bases de dato/trofeos/**/*.{webp,png,jpg,jpeg,svg}', {
  eager:true,
  query:'?url',
  import:'default',
})
const catalogModules = import.meta.glob('../../Bases de dato/trofeos.json', {
  eager:true,
  import:'default',
})

const imageByName = new Map(Object.entries(imageModules).map(([path, url]) => {
  const fileName = path.split('/').pop().replace(/\.[^.]+$/, '')
  return [normalize(fileName), url]
}))

function getCatalogRecords(){
  const catalog = Object.values(catalogModules)[0]
  if(!catalog) return []
  const collection = [catalog.trophies, catalog.trofeos, catalog.items]
    .find(Array.isArray) || catalog
  const records = Array.isArray(collection)
    ? collection
    : Object.entries(collection).map(([key, value]) => value && typeof value === 'object'
      ? {...value, catalogName:value.name || value.nombre || key, catalogKey:key}
      : {catalogName:key, catalogKey:key, image:value})
  return records.filter(record => record && typeof record === 'object').map(record => {
    const name = record.competition || record.competitionName || record.competicion ||
      record.nombreCompeticion || record.name || record.nombre || record.catalogName || ''
    const aliases = Array.isArray(record.aliases)
      ? record.aliases
      : typeof record.aliases === 'string'
        ? [record.aliases]
        : Array.isArray(record.alias)
          ? record.alias
          : [record.alias].filter(Boolean)
    const id = record.trophyId || record.id || record.key || record.catalogKey || ''
    const imageName = record.image || record.imagePath || record.imagen || record.img ||
      record.filename || record.archivo || id || name
    const imagePath = String(imageName).split('/').pop().replace(/\.[^.]+$/, '')
    return {
      id:String(id),
      names:[name, ...aliases].filter(Boolean).map(String),
      image:imageByName.get(normalize(imagePath)) || imageByName.get(normalize(name)) || '',
    }
  }).filter(record => record.id && record.names.length)
}

const catalogRecords = getCatalogRecords()

export function normalizeTrophyName(value){
  return normalize(value)
}

export function findCatalogTrophy(competitionName){
  const name = normalize(competitionName)
  return catalogRecords.find(record => record.names.some(alias => normalize(alias) === name)) || null
}

export function findTrophyImage(trophy){
  if(trophy?.image) return trophy.image
  if(!trophy?.trophyId) return ''
  const record = catalogRecords.find(item =>
    item.id === String(trophy.trophyId)
  )
  return record?.image || ''
}

export function isSameTrophyCompetition(firstName, secondName){
  const first = normalize(firstName)
  const second = normalize(secondName)
  if(first && first === second) return true
  const firstRecord = findCatalogTrophy(firstName)
  const secondRecord = findCatalogTrophy(secondName)
  return Boolean(firstRecord && secondRecord && firstRecord.id === secondRecord.id)
}

export function isTrophyForCompetition(trophy, competitionName){
  const record = catalogRecords.find(item => item.id === String(trophy?.trophyId || ''))
  if(record && record.names.some(name => normalize(name) === normalize(competitionName))) return true
  return isSameTrophyCompetition(trophy?.name, competitionName)
}
