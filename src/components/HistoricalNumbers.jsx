import React, { useState } from 'react'
import { formatPlayerValueDisplay } from '../utils/format'
import { getPlayerPhoto, readPlayerPhoto, fallbackPlayerPhoto } from '../utils/playerPhoto'
import {
  getHistoricalPlayerCandidates,
  getHistoricalPlayerSeasonHistory,
  getHistoricalPlayerStats,
} from '../utils/historicalPlayers'
import { useToast } from '../context/ToastContext'

function makeId(prefix){
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`
}

function displayValue(value){
  return value === '' || value === null || value === undefined ? 'No registrado' : value
}

export default function HistoricalNumbers({career, updateCareer}){
  const [selectedPlayerId, setSelectedPlayerId] = useState('')
  const [manualName, setManualName] = useState('')
  const [editingPlayer, setEditingPlayer] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const {showToast} = useToast()
  const legends = career.historicalPlayers || []
  const legendIds = new Set(legends.map(legend => String(legend.playerId)))
  const candidates = getHistoricalPlayerCandidates(career)
    .filter(player => !legendIds.has(String(player.id)))

  function saveLegends(update){
    updateCareer(career.id, currentCareer => ({
      historicalPlayers:typeof update === 'function'
        ? update(currentCareer.historicalPlayers || [])
        : update,
    }))
  }

  function addPlayer(player){
    if(!player?.id || legendIds.has(String(player.id))) return
    const newLegend = {
      id:makeId('legend'),
      playerId:player.id,
      snapshot:{...player, secondaryPositions:[...(player.secondaryPositions || [])]},
      photo:player.photo || player.faceUrl || null,
      seasonNumbers:{},
      shirtSeasons:{},
      excludedSeasonIds:[],
    }
    saveLegends(existing => existing.some(legend => String(legend.playerId) === String(player.id))
      ? existing
      : [...existing, newLegend])
    showToast(`${player.name || 'Jugador'} añadido a Leyendas`)
  }

  function addManualPlayer(){
    const name = manualName.trim()
    if(!name) return
    const playerId = makeId('manual-player')
    addPlayer({
      id:playerId,
      name,
      age:'',
      nationality:'',
      position:'',
      secondaryPositions:[],
      rating:'',
      potential:'',
      value:'',
      number:'',
      photo:null,
    })
    setManualName('')
  }

  function updateLegend(legendId, patch){
    saveLegends(existing => existing.map(legend => {
      if(legend.id !== legendId) return legend
      const nextPatch = typeof patch === 'function' ? patch(legend) : patch
      return {...legend, ...nextPatch}
    }))
  }

  function updateSeasonRecord(legend, key, seasonId, value){
    updateLegend(legend.id, currentLegend => ({
      [key]:{...(currentLegend[key] || {}), [seasonId]:value},
    }))
  }

  function setSeasonExcluded(legend, seasonId, excluded){
    updateLegend(legend.id, currentLegend => {
      const excludedIds = new Set((currentLegend.excludedSeasonIds || []).map(String))
      if(excluded) excludedIds.add(String(seasonId))
      else excludedIds.delete(String(seasonId))
      return {excludedSeasonIds:[...excludedIds]}
    })
  }

  function openEditor(legend){
    const snapshot = legend.snapshot || {}
    setEditingPlayer(legend)
    setEditForm({
      name:snapshot.name || '',
      age:snapshot.age ?? '',
      nationality:snapshot.nationality || '',
      position:snapshot.position || '',
      secondaryPositions:(snapshot.secondaryPositions || []).join(', '),
      rating:snapshot.rating ?? '',
      potential:snapshot.potential ?? '',
      potentialMin:snapshot.potentialMin ?? '',
      potentialMax:snapshot.potentialMax ?? '',
      value:snapshot.value ?? snapshot.marketValue ?? '',
      photo:legend.photo || snapshot.photo || snapshot.faceUrl || '',
    })
  }

  function savePlayerDetails(){
    if(!editingPlayer || !editForm) return
    const snapshot = {
      ...editingPlayer.snapshot,
      name:editForm.name.trim(),
      age:editForm.age,
      nationality:editForm.nationality.trim(),
      position:editForm.position.trim(),
      secondaryPositions:editForm.secondaryPositions.split(',').map(value => value.trim()).filter(Boolean),
      rating:editForm.rating,
      potential:editForm.potential,
      potentialMin:editForm.potentialMin,
      potentialMax:editForm.potentialMax,
      value:editForm.value,
    }
    updateLegend(editingPlayer.id, {snapshot, photo:editForm.photo || null})
    setEditingPlayer(null)
    setEditForm(null)
    showToast('Datos históricos actualizados')
  }

  function removeLegend(legend){
    if(!confirm(`¿Retirar a ${legend.snapshot?.name || 'este jugador'} de Leyendas? Sus datos de la carrera se conservarán.`)) return
    saveLegends(existing => existing.filter(item => item.id !== legend.id))
    showToast('Jugador retirado de Leyendas')
  }

  return (
    <section className="historical-numbers">
      <div className="historical-numbers__intro">
        <div>
          <h2>Leyendas</h2>
          <p>Jugadores que dejaron su huella en el club</p>
        </div>
        <strong>{legends.length} {legends.length === 1 ? 'leyenda' : 'leyendas'}</strong>
      </div>

      <div className="historical-numbers__add">
        <label>Añadir jugador que perteneció al club
          <select value={selectedPlayerId} onChange={event=>setSelectedPlayerId(event.target.value)}>
            <option value="">Selecciona un jugador de la plantilla o del historial</option>
            {candidates.map(player=>(
              <option key={player.id} value={String(player.id)}>
                {player.name || 'Nombre no registrado'} · {player.position || 'Posición no registrada'}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={!selectedPlayerId}
          onClick={()=>{
            const player = candidates.find(item => String(item.id) === selectedPlayerId)
            if(player) addPlayer(player)
            setSelectedPlayerId('')
          }}
        >Añadir leyenda</button>
        <div className="historical-numbers__manual">
          <label>¿No aparece? Añadir registro manual
            <input value={manualName} onChange={event=>setManualName(event.target.value)} placeholder="Nombre del jugador" />
          </label>
          <button type="button" disabled={!manualName.trim()} onClick={addManualPlayer}>Crear ficha</button>
        </div>
      </div>

      {legends.length === 0
        ? <div className="historical-numbers__empty">Aún no has registrado leyendas. Puedes elegir jugadores de la plantilla o del historial de la carrera.</div>
        : <div className="historical-numbers__list">
          {legends.map(legend=>{
            const player = legend.snapshot || {}
            const photo = legend.photo || player.photo || player.faceUrl || getPlayerPhoto(player)
            const excludedSeasonIds = (legend.excludedSeasonIds || []).map(String)
            const excludedSeasonSet = new Set(excludedSeasonIds)
            const totals = getHistoricalPlayerStats(career, legend.playerId, excludedSeasonIds)
            const allHistory = getHistoricalPlayerSeasonHistory(career, legend)
            const history = allHistory.filter(({season}) => !excludedSeasonSet.has(String(season.id)))
            const excludedHistory = allHistory.filter(({season}) => excludedSeasonSet.has(String(season.id)))
            const seasonShirts = (career.seasons || []).filter(season => season.jerseyImage)
            const marketValue = player.value ?? player.marketValue
            return (
              <article className="historical-player-card" key={legend.id}>
                <div className="historical-player-card__top">
                  <img
                    className="historical-player-card__portrait"
                    src={photo}
                    alt={`Rostro de ${player.name || 'jugador histórico'}`}
                    onError={fallbackPlayerPhoto}
                  />
                  <div className="historical-player-card__profile">
                    <div className="historical-player-card__heading">
                      <div>
                        <h3>{player.name || 'Nombre no registrado'}</h3>
                        <span>{player.position || 'Posición no registrada'}{player.secondaryPositions?.length ? ` · ${player.secondaryPositions.join(', ')}` : ''}</span>
                      </div>
                      <div className="historical-player-card__actions">
                        <button type="button" onClick={()=>openEditor(legend)}>Editar ficha</button>
                        <button type="button" className="historical-player-card__remove" onClick={()=>removeLegend(legend)}>Retirar</button>
                      </div>
                    </div>
                    <div className="historical-player-card__details">
                      <span>Edad <strong>{displayValue(player.age)}</strong></span>
                      <span>Nacionalidad <strong>{player.nationality || 'No registrado'}</strong></span>
                      <span>Media <strong>{displayValue(player.rating)}</strong></span>
                      {(player.potential !== '' && player.potential !== undefined && player.potential !== null) ||
                        player.potentialMin != null || player.potentialMax != null
                        ? <span>Potencial <strong>{player.potentialMin != null || player.potentialMax != null
                          ? `${player.potentialMin ?? '—'}–${player.potentialMax ?? '—'}`
                          : player.potential}</strong></span>
                        : null}
                      <span>Último valor <strong>{marketValue !== '' && marketValue !== null && marketValue !== undefined
                        ? formatPlayerValueDisplay(marketValue)
                        : 'No registrado'}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="historical-player-card__stats">
                  <div><strong>{totals.matches}</strong><span>Partidos oficiales</span></div>
                  <div><strong>{totals.goals}</strong><span>Goles</span></div>
                  <div><strong>{totals.assists}</strong><span>Asistencias</span></div>
                  <div><strong>{totals.cleanSheets}</strong><span>PC</span></div>
                  <div><strong>{totals.matches
                    ? totals.averageRating.toLocaleString('es-ES', {minimumFractionDigits:2, maximumFractionDigits:2})
                    : '—'}</strong><span>Valoración media</span></div>
                </div>

                <div className="historical-player-card__history">
                  <h4>Trayectoria en el club</h4>
                  <p className="historical-player-card__history-note">
                    Si no disputó partidos en una temporada, puedes quitarla de esta ficha. Sus datos originales de la carrera no se borran.
                  </p>
                  {!history.length
                    ? <div className="historical-player-card__no-seasons">No hay temporadas registradas para este jugador.</div>
                    : history.map(({season, number, stats})=>{
                      const hasShirtChoice = Object.prototype.hasOwnProperty.call(legend.shirtSeasons || {}, season.id)
                      const savedShirtSeasonId = legend.shirtSeasons?.[season.id]
                      const shirtSeasonId = hasShirtChoice
                        ? seasonShirts.some(item => item.id === savedShirtSeasonId) ? savedShirtSeasonId : ''
                        : season.jerseyImage ? season.id : ''
                      const jersey = seasonShirts.find(item => item.id === shirtSeasonId)
                      const jerseyNumber = number
                      return (
                        <div className="historical-player-card__season" key={season.id}>
                          <div className="historical-player-card__season-heading">
                            <strong>{season.name}</strong>
                            <span>Media {stats.matches ? stats.averageRating.toLocaleString('es-ES', {minimumFractionDigits:2, maximumFractionDigits:2}) : '—'}</span>
                          </div>
                          <div className="historical-player-card__season-stats">
                            <span>PJ <strong>{stats.matches}</strong></span>
                            <span>G <strong>{stats.goals}</strong></span>
                            <span>Asist. <strong>{stats.assists}</strong></span>
                            <span>PC <strong>{stats.cleanSheets}</strong></span>
                            <button
                              type="button"
                              className="historical-player-card__season-remove"
                              onClick={()=>setSeasonExcluded(legend, season.id, true)}
                            >Quitar temporada</button>
                          </div>
                          <div className="historical-player-card__kit-control">
                            <label>Camiseta
                              <select
                                value={shirtSeasonId}
                                onChange={event=>updateSeasonRecord(legend, 'shirtSeasons', season.id, event.target.value)}
                              >
                                <option value="">Sin camiseta</option>
                                {seasonShirts.map(shirtSeason=>(
                                  <option key={shirtSeason.id} value={shirtSeason.id}>{shirtSeason.name}</option>
                                ))}
                              </select>
                            </label>
                            <label>Dorsal
                              <input
                                value={jerseyNumber ?? ''}
                                onChange={event=>updateSeasonRecord(legend, 'seasonNumbers', season.id, event.target.value)}
                                placeholder="No registrado"
                                inputMode="numeric"
                              />
                            </label>
                            {jersey && (
                              <div className="historical-player-card__jersey">
                                <img src={jersey.jerseyImage} alt={`Camiseta ${jersey.name}`} />
                                <strong>{jerseyNumber || '—'}</strong>
                                <span>{jersey.name}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  {excludedHistory.length > 0 && (
                    <div className="historical-player-card__removed-seasons">
                      <strong>Temporadas retiradas de esta ficha</strong>
                      {excludedHistory.map(({season})=>(
                        <button
                          key={season.id}
                          type="button"
                          onClick={()=>setSeasonExcluded(legend, season.id, false)}
                        >Restaurar {season.name}</button>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>}

      {editingPlayer && editForm && (
        <div className="modal-overlay">
          <div className="modal panel historical-player-editor">
            <h3>Editar ficha histórica</h3>
            <label>Nombre<input value={editForm.name} onChange={event=>setEditForm({...editForm,name:event.target.value})} /></label>
            <div className="historical-player-editor__grid">
              <label>Edad<input value={editForm.age} onChange={event=>setEditForm({...editForm,age:event.target.value})} /></label>
              <label>Nacionalidad<input value={editForm.nationality} onChange={event=>setEditForm({...editForm,nationality:event.target.value})} /></label>
              <label>Posición principal<input value={editForm.position} onChange={event=>setEditForm({...editForm,position:event.target.value})} /></label>
              <label>Posiciones secundarias<input value={editForm.secondaryPositions} onChange={event=>setEditForm({...editForm,secondaryPositions:event.target.value})} /></label>
              <label>Media<input value={editForm.rating} onChange={event=>setEditForm({...editForm,rating:event.target.value})} /></label>
              <label>Potencial<input value={editForm.potential} onChange={event=>setEditForm({...editForm,potential:event.target.value})} /></label>
              <label>Potencial mínimo<input value={editForm.potentialMin} onChange={event=>setEditForm({...editForm,potentialMin:event.target.value})} /></label>
              <label>Potencial máximo<input value={editForm.potentialMax} onChange={event=>setEditForm({...editForm,potentialMax:event.target.value})} /></label>
              <label>Último valor de mercado<input value={editForm.value} onChange={event=>setEditForm({...editForm,value:event.target.value})} /></label>
            </div>
            <label>Imagen histórica del rostro
              <input type="file" accept="image/*" onChange={async event=>{
                const file = event.target.files?.[0]
                if(!file) return
                try{
                  const photo = await readPlayerPhoto(file)
                  setEditForm(previous=>({...previous,photo}))
                }catch(error){
                  showToast(error.message || 'No se pudo cargar la imagen')
                }
                event.target.value = ''
              }} />
            </label>
            {editForm.photo && <img className="historical-player-editor__preview" src={editForm.photo} alt="Vista previa del rostro histórico" onError={fallbackPlayerPhoto} />}
            <div className="historical-player-editor__actions">
              <button type="button" onClick={()=>{setEditingPlayer(null);setEditForm(null)}}>Cancelar</button>
              <button type="button" onClick={savePlayerDetails}>Guardar ficha</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
