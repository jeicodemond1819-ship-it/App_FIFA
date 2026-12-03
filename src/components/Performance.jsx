import React, { useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import { findCountry, getClubCompetitions, leagueCountries } from '../utils/leagueCatalog'
import {
  aggregateCompetitionStats,
  getPlayerCompetitionStats,
  getSeasonQualifiedCompetitions,
  isOfficialCompetition,
  normalizeCompetitionStats,
  sortCompetitionsForPerformance,
} from '../utils/performanceStats'
import TeamPerformance from './TeamPerformance'

const positionOrder = ['POR','LI','DFC','LD','CAI','CAD','MCD','MC','MCO','MI','MD','EI','ED','SD','DC']
const internationalCompetition = name => /^(UEFA|CONMEBOL)\b/i.test(name || '')

export default function Performance(){
  const { current, updateCareer, startSeason, finishSeason, updateSeasonCompetition, finishCompetition, addTrophy } = useCareer()
  const { showToast } = useToast()
  const [selectedSeasonId, setSelectedSeasonId] = useState('current')
  const [activeSection, setActiveSection] = useState('players')
  const [seasonName, setSeasonName] = useState(() => {
    const year = new Date().getFullYear()
    return `${year}/${String(year + 1).slice(-2)}`
  })
  const [setupCountry, setSetupCountry] = useState(current?.clubCountry || '')
  const [setupLeague, setSetupLeague] = useState(current?.clubLeague || '')
  const [expandedPlayerId, setExpandedPlayerId] = useState(null)
  const [sort, setSort] = useState({key:'position', direction:1})

  React.useEffect(() => {
    setSetupCountry(current?.clubCountry || '')
    setSetupLeague(current?.clubLeague || '')
  }, [current?.id, current?.clubCountry, current?.clubLeague])

  React.useEffect(() => {
    if(!current?.id || !current.activeSeasonId) return
    const season = (current.seasons || []).find(item => item.id === current.activeSeasonId)
    const playoff = season?.playoff
    if(!playoff || !season.teamCompetitions?.[playoff.competitionName]?.closed) return
    if(finishSeason(current.id, season.id) === 'finished'){
      setSelectedSeasonId('current')
      setExpandedPlayerId(null)
      showToast('Playoff resuelto. Se inició automáticamente la siguiente temporada.')
    }
  }, [current?.id, current?.activeSeasonId, current?.seasons, finishSeason, showToast])

  if(!current) return null

  const seasons = current.seasons || []
  const activeSeason = seasons.find(season => season.id === current.activeSeasonId && !season.completed)
  const selectedSeason = selectedSeasonId === 'current'
    ? activeSeason
    : seasons.find(season => season.id === selectedSeasonId)
  const qualifiedCompetitions = selectedSeason
    ? getSeasonQualifiedCompetitions(selectedSeason, seasons, current.trophies || [])
    : []
  const isCurrentSeason = selectedSeasonId === 'current' && Boolean(activeSeason)
  const editable = isCurrentSeason
  const players = isCurrentSeason
    ? (current.players || [])
    : selectedSeason ? (selectedSeason.players || []) : (current.players || [])
  const selectedCountry = setupCountry || current.clubCountry || ''
  const country = findCountry(selectedCountry)
  const availableLeagues = country?.leagues || []
  const selectedLeague = isCurrentSeason ? activeSeason.league : selectedSeason?.league || current.clubLeague
  const leagueCountry = isCurrentSeason ? activeSeason.country : selectedSeason?.country || current.clubCountry
  const clubCompetitionCatalog = selectedSeason
    ? getClubCompetitions(leagueCountry, selectedLeague, qualifiedCompetitions)
      .filter(competition => isOfficialCompetition(competition.name))
    : []
  const competitionCatalog = selectedSeason ? [
    ...clubCompetitionCatalog,
    ...qualifiedCompetitions
      .filter(name => internationalCompetition(name) &&
        !clubCompetitionCatalog.some(item => item.name === name))
      .map(name => ({name,type:'cup',requirement:'Clasificación obtenida al finalizar la temporada anterior.'})),
    {name:'Copa Internacional Europea',type:'cup'},
  ] : []
  const competitions = selectedSeason ? (() => {
    const savedNames = new Set([
      ...Object.keys(selectedSeason.teamCompetitions || {}),
      ...Object.values(selectedSeason.playerCompetitionStats || {}).flatMap(stats => Object.keys(stats || {})),
    ])
    const available = competitionCatalog.filter(competition =>
      (isOfficialCompetition(competition.name) || competition.name === 'Copa Internacional Europea') &&
      (!internationalCompetition(competition.name) ||
        competition.name === selectedSeason.qualifiedEuropeanCompetition ||
        qualifiedCompetitions.includes(competition.name) ||
        savedNames.has(competition.name))
    )
    savedNames.forEach(name => {
      if(name === 'Registro anterior' || available.some(competition => competition.name === name)) return
      available.push({name, type:name === selectedLeague ? 'league' : 'cup'})
    })
    return sortCompetitionsForPerformance(available, selectedSeason.country, selectedSeason.league)
  })() : []

  function getStats(player){
    return aggregateCompetitionStats(getPlayerCompetitionStats(selectedSeason, player.id))
  }

  function setSortKey(key){
    setSort(previous => previous.key === key
      ? {...previous, direction: previous.direction * -1}
      : {key, direction:1}
    )
  }

  function getSortValue(player, key){
    const performance = getStats(player)
    if(key === 'position'){
      const position = (player.position || '').toUpperCase()
      const index = positionOrder.indexOf(position)
      return index === -1 ? positionOrder.length : index
    }
    if(key === 'name') return (player.name || '').toLocaleLowerCase()
    if(key === 'change') return Number(player.rating || 0) - Number(player.initialRating ?? player.rating ?? 0)
    if(key === 'rating') return Number(player.rating || 0)
    if(key === 'matches') return performance.matches
    if(key === 'goals') return performance.goals
    if(key === 'assists') return performance.assists
    if(key === 'cleanSheets') return performance.cleanSheets
    if(key === 'averageRating') return performance.averageRating
    return 0
  }

  const orderedPlayers = players.slice().sort((first, second) => {
    const firstValue = getSortValue(first, sort.key)
    const secondValue = getSortValue(second, sort.key)
    if(firstValue < secondValue) return -1 * sort.direction
    if(firstValue > secondValue) return 1 * sort.direction
    return (first.name || '').localeCompare(second.name || '')
  })

  function updateCompetitionStat(playerId, competitionName, field, value){
    if(!editable || activeSeason?.teamCompetitions?.[competitionName]?.closed) return
    const parsed = Number(value || 0)
    let normalizedValue = field === 'averageRating'
      ? Math.max(0, Math.min(10, Number.isFinite(parsed) ? parsed : 0))
      : Math.max(0, Math.floor(Number.isFinite(parsed) ? parsed : 0))
    const existing = getPlayerCompetitionStats(activeSeason, playerId)
    if(field === 'cleanSheets'){
      normalizedValue = Math.min(
        normalizedValue,
        normalizeCompetitionStats(existing[competitionName]).matches
      )
    }
    const nextStats = {
      ...existing,
      [competitionName]: normalizeCompetitionStats({
        ...existing[competitionName],
        [field]:normalizedValue,
      }),
    }
    updateCareer(current.id, {
      seasons: seasons.map(season => season.id === activeSeason.id
        ? { ...season, playerCompetitionStats:{
          ...(season.playerCompetitionStats || {}),
          [playerId]:nextStats,
        }}
        : season
      ),
    })
  }

  function getCompetitionStatsForRow(playerStats, competitionName){
    if(competitionName === 'Copa Internacional Europea'){
      return playerStats['Copa Internacional Europea'] || playerStats.Amistosos || {}
    }
    return playerStats[competitionName]
  }

  function resetAll(){
    if(!editable || !confirm('¿Restablecer las estadísticas de las competiciones abiertas? Los torneos finalizados, la media inicial y las temporadas anteriores no cambiarán.')) return
    const closedCompetitions = new Set(Object.entries(activeSeason?.teamCompetitions || {})
      .filter(([, competition]) => competition.closed)
      .map(([name]) => name))
    updateCareer(current.id, {
      seasons: seasons.map(season => season.id === activeSeason.id
        ? {...season, playerCompetitionStats:Object.fromEntries(
          Object.entries(season.playerCompetitionStats || {}).map(([playerId, playerStats]) => [
            playerId,
            Object.fromEntries(Object.entries(playerStats || {}).filter(([name]) => closedCompetitions.has(name))),
          ])
        )}
        : season
      ),
    })
    showToast('Estadísticas de la temporada restablecidas')
  }

  function handleStartSeason(){
    const name = seasonName.trim()
    if(!/^\d{4}\/\d{2}$/.test(name)){
      alert('Usa el formato de temporada AAAA/AA, por ejemplo 2024/25.')
      return
    }
    const countryName = setupCountry || current.clubCountry
    const leagueName = setupLeague || current.clubLeague
    if(!countryName || !leagueName){
      alert('Selecciona el país y la liga de tu club en Ajustes o aquí mismo.')
      return
    }
    if(startSeason(current.id, name, countryName, leagueName)){
      setSelectedSeasonId('current')
      showToast('Liga y temporada fijadas')
    }
    setSeasonName('')
  }

  function handleFinishSeason(){
    if(!activeSeason || !confirm(`¿Seguro que quieres terminar la temporada ${activeSeason.name}? La posición final determinará automáticamente el ascenso o descenso.`)) return
    const result = finishSeason(current.id, activeSeason.id)
    if(result === 'playoff_started'){
      setSelectedSeasonId('current')
      setActiveSection('team')
      showToast(`Puesto ${activeSeason.teamCompetitions?.[activeSeason.league]?.standings?.position || ''} · registra el playoff para decidir el ascenso o la permanencia`)
    }else if(result === 'playoff_pending'){
      setSelectedSeasonId('current')
      setActiveSection('team')
      showToast('Termina y finaliza el playoff antes de cerrar la temporada')
    }else if(result === 'finished'){
      setSelectedSeasonId('current')
      setExpandedPlayerId(null)
      showToast('Temporada terminada. Se inició automáticamente la siguiente según la clasificación.')
    }
  }

  function SortHeader({label, sortKey}){
    const active = sort.key === sortKey
    return (
      <button
        type="button"
        onClick={() => setSortKey(sortKey)}
        style={{background:'transparent',color:'inherit',padding:4,borderRadius:4,fontWeight:800}}
        title={`Ordenar ${label}`}
      >
        {label}{active ? (sort.direction === 1 ? ' ↑' : ' ↓') : ''}
      </button>
    )
  }

  function getCompetitionNames(player){
    const playerStats = getPlayerCompetitionStats(selectedSeason, player.id)
    const names = competitions.map(competition => competition.name)
    Object.keys(playerStats).forEach(name => {
      if(name !== 'Copa Internacional Europea' && name !== 'Amistosos' &&
        isOfficialCompetition(name) && !names.includes(name)) names.push(name)
    })
    return sortCompetitionsForPerformance(names.map(name => ({name})), selectedSeason?.country, selectedSeason?.league)
      .map(competition => competition.name)
  }

  function formatRating(value){
    return Number(value || 0).toLocaleString('es-ES', {maximumFractionDigits:2})
  }

  return (
    <div className="panel performance-view">
      <div className="performance-view__header">
        <h3>Rendimiento</h3>
        <div className="performance-view__actions">
          <select value={selectedSeasonId} onChange={event=>{setSelectedSeasonId(event.target.value); setExpandedPlayerId(null)}} aria-label="Temporada">
            <option value="current">{activeSeason ? `Temporada actual · ${activeSeason.name}` : 'Temporada actual'}</option>
            {seasons.filter(season => season.completed).slice().reverse().map(season => <option key={season.id} value={season.id}>{season.name}</option>)}
          </select>
          {editable && <>
            <button onClick={handleFinishSeason}>Terminar temporada</button>
            <button onClick={resetAll} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)',color:'var(--muted)',padding:'6px 10px',borderRadius:8}}>Restablecer estadísticas</button>
          </>}
        </div>
      </div>
      <div className="performance-view__tabs">
        <button type="button" className={activeSection === 'players' ? 'active' : ''} onClick={()=>setActiveSection('players')}>Jugadores</button>
        <button type="button" className={activeSection === 'team' ? 'active' : ''} onClick={()=>setActiveSection('team')}>Equipo</button>
      </div>
      {selectedSeason && <p className="performance-view__season-note">
        {selectedSeason.completed ? `Histórico fijo: ${selectedSeason.name}. Liga: ${selectedSeason.league || 'no registrada'} · ${selectedSeason.country || 'país no registrado'}. Incluye jugadores que ya no pertenecen a la plantilla actual.` : `Temporada fijada: ${selectedSeason.name} · ${selectedSeason.league}, ${selectedSeason.country}.`}
      </p>}
      {!selectedSeason && selectedSeasonId === 'current' && (
        <section className="performance-view__setup">
          <strong>Fija la liga y la temporada para comenzar el seguimiento</strong>
          <label>País del club
            <select value={selectedCountry} onChange={event=>{setSetupCountry(event.target.value); setSetupLeague('')}}>
              <option value="">Selecciona un país</option>
              {leagueCountries.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label>Liga
            <select value={setupLeague} onChange={event=>setSetupLeague(event.target.value)} disabled={!country}>
              <option value="">Selecciona una liga</option>
              {availableLeagues.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label>Temporada (AAAA/AA)
            <input value={seasonName} onChange={event=>setSeasonName(event.target.value)} placeholder="2024/25" aria-label="Temporada" />
          </label>
          <div><button onClick={handleStartSeason}>Fijar liga y comenzar</button></div>
        </section>
      )}
      {selectedSeason?.completed && <p style={{color:'var(--muted)',margin:'4px 0 12px'}}>Esta temporada está terminada y sus datos son de solo lectura.</p>}
      {activeSection === 'team' ? <TeamPerformance
        career={current}
        season={selectedSeason}
        players={players}
        competitions={competitions}
        competitionCatalog={competitionCatalog}
        editable={editable}
        updateSeasonCompetition={updateSeasonCompetition}
        finishCompetition={finishCompetition}
        addTrophy={addTrophy}
        updateCompetitionStat={updateCompetitionStat}
      /> : ((!selectedSeason && selectedSeasonId === 'current') || players.length === 0 ? (
        <div style={{color:'var(--muted)',padding:'12px 0'}}>No hay datos de rendimiento para mostrar.</div>
      ) : <div className="performance-table-wrap">
        <table className="performance-table">
          <thead>
            <tr style={{textAlign:'center'}}>
              <th aria-label="Desglose" />
              <th><SortHeader label="Pos." sortKey="position" /></th>
              <th><SortHeader label="Nombre" sortKey="name" /></th>
              <th><SortHeader label="MED" sortKey="rating" /></th>
              <th><SortHeader label="Cambio de MED" sortKey="change" /></th>
              <th><SortHeader label="Partidos" sortKey="matches" /></th>
              <th><SortHeader label="Goles" sortKey="goals" /></th>
              <th><SortHeader label="Asist." sortKey="assists" /></th>
              <th><SortHeader label="PC" sortKey="cleanSheets" /></th>
              <th><SortHeader label="Val. prom." sortKey="averageRating" /></th>
            </tr>
          </thead>
          <tbody>
            {orderedPlayers.map(player=>{
              const stats = getStats(player)
              const initialRating = Number(player.initialRating ?? player.rating ?? 0)
              const rating = Number(player.rating || 0)
              const change = rating - initialRating
              const isExpanded = expandedPlayerId === player.id
              const playerStats = getPlayerCompetitionStats(selectedSeason, player.id)
              return <React.Fragment key={player.id}>
                <tr style={{borderTop:'1px solid rgba(255,255,255,0.07)'}}>
                  <td style={{padding:6,textAlign:'center'}}>
                    <button
                      type="button"
                      aria-label={`${isExpanded ? 'Ocultar' : 'Mostrar'} competiciones de ${player.name}`}
                      aria-expanded={isExpanded}
                      onClick={()=>setExpandedPlayerId(isExpanded ? null : player.id)}
                      style={{padding:'4px 9px',minWidth:32}}
                    >{isExpanded ? '−' : '+'}</button>
                  </td>
                  <td style={{padding:8,textAlign:'center',fontWeight:800}}>{player.position || '-'}</td>
                  <td style={{padding:8,textAlign:'center',fontWeight:700}}>{player.name}</td>
                  <td style={{padding:8,textAlign:'center',fontWeight:800}}>{rating}</td>
                  <td style={{padding:8,textAlign:'center',fontWeight:800}}>{change >= 0 ? `+${change}` : change}</td>
                  <td style={{padding:8,textAlign:'center'}}>{stats.matches}</td>
                  <td style={{padding:8,textAlign:'center'}}>{stats.goals}</td>
                  <td style={{padding:8,textAlign:'center'}}>{stats.assists}</td>
                  <td style={{padding:8,textAlign:'center'}}>{stats.cleanSheets}</td>
                  <td style={{padding:8,textAlign:'center'}}>{formatRating(stats.averageRating)}</td>
                </tr>
                {isExpanded && <tr>
                  <td colSpan={10} style={{padding:'8px 12px 14px',background:'rgba(255,255,255,0.015)'}}>
                    <div style={{fontWeight:800,marginBottom:8}}>Estadísticas por competición · {player.name}</div>
                    <div className="performance-detail-wrap">
                      <table className="performance-detail-table">
                        <thead>
                          <tr style={{textAlign:'center',color:'var(--muted)'}}>
                            <th style={{textAlign:'left',padding:6}}>Competición</th>
                            <th style={{padding:6}}>PJ</th><th style={{padding:6}}>Goles</th>
                            <th style={{padding:6}}>Asist.</th><th style={{padding:6}}>PC</th>
                            <th style={{padding:6}}>Valoración</th>
                          </tr>
                        </thead>
                        <tbody>
                          {getCompetitionNames(player).map(competitionName=>{
                            const competitionStats = normalizeCompetitionStats(getCompetitionStatsForRow(playerStats, competitionName))
                            const isLegacy = competitionName === 'Registro anterior'
                            const isSeparateCompetition = competitionName === 'Copa Internacional Europea'
                            return <React.Fragment key={competitionName}>
                              {isSeparateCompetition && <tr>
                                <td colSpan={6} style={{padding:'18px 6px 6px'}}>
                                  <div style={{borderTop:'2px solid rgba(255,210,122,0.35)',paddingTop:12,display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
                                    <strong style={{color:'#ffd27a'}}>Copa Internacional Europea</strong>
                                    <span style={{fontSize:12,color:'var(--muted)'}}>Competición independiente · no incluida en los totales oficiales</span>
                                  </div>
                                </td>
                              </tr>}
                              <tr style={{borderTop:'1px solid rgba(255,255,255,0.05)'}}>
                                <td style={{padding:6}}>{isSeparateCompetition ? 'Copa Internacional Europea' : competitionName}{isLegacy && <span style={{fontSize:11,color:'var(--muted)'}}> · datos migrados</span>}</td>
                                {[
                                  ['matches','Partidos'],
                                  ['goals','Goles'],
                                  ['assists','Asistencias'],
                                  ['cleanSheets','Porterías a cero'],
                                  ['averageRating','Valoración'],
                                ].map(([field,label])=><td key={field} style={{padding:5,textAlign:'center'}}>
                                  <input
                                    type="number"
                                    min="0"
                                    max={field === 'cleanSheets'
                                      ? competitionStats.matches
                                      : field === 'averageRating' ? '10' : undefined}
                                    step={field === 'averageRating' ? '0.1' : '1'}
                                    disabled={!editable || Boolean(selectedSeason?.teamCompetitions?.[competitionName]?.closed)}
                                    value={competitionStats[field] ?? ''}
                                    onChange={event=>updateCompetitionStat(player.id, competitionName, field, event.target.value)}
                                    aria-label={`${label} de ${player.name} en ${competitionName}`}
                                    style={{width:72,padding:5,textAlign:'center'}}
                                  />
                                </td>)}
                              </tr>
                            </React.Fragment>
                          })}
                        </tbody>
                      </table>
                    </div>
                  </td>
                </tr>}
              </React.Fragment>
            })}
          </tbody>
        </table>
      </div>)}

    </div>
  )
}
