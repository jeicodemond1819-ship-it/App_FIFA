import React, { useEffect, useMemo, useState } from 'react'
import { getCatalogClubs } from '../../Bases de dato/catalogService'
import { findCatalogLeague } from '../utils/leagueCatalog'
import { filterOpponentClubs } from '../utils/opponentClubs'
import { getPlayerPhoto } from '../utils/playerPhoto'
import {
  getCompetitionLeaders,
  getMatchWinner,
  getTeamCompetitionSummary,
  normalizeTeamCompetition,
} from '../utils/performanceStats'
import {
  CUP_FORMAT_VERSION,
  advanceCupFromGroups,
  appendFormattedCupMatch,
  getCupFormat,
  getCupProgress,
  getTwoLegAggregate,
  groupCupMatches,
} from '../utils/cupFormats'
import { TrophyForm } from '../pages/Vitrina'
import { useToast } from '../context/ToastContext'

function emptyMatch(round = ''){
  return {
    round,
    opponent:'',
    goalsFor:0,
    goalsAgainst:0,
    duration:'90',
    penaltiesFor:0,
    penaltiesAgainst:0,
    knockout:false,
    final:false,
  }
}

function ordinalPosition(value){
  const position = Number(value)
  if(!Number.isInteger(position) || position < 1) return 'Sin posición'
  return `${position}.º`
}

export default function TeamPerformance({
  career,
  season,
  players,
  competitions,
  competitionCatalog,
  editable,
  updateSeasonCompetition,
  finishCompetition,
  addTrophy,
  updateCompetitionStat,
}){
  const { showToast } = useToast()
  const [selectedCompetition, setSelectedCompetition] = useState('')
  const [matchFormOpen, setMatchFormOpen] = useState(false)
  const [matchForm, setMatchForm] = useState(emptyMatch())
  const [opponentCatalog, setOpponentCatalog] = useState([])
  const [opponentCatalogLoading, setOpponentCatalogLoading] = useState(false)
  const [opponentCatalogError, setOpponentCatalogError] = useState('')
  const [showOpponentSuggestions, setShowOpponentSuggestions] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [pendingTrophy, setPendingTrophy] = useState(null)
  const [dismissedStartPrompt, setDismissedStartPrompt] = useState('')
  const competitionKey = competitions.map(item => item.name).join('|')

  useEffect(() => {
    setSelectedCompetition(previous =>
      season?.playoff?.competitionName &&
        competitions.some(item => item.name === season.playoff.competitionName)
        ? season.playoff.competitionName
        : competitions.some(item => item.name === previous) ? previous : competitions[0]?.name || ''
    )
    setMatchFormOpen(false)
    setConfirmClose(false)
    setPendingTrophy(null)
    setDismissedStartPrompt('')
  }, [season?.id, competitionKey])

  const competition = competitions.find(item => item.name === selectedCompetition) || competitions[0]
  const isSeasonPlayoff = season?.playoff?.competitionName === competition?.name
  const savedState = season?.teamCompetitions?.[competition?.name]
  const configuredCupFormat = competition?.type !== 'league' && season
    ? getCupFormat(competition.name, season.country, season.league, competitions)
    : null
  const recordedStartPhase = configuredCupFormat?.phases.findIndex(phase =>
    phase.name === String(savedState?.matches?.[0]?.round || '').split(' · ')[0]
  )
  const savedStartPhase = Number.isInteger(savedState?.startPhase)
    ? savedState.startPhase
    : Number.isInteger(savedState?.matches?.[0]?.phaseIndex)
      ? savedState.matches[0].phaseIndex
      : recordedStartPhase >= 0 ? recordedStartPhase : null
  const qualifiedPhase = season?.qualifiedCompetitionPhases?.[competition?.name]
  const cupFormat = configuredCupFormat
    ? {
      ...configuredCupFormat,
      startPhase:Number.isInteger(savedStartPhase)
        ? savedStartPhase
        : Number.isInteger(qualifiedPhase) ? qualifiedPhase : configuredCupFormat.startPhase,
      phases:configuredCupFormat.phases.map((phase,index) =>
        isSeasonPlayoff && index === 0 && season.playoff.tieBreak === 'higher-seed'
          ? {
            ...phase,
            aggregateDrawWinner:season.playoff.clubHigherSeed ? 'club' : 'opponent',
          }
          : phase
      ),
    }
    : null
  const startPhasePromptRequired = Boolean(configuredCupFormat?.requiresStartPhaseSelection &&
    !Number.isInteger(savedStartPhase) && !savedState?.matches?.length)
  const state = normalizeTeamCompetition(savedState, competition?.type)
  const cupProgress = getCupProgress(state, cupFormat)
  const currentCupPhase = cupProgress?.phase
  const directPenaltiesPhase = currentCupPhase?.tieBreak === 'penalties'
  const extraTimeScore = matchForm.duration === '120' ||
    (matchForm.duration === 'penalties' && !directPenaltiesPhase)
  const scoreSuffix = extraTimeScore
    ? ' tras 120 min.'
    : directPenaltiesPhase && matchForm.duration === 'penalties'
      ? ' tras 90 min.'
      : ''
  const firstLegMatch = currentCupPhase?.mode === 'twoLeg' && cupProgress.stageMatchIndex === 1
    ? [...state.matches].reverse().find(match =>
      match.phaseIndex === cupProgress.phaseIndex && match.leg === 1
    )
    : null
  const firstReplayMatch = currentCupPhase?.replayOnDraw && cupProgress.stageMatchIndex === 1
    ? [...state.matches].reverse().find(match =>
      match.phaseIndex === cupProgress.phaseIndex && match.phaseMatch === 1
    )
    : null
  const followUpMatch = firstLegMatch || firstReplayMatch
  const returnLegAggregate = firstLegMatch
    ? getTwoLegAggregate([firstLegMatch,{...matchForm,leg:2}])
    : null
  const cupMatchGroups = groupCupMatches(state.matches, cupFormat)
  const summary = getTeamCompetitionSummary(
    {...state, name:competition?.name},
    season?.playerCompetitionStats
  )
  const leaders = useMemo(() =>
    competition ? getCompetitionLeaders(players, season, competition.name) : null,
  [players, season, competition?.name])
  const locked = !editable || state.closed || (season?.playoff && !isSeasonPlayoff)
  const lastMatch = state.matches[state.matches.length - 1] || null
  const globalOpponentCatalog = competition?.name === 'Copa Internacional Europea' ||
    /^(UEFA|CONMEBOL)\b/i.test(competition?.name || '')
  const cupOpponents = competition?.type !== 'league'
    ? filterOpponentClubs(opponentCatalog, {
      country:season?.country,
      global:globalOpponentCatalog,
      query:matchForm.opponent,
    })
    : []

  useEffect(() => {
    if(!matchFormOpen || competition?.type === 'league' || opponentCatalog.length) return undefined
    let cancelled = false
    setOpponentCatalogLoading(true)
    setOpponentCatalogError('')
    getCatalogClubs()
      .then(clubs => {
        if(cancelled) return
        setOpponentCatalog(clubs.map(club => ({
          ...club,
          name:club.name.trim(),
          country:findCatalogLeague(club.league)?.country.name || '',
        })))
      })
      .catch(error => {
        if(!cancelled) setOpponentCatalogError(error.message || 'No se pudo cargar el catálogo de clubes')
      })
      .finally(() => {
        if(!cancelled) setOpponentCatalogLoading(false)
      })
    return () => { cancelled = true }
  },[matchFormOpen, competition?.name, competition?.type, opponentCatalog.length])

  function saveCompetitionPatch(patch){
    if(!competition || locked) return false
    return updateSeasonCompetition(career.id, season.id, competition.name, {
      ...state,
      ...patch,
      type:competition.type,
      ...(cupFormat ? {formatVersion:CUP_FORMAT_VERSION} : {}),
    })
  }

  function activateRelegatedCompetition(nextState){
    const targetName = nextState.relegatedTo
    const targetFormat = getCupFormat(targetName, season.country, season.league, competitions)
    const targetPhase = targetFormat?.phases[nextState.relegatedPhaseIndex]
    const existingTarget = season.teamCompetitions?.[targetName]
    if(!targetPhase){
      showToast(`Clasificaste a ${targetName}, pero no se pudo configurar su fase automáticamente`)
      return
    }
    if(existingTarget?.closed || existingTarget?.matches?.length){
      showToast(`Clasificaste a ${targetName}, pero ya hay un registro previo que se conservó sin cambios`)
      return
    }
    const added = updateSeasonCompetition(career.id, season.id, targetName, {
      ...existingTarget,
      type:'cup',
      matches:existingTarget?.matches || [],
      formatVersion:CUP_FORMAT_VERSION,
      stageIndex:nextState.relegatedPhaseIndex,
      stageMatchIndex:0,
      currentStage:'playing',
      currentRound:targetPhase.name,
      eliminated:false,
      result:null,
    })
    showToast(added
      ? `Clasificaste a ${targetName} · ${targetPhase.name}`
      : `Clasificaste a ${targetName}, pero no se pudo crear su registro`)
  }

  function updateStanding(field, value){
    let nextValue = field === 'position'
      ? value
      : Math.max(0, Math.floor(Number(value) || 0))
    if(['won','drawn','lost'].includes(field)){
      const otherResults = ['won','drawn','lost']
        .filter(result => result !== field)
        .reduce((total, result) => total + Number(state.standings[result] || 0), 0)
      nextValue = Math.min(nextValue, Math.max(0, summary.played - otherResults))
    }else if(field === 'played'){
      const totalResults = summary.won + summary.drawn + summary.lost
      nextValue = Math.max(nextValue, totalResults)
    }
    saveCompetitionPatch({standings:{...state.standings, [field]:nextValue}})
  }

  function updateMatch(field, value){
    setMatchForm(previous => ({...previous, [field]:value}))
  }

  function recordMatch(){
    const opponent = matchForm.opponent.trim()
    const round = cupFormat ? currentCupPhase?.name : matchForm.round.trim()
    if(!opponent || !round){
      showToast(cupFormat ? 'Indica el rival antes de registrar el partido' : 'Indica la ronda y el rival antes de registrar el partido')
      return
    }
    if(cupFormat && currentCupPhase?.mode === 'groups' && matchForm.duration !== '90'){
      showToast('Los partidos de la fase de grupos se juegan a partido único de 90 minutos')
      return
    }
    if(cupFormat && currentCupPhase?.replayOnDraw &&
      cupProgress.stageMatchIndex === 0 && matchForm.duration !== '90'){
      showToast('Esta ronda se repite si el partido termina empatado a los 90 minutos')
      return
    }
    if(matchForm.duration === 'penalties' &&
      Number(matchForm.penaltiesFor) === Number(matchForm.penaltiesAgainst)){
      showToast('El marcador de penales debe definir un ganador')
      return
    }
    if(currentCupPhase?.tieBreak === 'penalties' && matchForm.duration === '120'){
      showToast('Esta fase se define por penales directos tras los 90 minutos')
      return
    }
    if(currentCupPhase?.aggregateDrawWinner && matchForm.duration === 'penalties'){
      showToast('Este playoff se decide por posición en la liga tras la prórroga, no por penales')
      return
    }
    if(cupFormat && currentCupPhase?.mode !== 'groups' && matchForm.duration === '90'){
      const goalsFor = Number(matchForm.goalsFor || 0)
      const goalsAgainst = Number(matchForm.goalsAgainst || 0)
      const tieAfterNinety = firstLegMatch
        ? Number(firstLegMatch.goalsFor || 0) + goalsFor ===
          Number(firstLegMatch.goalsAgainst || 0) + goalsAgainst
        : goalsFor === goalsAgainst
      const firstReplayIsAllowed = currentCupPhase?.replayOnDraw &&
        cupProgress.stageMatchIndex === 0
      if(tieAfterNinety && !firstReplayIsAllowed){
        const resolution = currentCupPhase?.aggregateDrawWinner
          ? 'la prórroga y la posición en la liga'
          : currentCupPhase?.tieBreak === 'penalties'
            ? 'los penales directos'
            : 'la prórroga o los penales'
        showToast(`El empate tras los 90 minutos debe resolverse con ${resolution}`)
        return
      }
    }
    if(firstLegMatch){
      const aggregateFor = Number(firstLegMatch.goalsFor || 0) + Number(matchForm.goalsFor || 0)
      const aggregateAgainst = Number(firstLegMatch.goalsAgainst || 0) + Number(matchForm.goalsAgainst || 0)
      if(aggregateFor === aggregateAgainst && currentCupPhase?.aggregateDrawWinner &&
        matchForm.duration !== '120'){
        showToast('Tras la prórroga, el empate global lo decide la mejor posición en la liga')
        return
      }
      if(aggregateFor === aggregateAgainst && !currentCupPhase?.aggregateDrawWinner &&
        matchForm.duration === '120'){
        showToast('El empate global de esta eliminatoria se decide por penales')
        return
      }
    }
    if(matchForm.duration === 'penalties'){
      if(firstLegMatch){
        const aggregateFor = Number(firstLegMatch.goalsFor || 0) + Number(matchForm.goalsFor || 0)
        const aggregateAgainst = Number(firstLegMatch.goalsAgainst || 0) + Number(matchForm.goalsAgainst || 0)
        if(aggregateFor !== aggregateAgainst){
          showToast('Los penales solo se registran si el marcador global queda empatado')
          return
        }
      }else if(Number(matchForm.goalsFor) !== Number(matchForm.goalsAgainst)){
        showToast('El partido debe terminar empatado para registrar penales')
        return
      }
    }
    const match = {
        ...matchForm,
        id:`${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
        opponent,
        round,
        knockout:cupFormat ? currentCupPhase?.mode !== 'groups' : matchForm.knockout,
        final:cupFormat ? cupProgress.phaseIndex === cupFormat.phases.length - 1 : matchForm.final,
        goalsFor:Number(matchForm.goalsFor) || 0,
        goalsAgainst:Number(matchForm.goalsAgainst) || 0,
        penaltiesFor:Number(matchForm.penaltiesFor) || 0,
        penaltiesAgainst:Number(matchForm.penaltiesAgainst) || 0,
        playedAt:Date.now(),
      }
    const nextState = cupFormat
      ? appendFormattedCupMatch(state, match, cupFormat)
      : null
    if(!nextState){
      showToast('No se puede registrar un partido en este torneo')
      return
    }
    const saved = saveCompetitionPatch(nextState)
    if(saved){
      setMatchFormOpen(false)
      if(nextState.relegatedTo){
        activateRelegatedCompetition(nextState)
      }else{
        showToast('Resultado registrado')
      }
    }else{
      showToast('No se pudo registrar el resultado')
    }
  }

  function openNextMatch(){
    if(startPhasePromptRequired){
      setDismissedStartPrompt('')
      return
    }
    setMatchForm({...emptyMatch(''), opponent:followUpMatch?.opponent || ''})
    setShowOpponentSuggestions(!followUpMatch)
    setMatchFormOpen(true)
  }

  function chooseStartingPhase(phaseIndex){
    if(!configuredCupFormat?.startPhaseOptions?.includes(phaseIndex)) return
    const phase = configuredCupFormat.phases[phaseIndex]
    if(saveCompetitionPatch({
      startPhase:phaseIndex,
      stageIndex:phaseIndex,
      stageMatchIndex:0,
      currentStage:'playing',
      currentRound:phase.name,
    })){
      setDismissedStartPrompt('')
      showToast(`La FA Cup comenzará en ${phase.name}`)
    }else{
      showToast('No se pudo guardar la ronda inicial de la FA Cup')
    }
  }

  function advanceFromGroup(){
    const nextState = advanceCupFromGroups(state, state.groupPosition, cupFormat)
    if(!nextState){
      showToast(`Registra los ${currentCupPhase?.matches || 0} partidos y selecciona una posición válida del grupo`)
      return
    }
    if(!saveCompetitionPatch(nextState)){
      showToast('No se pudo actualizar la fase del torneo')
      return
    }
    if(nextState.relegatedTo){
      activateRelegatedCompetition(nextState)
      return
    }
    showToast(nextState.eliminated
      ? 'El equipo quedó eliminado en la fase de grupos'
      : `Clasificaste a ${cupFormat.phases[nextState.stageIndex]?.name || 'la siguiente fase'}`)
  }

  function closeCompetition(){
    if(!competition || locked) return
    if(isSeasonPlayoff && !cupProgress?.complete){
      showToast('Completa el playoff antes de finalizar la temporada')
      return
    }
    const champion = competition.type === 'league'
      ? Number(state.standings.position) === 1
      : cupFormat
        ? Boolean(state.result?.champion)
        : Boolean(lastMatch?.final && getMatchWinner(lastMatch) === true)
    const round = competition.type === 'league'
      ? 'Liga completada'
      : (lastMatch?.round || state.currentRound || 'Ronda no registrada')
    const result = {
      champion,
      round,
      finalPosition:competition.type === 'league' ? state.standings.position : '',
      lastMatch,
    }
    if(!finishCompetition(career.id, season.id, competition.name, result)){
      showToast('No se pudo finalizar el torneo')
      return
    }
    setConfirmClose(false)
    if(champion && !isSeasonPlayoff){
      const trophy = competition.type === 'league'
        ? {
          type:'league',
          name:competition.name,
          seasonId:season.id,
          finalPosition:ordinalPosition(state.standings.position),
          matchesPlayed:summary.played,
          matchesWon:summary.won,
          matchesDrawn:summary.drawn,
          matchesLost:summary.lost,
          goalsFor:summary.goalsFor,
          goalsAgainst:summary.goalsAgainst,
          points:summary.points,
        }
        : {
          type:'cup',
          name:competition.name,
          seasonId:season.id,
          finalPosition:round,
          finalRound:round,
          finalOpponent:lastMatch?.opponent || '',
          resultMode:lastMatch?.duration || '90',
          finalHomeScore:lastMatch?.goalsFor || 0,
          finalAwayScore:lastMatch?.goalsAgainst || 0,
          penaltiesHomeScore:lastMatch?.penaltiesFor || 0,
          penaltiesAwayScore:lastMatch?.penaltiesAgainst || 0,
        }
      setPendingTrophy(trophy)
    }else if(isSeasonPlayoff){
      showToast(champion
        ? 'Playoff ganado · la temporada se cerrará automáticamente'
        : 'Playoff finalizado · la temporada se cerrará automáticamente')
    }else{
      showToast(`Torneo finalizado · ${round}`)
    }
  }

  function saveTrophy(trophy){
    try{
      const added = addTrophy(career.id, trophy)
      if(!added) return 'No se pudo guardar: el trofeo ya existe o la competición no está disponible.'
      showToast('Trofeo guardado en la Vitrina')
      setPendingTrophy(null)
      return true
    }catch(error){
      return error?.name === 'QuotaExceededError'
        ? 'No hay espacio disponible en el almacenamiento del navegador. Comprime o quita imágenes grandes e inténtalo de nuevo.'
        : `No se pudo guardar el trofeo: ${error?.message || 'error de almacenamiento'}.`
    }
  }

  if(!season) return <div style={{color:'var(--muted)',padding:'12px 0'}}>Fija una temporada para consultar el rendimiento del equipo.</div>
  if(!competition) return <div style={{color:'var(--muted)',padding:'12px 0'}}>No hay competiciones disponibles para esta temporada.</div>

  return (
    <section className="team-performance">
      <div className="team-performance__competition-tabs">
        {competitions.map(item=><button
          key={item.name}
          type="button"
          className={item.name === competition.name ? 'active' : ''}
          onClick={()=>{setSelectedCompetition(item.name); setMatchFormOpen(false); setConfirmClose(false)}}
        >{item.name}{season.teamCompetitions?.[item.name]?.closed ? ' · Finalizado' : ''}</button>)}
      </div>
      {isSeasonPlayoff && <div style={{marginTop:10,padding:10,border:'1px solid rgba(255,210,122,0.28)',borderRadius:8,color:'var(--muted)'}}>
        <strong style={{color:'#ffd27a'}}>Playoff de {season.playoff.type === 'promotion' ? 'ascenso' : 'permanencia'}</strong>
        {cupProgress?.phaseIndex === 0 && <div>Rival esperado: {season.playoff.opponentPosition}.º de {season.playoff.opponentLeague}. Ingresa el club rival al cargar el partido; el finalista rival se indica manualmente.</div>}
        {season.playoff.format === 'four-team-promotion'
          ? <div>Semifinal ida y vuelta; vuelta {season.playoff.returnLegHome ? 'en casa' : 'fuera'}. Final a partido único en Wembley (Inglaterra) o sede neutral (España).</div>
          : <div>Eliminatoria ida y vuelta entre divisiones; la vuelta se juega {season.playoff.returnLegHome ? 'en casa' : 'fuera'}.</div>}
        {season.playoff.tieBreak === 'higher-seed' && <div>Si la semifinal sigue empatada tras 120 minutos, avanza el equipo mejor ubicado en la liga.</div>}
        {season.playoff.tieBreak === 'penalties' && <div>Si el global termina empatado, define por penales.</div>}
      </div>}
      {editable && !season?.playoff && competitionCatalog.some(item => !competitions.some(known => known.name === item.name)) && (
        <label className="team-performance__add-competition">
        Agregar competición en curso
        <select value="" onChange={event=>{
          const name = event.target.value
          const selected = competitionCatalog.find(item => item.name === name)
          event.target.value = ''
          if(!selected) return
          const added = updateSeasonCompetition(career.id, season.id, selected.name, {
            type:selected.type,
            ...(selected.name === 'Copa Internacional Europea' ? {formatVersion:CUP_FORMAT_VERSION,currentStage:'groups'} : {}),
            matches:[],
            standings:{position:'',played:0,won:0,drawn:0,lost:0,goalsAgainst:0,goalsForExtra:0},
          })
          if(added){
            setSelectedCompetition(selected.name)
            showToast(`${selected.name} agregada a esta temporada`)
          }
        }}>
          <option value="">Selecciona un torneo registrado</option>
          {competitionCatalog.filter(item => !competitions.some(known => known.name === item.name))
            .map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
        </label>
      )}

      <div className="team-performance__header">
        <div>
          <h4 style={{margin:'8px 0 2px'}}>{competition.name}</h4>
          <div style={{fontSize:12,color:'var(--muted)'}}>{state.closed ? 'Torneo finalizado · solo lectura' : locked ? 'Temporada de solo lectura' : 'Torneo en curso'}</div>
        </div>
        {!locked && <button
          type="button"
          disabled={state.closed || (isSeasonPlayoff && !cupProgress?.complete)}
          onClick={()=>setConfirmClose(true)}
        >Finalizar torneo</button>}
      </div>
      {startPhasePromptRequired && dismissedStartPrompt === competition.name && !locked && (
        <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',marginTop:10}}>
          <span>Elige la ronda inicial para continuar con la FA Cup.</span>
          <button type="button" onClick={()=>setDismissedStartPrompt('')}>Elegir ronda inicial</button>
        </div>
      )}

      {competition.type === 'league' ? (
        <div style={{marginTop:12}}>
          <div className="team-performance__standings">
            <label className="team-performance__field">Posición
              <input type="number" min="1" value={state.standings.position} disabled={locked} onChange={event=>updateStanding('position',event.target.value)} />
            </label>
            <label className="team-performance__field">Partidos jugados
              <input type="number" min={summary.won + summary.drawn + summary.lost} value={summary.played} disabled={locked} onChange={event=>updateStanding('played',event.target.value)} />
            </label>
            <label className="team-performance__field">Ganados
              <input type="number" min="0" max={summary.played - summary.drawn - summary.lost} value={summary.won} disabled={locked} onChange={event=>updateStanding('won',event.target.value)} />
            </label>
            <label className="team-performance__field">Empatados
              <input type="number" min="0" max={summary.played - summary.won - summary.lost} value={summary.drawn} disabled={locked} onChange={event=>updateStanding('drawn',event.target.value)} />
            </label>
            <label className="team-performance__field">Perdidos
              <input type="number" min="0" max={summary.played - summary.won - summary.drawn} value={summary.lost} disabled={locked} onChange={event=>updateStanding('lost',event.target.value)} />
            </label>
            <label className="team-performance__field">Goles a favor · jugadores
              <div className="team-performance__goal-control">
                <input type="number" value={summary.goalsFor} disabled readOnly style={{width:'auto',minWidth:0,flex:1}} />
                <button
                  type="button"
                  aria-label="Quitar un autogol rival de goles a favor"
                  title="Quitar un autogol del rival"
                  disabled={locked || summary.goalsForExtra === 0}
                  onClick={()=>updateStanding('goalsForExtra',summary.goalsForExtra - 1)}
                  style={{padding:'4px 8px',minWidth:30,margin:0}}
                >−</button>
                <button
                  type="button"
                  aria-label="Añadir un autogol rival a goles a favor"
                  title="Añadir un autogol del rival"
                  disabled={locked}
                  onClick={()=>updateStanding('goalsForExtra',summary.goalsForExtra + 1)}
                  style={{padding:'4px 8px',minWidth:30,margin:0}}
                >+</button>
              </div>
              <span style={{fontSize:11,color:'var(--muted)'}}>Autogoles del rival: {summary.goalsForExtra}</span>
            </label>
            <label className="team-performance__field">Goles en contra
              <div className="team-performance__goal-control">
                <input type="number" min="0" value={summary.goalsAgainst} disabled={locked} onChange={event=>updateStanding('goalsAgainst',event.target.value)} style={{width:'auto',minWidth:0,flex:1}} />
                <button
                  type="button"
                  aria-label="Añadir un autogol propio a goles en contra"
                  title="Añadir un autogol propio"
                  disabled={locked}
                  onClick={()=>updateStanding('goalsAgainst',summary.goalsAgainst + 1)}
                  style={{padding:'4px 8px',minWidth:30,margin:0}}
                >+</button>
              </div>
            </label>
            <label className="team-performance__field">Diferencia de goles
              <input type="text" value={summary.goalDifference} disabled readOnly />
            </label>
            <label className="team-performance__field">Puntos
              <input type="number" value={summary.points} disabled readOnly />
            </label>
          </div>
        </div>
      ) : (
        <div style={{marginTop:12}}>
          <div style={{fontSize:12,color:'var(--muted)',marginBottom:8}}>
            Fase automática según el formato de {competition.name}.
          </div>
          <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginBottom:10}}>
            <strong>{cupProgress?.complete
              ? state.currentStage === 'complete'
                ? 'Torneo completado'
                : state.relegatedTo ? `Clasificado a ${state.relegatedTo}` : 'Equipo eliminado'
              : cupProgress?.waitingForGroupPosition
                ? `${currentCupPhase.name} completada · indica tu posición`
                : currentCupPhase?.mode === 'groups'
                  ? `${currentCupPhase.name} · ${cupProgress.stageMatchIndex}/${currentCupPhase.matches} partidos`
                  : currentCupPhase?.mode === 'twoLeg'
                    ? `${currentCupPhase.name} · ${cupProgress.stageMatchIndex === 0 ? 'Ida' : 'Vuelta'}`
                    : currentCupPhase
                      ? `${currentCupPhase.name}${cupProgress.stageMatchIndex > 0 ? ' · Desempate' : ''}`
                      : 'Torneo sin fases configuradas'}</strong>
            {state.eliminated && !state.relegatedTo && <span style={{color:'#ffd27a'}}>El equipo quedó eliminado</span>}
            {!locked && !cupProgress?.complete && !cupProgress?.waitingForGroupPosition && currentCupPhase &&
              <button type="button" onClick={openNextMatch}>
                {currentCupPhase.mode === 'groups'
                  ? `Seguir · partido ${cupProgress.phaseMatchNumber}/${currentCupPhase.matches}`
                  : currentCupPhase.mode === 'twoLeg'
                    ? cupProgress.stageMatchIndex === 0 ? 'Cargar ida' : 'Cargar vuelta'
                    : cupProgress.stageMatchIndex > 0 ? 'Cargar desempate' : `Cargar ${currentCupPhase.name}`}
              </button>}
          </div>
          {cupProgress?.waitingForGroupPosition && !locked && (
            <div className="team-performance__group-position">
              <label>Posición final en el grupo
                <select
                  value={state.groupPosition || ''}
                  onChange={event=>saveCompetitionPatch({groupPosition:Number(event.target.value)})}
                >
                  <option value="">Selecciona posición</option>
                  {Array.from({length:currentCupPhase.teamCount || 4},(_,index)=>index + 1)
                    .map(position=><option key={position} value={position}>{position}.º</option>)}
                </select>
              </label>
              <button type="button" onClick={advanceFromGroup}>Confirmar posición y continuar</button>
            </div>
          )}
          {matchFormOpen && !locked && (
            <div className="team-performance__match-form">
              <label>Rival
                <input
                  value={matchForm.opponent}
                  readOnly={Boolean(followUpMatch)}
                  onFocus={()=>{if(!followUpMatch) setShowOpponentSuggestions(true)}}
                  onChange={event=>{
                    if(followUpMatch) return
                    updateMatch('opponent',event.target.value)
                    setShowOpponentSuggestions(true)
                  }}
                  placeholder={globalOpponentCatalog ? 'Buscar cualquier club' : `Buscar clubes de ${season.country}`}
                  autoComplete="off"
                />
                {opponentCatalogLoading && <span role="status">Cargando clubes…</span>}
                {opponentCatalogError && <span role="alert">{opponentCatalogError}</span>}
                {showOpponentSuggestions && !followUpMatch && matchForm.opponent.trim().length >= 2 && cupOpponents.length > 0 && (
                  <div style={{display:'grid',gap:4,maxHeight:180,overflowY:'auto',marginTop:6}}>
                    {cupOpponents.map(club=><button
                      key={club.id}
                      type="button"
                      onClick={()=>{
                        updateMatch('opponent',club.name)
                        setShowOpponentSuggestions(false)
                      }}
                      style={{textAlign:'left'}}
                    >{club.name} — {club.league}</button>)}
                  </div>
                )}
              </label>
              <label>{`Goles del equipo${scoreSuffix}`}
                <input type="number" min="0" value={matchForm.goalsFor} onChange={event=>updateMatch('goalsFor',event.target.value)} />
              </label>
              <label>{`Goles del rival${scoreSuffix}`}
                <input type="number" min="0" value={matchForm.goalsAgainst} onChange={event=>updateMatch('goalsAgainst',event.target.value)} />
              </label>
              {firstLegMatch && (
                <div style={{gridColumn:'1/-1',padding:10,border:'1px solid rgba(255,210,122,0.28)',borderRadius:8}}>
                  <strong>Marcador global provisional</strong>
                  <div>{career.name} {returnLegAggregate.goalsFor} - {returnLegAggregate.goalsAgainst} {firstLegMatch.opponent}</div>
                  <span style={{fontSize:12,color:'var(--muted)'}}>Ida: {firstLegMatch.goalsFor}-{firstLegMatch.goalsAgainst} · Vuelta: {matchForm.goalsFor}-{matchForm.goalsAgainst}</span>
                </div>
              )}
              {firstReplayMatch && <div style={{gridColumn:'1/-1',fontSize:12,color:'var(--muted)'}}>
                Rival recuperado del partido empatado: {firstReplayMatch.opponent}. La repetición no tiene marcador global.
              </div>}
              <label>Final del partido
                <select value={matchForm.duration} onChange={event=>updateMatch('duration',event.target.value)}>
                  <option value="90">90 minutos</option>
                  {currentCupPhase?.mode !== 'groups' &&
                    !(currentCupPhase?.replayOnDraw && cupProgress?.stageMatchIndex === 0) && <>
                    {!directPenaltiesPhase && <option value="120">120 minutos</option>}
                    {!currentCupPhase?.aggregateDrawWinner && <option value="penalties">
                      Penales (tras {directPenaltiesPhase ? '90' : '120'} min)
                    </option>}
                  </>}
                </select>
              </label>
              {matchForm.duration === 'penalties' && <>
                <label>Penales del equipo
                  <input type="number" min="0" value={matchForm.penaltiesFor} onChange={event=>updateMatch('penaltiesFor',event.target.value)} />
                </label>
                <label>Penales del rival
                  <input type="number" min="0" value={matchForm.penaltiesAgainst} onChange={event=>updateMatch('penaltiesAgainst',event.target.value)} />
                </label>
              </>}
              <div className="team-performance__match-actions">
                <button type="button" onClick={recordMatch}>Registrar resultado</button>
                <button type="button" onClick={()=>setMatchFormOpen(false)}>Cancelar</button>
              </div>
            </div>
          )}
          {cupMatchGroups.length > 0 && <div className="team-performance__match-groups">
            {cupMatchGroups.map((group,index)=>{
              const firstLeg = group.type === 'twoLeg' ? group.matches.find(match=>match.leg === 1) : null
              const globalScore = group.type === 'twoLeg' ? getTwoLegAggregate(group.matches) : null
              const title = group.type === 'groups'
                ? `${group.round} · ${group.matches.length} partidos`
                : group.type === 'twoLeg'
                  ? `${group.round} · Ida y vuelta`
                  : group.type === 'replay'
                    ? group.matches.some(match=>match.phaseMatch > 1)
                      ? `${group.round} · Partido y repetición`
                      : group.round
                    : ''
              return <section
                key={`${group.round}-${group.matches[0]?.id || index}`}
                className="team-performance__match-group"
              >
                {title && <strong style={{display:'block',marginBottom:8}}>{title}</strong>}
                <div className="team-performance__match-list">
                  {group.matches.map((match,matchIndex)=>{
                    const matchTitle = group.type === 'groups'
                      ? `Partido ${match.phaseMatch || matchIndex + 1}`
                      : group.type === 'twoLeg'
                        ? match.leg === 1 ? 'Ida' : 'Vuelta'
                        : group.type === 'replay'
                          ? match.phaseMatch > 1 ? 'Repetición' : 'Partido inicial'
                          : match.round
                    return <article
                      key={match.id || `${match.round}-${matchIndex}`}
                      className="team-performance__match-card"
                    >
                      <strong>{matchTitle}</strong>
                      <div>{career.name} {match.goalsFor} - {match.goalsAgainst} {match.opponent} · {match.duration === 'penalties' ? `Penales ${match.penaltiesFor}-${match.penaltiesAgainst}` : `${match.duration} min`}</div>
                    </article>
                  })}
                </div>
                {group.type === 'twoLeg' && firstLeg && globalScore && (
                  <div className="team-performance__aggregate">
                    Marcador global{globalScore.complete ? '' : ' parcial'}: {career.name} {globalScore.goalsFor} - {globalScore.goalsAgainst} {firstLeg.opponent}
                  </div>
                )}
              </section>
            })}
          </div>}
          {cupProgress?.complete && state.currentStage === 'complete' && (
            <strong style={{color:state.result?.champion ? '#ffd27a' : 'var(--muted)'}}>
              {state.result?.champion ? `¡Campeón de ${competition.name}!` : 'Copa finalizada'}
            </strong>
          )}
        </div>
      )}

      <h4 style={{margin:'20px 0 8px'}}>Rendimiento individual en {competition.name}</h4>
      <div style={{fontSize:12,color:'var(--muted)',marginBottom:8}}>
        Registra la posición oficial de cada líder en esta competición.
      </div>
      <div className="team-performance__leader-grid">
        {[
          ['Goleador',leaders.goals,'goals','goles'],
          ['Asistidor',leaders.assists,'assists','asistencias'],
          ['Más porterías a cero',leaders.cleanSheets,'cleanSheets','porterías a cero'],
        ].map(([label,leader,field,statLabel])=><LeaderCard
          key={field}
          label={label}
          leader={leader}
          field={field}
          statLabel={statLabel}
          rankField={field === 'goals' ? 'goalRank' : field === 'assists' ? 'assistRank' : 'cleanSheetRank'}
          competitionName={competition.name}
          editable={!locked}
          onUpdateCompetitionStat={updateCompetitionStat}
        />)}
      </div>

      {state.closed && <div style={{marginTop:14,padding:12,border:'1px solid rgba(255,255,255,0.07)',borderRadius:8}}>
        <strong>Resultado final: {state.result?.champion ? 'Campeón' : 'Finalizado'}</strong>
        <div>Ronda: {state.result?.round || 'No registrada'}{state.result?.finalPosition ? ` · Posición ${state.result.finalPosition}` : ''}</div>
        {state.result?.lastMatch && <div>Último partido: {state.result.lastMatch.opponent} {state.result.lastMatch.goalsFor}-{state.result.lastMatch.goalsAgainst}</div>}
      </div>}

      {startPhasePromptRequired && dismissedStartPrompt !== competition.name && !locked && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Inicio de la FA Cup</h3>
            <p>Al estar en League One, tu equipo puede entrar en Ronda 1 o directamente en Ronda 2. ¿En cuál comenzaste?</p>
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,flexWrap:'wrap'}}>
              <button type="button" onClick={()=>setDismissedStartPrompt(competition.name)}>Decidir después</button>
              {configuredCupFormat.startPhaseOptions.map(phaseIndex=>(
                <button
                  key={phaseIndex}
                  type="button"
                  onClick={()=>chooseStartingPhase(phaseIndex)}
                >Ronda {phaseIndex + 1}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {confirmClose && <div className="modal-overlay">
        <div className="modal panel">
          <h3>Finalizar {competition.name}</h3>
          <p>Este torneo quedará bloqueado para cambios. Las demás competiciones y la temporada seguirán activas.</p>
          <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
            <button type="button" onClick={()=>setConfirmClose(false)}>Cancelar</button>
            <button type="button" onClick={closeCompetition}>Confirmar y finalizar torneo</button>
          </div>
        </div>
      </div>}

      {pendingTrophy && <TrophyForm
        trophy={pendingTrophy}
        competitions={competitions}
        onClose={()=>setPendingTrophy(null)}
        onSave={saveTrophy}
      />}
    </section>
  )
}

function LeaderCard({
  label,
  leader,
  field,
  statLabel,
  rankField,
  competitionName,
  editable,
  onUpdateCompetitionStat,
}){
  return <article className="team-performance__leader-card">
    {leader ? <>
      <img src={getPlayerPhoto(leader.player)} alt={`Carta de ${leader.player.name}`} style={{width:68,height:88,objectFit:'cover',borderRadius:6}} />
      <div>
        <div style={{fontSize:12,color:'var(--muted)'}}>{label}</div>
        <strong>{leader.player.name}</strong>
        <div>{leader.stats[field]} {statLabel}</div>
        <label className="team-performance__leader-rank">
          Posición en competición
          <input
            type="number"
            min="1"
            step="1"
            value={leader.competitionRank ?? ''}
            disabled={!editable}
            onChange={event=>onUpdateCompetitionStat(
              leader.player.id,
              competitionName,
              rankField,
              event.target.value
            )}
            aria-label={`${label}: posición en ${competitionName}`}
          />
          <span>{leader.competitionRank ? `(${leader.competitionRank}.º)` : ''}</span>
        </label>
      </div>
    </> : <div style={{color:'var(--muted)'}}>{label}: sin estadísticas registradas.</div>}
  </article>
}
