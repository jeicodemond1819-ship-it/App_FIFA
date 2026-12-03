import React, {useEffect, useMemo, useState} from 'react'
import PlayerForm from './PlayerForm'
import {getCatalogPlayer, getNationalTeams, loadCatalog, normalize, searchCatalog} from '../../Bases de dato/catalogService'
import {mapFifaPosition} from '../utils/playerPositions'

export default function PlayerAddFlow({
  onClose,
  onBack,
  onAdd,
  initialChoice = null,
  initialCatalogId = null,
  disableNumber = false,
  checkNumberConflict = !disableNumber,
  showCurrentClub = false,
  nationId = null,
  nationName = '',
  excludedPlayers = [],
}){
  const [choice, setChoice] = useState(initialChoice)
  const [catalogPlayer, setCatalogPlayer] = useState(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [activeIndex, setActiveIndex] = useState(-1)
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const [nationResolved, setNationResolved] = useState(!nationName || nationId != null)
  const [effectiveNationId, setEffectiveNationId] = useState(nationId)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const restrictedToNation = Boolean(nationName || nationId != null)

  useEffect(() => {
    if(initialCatalogId == null) return undefined
    let cancelled = false
    setError('')
    getCatalogPlayer(initialCatalogId)
      .then(player => {
        if(!player) throw new Error('No se encontró el jugador seleccionado en el catálogo')
        if(!cancelled) setCatalogPlayer(player)
      })
      .catch(reason => {
        if(!cancelled) setError(reason.message || 'No se pudo abrir el jugador')
      })
    return () => { cancelled = true }
  }, [initialCatalogId])

  useEffect(() => {
    if(choice !== 'real') return undefined
    let cancelled = false
    setLoadingCatalog(true)
    setError('')
    setNationResolved(!nationName || nationId != null)
    setEffectiveNationId(nationId)
    loadCatalog()
      .then(async () => {
        if(nationId == null && nationName){
          const teams = await getNationalTeams()
          const team = teams.find(item => normalize(item.name) === normalize(nationName))
          if(!cancelled) setEffectiveNationId(team?.nationId ?? null)
        }
        if(!cancelled) setNationResolved(true)
      })
      .catch(reason => {
        if(!cancelled) setError(reason.message || 'No se pudo cargar el catálogo')
      })
      .finally(() => {
        if(!cancelled) setLoadingCatalog(false)
      })
    return () => { cancelled = true }
  }, [choice, nationId, nationName])

  useEffect(() => {
    if(choice !== 'real' || query.trim().length < 2 || (restrictedToNation && !nationResolved)){
      setResults([])
      setSearching(false)
      setActiveIndex(-1)
      return undefined
    }
    if(restrictedToNation && effectiveNationId == null){
      setResults([])
      setSearching(false)
      setActiveIndex(-1)
      return undefined
    }
    let cancelled = false
    setSearching(true)
    setResults([])
    setActiveIndex(-1)
    setError('')
    const timer = setTimeout(() => {
      searchCatalog(query, {limit: 8, ...(restrictedToNation ? {nationId: effectiveNationId} : {})})
        .then(players => {
          if(cancelled) return
          setResults(players)
          setActiveIndex(players.length ? 0 : -1)
        })
        .catch(reason => {
          if(!cancelled) setError(reason.message || 'No se pudo buscar en el catálogo')
        })
        .finally(() => {
          if(!cancelled) setSearching(false)
        })
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [choice, effectiveNationId, nationResolved, query, restrictedToNation])

  const visibleResults = useMemo(() => results.filter(player =>
    !excludedPlayers.some(excluded =>
      (excluded.catalogId != null && Number(excluded.catalogId) === Number(player.id)) ||
      (excluded.name && normalize(excluded.name) === normalize(player.n))
    )
  ), [excludedPlayers, results])

  async function selectCatalogPlayer(item){
    try{
      setError('')
      const player = await getCatalogPlayer(item.id)
      if(!player) throw new Error('No se encontró el jugador seleccionado en el catálogo')
      setCatalogPlayer(player)
    }catch(reason){
      setError(reason.message || 'No se pudo abrir el jugador')
    }
  }

  if(initialCatalogId != null && !catalogPlayer){
    return (
      <div className="panel" role={error ? 'alert' : 'status'}>
        {error || 'Cargando jugador del catálogo…'}
        {error && <button type="button" onClick={onClose}>Volver a resultados</button>}
      </div>
    )
  }

  function handleKeyDown(event){
    if(event.key === 'Escape'){
      if(catalogPlayer) setCatalogPlayer(null)
      else if(onBack) onBack()
      else setChoice(null)
      return
    }
    if(!visibleResults.length) return
    if(event.key === 'ArrowDown'){
      event.preventDefault()
      setActiveIndex(index => (index + 1) % visibleResults.length)
    }else if(event.key === 'ArrowUp'){
      event.preventDefault()
      setActiveIndex(index => (index - 1 + visibleResults.length) % visibleResults.length)
    }else if(event.key === 'Enter' && activeIndex >= 0){
      event.preventDefault()
      selectCatalogPlayer(visibleResults[activeIndex])
    }
  }

  if(catalogPlayer){
    const mappedPositions = catalogPlayer.positions.map(mapFifaPosition)
    const formValues = {
      name: catalogPlayer.name,
      number: catalogPlayer.club?.jerseyNumber ?? '',
      age: catalogPlayer.age,
      position: mapFifaPosition(catalogPlayer.position),
      position2: mappedPositions.slice(1).join(', '),
      nationality: catalogPlayer.nationality,
      currentClub: catalogPlayer.club?.name || '',
      rating: catalogPlayer.ovr,
      potential: catalogPlayer.pot,
      value: catalogPlayer.marketValue ?? 0,
      photo: catalogPlayer.faceUrl || null,
    }
    return (
      <div style={{display:'grid',gap:8,marginTop:12}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <strong>Jugador real · {catalogPlayer.name}</strong>
          <button type="button" onClick={()=>setCatalogPlayer(null)}>Volver al catálogo</button>
        </div>
        <PlayerForm
          key={catalogPlayer.id}
          initialData={formValues}
          origin="real"
          catalogId={catalogPlayer.id}
          onClose={onClose}
          onAdd={onAdd}
          disableNumber={disableNumber}
          checkNumberConflict={checkNumberConflict}
          showCurrentClub
        />
      </div>
    )
  }

  if(choice === 'original'){
    return <PlayerForm onClose={onClose} onAdd={onAdd} disableNumber={disableNumber} checkNumberConflict={checkNumberConflict} showCurrentClub={showCurrentClub} />
  }

  return (
    <div className="panel" style={{display:'grid',gap:10,marginTop:12}}>
      <strong>¿Qué tipo de jugador quieres agregar?</strong>
      {choice === 'real' ? (
        <>
          <div style={{display:'flex',gap:8,alignItems:'center'}}>
            <button type="button" onClick={()=>onBack ? onBack() : setChoice(null)}>Volver</button>
            <label style={{flex:1}}>
              Buscar jugador real
              <input
                autoFocus
                type="search"
                value={query}
                onChange={event=>setQuery(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Nombre o apellido (mínimo 2 caracteres)"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={visibleResults.length > 0}
              />
            </label>
          </div>
          {loadingCatalog && <div role="status">Cargando catálogo...</div>}
          {error && <div role="alert">{error}</div>}
          {searching && query.trim().length >= 2 && <div role="status">Buscando jugadores...</div>}
          {!loadingCatalog && !searching && query.trim().length >= 2 && !error && visibleResults.length === 0 && (
            <div role="status">Sin resultados.</div>
          )}
          {visibleResults.length > 0 && (
            <ul role="listbox" aria-label="Sugerencias de jugadores" style={{listStyle:'none',padding:0,margin:0,display:'grid',gap:6}}>
              {visibleResults.map((player, index) => (
                <li key={player.id} role="option" aria-selected={activeIndex === index}>
                  <button
                    type="button"
                    onMouseEnter={()=>setActiveIndex(index)}
                    onClick={()=>selectCatalogPlayer(player)}
                    style={{width:'100%',textAlign:'left',background:activeIndex === index ? 'rgba(31,178,107,0.18)' : 'var(--card)'}}
                  >
                    <strong>{player.n}</strong> · <strong>{mapFifaPosition(player.pos[0])}</strong>{player.pos.length > 1 && <span> / {player.pos.slice(1).map(mapFifaPosition).join('/')}</span>} · {player.o}/{player.p} MED/POT · {player.a} años · {player.c || 'Sin club'} · {player.nat}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div style={{fontSize:12,color:'var(--muted)'}}>Usa ↑/↓ para navegar, Enter para seleccionar y Esc para volver.</div>
        </>
      ) : (
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
          <button type="button" onClick={()=>setChoice('real')}>Jugador real</button>
          <button type="button" onClick={()=>setChoice('original')}>Jugador original</button>
          <button type="button" onClick={onClose}>Cancelar</button>
        </div>
      )}
    </div>
  )
}
