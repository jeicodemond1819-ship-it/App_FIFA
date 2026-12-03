import React, { useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import { getClubCompetitions } from '../utils/leagueCatalog'
import {
  getSeasonQualifiedCompetitions,
  getMatchWinner,
  getTeamCompetitionSummary,
  sortCompetitionsForPerformance,
} from '../utils/performanceStats'
import {
  findCatalogTrophy,
  findTrophyImage,
  isSameTrophyCompetition,
  isTrophyForCompetition,
} from '../utils/trophyCatalog'
import HistoricalNumbers from '../components/HistoricalNumbers'
import RetiredNumbers from '../components/RetiredNumbers'

const achievementNames = ['', 'Campeón', 'Doblete', 'Triplete', 'Cuadruplete', 'Quintuplete', 'Sextete', 'Septuplete']
const leagueFields = [
  ['finalPosition', 'Registro / posicion final'],
  ['matchesPlayed', 'Partidos jugados'],
  ['matchesWon', 'Partidos ganados'],
  ['matchesDrawn', 'Partidos empatados'],
  ['matchesLost', 'Partidos perdidos'],
  ['goalsFor', 'Goles a favor'],
  ['goalsAgainst', 'Goles en contra'],
]

function emptyTrophy(seasonId = ''){
  return {
    type: 'league',
    name: '',
    seasonId,
    image: '',
    finalPosition: '1.º',
    matchesPlayed: 0,
    matchesWon: 0,
    matchesDrawn: 0,
    matchesLost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    finalOpponent: '',
    resultMode: '90',
    finalHomeScore: 0,
    finalAwayScore: 0,
    penaltiesHomeScore: 0,
    penaltiesAwayScore: 0,
  }
}

function getGoalDifference(trophy){
  return Number(trophy.goalsFor || 0) - Number(trophy.goalsAgainst || 0)
}

function getLeaguePoints(trophy){
  return (Number(trophy.matchesWon || 0) * 3) + Number(trophy.matchesDrawn || 0)
}

function getAchievement(count){
  return achievementNames[count] || (count > 7 ? `${count} trofeos` : '')
}

function getSeasonAchievement(trophies){
  const countableTrophies = trophies.filter(trophy =>
    !trophy.excludedFromAchievement && trophy.name !== 'Copa Internacional Europea'
  )
  return getAchievement(countableTrophies.length)
}

async function readImage(file){
  if(!file) return ''
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const image = new Image()
      image.onerror = reject
      image.onload = () => {
        const max = 512
        const scale = Math.min(1, max / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        if(!context){
          reject(new Error('No se pudo procesar la imagen'))
          return
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const compressedImage = canvas.toDataURL('image/webp', 0.8)
        if(!compressedImage.startsWith('data:image/webp')){
          reject(new Error('El navegador no pudo comprimir la imagen en WebP'))
          return
        }
        resolve(compressedImage)
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

function getCompetitionWinner(competition){
  if(typeof competition.result?.champion === 'boolean'){
    return {known:true, champion:competition.result.champion}
  }
  const finalMatch = competition.result?.lastMatch ||
    [...(competition.matches || [])].reverse().find(match => match.final)
  if(finalMatch?.final){
    const winner = getMatchWinner(finalMatch)
    if(typeof winner === 'boolean') return {known:true, champion:winner}
  }
  const position = competition.type === 'league'
    ? competition.result?.finalPosition ?? competition.standings?.position
    : null
  const parsedPosition = Number.parseInt(String(position || '').match(/\d+/)?.[0] || '', 10)
  if(Number.isInteger(parsedPosition) && parsedPosition > 0){
    return {known:true, champion:parsedPosition === 1}
  }
  if(competition.eliminated || competition.result?.eliminated || competition.currentStage === 'eliminated'){
    return {known:true, champion:false}
  }
  return {known:false, champion:false}
}

function getSeasonCompetitions(season, seasons, trophies){
  const qualified = getSeasonQualifiedCompetitions(season, seasons, trophies)
  const knownCompetitions = getClubCompetitions(season.country, season.league, qualified)
  const playedNames = new Set(
    Object.values(season.playerCompetitionStats || {})
      .flatMap(stats => Object.keys(stats || {}))
      .filter(name => name.trim().toLocaleLowerCase() !== 'registro anterior')
  )
  const played = Object.entries(season.teamCompetitions || {})
    .filter(([name, state]) =>
      Boolean(state?.closed) || (state?.matches || []).length > 0 ||
      Number(state?.standings?.played || 0) > 0 || playedNames.has(name)
    )
    .map(([name, state]) => ({
      name,
      type:state?.type || knownCompetitions.find(item =>
        isSameTrophyCompetition(item.name, name)
      )?.type || (name === season.league ? 'league' : 'cup'),
      state,
      known:knownCompetitions.find(item => isSameTrophyCompetition(item.name, name)),
    }))
  playedNames.forEach(name => {
    if(played.some(item => isSameTrophyCompetition(item.name, name))) return
    played.push({
      name,
      type:knownCompetitions.find(item => isSameTrophyCompetition(item.name, name))?.type ||
        (name === season.league ? 'league' : 'cup'),
      state:{closed:false, matches:[], result:null},
      known:knownCompetitions.find(item => isSameTrophyCompetition(item.name, name)),
    })
  })
  return sortCompetitionsForPerformance(played, season.country, season.league)
    .map(item => {
      const state = item.state || {}
      const winner = getCompetitionWinner(state)
      const duplicate = trophies.some(trophy =>
        trophy.seasonId === season.id && isTrophyForCompetition(trophy, item.name)
      )
      const closed = Boolean(state.closed)
      const eliminated = Boolean(state.eliminated || state.result?.eliminated || state.currentStage === 'eliminated')
      const disabledReason = duplicate
        ? 'El trofeo ya está en la vitrina'
        : eliminated
          ? 'Eliminado'
        : !closed
          ? 'La competición sigue en curso'
          : winner.known && !winner.champion
            ? state.eliminated || state.result?.eliminated ? 'Eliminado' : 'No ganada'
            : ''
      return {
        ...item,
        winner,
        duplicate,
        disabledReason,
        canSelect:closed && !duplicate && (!winner.known || winner.champion),
        status:eliminated
          ? 'Eliminado'
          : !closed
          ? 'En curso'
          : winner.known
            ? winner.champion ? 'Finalizado · Campeón' : 'Finalizado · No campeón'
            : 'Finalizado',
      }
    })
}

export default function Vitrina(){
  const { current, updateCareer, addTrophy, updateTrophy, deleteTrophy } = useCareer()
  const { showToast } = useToast()
  const [editing, setEditing] = useState(null)
  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false)
  const [selectedRecoverySeasonId, setSelectedRecoverySeasonId] = useState('')
  const [section, setSection] = useState('trophies')

  if(!current) return <div className="panel">Crea o abre una carrera para ver la Vitrina.</div>

  const seasons = current.seasons || []
  const trophies = current.trophies || []
  const activeSeason = seasons.find(season => season.id === current.activeSeasonId && !season.completed)
  const activeSeasonTrophies = activeSeason
    ? trophies.filter(trophy => trophy.seasonId === activeSeason.id)
    : []
  const qualifiedCompetitions = activeSeason
    ? getSeasonQualifiedCompetitions(activeSeason, seasons, trophies)
    : []
  const competitions = activeSeason ? sortCompetitionsForPerformance(
    getClubCompetitions(activeSeason.country, activeSeason.league, [
      ...qualifiedCompetitions,
      ...activeSeasonTrophies.map(trophy => trophy.name),
    ]),
    activeSeason.country,
    activeSeason.league
  ) : []
  const grouped = seasons.map(season => ({
    season,
    trophies: sortCompetitionsForPerformance(
      trophies.filter(trophy => trophy.seasonId === season.id),
      season.country,
      season.league
    ),
  })).reverse()
  const recoverySeasons = seasons.map((season, index) => ({season, index}))
    .sort((first, second) =>
      (Number(second.season.startedAt) || second.index) -
      (Number(first.season.startedAt) || first.index)
    )
    .map(item => item.season)
  const selectedRecoverySeason = seasons.find(season => season.id === selectedRecoverySeasonId)
  const recoveryCompetitions = selectedRecoverySeason
    ? getSeasonCompetitions(selectedRecoverySeason, seasons, trophies)
    : []
  const hasUnrecordedWinners = recoveryCompetitions.some(item =>
    item.status === 'Finalizado' && !item.winner.known
  )

  function startNew(){
    if(!recoverySeasons.length){
      showToast('Inicia una temporada en Rendimiento antes de agregar trofeos')
      return
    }
    setSelectedRecoverySeasonId(recoverySeasons[0].id)
    setSeasonPickerOpen(true)
  }

  function saveTrophy(data){
    if(!String(data.name || '').trim()) return 'El nombre del trofeo es obligatorio.'
    const season = seasons.find(item => item.id === data.seasonId)
    if(!season) return 'No se encontró la temporada seleccionada.'
    const competition = getSeasonCompetitions(season, seasons, trophies)
      .find(item => isSameTrophyCompetition(item.name, data.name))
    if(editing.mode === 'create' && (!competition || !competition.canSelect)){
      return competition?.disabledReason || 'La competición no está disponible para agregar.'
    }
    if(editing.mode === 'create' && trophies.some(trophy =>
      trophy.seasonId === season.id && isTrophyForCompetition(trophy, data.name)
    )){
      return 'El trofeo ya está en la vitrina.'
    }
    const normalizedData = {
      ...data,
      excludedFromAchievement: Boolean(competition?.known?.excludedFromAchievement),
      ...(data.type === 'league' ? {points: getLeaguePoints(data)} : {}),
    }
    if(editing.mode === 'create'){
      try{
        const added = addTrophy(current.id, normalizedData)
        if(!added) return 'No se pudo guardar: el trofeo ya existe o la competición dejó de estar disponible.'
      }catch(error){
        return error?.name === 'QuotaExceededError'
          ? 'No hay espacio disponible en el almacenamiento del navegador. Comprime o quita imágenes grandes e inténtalo de nuevo.'
          : `No se pudo guardar el trofeo: ${error?.message || 'error de almacenamiento'}.`
      }
      showToast('Trofeo añadido a la Vitrina')
    }else{
      updateTrophy(current.id, editing.trophy.id, normalizedData)
      showToast('Trofeo actualizado')
    }
    setEditing(null)
    return true
  }

  function removeTrophy(trophy){
    if(!confirm(`¿Eliminar ${trophy.name}?`)) return
    deleteTrophy(current.id, trophy.id)
    showToast('Trofeo eliminado')
  }

  return (
    <div className="vitrina-page">
      <div className="performance-view__tabs vitrina-tabs">
        <button type="button" className={section === 'trophies' ? 'active' : ''} onClick={()=>setSection('trophies')}>Vitrina</button>
        <button type="button" className={section === 'historical' ? 'active' : ''} onClick={()=>setSection('historical')}>Leyendas</button>
        <button type="button" className={section === 'dorsals' ? 'active' : ''} onClick={()=>setSection('dorsals')}>Dorsales históricos</button>
      </div>
      {section === 'historical'
        ? <HistoricalNumbers career={current} updateCareer={updateCareer} />
        : section === 'dorsals'
          ? <RetiredNumbers career={current} updateCareer={updateCareer} />
          : <>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
        <div>
          <h2 style={{marginBottom:4}}>Vitrina</h2>
          <div style={{color:'var(--muted)'}}>🏆 {trophies.length} {trophies.length === 1 ? 'trofeo' : 'trofeos'}</div>
        </div>
        <button onClick={startNew}>+ Agregar trofeo</button>
      </div>

      {!activeSeason && <div className="panel" style={{marginTop:12,color:'var(--muted)'}}>No hay una temporada activa. Puedes recuperar trofeos de temporadas anteriores con “Agregar trofeo”; los trofeos ya guardados siguen en solo lectura.</div>}
      {activeSeason && <div style={{color:'var(--muted)',marginTop:8}}>Temporada actual: {activeSeason.name} · {activeSeason.country} · {activeSeason.league}</div>}
      {seasons.length > 0 && grouped.map(({season, trophies: seasonTrophies}) => {
        const achievement = getSeasonAchievement(seasonTrophies)
        const editableSeason = season.id === activeSeason?.id && !season.completed
        return (
          <section key={season.id} className="panel" style={{marginTop:12}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',borderBottom:'1px solid rgba(255,255,255,0.06)',paddingBottom:10}}>
              <div>
                <h3 style={{margin:'0 0 4px'}}>🏆 {season.name}</h3>
                <div style={{fontSize:13,color:'var(--muted)'}}>{season.country || 'País no registrado'} · {season.league || 'Liga no registrada'}</div>
                <div style={{color:'var(--muted)'}}>{seasonTrophies.length} {seasonTrophies.length === 1 ? 'trofeo' : 'trofeos'}</div>
              </div>
              {achievement && <strong style={{color:'#ffd27a'}}>{achievement}</strong>}
            </div>
            {!seasonTrophies.length && <div style={{color:'var(--muted)',paddingTop:12}}>Todavia no hay trofeos en esta temporada.</div>}
            <div className="vitrina-grid">
              {seasonTrophies.map(trophy => (
                <TrophyCard key={trophy.id} trophy={trophy} editable={editableSeason} onEdit={()=>setEditing({mode:'edit', trophy})} onDelete={()=>removeTrophy(trophy)} />
              ))}
            </div>
            {!editableSeason && <div style={{fontSize:12,color:'var(--muted)',marginTop:8}}>Temporada finalizada · los trofeos existentes no se editan; puedes recuperar trofeos faltantes desde “Agregar trofeo”.</div>}
          </section>
        )
      })}

      {seasonPickerOpen && <div className="modal-overlay">
        <div className="modal panel vitrina-recovery-modal">
          <h3 className="vitrina-trophy-form__title">Agregar trofeo</h3>
          <label>Temporada
            <select value={selectedRecoverySeasonId} onChange={event=>setSelectedRecoverySeasonId(event.target.value)}>
              {recoverySeasons.map(season=><option key={season.id} value={season.id}>{season.name}</option>)}
            </select>
          </label>
          {selectedRecoverySeason && <>
            {hasUnrecordedWinners && <div style={{fontSize:12,color:'var(--muted)',marginTop:8}}>
              Rendimiento no registra quién ganó algunas competiciones finalizadas; esas competiciones se pueden seleccionar.
            </div>}
            <div className="vitrina-recovery-modal__competitions">
              {!recoveryCompetitions.length && <div>No hay competiciones jugadas registradas en esta temporada.</div>}
              {recoveryCompetitions.map(competition=><button
                key={competition.name}
                type="button"
                className="vitrina-recovery-modal__competition"
                disabled={!competition.canSelect}
                onClick={()=>{
                  const record = competition.state || {}
                  const lastMatch = record.result?.lastMatch || record.matches?.[record.matches.length - 1] || null
                  const catalogCandidate = findCatalogTrophy(competition.name)
                  const catalogTrophy = catalogCandidate?.image ? catalogCandidate : null
                  const summary = competition.type === 'league'
                    ? getTeamCompetitionSummary({...record, name:competition.name}, selectedRecoverySeason.playerCompetitionStats)
                    : null
                  const initialTrophy = {
                    ...emptyTrophy(selectedRecoverySeason.id),
                    name:competition.name,
                    type:competition.type,
                    image:'',
                    ...(catalogTrophy ? {trophyId:catalogTrophy.id, origin:'catalog'} : {origin:'custom'}),
                    ...(summary ? {
                      finalPosition:record.result?.finalPosition ?? record.standings?.position ?? '',
                      matchesPlayed:summary.played,
                      matchesWon:summary.won,
                      matchesDrawn:summary.drawn,
                      matchesLost:summary.lost,
                      goalsFor:summary.goalsFor,
                      goalsAgainst:summary.goalsAgainst,
                      points:summary.points,
                    } : {
                      resultMode:lastMatch?.duration ?? '',
                      finalOpponent:lastMatch?.opponent ?? '',
                      ...(lastMatch?.goalsFor !== undefined ? {finalHomeScore:lastMatch.goalsFor} : {finalHomeScore:''}),
                      ...(lastMatch?.goalsAgainst !== undefined ? {finalAwayScore:lastMatch.goalsAgainst} : {finalAwayScore:''}),
                      ...(lastMatch?.penaltiesFor !== undefined ? {penaltiesHomeScore:lastMatch.penaltiesFor} : {penaltiesHomeScore:''}),
                      ...(lastMatch?.penaltiesAgainst !== undefined ? {penaltiesAwayScore:lastMatch.penaltiesAgainst} : {penaltiesAwayScore:''}),
                      ...(record.result?.round ? {finalRound:record.result.round} : {}),
                    }),
                  }
                  setSeasonPickerOpen(false)
                  setEditing({mode:'create', trophy:initialTrophy, catalogImage:catalogTrophy?.image || ''})
                }}
              >
                <span>{competition.name}<small>{competition.status}</small></span>
                <span>{competition.disabledReason || (competition.canSelect && !competition.winner.known
                  ? 'Rendimiento no registra quién ganó; se permite seleccionar una competición finalizada.'
                  : '')}</span>
              </button>)}
            </div>
          </>}
          {!hasUnrecordedWinners && recoveryCompetitions.some(item => item.canSelect) &&
            <div style={{fontSize:12,color:'var(--muted)',marginTop:8}}>
              Rendimiento registra quién ganó estas competiciones; las no ganadas no se pueden agregar.
            </div>}
          <div className="vitrina-recovery-modal__actions">
            <button type="button" onClick={()=>setSeasonPickerOpen(false)}>Cancelar</button>
          </div>
        </div>
      </div>}
      {editing && <TrophyForm
        trophy={editing.trophy}
        competitions={editing.mode === 'create' ? [{name:editing.trophy.name,type:editing.trophy.type}] : competitions}
        fixedCompetition={editing.mode === 'create'}
        seasonName={seasons.find(season => season.id === editing.trophy.seasonId)?.name}
        catalogImage={editing.catalogImage}
        onClose={()=>setEditing(null)}
        onSave={saveTrophy}
      />}
        </>}
    </div>
  )
}

function TrophyCard({trophy, editable, onEdit, onDelete}){
  const difference = getGoalDifference(trophy)
  const points = getLeaguePoints(trophy)
  return (
    <article style={{display:'grid',gridTemplateColumns:'minmax(96px,120px) minmax(0,1fr)',gap:12,padding:12,border:'1px solid rgba(255,255,255,0.07)',borderRadius:8,background:'rgba(255,255,255,0.015)'}}>
      <div style={{width:'100%',height:144,minWidth:0,borderRadius:6,overflow:'hidden',background:'#0b2030',display:'flex',alignItems:'center',justifyContent:'center',color:'#ffd27a',fontSize:28}}>
        {findTrophyImage(trophy) ? <img src={findTrophyImage(trophy)} alt={`Trofeo ${trophy.name}`} style={{display:'block',width:'100%',height:'100%',objectFit:'contain'}} /> : '🏆'}
      </div>
      <div style={{minWidth:0}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'start'}}>
          <div>
            <h4 style={{margin:'0 0 4px',fontSize:17}}>{trophy.name}</h4>
            <div style={{fontSize:12,color:'#9fb0c8'}}>{trophy.type === 'league' ? 'Liga' : 'Copa'}</div>
            {trophy.name === 'Copa Internacional Europea' && <div style={{fontSize:12,color:'#ffd27a'}}>Pretemporada · no cuenta para dobletes ni otros logros</div>}
          </div>
          {editable && <div style={{display:'flex',gap:6}}>
            <button className="icon-btn" title="Editar trofeo" onClick={onEdit}>Editar</button>
            <button className="icon-btn" title="Eliminar trofeo" onClick={onDelete}>Eliminar</button>
          </div>}
        </div>
        {trophy.type === 'league' ? (
          <div style={{fontSize:13,color:'#c9d6e5',marginTop:10,display:'grid',gap:3}}>
            <div>Registro: {trophy.finalPosition || '-'} · Puntos: {points}</div>
            <div>PJ {trophy.matchesPlayed ?? 0} · G {trophy.matchesWon ?? 0} · E {trophy.matchesDrawn ?? 0} · P {trophy.matchesLost ?? 0}</div>
            <div>GF {trophy.goalsFor ?? 0} · GC {trophy.goalsAgainst ?? 0} · DG <strong>{difference >= 0 ? `+${difference}` : difference}</strong></div>
          </div>
        ) : (
          <div style={{fontSize:13,color:'#c9d6e5',marginTop:10,display:'grid',gap:3}}>
            <div>Final contra: {trophy.finalOpponent || '-'}</div>
            {trophy.finalRound && <div>Ronda alcanzada: {trophy.finalRound}</div>}
            {trophy.resultMode === 'penalties'
              ? <div>Penales: {trophy.penaltiesHomeScore} - {trophy.penaltiesAwayScore} · 120': {trophy.finalHomeScore} - {trophy.finalAwayScore}</div>
              : trophy.resultMode
                ? <div>{trophy.resultMode}': {trophy.finalHomeScore} - {trophy.finalAwayScore}</div>
                : <div>Resultado final: no registrado</div>}
          </div>
        )}
      </div>
    </article>
  )
}

export function TrophyForm({
  trophy,
  competitions,
  onClose,
  onSave,
  fixedCompetition = false,
  seasonName = '',
  catalogImage = '',
}){
  const [form, setForm] = useState({...trophy})
  const [saveError, setSaveError] = useState('')
  const set = (field, value) => setForm(previous => ({...previous, [field]: value}))
  const difference = getGoalDifference(form)
  const typeOptions = [...new Set(competitions.map(competition=>competition.type))]
  const availableNames = competitions.filter(competition=>competition.type === form.type)

  async function handleImage(event){
    const file = event.target.files?.[0]
    if(!file) return
    try{
      set('image', await readImage(file))
      set('trophyId', undefined)
      set('origin', 'custom')
      setSaveError('')
    }catch(error){
      setSaveError(`No se pudo procesar la imagen: ${error?.message || 'formato no compatible'}.`)
    }
  }

  function submit(){
    if(form.resultMode === 'penalties'){
      const penalties = [form.penaltiesHomeScore, form.penaltiesAwayScore]
      if(penalties.some(score => score === '' || !Number.isInteger(Number(score)) || Number(score) < 0)){
        setSaveError('Completa los dos marcadores de penales antes de guardar.')
        return
      }
      if(Number(form.penaltiesHomeScore) === Number(form.penaltiesAwayScore)){
        setSaveError('El marcador de penales no puede quedar empatado.')
        return
      }
    }
    const result = onSave(form)
    if(result === true){
      setSaveError('')
      return
    }
    setSaveError(typeof result === 'string' ? result : 'No se pudo guardar el trofeo. Revisa los datos e inténtalo de nuevo.')
  }

  return (
    <div className="modal-overlay">
      <div className="modal panel" style={{maxWidth:720,maxHeight:'90vh',overflowY:'auto'}}>
        <h3 className="vitrina-trophy-form__title">{trophy.id ? 'Editar trofeo' : 'Agregar trofeo'}</h3>
        {seasonName && <div style={{fontSize:13,color:'var(--muted)',marginBottom:10}}>Temporada: {seasonName}</div>}
        <div style={{display:'grid',gap:10}}>
          {!fixedCompetition && <label>Tipo
            <select value={form.type} onChange={event=>{
              const nextType = event.target.value
              setForm(previous => ({...previous, type:nextType, name:competitions.find(competition=>competition.type === nextType)?.name || ''}))
            }}>
              {typeOptions.map(type=><option key={type} value={type}>{type === 'league' ? 'Liga' : 'Copa'}</option>)}
            </select>
          </label>}
          {fixedCompetition
            ? <div><strong>{form.type === 'league' ? 'Liga' : 'Copa'}:</strong> {form.name}</div>
            : <label>Trofeo disponible
            <select value={form.name} onChange={event=>set('name', event.target.value)}>
              {!availableNames.some(competition=>competition.name === form.name) && form.name && <option value={form.name}>{form.name}</option>}
              {!availableNames.length && <option value="">No hay trofeos disponibles</option>}
              {availableNames.map(competition=><option key={competition.name} value={competition.name}>{competition.name}</option>)}
            </select>
          </label>}
          {competitions.find(competition=>competition.name === form.name)?.requirement && <div style={{fontSize:12,color:'var(--muted)'}}>{competitions.find(competition=>competition.name === form.name).requirement}</div>}

          {form.type === 'league' ? <LeagueFields form={form} set={set} difference={difference} /> : <CupFields form={form} set={set} />}

          {catalogImage
            ? <div style={{display:'grid',gap:6}}>Imagen del catálogo<img src={catalogImage} alt={`Trofeo ${form.name}`} style={{width:120,height:100,objectFit:'contain',borderRadius:6}} /></div>
            : <>
              <label>Imagen del trofeo<input type="file" accept="image/*" onChange={handleImage} /></label>
              {form.image && <img src={form.image} alt="Vista previa del trofeo" style={{width:120,height:100,objectFit:'contain',borderRadius:6}} />}
            </>}
          {saveError && <div className="vitrina-trophy-form__error" role="alert">{saveError}</div>}
          <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
            <button type="button" onClick={onClose}>Cancelar</button>
            <button type="button" onClick={submit}>Guardar trofeo</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function LeagueFields({form, set, difference}){
  return <>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
      {leagueFields.map(([field, label]) => <label key={field}>{label}<input type={field === 'finalPosition' ? 'text' : 'number'} min={field === 'finalPosition' ? undefined : 0} value={form[field]} onChange={event=>set(field, field === 'finalPosition' ? event.target.value : Number(event.target.value || 0))} /></label>)}
    </div>
    <div style={{display:'grid',gap:8}}>
      <div style={{padding:10,background:'rgba(255,255,255,0.03)',borderRadius:6}}>Ventaja de goles: <strong>{difference >= 0 ? `+${difference}` : difference}</strong></div>
      <div style={{padding:10,background:'rgba(255,255,255,0.03)',borderRadius:6}}>Puntos conseguidos: <strong>{getLeaguePoints(form)}</strong></div>
    </div>
  </>
}

function CupFields({form, set}){
  return <>
    <label>Rival de la final<input value={form.finalOpponent} onChange={event=>set('finalOpponent', event.target.value)} /></label>
    <label>Resultado de la final
      <select value={form.resultMode} onChange={event=>set('resultMode', event.target.value)}>
        <option value="">Sin dato</option>
        <option value="90">90 minutos</option>
        <option value="120">120 minutos</option>
        <option value="penalties">Penales</option>
      </select>
    </label>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
      <label>{form.resultMode === 'penalties' ? 'Marcador tras 120 min. (club)' : 'Marcador final (club)'}<input type="number" min="0" value={form.finalHomeScore} onChange={event=>set('finalHomeScore', Number(event.target.value || 0))} /></label>
      <label>{form.resultMode === 'penalties' ? 'Marcador tras 120 min. (rival)' : 'Marcador final (rival)'}<input type="number" min="0" value={form.finalAwayScore} onChange={event=>set('finalAwayScore', Number(event.target.value || 0))} /></label>
    </div>
    {form.resultMode === 'penalties' && <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
    <label>Penales (club)<input type="number" min="0" value={form.penaltiesHomeScore} onChange={event=>set('penaltiesHomeScore', event.target.value === '' ? '' : Number(event.target.value))} /></label>
    <label>Penales (rival)<input type="number" min="0" value={form.penaltiesAwayScore} onChange={event=>set('penaltiesAwayScore', event.target.value === '' ? '' : Number(event.target.value))} /></label>
    </div>}
  </>
}
