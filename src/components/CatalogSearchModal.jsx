import React, {useEffect, useState} from 'react'
import PlayerAddFlow from './PlayerAddFlow'
import {filterCatalog, getCatalogLeagues, normalize} from '../../Bases de dato/catalogService'
import {PLAYER_POSITION_GROUPS, mapAppPositionToFifa, mapFifaPosition} from '../utils/playerPositions'
import {findCatalogLeague} from '../utils/leagueCatalog'
import CountryPicker from './CountryPicker'

const EMPTY_FILTERS = {minOvr:'', maxOvr:'', minPot:'', maxPot:'', minAge:'', maxAge:'', position:'', nationality:''}
const PAGE_SIZE = 15
const positionOptions = PLAYER_POSITION_GROUPS.flatMap(group => group.positions)

function alreadyIn(players, catalogPlayer){
  return players.some(player =>
    (player.catalogId != null && Number(player.catalogId) === Number(catalogPlayer.id)) ||
    (player.name && normalize(player.name) === normalize(catalogPlayer.n))
  )
}

export default function CatalogSearchModal({interests, squad, onClose, onAdd}){
  const [form, setForm] = useState(EMPTY_FILTERS)
  const [filters, setFilters] = useState({})
  const [sortBy, setSortBy] = useState('ovr')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)
  const [catalogLeagues, setCatalogLeagues] = useState([])
  const [selectedLeagues, setSelectedLeagues] = useState(null)
  const [result, setResult] = useState({items:[], total:0, page:1, pages:0, pageSize:PAGE_SIZE})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [validationError, setValidationError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    Promise.all([
      filterCatalog({...filters, sortBy, sortDir, page, pageSize:PAGE_SIZE}),
      getCatalogLeagues(),
    ])
      .then(([data, leagues]) => {
        if(!cancelled) setResult(data)
        if(!cancelled) setCatalogLeagues(leagues)
      })
      .catch(reason => {
        if(!cancelled) setError(reason.message || 'No se pudo cargar el catálogo')
      })
      .finally(() => {
        if(!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [filters, page, sortBy, sortDir])

  function search(event){
    event.preventDefault()
    const pairs = [
      ['minOvr','maxOvr','La media mínima no puede superar la máxima.'],
      ['minPot','maxPot','El potencial mínimo no puede superar el máximo.'],
      ['minAge','maxAge','La edad mínima no puede superar la máxima.'],
    ]
    for(const [minimum, maximum, message] of pairs){
      if(form[minimum] !== '' && form[maximum] !== '' && Number(form[minimum]) > Number(form[maximum])){
        setValidationError(message)
        return
      }
    }
    setValidationError('')
    setFilters({
      ...(form.minOvr !== '' ? {minOvr:Number(form.minOvr)} : {}),
      ...(form.maxOvr !== '' ? {maxOvr:Number(form.maxOvr)} : {}),
      ...(form.minPot !== '' ? {minPot:Number(form.minPot)} : {}),
      ...(form.maxPot !== '' ? {maxPot:Number(form.maxPot)} : {}),
      ...(form.minAge !== '' ? {minAge:Number(form.minAge)} : {}),
      ...(form.maxAge !== '' ? {maxAge:Number(form.maxAge)} : {}),
      ...(form.position ? {position:mapAppPositionToFifa(form.position)} : {}),
      ...(form.nationality ? {nationality:form.nationality} : {}),
      ...(selectedLeagues === null || selectedLeagues.length === catalogLeagues.length
        ? {}
        : {leagues:selectedLeagues}),
    })
    setPage(1)
  }

  function clearFilters(){
    setForm(EMPTY_FILTERS)
    setValidationError('')
    setFilters({})
    setSelectedLeagues(null)
    setPage(1)
  }

  function toggleLeague(league){
    setSelectedLeagues(previous => {
      const selected = new Set(previous === null ? catalogLeagues : previous)
      if(selected.has(league)) selected.delete(league)
      else selected.add(league)
      return [...selected]
    })
  }

  function toggleSort(field){
    const nextDirection = sortBy === field && sortDir === 'desc' ? 'asc' : 'desc'
    setSortBy(field)
    setSortDir(nextDirection)
    setPage(1)
  }

  const sortIndicator = field => sortBy === field ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''
  const pageCount = Math.max(1, result.pages)
  const selectedLeagueCount = selectedLeagues === null ? catalogLeagues.length : selectedLeagues.length
  const allLeaguesSelected = selectedLeagueCount === catalogLeagues.length
  const leaguesByCountry = catalogLeagues.reduce((groups, league) => {
    const country = findCatalogLeague(league)?.country.name || 'Resto del mundo'
    if(!groups[country]) groups[country] = []
    groups[country].push(league)
    return groups
  }, {})
  const sortedLeagueGroups = Object.entries(leaguesByCountry).sort(([first], [second]) => first.localeCompare(second, 'es'))

  return (
    <div className="modal-overlay" onMouseDown={event=>{if(event.target === event.currentTarget) onClose()}}>
      <div className="modal panel catalog-search-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-search-title">
        <div className="catalog-search-modal__header">
          <h3 id="catalog-search-title">Buscar jugadores del catálogo</h3>
          <button type="button" onClick={onClose}>Cerrar</button>
        </div>

        {selectedId != null ? (
          <PlayerAddFlow
            key={selectedId}
            initialCatalogId={selectedId}
            disableNumber
            showCurrentClub
            onClose={()=>setSelectedId(null)}
            onAdd={onAdd}
          />
        ) : (
          <>
            <form className="catalog-search-form" onSubmit={search}>
              <fieldset>
                <legend>Media</legend>
                <label>Mínima
                  <input type="number" min="1" max="99" value={form.minOvr} onChange={event=>setForm({...form,minOvr:event.target.value})} />
                </label>
                <label>Máxima
                  <input type="number" min="1" max="99" value={form.maxOvr} onChange={event=>setForm({...form,maxOvr:event.target.value})} />
                </label>
              </fieldset>
              <fieldset>
                <legend>Potencial</legend>
                <label>Mínimo
                  <input type="number" min="1" max="99" value={form.minPot} onChange={event=>setForm({...form,minPot:event.target.value})} />
                </label>
                <label>Máximo
                  <input type="number" min="1" max="99" value={form.maxPot} onChange={event=>setForm({...form,maxPot:event.target.value})} />
                </label>
              </fieldset>
              <fieldset>
                <legend>Edad</legend>
                <label>Mínima
                  <input type="number" min="1" max="99" value={form.minAge} onChange={event=>setForm({...form,minAge:event.target.value})} />
                </label>
                <label>Máxima
                  <input type="number" min="1" max="99" value={form.maxAge} onChange={event=>setForm({...form,maxAge:event.target.value})} />
                </label>
              </fieldset>
              <label className="catalog-search-position">Posición
                <select value={form.position} onChange={event=>setForm({...form,position:event.target.value})}>
                  <option value="">Todas</option>
                  {positionOptions.map(position=><option key={position} value={position}>{position}</option>)}
                </select>
              </label>
              <label className="catalog-search-position">País
                <CountryPicker
                  value={form.nationality}
                  onChange={nationality=>setForm(previous=>({...previous,nationality}))}
                  placeholder="Todas"
                  includeAll
                />
              </label>
              <details className="catalog-search-leagues">
                <summary>
                  Ligas · {allLeaguesSelected ? 'Todas seleccionadas' : `${selectedLeagueCount} de ${catalogLeagues.length}`}
                </summary>
                <div className="catalog-search-leagues__content">
                  <div className="catalog-search-leagues__actions">
                    <button type="button" onClick={()=>setSelectedLeagues(null)}>Seleccionar todas</button>
                    <button type="button" onClick={()=>setSelectedLeagues([])}>Ninguna</button>
                  </div>
                  <div className="catalog-search-leagues__groups">
                    {sortedLeagueGroups.map(([country, leagues])=><fieldset key={country}>
                      <legend>{country}</legend>
                      {leagues.map(league=><label className="catalog-search-league-option" key={league}>
                        <input
                          type="checkbox"
                          checked={selectedLeagues === null || selectedLeagues.includes(league)}
                          onChange={()=>toggleLeague(league)}
                        />
                        {league}
                      </label>)}
                    </fieldset>)}
                  </div>
                </div>
              </details>
              <div className="catalog-search-actions">
                <button type="submit">Buscar</button>
                <button type="button" onClick={clearFilters}>Limpiar</button>
              </div>
            </form>
            {validationError && <div role="alert" className="catalog-search-error">{validationError}</div>}

            <section className="catalog-results" aria-label="Resultados del catálogo">
              <div className="catalog-results__summary">
                <strong>{result.total} {result.total === 1 ? 'jugador' : 'jugadores'}</strong>
                {loading && <span role="status">Cargando catálogo…</span>}
                {error && <span role="alert" className="catalog-search-error">{error}</span>}
              </div>
              {!loading && !error && result.total === 0 && <div role="status">Sin resultados</div>}
              {!loading && !error && result.items.length > 0 && (
                <>
                  <div className="catalog-results__table-wrap">
                    <table className="catalog-results__table">
                      <thead>
                        <tr>
                          <th>Jugador</th>
                          <th>Posiciones</th>
                          <th><button type="button" className="catalog-sort-button" onClick={()=>toggleSort('ovr')}>Media{sortIndicator('ovr')}</button></th>
                          <th><button type="button" className="catalog-sort-button" onClick={()=>toggleSort('pot')}>Pot.{sortIndicator('pot')}</button></th>
                          <th>Edad</th>
                          <th>Club</th>
                          <th>Nacionalidad</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.items.map(player=>{
                          const inInterests = alreadyIn(interests, player)
                          const inSquad = alreadyIn(squad, player)
                          return (
                            <tr key={player.id}>
                              <td>{player.n}</td>
                              <td><strong>{mapFifaPosition(player.pos[0])}</strong>{player.pos.slice(1).length > 0 && <span> / {player.pos.slice(1).map(mapFifaPosition).join(' / ')}</span>}</td>
                              <td>{player.o}</td>
                              <td>{player.p}</td>
                              <td>{player.a}</td>
                              <td>{player.c || 'Sin club'}</td>
                              <td>{player.nat}</td>
                              <td>
                                {inInterests
                                  ? <span className="catalog-player-status">Ya en intereses</span>
                                  : inSquad
                                    ? <span className="catalog-player-status">En tu club</span>
                                    : <button type="button" onClick={()=>setSelectedId(player.id)}>Agregar a intereses</button>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="catalog-pagination">
                    <button type="button" aria-label="Página anterior" onClick={()=>setPage(currentPage=>currentPage-1)} disabled={page <= 1}>◀</button>
                    <span>Página {result.page} de {pageCount}</span>
                    <button type="button" aria-label="Página siguiente" onClick={()=>setPage(currentPage=>currentPage+1)} disabled={page >= result.pages}>▶</button>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
