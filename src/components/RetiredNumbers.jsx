import React, { useMemo, useState } from 'react'
import { getPlayerPhoto, fallbackPlayerPhoto } from '../utils/playerPhoto'
import {
  applyDorsalOverrides,
  getDorsalAdjustmentKey,
  getDorsalCandidates,
  getDorsalHistory,
  getDorsalPlayersForSeason,
  hasUnregisteredSeasonDorsals,
  validateManualDorsalAddition,
} from '../utils/historicalPlayers'
import {
  sortSeasonsChronologically,
  validateHistoricalNumber,
} from '../utils/historicalNumbers'
import { useToast } from '../context/ToastContext'

function sortDorsalCandidates(candidates, seasons){
  const seasonOrder = new Map(
    sortSeasonsChronologically(seasons).map((season, index) => [String(season.id), index])
  )
  return [...candidates].sort((first, second) =>
    (seasonOrder.get(String(first.seasonId)) ?? Number.MAX_SAFE_INTEGER) -
      (seasonOrder.get(String(second.seasonId)) ?? Number.MAX_SAFE_INTEGER) ||
    first.name.localeCompare(second.name) ||
    first.playerId.localeCompare(second.playerId)
  )
}

function Stat({label, value}){
  return <span>{label} <strong>{value == null ? '—' : value}</strong></span>
}

export function DorsalPlayerRow({player, adjusting = false, checked = false, onToggle}){
  return (
    <article className="retired-number-player">
      {adjusting
        ? <label className="retired-number-player__checkbox">
          <input
            type="checkbox"
            checked={checked}
            onChange={event=>onToggle(player.key, event.target.checked)}
          />
          <span>Usó el dorsal · {player.season}</span>
        </label>
        : <strong className="retired-number-player__season">{player.season}</strong>}
      <img
        src={player.photo || getPlayerPhoto({id:player.playerId, name:player.name})}
        alt={`Foto de ${player.name}`}
        onError={fallbackPlayerPhoto}
      />
      <div className="retired-number-player__identity">
        <strong>{player.name}</strong>
        <span>{player.position}</span>
        <span>{player.nationality}</span>
      </div>
      <div className="retired-number-player__stats">
        <Stat label="PJ" value={player.matches} />
        <Stat label="G" value={player.goals} />
        <Stat label="A" value={player.assists} />
      </div>
      {adjusting && <span className="retired-number-player__origin">{player.origin}</span>}
    </article>
  )
}

export function DorsalPlayerList({
  players,
  adjusting = false,
  draftSelections = {},
  onToggle,
}){
  return (
    <div className="retired-number-players__list">
      {players.map(player=>(
        <DorsalPlayerRow
          key={adjusting ? player.key : `${player.seasonId}-${player.playerId}`}
          player={player}
          adjusting={adjusting}
          checked={draftSelections[player.key] === true}
          onToggle={onToggle}
        />
      ))}
    </div>
  )
}

export default function RetiredNumbers({career, updateCareer}){
  const [addOpen, setAddOpen] = useState(false)
  const [numberInput, setNumberInput] = useState('')
  const [formError, setFormError] = useState('')
  const [selectedNumber, setSelectedNumber] = useState(null)
  const [adjusting, setAdjusting] = useState(false)
  const [draftCandidates, setDraftCandidates] = useState([])
  const [draftSelections, setDraftSelections] = useState({})
  const [manualAddOpen, setManualAddOpen] = useState(false)
  const [manualSeasonId, setManualSeasonId] = useState('')
  const [manualPlayerId, setManualPlayerId] = useState('')
  const [manualAddError, setManualAddError] = useState('')
  const {showToast} = useToast()
  const numbers = Array.isArray(career.dorsalesHistoricosNuevos)
    ? career.dorsalesHistoricosNuevos
    : []
  const seasonOrder = sortSeasonsChronologically(career.seasons)
  const shirtSeason = seasonOrder.find(season => season.jerseyImage) || null
  const shirtTitle = shirtSeason
    ? `Camiseta de ${shirtSeason.name}`
    : 'Camiseta genérica del club'
  const players = useMemo(
    () => selectedNumber === null ? [] : getDorsalHistory(selectedNumber, career),
    [career, selectedNumber]
  )
  const hasUnregisteredDorsals = useMemo(
    () => hasUnregisteredSeasonDorsals(career),
    [career]
  )
  const manualPlayers = useMemo(
    () => manualSeasonId ? getDorsalPlayersForSeason(career, manualSeasonId) : [],
    [career, manualSeasonId]
  )

  function addNumber(){
    const result = validateHistoricalNumber(numberInput, numbers)
    if(!result.valid){
      setFormError(result.message)
      return
    }
    updateCareer(career.id, currentCareer => ({
      dorsalesHistoricosNuevos:[
        ...(Array.isArray(currentCareer.dorsalesHistoricosNuevos)
          ? currentCareer.dorsalesHistoricosNuevos
          : []),
        result.number,
      ],
    }))
    setAddOpen(false)
    setNumberInput('')
    setFormError('')
    showToast(`Dorsal ${result.number} agregado`)
  }

  function removeNumber(number){
    if(!confirm(`¿Quitar el dorsal ${number} de los Dorsales históricos?`)) return
    updateCareer(career.id, currentCareer => {
      const adjustments = {...(currentCareer.ajustesDorsalesHistoricos || {})}
      delete adjustments[String(number)]
      return {
        dorsalesHistoricosNuevos:(Array.isArray(currentCareer.dorsalesHistoricosNuevos)
          ? currentCareer.dorsalesHistoricosNuevos
          : []).filter(item => Number(item) !== Number(number)),
        ajustesDorsalesHistoricos:adjustments,
      }
    })
    showToast(`Dorsal ${number} quitado`)
  }

  function openAdjustments(){
    const overrides = career.ajustesDorsalesHistoricos?.[String(selectedNumber)] || {}
    const candidates = applyDorsalOverrides(
      getDorsalCandidates(selectedNumber, career, overrides),
      overrides
    )
    setDraftCandidates(candidates)
    setDraftSelections(Object.fromEntries(
      candidates.map(candidate => [candidate.key, candidate.included])
    ))
    setManualAddOpen(false)
    setManualAddError('')
    setAdjusting(true)
  }

  function addManualPlayer(){
    const validation = validateManualDorsalAddition(
      manualPlayerId,
      manualSeasonId,
      draftCandidates
    )
    if(!validation.valid){
      setManualAddError(validation.message)
      return
    }
    const player = manualPlayers.find(item => item.playerId === String(manualPlayerId))
    if(!player){
      setManualAddError('Selecciona un jugador con estadísticas guardadas en esa temporada.')
      return
    }
    const candidate = {
      ...player,
      key:validation.key,
      number:selectedNumber,
      automatic:false,
      current:false,
      hasDorsal:false,
      origin:career.seasons.find(season => String(season.id) === String(player.seasonId))?.completed !== true &&
        String(career.activeSeasonId) === String(player.seasonId)
        ? 'Temporada en curso'
        : 'Otras temporadas',
      included:true,
      manuallyAdjusted:true,
    }
    setDraftCandidates(previous => sortDorsalCandidates(
      [...previous, candidate],
      career.seasons
    ))
    setDraftSelections(previous => ({...previous, [candidate.key]:true}))
    setManualAddOpen(false)
    setManualPlayerId('')
    setManualAddError('')
  }

  function saveAdjustments(){
    const dorsalKey = String(selectedNumber)
    const previousOverrides = career.ajustesDorsalesHistoricos?.[dorsalKey] || {}
    const nextOverrides = {...previousOverrides}

    for(const candidate of draftCandidates){
      const selected = draftSelections[candidate.key] === true
      const hadOverride = Object.prototype.hasOwnProperty.call(previousOverrides, candidate.key) &&
        typeof previousOverrides[candidate.key] === 'boolean'
      if(hadOverride && selected === previousOverrides[candidate.key]) continue
      if(selected === candidate.automatic){
        delete nextOverrides[candidate.key]
      }else{
        nextOverrides[candidate.key] = selected
      }
    }

    const allAdjustments = {...(career.ajustesDorsalesHistoricos || {})}
    if(Object.keys(nextOverrides).length){
      allAdjustments[dorsalKey] = nextOverrides
    }else{
      delete allAdjustments[dorsalKey]
    }
    updateCareer(career.id, {ajustesDorsalesHistoricos:allAdjustments})
    setAdjusting(false)
    setManualAddOpen(false)
    showToast('Ajustes de jugadores guardados')
  }

  function cancelAdjustments(){
    setAdjusting(false)
    setManualAddOpen(false)
    setManualAddError('')
  }

  function resetAdjustments(){
    if(!confirm(`¿Restablecer la lista automática del dorsal ${selectedNumber}?`)) return
    const allAdjustments = {...(career.ajustesDorsalesHistoricos || {})}
    delete allAdjustments[String(selectedNumber)]
    updateCareer(career.id, {ajustesDorsalesHistoricos:allAdjustments})
    setAdjusting(false)
    setManualAddOpen(false)
    showToast('Lista automática restablecida')
  }

  function openManualAdd(){
    setManualSeasonId(String(seasonOrder[0]?.id || ''))
    setManualPlayerId('')
    setManualAddError('')
    setManualAddOpen(true)
  }

  return (
    <section className="retired-numbers">
      <div className="historical-numbers__intro">
        <h2>Dorsales históricos</h2>
        <button type="button" onClick={()=>{
          setNumberInput('')
          setFormError('')
          setAddOpen(true)
        }}>Agregar dorsal</button>
      </div>
      {numbers.length > 0 && (
        <div className="retired-numbers__grid">
          {numbers.map((number, index)=>(
            <article className="retired-number-card" key={`${number}-${index}`}>
              <div className="retired-number-card__shirt" title={shirtTitle}>
                {shirtSeason
                  ? <img src={shirtSeason.jerseyImage} alt={shirtTitle} />
                  : <svg viewBox="0 0 128 144" role="img" aria-label="Camiseta genérica neutra">
                    <path d="M37 9 18 18 3 48l19 11 9-14v89h66V45l9 14 19-11-15-30-19-9c-4 11-11 17-22 17S41 20 37 9Z" fill="#68717d" stroke="#d3d8df" strokeWidth="4" strokeLinejoin="round" />
                    <path d="M46 11c3 9 9 14 18 14s15-5 18-14" fill="none" stroke="#d3d8df" strokeWidth="4" />
                  </svg>}
                <strong>{number}</strong>
              </div>
              <button
                type="button"
                className="retired-number-card__remove"
                onClick={()=>removeNumber(number)}
              >Quitar</button>
              <button type="button" onClick={()=>setSelectedNumber(Number(number))}>Jugadores</button>
            </article>
          ))}
        </div>
      )}

      {addOpen && (
        <div className="modal-overlay">
          <div className="modal panel retired-number-form">
            <h3>Agregar dorsal</h3>
            <label htmlFor="retired-number-input">Número (1–99)</label>
            <input
              id="retired-number-input"
              type="text"
              inputMode="numeric"
              value={numberInput}
              onChange={event=>{
                setNumberInput(event.target.value)
                setFormError('')
              }}
            />
            {formError && <div className="retired-number-form__error" role="alert">{formError}</div>}
            <div className="retired-number-form__actions">
              <button type="button" onClick={()=>setAddOpen(false)}>Cancelar</button>
              <button type="button" onClick={addNumber}>Agregar dorsal</button>
            </div>
          </div>
        </div>
      )}

      {selectedNumber !== null && (
        <div className="modal-overlay">
          <div className="modal panel retired-number-players">
            <div className="retired-number-players__heading">
              <h3>Jugadores · dorsal {selectedNumber}</h3>
              <div className="retired-number-players__actions">
                {!adjusting && <button
                  type="button"
                  className="icon-btn retired-number-adjust-button"
                  title="Ajustar"
                  aria-label="Ajustar lista de jugadores"
                  onClick={openAdjustments}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM14.06 6.19l3.75 3.75 1.77-1.77a1.5 1.5 0 0 0 0-2.12l-1.63-1.63a1.5 1.5 0 0 0-2.12 0l-1.77 1.77z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Ajustar</span>
                </button>}
                <button type="button" onClick={()=>{
                  setSelectedNumber(null)
                  setAdjusting(false)
                }}>Cerrar</button>
              </div>
            </div>

            {adjusting
              ? <div className="retired-number-adjustments">
                {!draftCandidates.length
                  ? <div className="historical-numbers__empty">No hay candidatos registrados para este dorsal.</div>
                  : <DorsalPlayerList
                    players={draftCandidates}
                    adjusting
                    draftSelections={draftSelections}
                    onToggle={(key, checked)=>setDraftSelections(previous => ({
                      ...previous,
                      [key]:checked,
                    }))}
                  />}

                {manualAddOpen
                  ? <div className="retired-number-manual-add">
                    <label>Temporada
                      <select value={manualSeasonId} onChange={event=>{
                        setManualSeasonId(event.target.value)
                        setManualPlayerId('')
                        setManualAddError('')
                      }}>
                        <option value="">Selecciona una temporada</option>
                        {seasonOrder.map(season=>(
                          <option key={season.id} value={String(season.id)}>{season.name}</option>
                        ))}
                      </select>
                    </label>
                    <label>Jugador con estadísticas guardadas
                      <select value={manualPlayerId} onChange={event=>{
                        setManualPlayerId(event.target.value)
                        setManualAddError('')
                      }}>
                        <option value="">Selecciona un jugador</option>
                        {manualPlayers.map(player=>(
                          <option key={player.playerId} value={player.playerId}>
                            {player.name} · {player.position}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!manualPlayers.length && manualSeasonId &&
                      <div className="retired-number-adjustment-hint">
                        No hay jugadores con estadísticas registradas en esta temporada.
                      </div>}
                    {manualAddError && <div className="retired-number-form__error" role="alert">{manualAddError}</div>}
                    <div className="retired-number-adjustment-actions">
                      <button type="button" onClick={()=>{
                        setManualAddOpen(false)
                        setManualAddError('')
                      }}>Cancelar</button>
                      <button type="button" onClick={addManualPlayer}>Agregar jugador</button>
                    </div>
                  </div>
                  : <button
                    type="button"
                    className="retired-number-adjustment-add"
                    onClick={openManualAdd}
                  >Agregar jugador</button>}

                <div className="retired-number-adjustment-actions">
                  <button type="button" onClick={resetAdjustments}>Restablecer lista automática</button>
                  <div>
                    <button type="button" onClick={cancelAdjustments}>Cancelar</button>
                    <button type="button" onClick={saveAdjustments}>Guardar</button>
                  </div>
                </div>
              </div>
              : <>
                {!players.length
                  ? <div className="historical-numbers__empty">Nadie ha usado este dorsal todavía</div>
                  : <DorsalPlayerList players={players} />}
              </>}

            {hasUnregisteredDorsals && (
              <p className="retired-number-players__notice">
                Temporadas anteriores sin registro de dorsal: no se pueden incluir
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
