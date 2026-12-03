import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import Pitch from './Pitch'
import { PLAYER_POSITION_GROUPS, mapFifaPosition, sortPlayersByPosition } from '../utils/playerPositions'
import { normalize } from '../../Bases de dato/catalogService'
import {getPlayerOriginLabel, getPlayerPotentialDisplay, shouldShowPlayerPotential} from '../utils/playerOrigin'
import { filterCatalog, getCatalogPlayer } from '../../Bases de dato/catalogService'
import { mapAppPositionToFifa } from '../utils/playerPositions'

function readImage(file){
  return new Promise((resolve, reject) => {
    if(!file) return resolve('')
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(file)
  })
}

function emptyTrophy(){
  return {name:'', image:'', finalOpponent:'', resultMode:'90', finalHomeScore:0, finalAwayScore:0, penaltiesHomeScore:0, penaltiesAwayScore:0, year:new Date().getFullYear()}
}

function buildPitchAdapter(career, team, clubPlayers, resolve, updateNationalTeam, nationalPitchAction){
  const data = {
    ...career,
    ...team,
    players: team.players.map(entry => ({...resolve(entry), id: entry.id, number: entry.number || '', category: entry.category || null})).filter(Boolean),
  }
  const action = name => (...args) => nationalPitchAction(career.id, name, ...args.slice(1))
  return {
    data,
    actions: {
      updateCareer: (id, patch) => updateNationalTeam(career.id, patch),
      createLineup: action('create'),
      selectLineup: action('select'),
      renameLineup: action('rename'),
      deleteLineup: action('delete'),
      updateLineupPlayer: action('update'),
      addPlayerToLineup: action('add'),
      removePlayerFromLineup: action('remove'),
      replaceLineupPlayer: action('replace'),
      clearLineup: action('clear'),
      movePlayerCategory: action('category'),
      movePlayerCategoryAt: action('categoryAt'),
      swapPlayersCategories: action('swapCategories'),
      clearStartingPlayers: action('clear'),
    },
  }
}

function saveNationalNumber(team, value, showToast, excludedId = null){
  const number = Number(value)
  if(!Number.isInteger(number) || number < 1 || number > 99){ showToast('Introduce un dorsal entre 1 y 99.'); return false }
  if(team.players.some(entry => entry.id !== excludedId && Number(entry.number) === number)){ showToast(`El dorsal ${number} ya está ocupado.`); return false }
  return true
}

export default function NationalTeam(){
  const { current, addNationalPlayer, addNationalPlayerToSelectable, exchangeNationalPlayers, editNationalPlayer, removeNationalPlayer, updateNationalTeam, nationalPitchAction, setNationalCaptains, addNationalTrophy, updateNationalTrophy, deleteNationalTrophy } = useCareer()
  const { showToast } = useToast()
  const [tab, setTab] = useState('selection')
  const [editPlayer, setEditPlayer] = useState(null)
  const [trophy, setTrophy] = useState(null)
  const [selectOpen, setSelectOpen] = useState(false)
  const [exchangeFor, setExchangeFor] = useState(null)
  const team = current?.nationalTeam
  const clubPlayers = current?.players || []

  const resolve = entry => {
    const base = entry?.sourcePlayerId
      ? clubPlayers.find(player => player.id === entry.sourcePlayerId) || null
      : entry?.player || null
    return base ? {...base, ...(entry.overrides || {})} : null
  }
  const selected = sortPlayersByPosition(
    (team?.players || []).map(entry => ({entry, player: resolve(entry)})).filter(item => item.player),
    item => item.player
  )
  const selectable = (team?.selectablePlayers || []).map(entry => ({entry, player: resolve(entry)})).filter(item => item.player)
  const groupedTrophies = useMemo(() => {
    const groups = new Map()
    ;[...(current?.nationalTrophies || [])].forEach(trophy => {
      const year = Number(trophy.year || 0)
      if(!groups.has(year)) groups.set(year, [])
      groups.get(year).push(trophy)
    })
    return [...groups.entries()].sort((a,b) => b[0] - a[0])
  }, [current?.nationalTrophies])

  if(!current || !team) return <div className="panel">Activa una Selección desde el botón superior.</div>

  function savePlayer(patch){
    if(!saveNationalNumber(team, patch.number, showToast, editPlayer.entry.id)) return
    editNationalPlayer(current.id, editPlayer.entry.id, patch)
    setEditPlayer(null)
    showToast('Jugador de Selección actualizado')
  }

  function moveToSelection(entry){
    setExchangeFor({entry, player: resolve(entry), direct: team.players.length < 23})
  }

  function saveTrophy(data){
    if(!data.name.trim() || !data.year || !data.finalOpponent.trim()) return alert('Nombre, año y rival son obligatorios')
    if(trophy.mode === 'create') addNationalTrophy(current.id, data)
    else updateNationalTrophy(current.id, trophy.data.id, data)
    setTrophy(null)
    showToast('Vitrina de Selección actualizada')
  }

  return <div>
    <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',marginBottom:14}}>
      {team.logo && <img src={team.logo} alt={`Escudo de ${team.name}`} style={{width:58,height:58,objectFit:'contain'}} />}
      <div><h2 style={{margin:0}}>{team.name.toUpperCase()}</h2><div style={{color:'var(--muted)'}}>Jugadores: {selected.length}/23</div></div>
    </div>
    <div className="tabs" style={{marginBottom:14}}>
      {[['selection','Selección'],['xi','XI'],['captains','Capitanes'],['available','Seleccionables'],['vitrina','Vitrina']].map(([key,label]) => <button key={key} className={tab === key ? 'active' : ''} onClick={()=>setTab(key)}>{label}</button>)}
    </div>

    {tab === 'selection' && <Roster selected={selected} captains={team.captains} onEdit={setEditPlayer} onRemove={entry => removeNationalPlayer(current.id, entry.id)} onOpen={()=>setSelectOpen(true)} />}
    {tab === 'available' && <Available selectable={selectable} onSelect={moveToSelection} />}
    {tab === 'xi' && <Pitch adapter={buildPitchAdapter(current, team, clubPlayers, resolve, updateNationalTeam, nationalPitchAction)} />}
    {tab === 'captains' && <NationalCaptains team={team} selected={selected} onSave={captains=>setNationalCaptains(current.id, captains)} />}
    {tab === 'vitrina' && <NationalTrophies trophies={groupedTrophies} onNew={()=>setTrophy({mode:'create', data:emptyTrophy()})} onEdit={data=>setTrophy({mode:'edit', data})} onDelete={data=>{if(confirm(`¿Eliminar ${data.name}?`)) deleteNationalTrophy(current.id, data.id)}} />}

    {selectOpen && <SelectModal team={team} clubPlayers={clubPlayers} onClose={()=>setSelectOpen(false)} onCreate={(player,number)=>{
      player = {...player, origin: player.origin || 'original'}
      const linkedClubPlayer = clubPlayers.find(clubPlayer =>
        normalize(clubPlayer.nationality) === normalize(team.name) &&
        ((player.catalogId != null && Number(clubPlayer.catalogId) === Number(player.catalogId)) ||
          normalize(clubPlayer.name) === normalize(player.name))
      )
      const playerToAdd = linkedClubPlayer || player
      const asSelectable = team.players.length >= 23
      if(!asSelectable && !saveNationalNumber(team, number, showToast)) return
      const added = asSelectable
        ? addNationalPlayerToSelectable(current.id, playerToAdd, linkedClubPlayer?.id || null)
        : addNationalPlayer(current.id, playerToAdd, linkedClubPlayer?.id || null, number)
      if(!added){showToast('El jugador ya está en la Selección'); return}
      setSelectOpen(false)
      showToast(asSelectable ? 'Jugador añadido a Seleccionables' : 'Jugador convocado')
    }} />}
    {exchangeFor && <ExchangeModal selected={selected} incoming={exchangeFor} onClose={()=>setExchangeFor(null)} onConfirm={(outgoing, number)=>{if(!saveNationalNumber(team,number,showToast,outgoing?.entry.id)) return; exchangeNationalPlayers(current.id, exchangeFor.entry.id, exchangeFor.direct ? '' : outgoing.entry.id, number); setExchangeFor(null)}} />}
    {editPlayer && <NationalPlayerForm item={editPlayer} onClose={()=>setEditPlayer(null)} onSave={savePlayer} />}
    {trophy && <NationalTrophyForm data={trophy.data} team={team} onClose={()=>setTrophy(null)} onSave={saveTrophy} />}
  </div>
}

function Roster({selected,captains,onEdit,onRemove,onOpen}){
  const positionGroups = PLAYER_POSITION_GROUPS.filter(group => group.label !== 'Otros')
  const grouped = positionGroups.map(group => ({
    ...group,
    players: selected.filter(({player}) => group.positions.includes((player.position || '').toUpperCase())),
  }))
  const knownPositions = new Set(positionGroups.flatMap(group => group.positions))
  const otherPlayers = selected.filter(({player}) => !knownPositions.has((player.position || '').toUpperCase()))
  if(otherPlayers.length) grouped.push({label:'Otros', players:otherPlayers})
  return <div>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h3>Convocados</h3><button onClick={onOpen}>Seleccionar jugador</button></div>
    {!selected.length && <div className="panel" style={{color:'var(--muted)'}}>No hay convocados.</div>}
    {grouped.map(group=><section key={group.label} className="panel" style={{display:'grid',gap:8,marginTop:8}}>
      <h4 style={{margin:0}}>{group.label} ({group.players.length})</h4>
      {group.players.map(({entry,player})=><PlayerRow key={entry.id} player={player} number={entry.number} captainRank={['first','second','third','fourth'].findIndex(slot=>captains?.[slot] === entry.id) + 1} onEdit={()=>onEdit({entry,player})} onRemove={()=>onRemove(entry)} />)}
    </section>)}
  </div>
}

function Available({selectable,onSelect}){
  return <div>
    <h3>Seleccionables</h3>
    <div className="panel">
      {!selectable.length && <div style={{color:'var(--muted)'}}>No hay jugadores pendientes de intercambio.</div>}
      {selectable.map(({entry,player})=><div key={entry.id} style={{display:'flex',justifyContent:'space-between',padding:8,borderTop:'1px solid rgba(255,255,255,.06)'}}>
        <span>{player.name} · {player.position} · {player.rating}</span>
        <button onClick={()=>onSelect(entry)}>Intercambiar</button>
      </div>)}
    </div>
  </div>
}

function PlayerRow({player,number,captainRank,onEdit,onRemove}){
  return <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:10,borderBottom:'1px solid rgba(255,255,255,.06)'}}>
    <div>
      <strong>{player.name}</strong><span className={`player-origin-badge ${getPlayerOriginLabel(player).toLowerCase()}`}>{getPlayerOriginLabel(player)}</span>
      {captainRank > 0 && <span style={{marginLeft:8,fontSize:11,color:'#ffd27a',fontWeight:800}}>C{captainRank}</span>}
      <div style={{fontSize:12,color:'var(--muted)'}}>{player.position || '-'} · {player.age || '-'} años · {player.nationality || '-'} · Secundarias: {(player.secondaryPositions || []).join(', ') || '-'}</div>
    </div>
    <div style={{display:'flex',alignItems:'center',gap:8}}>
      <span>MED {player.rating || '-'}{shouldShowPlayerPotential(player) ? ` · POT ${getPlayerPotentialDisplay(player) ?? '-'}` : ''}</span>
      <b>Dorsal {number || '-'}</b><button onClick={onEdit}>Editar</button><button onClick={onRemove}>Quitar</button>
    </div>
  </div>
}

function NationalCaptains({team, selected, onSave}){
  const slots = [{key:'first',label:'1.er capitán'},{key:'second',label:'2.º capitán'},{key:'third',label:'3.er capitán'},{key:'fourth',label:'4.º capitán'}]
  const [draft,setDraft] = useState({first:null,second:null,third:null,fourth:null,...(team.captains || {})})
  useEffect(() => setDraft({first:null,second:null,third:null,fourth:null,...(team.captains || {})}), [team.captains])
  function change(slot, value){
    setDraft(previous => {
      const next = {...previous, [slot]: value || null}
      const duplicate = slots.find(item => item.key !== slot && next[item.key] === value && value)
      if(duplicate) next[duplicate.key] = previous[slot] || null
      return next
    })
  }
  return <div className="panel" style={{maxWidth:620}}><h3 style={{marginTop:0}}>Capitanes de la selección</h3><div style={{display:'grid',gap:10}}>{slots.map(slot=><label key={slot.key} style={{display:'grid',gridTemplateColumns:'130px 1fr',gap:8,alignItems:'center'}}><span>{slot.label}</span><select aria-label={slot.label} value={draft[slot.key] || ''} onChange={event=>change(slot.key,event.target.value)}><option value="">Sin asignar</option>{selected.map(({entry,player})=><option key={entry.id} value={entry.id}>{player.name}</option>)}</select></label>)}</div><div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}><button onClick={()=>onSave(draft)}>Guardar capitanes</button></div></div>
}


function SelectModal({team,clubPlayers,onClose,onCreate}){
  const [choice,setChoice]=useState(null)
  const [original,setOriginal]=useState({name:'',age:25,rating:75,position:'',secondaryPositions:'',number:''})
  return <div className="modal-overlay"><div className="modal panel national-player-select-modal">
    <h3>Seleccionar jugador</h3>
    {choice === 'real' && <NationalPlayerCatalog
      team={team}
      excludedPlayers={[...team.players, ...team.selectablePlayers].map(entry =>
        entry.sourcePlayerId
          ? clubPlayers.find(player => player.id === entry.sourcePlayerId)
          : entry.player
      ).filter(Boolean)}
      onBack={()=>setChoice(null)}
      onClose={onClose}
      onConfirm={onCreate}
    />}
    {choice === 'real' && <div style={{display:'flex',justifyContent:'flex-end',marginTop:8}}><button onClick={onClose}>Cancelar</button></div>}
    {choice === 'original' && <div style={{display:'grid',gap:8}}>
      <h4>Crear jugador de Selección</h4>
      {[
        ['name','Nombre'],
        ['age','Edad'],
        ['rating','Media'],
        ['position','Posición'],
      ].map(([key,label])=><label key={key}>{label}
        <input type={['age','rating'].includes(key) ? 'number' : 'text'} value={original[key]} onChange={event=>setOriginal({...original,[key]:event.target.value})}/>
      </label>)}
      <label>Posiciones secundarias
        <input value={original.secondaryPositions} onChange={event=>setOriginal({...original,secondaryPositions:event.target.value})}/>
      </label>
      <label>Dorsal
        <input type="number" min="1" max="99" value={original.number} onChange={event=>setOriginal({...original,number:event.target.value})}/>
      </label>
      <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:12}}>
        <button onClick={()=>setChoice(null)}>Volver</button>
        <button onClick={onClose}>Cancelar</button>
        <button onClick={()=>onCreate({
          ...original,
          age:Number(original.age),
          rating:Number(original.rating),
          secondaryPositions:original.secondaryPositions.split(',').map(value=>value.trim()).filter(Boolean),
        },original.number)}>Seleccionar</button>
      </div>
    </div>}
    {!choice && <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button onClick={()=>setChoice('real')}>Jugador real</button>
      <button onClick={()=>setChoice('original')}>Jugador original</button>
      <button onClick={onClose}>Cancelar</button>
    </div>}
  </div></div>
}

function NationalPlayerCatalog({team,excludedPlayers,onBack,onClose,onConfirm}){
  const [form,setForm] = useState({query:'',position:'',minOvr:'',maxOvr:'',minPot:'',maxPot:''})
  const [filters,setFilters] = useState({query:'',position:'',minOvr:'',maxOvr:'',minPot:'',maxPot:''})
  const [result,setResult] = useState({items:[],total:0,page:1,pages:0})
  const [page,setPage] = useState(1)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [selected,setSelected] = useState(null)
  const [selectedLoading,setSelectedLoading] = useState(false)
  const [number,setNumber] = useState('')
  const pageSize = 12

  useEffect(()=>{
    let cancelled = false
    setLoading(true)
    setError('')
    const request = {
      ...(team.nationId == null ? {nationality:team.name} : {nationId:team.nationId}),
      ...(filters.query ? {query:filters.query} : {}),
      ...(filters.position ? {position:mapAppPositionToFifa(filters.position)} : {}),
      ...(filters.minOvr !== '' ? {minOvr:Number(filters.minOvr)} : {}),
      ...(filters.maxOvr !== '' ? {maxOvr:Number(filters.maxOvr)} : {}),
      ...(filters.minPot !== '' ? {minPot:Number(filters.minPot)} : {}),
      ...(filters.maxPot !== '' ? {maxPot:Number(filters.maxPot)} : {}),
      sortBy:'ovr',
      sortDir:'desc',
      page,
      pageSize,
    }
    filterCatalog(request)
      .then(data=>{if(!cancelled) setResult(data)})
      .catch(reason=>{if(!cancelled) setError(reason.message || 'No se pudo cargar el catálogo de la selección')})
      .finally(()=>{if(!cancelled) setLoading(false)})
    return ()=>{cancelled = true}
  },[filters,page,team.name,team.nationId])

  const visiblePlayers = result.items.filter(player=>!excludedPlayers.some(existing=>
    (existing.catalogId != null && Number(existing.catalogId) === Number(player.id)) ||
    (existing.id != null && Number(existing.id) === Number(player.id) && existing.origin === 'real') ||
    (existing.name && normalize(existing.name) === normalize(player.n))
  ))

  function applyFilters(event){
    event.preventDefault()
    if(form.minOvr && form.maxOvr && Number(form.minOvr) > Number(form.maxOvr)){
      setError('La media mínima no puede superar la máxima.')
      return
    }
    if(form.minPot && form.maxPot && Number(form.minPot) > Number(form.maxPot)){
      setError('El potencial mínimo no puede superar el máximo.')
      return
    }
    setError('')
    setFilters(form)
    setPage(1)
    setSelected(null)
  }

  async function inspectPlayer(player){
    setSelectedLoading(true)
    setError('')
    try{
      const details = await getCatalogPlayer(player.id)
      if(!details) throw new Error('No se encontró el jugador en el catálogo')
      setSelected(details)
      setNumber('')
    }catch(reason){
      setError(reason.message || 'No se pudieron cargar los datos del jugador')
    }finally{
      setSelectedLoading(false)
    }
  }

  function confirmPlayer(){
    if(team.players.length < 23 && !number){
      setError('Indica el dorsal del jugador para convocarlo.')
      return
    }
    const player = {
      id:String(selected.id),
      catalogId:selected.id,
      name:selected.name,
      age:selected.age,
      position:mapFifaPosition(selected.position),
      secondaryPositions:selected.positions.slice(1).map(mapFifaPosition),
      nationality:selected.nationality,
      rating:selected.ovr,
      potential:selected.pot,
      value:selected.marketValue ?? 0,
      photo:selected.faceUrl || null,
      origin:'real',
    }
    onConfirm(player,number)
  }

  if(selected){
    return <div className="national-catalog-detail">
      <button type="button" onClick={()=>setSelected(null)}>← Volver al catálogo</button>
      <div className="national-catalog-detail__player">
        {selected.faceUrl && <img src={selected.faceUrl} alt={`Foto de ${selected.name}`} />}
        <div>
          <div className="national-catalog-detail__nation">{team.name}</div>
          <h4>{selected.name}</h4>
          <div>{selected.positions.map(mapFifaPosition).join(' · ') || 'Posición sin especificar'} · {selected.age} años</div>
          <div>Media <strong>{selected.ovr}</strong> · Potencial <strong>{selected.pot}</strong></div>
          <div>{selected.club?.name || 'Sin club'}</div>
        </div>
      </div>
      {team.players.length < 23 && <label>Dorsal de selección
        <input type="number" min="1" max="99" value={number} onChange={event=>setNumber(event.target.value)} />
      </label>}
      {error && <div role="alert" className="catalog-search-error">{error}</div>}
      <div className="national-catalog-detail__actions">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button type="button" onClick={confirmPlayer}>{team.players.length < 23 ? 'Confirmar convocatoria' : 'Añadir a seleccionables'}</button>
      </div>
    </div>
  }

  return <div className="national-catalog">
    <div className="national-catalog__heading">
      <button type="button" onClick={onBack}>← Volver</button>
      <p>Mejores jugadores de <strong>{team.name}</strong>, ordenados por media.</p>
    </div>
    <form className="national-catalog__filters" onSubmit={applyFilters}>
      <label className="national-catalog__name">Nombre<input type="search" value={form.query} placeholder="Buscar por nombre" onChange={event=>setForm({...form,query:event.target.value})}/></label>
      <label>Posición<select value={form.position} onChange={event=>setForm({...form,position:event.target.value})}>
        <option value="">Todas</option>
        {PLAYER_POSITION_GROUPS.filter(group=>group.label!=='Otros').flatMap(group=>group.positions).map(position=><option key={position} value={position}>{position}</option>)}
      </select></label>
      <label>Media mín.<input type="number" min="1" max="99" value={form.minOvr} onChange={event=>setForm({...form,minOvr:event.target.value})}/></label>
      <label>Media máx.<input type="number" min="1" max="99" value={form.maxOvr} onChange={event=>setForm({...form,maxOvr:event.target.value})}/></label>
      <label>Potencial mín.<input type="number" min="1" max="99" value={form.minPot} onChange={event=>setForm({...form,minPot:event.target.value})}/></label>
      <label>Potencial máx.<input type="number" min="1" max="99" value={form.maxPot} onChange={event=>setForm({...form,maxPot:event.target.value})}/></label>
      <button type="submit">Aplicar filtros</button>
    </form>
    {error && <div role="alert" className="catalog-search-error">{error}</div>}
    {selectedLoading && <div role="status">Cargando datos del jugador…</div>}
    <div className="national-catalog__summary">{result.total} jugadores de {team.name}</div>
    <div className="catalog-results__table-wrap">
      <table className="catalog-results__table national-catalog__table">
        <thead><tr><th>Jugador</th><th>Posición</th><th>Media</th><th>Potencial</th><th>Edad</th><th>Club</th><th></th></tr></thead>
        <tbody>
          {visiblePlayers.map(player=><tr key={player.id}>
            <td>{player.n}</td><td>{player.pos.map(mapFifaPosition).join(' / ')}</td><td><strong>{player.o}</strong></td><td>{player.p}</td><td>{player.a}</td><td>{player.c || 'Sin club'}</td>
            <td><button type="button" onClick={()=>inspectPlayer(player)}>Ver datos</button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {!loading && !error && !visiblePlayers.length && <div role="status">No hay jugadores disponibles que coincidan con los filtros.</div>}
    {loading && <div role="status">Cargando catálogo de {team.name}…</div>}
    <div className="national-catalog__pagination">
      <button type="button" disabled={page <= 1 || loading} onClick={()=>setPage(value=>value-1)}>Anterior</button>
      <span>{result.pages ? `${page} / ${result.pages}` : '—'}</span>
      <button type="button" disabled={page >= result.pages || loading} onClick={()=>setPage(value=>value+1)}>Siguiente</button>
    </div>
  </div>
}

function ExchangeModal({selected,incoming,onClose,onConfirm}){ const [outgoing,setOutgoing]=useState(selected[0]?.entry.id || ''); const [number,setNumber]=useState(''); return <div className="modal-overlay"><div className="modal panel"><h3>{incoming.direct?'Convocar jugador':'Intercambiar jugador'}</h3><p>Entra: <strong>{incoming?.player?.name || 'jugador'}</strong></p>{!incoming.direct && <label>Sale<select value={outgoing} onChange={e=>setOutgoing(e.target.value)}>{selected.map(item=><option key={item.entry.id} value={item.entry.id}>{item.player.name} · dorsal {item.entry.number || '-'}</option>)}</select></label>}<label>Dorsal del jugador entrante<input type="number" min="1" max="99" value={number} onChange={e=>setNumber(e.target.value)}/></label><div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:12}}><button onClick={onClose}>Cancelar</button><button onClick={()=>onConfirm(incoming.direct ? null : selected.find(item=>item.entry.id===outgoing),number)}>{incoming.direct?'Seleccionar':'Intercambiar'}</button></div></div></div> }

function NationalPlayerForm({item,onClose,onSave}){ const [form,setForm]=useState({number:item.entry.number || '',age:item.player.age || '',rating:item.player.rating || ''}); return <div className="modal-overlay"><div className="modal panel"><h3>Editar jugador de Selección</h3><p>{item.player.name}. La nacionalidad, potencial y posiciones vienen del jugador original.</p><label>Media<input type="number" value={form.rating} onChange={e=>setForm({...form,rating:e.target.value})}/></label><label>Edad<input type="number" value={form.age} onChange={e=>setForm({...form,age:e.target.value})}/></label><label>Dorsal<input type="number" min="1" max="99" value={form.number} onChange={e=>setForm({...form,number:e.target.value})}/></label><div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:12}}><button onClick={onClose}>Cancelar</button><button onClick={()=>onSave(form)}>Guardar</button></div></div></div> }

function NationalTrophies({trophies,onNew,onEdit,onDelete}){
  return <div className="national-trophy-shelf">
    <div className="national-trophy-shelf__header">
      <div><h3>Vitrina internacional</h3><div style={{color:'var(--muted)'}}>🏆 Total de títulos: {trophies.reduce((total, [,items]) => total + items.length, 0)}</div></div>
      <button onClick={onNew}>Agregar trofeo</button>
    </div>
    {!trophies.length && <div className="panel" style={{marginTop:12,color:'var(--muted)'}}>Todavía no hay títulos registrados.</div>}
    {trophies.map(([year,items])=><section className="panel national-trophy-shelf__year" key={year}>
      <h3>🏆 {year}</h3>
      <div className="national-trophy-grid">{items.map(trophy=><article className="national-trophy-card" key={trophy.id}>
        <div className="national-trophy-card__actions">
          <button type="button" className="icon-btn" title="Editar trofeo" aria-label="Editar trofeo" onClick={()=>onEdit(trophy)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5ZM20.7 6.8a1 1 0 0 0 0-1.4l-2.1-2.1a1 1 0 0 0-1.4 0l-1.7 1.7 3.5 3.5 1.7-1.7Z" fill="currentColor"/></svg>
          </button>
          <button type="button" className="icon-btn" title="Eliminar trofeo" aria-label="Eliminar trofeo" onClick={()=>onDelete(trophy)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h12l-1 14H7L6 7Zm3-3h6l1 2H8l1-2ZM4 5h16v2H4V5Z" fill="currentColor"/></svg>
          </button>
        </div>
        <div className="national-trophy-card__crest">
          {trophy.selectionLogo ? <img src={trophy.selectionLogo} alt={`Escudo de ${trophy.selectionName || 'la selección'}`} /> : <span aria-hidden="true">🏆</span>}
        </div>
        <div className="national-trophy-card__body">
          <div className="national-trophy-card__nation">{trophy.selectionName || 'Selección no registrada'}</div>
          <h4>{trophy.name}</h4>
          <div className="national-trophy-card__match">Final contra {trophy.finalOpponent || '—'}</div>
          <div className="national-trophy-card__result">{trophy.resultMode === 'penalties'
            ? `${trophy.finalHomeScore} - ${trophy.finalAwayScore} · Penales ${trophy.penaltiesHomeScore} - ${trophy.penaltiesAwayScore}`
            : `${trophy.finalHomeScore} - ${trophy.finalAwayScore} (${trophy.resultMode}')`}</div>
        </div>
        {trophy.image && <img className="national-trophy-card__trophy" src={trophy.image} alt={`Trofeo ${trophy.name}`} />}
      </article>)}</div>
    </section>)}
  </div>
}

function NationalTrophyForm({data,team,onClose,onSave}){
  const [form,setForm]=useState({...data,selectionName:data.selectionName || team.name,selectionLogo:data.selectionLogo || team.logo || ''})
  const set=(key,value)=>setForm(prev=>({...prev,[key]:value}))
  async function image(e){
    try{set('image',await readImage(e.target.files?.[0]))}
    catch{alert('No se pudo cargar la imagen del trofeo')}
  }
  async function crest(e){
    try{set('selectionLogo',await readImage(e.target.files?.[0]))}
    catch{alert('No se pudo cargar el escudo de la selección')}
  }
  return <div className="modal-overlay"><div className="modal panel national-trophy-form">
    <h3>{data.id?'Editar trofeo':'Agregar trofeo de Selección'}</h3>
    <div className="national-trophy-form__fields">
      <label>Selección
        <input value={form.selectionName} readOnly />
      </label>
      <label>Escudo de la selección<input type="file" accept="image/*" onChange={crest}/></label>
      {form.selectionLogo && <img className="national-trophy-form__crest" src={form.selectionLogo} alt={`Vista previa del escudo de ${form.selectionName}`} />}
      <label>Nombre de la copa<input value={form.name} onChange={e=>set('name',e.target.value)}/></label>
      <label>Rival de la final<input value={form.finalOpponent} onChange={e=>set('finalOpponent',e.target.value)}/></label>
      <label>Final<select value={form.resultMode} onChange={e=>set('resultMode',e.target.value)}><option value="90">90 minutos</option><option value="120">120 minutos</option><option value="penalties">Penales</option></select></label>
      <div className="national-trophy-form__score">
        <label>{form.resultMode==='penalties'?'Tras 120 min.':'Resultado final'}<input type="number" min="0" value={form.finalHomeScore} onChange={e=>set('finalHomeScore',Number(e.target.value))}/></label>
        <label>Rival<input type="number" min="0" value={form.finalAwayScore} onChange={e=>set('finalAwayScore',Number(e.target.value))}/></label>
      </div>
      {form.resultMode==='penalties'&&<div className="national-trophy-form__score">
        <label>Penales de la selección<input type="number" min="0" value={form.penaltiesHomeScore} onChange={e=>set('penaltiesHomeScore',Number(e.target.value))}/></label>
        <label>Penales del rival<input type="number" min="0" value={form.penaltiesAwayScore} onChange={e=>set('penaltiesAwayScore',Number(e.target.value))}/></label>
      </div>}
      <label>Año<input type="number" min="1900" value={form.year} onChange={e=>set('year',e.target.value)}/></label>
      <label>Imagen del trofeo<input type="file" accept="image/*" onChange={image}/></label>
      {form.image && <img className="national-trophy-form__image" src={form.image} alt="Vista previa del trofeo"/>}
    </div>
    <div className="national-trophy-form__actions"><button onClick={onClose}>Cancelar</button><button onClick={()=>onSave(form)}>Guardar</button></div>
  </div></div>
}
