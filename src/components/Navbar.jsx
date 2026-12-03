import React, { useRef, useState, useEffect } from 'react'
import { useCareer } from '../context/CareerContext'
import { useToast } from '../context/ToastContext'
import { formatMoneyDisplay, formatMoneyInput, parseMoneyValue } from '../utils/format'
import { getCatalogClubs, normalize, searchNationalTeams } from '../../Bases de dato/catalogService'
import { findCatalogLeague, leagueCountries } from '../utils/leagueCatalog'
import { MAX_ACADEMY_PLAYERS, MAX_SQUAD_PLAYERS } from '../utils/rosterLimits'
import { readSeasonJerseyImage } from '../utils/playerPhoto'
import PositionDistribution from './PositionDistribution'

export default function Navbar({mode = 'club', chartTab, onToggleMode}){
  const { current, updateCareer, configureNationalTeam, updateNationalTeam, resignNationalTeam } = useCareer()
  const fileRef = useRef()
  const [editingBudget, setEditingBudget] = useState(false)
  const [editingShirts, setEditingShirts] = useState(false)
  const [managerName, setManagerName] = useState('')
  const [logo, setLogo] = useState(null)
  const [manualAmount, setManualAmount] = useState('')
  const [clubType, setClubType] = useState('created')
  const [clubCountry, setClubCountry] = useState('')
  const [clubLeague, setClubLeague] = useState('')
  const [catalogClubId, setCatalogClubId] = useState('')
  const [catalogClubSearch, setCatalogClubSearch] = useState('')
  const [catalogClubs, setCatalogClubs] = useState([])
  const [catalogClubsLoading, setCatalogClubsLoading] = useState(false)
  const [catalogClubsError, setCatalogClubsError] = useState('')
  const [benchBannerVisible, setBenchBannerVisible] = useState(true)
  const [editingNational, setEditingNational] = useState(false)
  const [nationalSetupOpen, setNationalSetupOpen] = useState(false)
  const [nationalName, setNationalName] = useState('')
  const [nationalSelection, setNationalSelection] = useState(null)
  const [nationalSuggestions, setNationalSuggestions] = useState([])
  const [nationalActiveIndex, setNationalActiveIndex] = useState(-1)
  const [nationalSearching, setNationalSearching] = useState(false)
  const [nationalSearchError, setNationalSearchError] = useState('')
  const toastCtx = useToast()
  const showToast = toastCtx && toastCtx.showToast

  useEffect(()=>{
    setManagerName(current ? current.manager || '' : '')
    setLogo(current ? current.logo || null : null)
    setManualAmount('')
    setClubType(current?.clubType || 'created')
    setClubCountry(current?.clubCountry || '')
    setClubLeague(current?.clubLeague || '')
    setCatalogClubId(current?.catalogClubId ? String(current.catalogClubId) : '')
    setCatalogClubSearch('')
  },[current])

  useEffect(()=>{
    if(!editingBudget || clubType !== 'original') return undefined
    let cancelled = false
    setCatalogClubsLoading(true)
    setCatalogClubsError('')
    getCatalogClubs()
      .then(clubs => { if(!cancelled) setCatalogClubs(clubs) })
      .catch(error => { if(!cancelled) setCatalogClubsError(error.message || 'No se pudo cargar el catálogo de clubes') })
      .finally(() => { if(!cancelled) setCatalogClubsLoading(false) })
    return () => { cancelled = true }
  },[editingBudget, clubType])

  useEffect(()=>{
    if(!nationalSetupOpen || nationalName.trim().length < 2 || (nationalSelection && normalize(nationalSelection.name) === normalize(nationalName))){
      setNationalSuggestions([])
      setNationalActiveIndex(-1)
      setNationalSearching(false)
      setNationalSearchError('')
      return undefined
    }

    let cancelled = false
    setNationalSearching(true)
    setNationalSearchError('')
    const timer = setTimeout(() => {
      searchNationalTeams(nationalName)
        .then(teams => {
          if(cancelled) return
          setNationalSuggestions(teams)
          setNationalActiveIndex(teams.length ? 0 : -1)
        })
        .catch(error => {
          if(!cancelled) setNationalSearchError(error.message || 'No se pudieron buscar selecciones')
        })
        .finally(() => {
          if(!cancelled) setNationalSearching(false)
        })
    }, 160)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  },[nationalName, nationalSelection, nationalSetupOpen])

  if(!current) return <div className="navbar panel">No career loaded</div>

  const originalClubMatches = catalogClubSearch.trim().length >= 2
    ? catalogClubs.filter(club => normalize(`${club.name} ${club.league}`).includes(normalize(catalogClubSearch))).slice(0, 12)
    : []
  const isAcademyTab = chartTab === 'academy'
  const squadIsFull = (current.players || []).length >= MAX_SQUAD_PLAYERS
  const academyIsFull = (current.academyPlayers || []).length >= MAX_ACADEMY_PLAYERS

  function selectCatalogClub(club){
    const location = findCatalogLeague(club.league)
    if(!location){
      setCatalogClubsError(`No hay país y liga configurados para ${club.league}.`)
      return
    }
    setCatalogClubId(String(club.id))
    setCatalogClubSearch(`${club.name} — ${club.league}`)
    setClubCountry(location.country.name)
    setClubLeague(location.league.name)
    setCatalogClubsError('')
  }

  function saveManagerSettings(){
    if(clubType === 'created' && (!clubCountry || !clubLeague)){
      showToast && showToast('Selecciona el país y la liga del club')
      return
    }
    if(clubType === 'original' && !catalogClubId){
      showToast && showToast('Selecciona un club original del catálogo')
      return
    }
    updateCareer(current.id, {
      manager: managerName.trim() || 'Manager',
      logo,
      clubType,
      clubCountry,
      clubLeague,
      catalogClubId: clubType === 'original' ? Number(catalogClubId) : null,
    })
    setEditingBudget(false)
    showToast && showToast('Datos del manager actualizados')
  }

  function adjustBudget(direction){
    const amount = parseMoneyValue(manualAmount)
    if(!Number.isFinite(amount) || amount < 0){
      showToast && showToast('Introduce una cantidad válida')
      return
    }
    const nextBudget = direction === 'set'
      ? amount
      : Math.max(0, Number(current.budget || 0) + (direction === 'add' ? amount : -amount))
    updateCareer(current.id, {budget: nextBudget})
    setManualAmount('')
    showToast && showToast('Presupuesto actualizado')
  }

  function onLogoChange(event){
    const file = event.target.files && event.target.files[0]
    if(!file) return
    if(!file.type.startsWith('image/')){
      showToast && showToast('Selecciona una imagen válida')
      return
    }
    const reader = new FileReader()
    reader.onload = () => setLogo(reader.result)
    reader.readAsDataURL(file)
  }

  async function assignSeasonJersey(seasonId, file){
    if(!file) return
    if(!file.type.startsWith('image/')){
      showToast && showToast('Selecciona una imagen válida')
      return
    }
    try{
      const jerseyImage = await readSeasonJerseyImage(file)
      updateCareer(current.id, career => ({
        seasons:(career.seasons || []).map(season =>
          season.id === seasonId ? {...season, jerseyImage} : season
        ),
      }))
      showToast && showToast('Camiseta asignada a la temporada')
    }catch(error){
      showToast && showToast(error.message || 'No se pudo cargar la camiseta')
    }
  }

  function removeSeasonJersey(seasonId){
    updateCareer(current.id, career => ({
      seasons:(career.seasons || []).map(season => {
        if(season.id !== seasonId) return season
        const {jerseyImage, ...seasonWithoutJersey} = season
        return seasonWithoutJersey
      }),
    }))
    showToast && showToast('Camiseta retirada de la temporada')
  }

  function toggleNationalMode(){
    if(!current.nationalTeam){
      const confirmed = confirm('¿Has sido nombrado técnico de una selección nacional?')
      if(!confirmed) return
      setNationalName('')
      setNationalSelection(null)
      setNationalSetupOpen(true)
      return
    }
    onToggleMode?.()
  }

  function onNationalLogoChange(event){
    const file = event.target.files && event.target.files[0]
    if(!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => updateNationalTeam(current.id, {logo: reader.result})
    reader.readAsDataURL(file)
  }

  function saveNationalSetup(){
    if(!nationalSelection) return
    configureNationalTeam(current.id, nationalSelection)
    setNationalSetupOpen(false)
    showToast && showToast('Selección nacional activada')
    onToggleMode?.()
  }

  function handleNationalSearchKeyDown(event){
    if(event.key === 'Escape'){
      setNationalSuggestions([])
      setNationalSelection(null)
      setNationalActiveIndex(-1)
      setNationalName('')
      return
    }
    if(!nationalSuggestions.length) return
    if(event.key === 'ArrowDown'){
      event.preventDefault()
      setNationalActiveIndex(index => (index + 1) % nationalSuggestions.length)
    }else if(event.key === 'ArrowUp'){
      event.preventDefault()
      setNationalActiveIndex(index => (index - 1 + nationalSuggestions.length) % nationalSuggestions.length)
    }else if(event.key === 'Enter' && nationalActiveIndex >= 0){
      event.preventDefault()
      setNationalSelection(nationalSuggestions[nationalActiveIndex])
      setNationalName(nationalSuggestions[nationalActiveIndex].name)
      setNationalSuggestions([])
    }
  }

  return (
    <div className="navbar panel">
      <div className="navbar__content">
        <div className="navbar__career">
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            {current.logo && <img src={current.logo} alt="Escudo del equipo" style={{width:48,height:48,objectFit:'contain',borderRadius:6}} />}
            <div>
              <strong>FIFA Career Manager</strong>
              <div style={{fontSize:12,color:'#9fb0c8'}}>{current.name} — {current.manager}</div>
              {current.clubLeague && <div style={{fontSize:12,color:'#9fb0c8',marginTop:3}}>{current.clubCountry} · {current.clubLeague}</div>}
              {mode === 'club' ? <div style={{fontSize:13,color:'#e6eef8',marginTop:4}}>Presupuesto: <strong>{formatMoneyDisplay(Number(current.budget || 0))} €</strong></div> : <div style={{fontSize:13,color:'#e6eef8',marginTop:4}}>Jugadores: <strong>{current.nationalTeam?.players?.length || 0}/23</strong></div>}
            </div>
          </div>
        </div>
        {mode === 'club' && (
          <PositionDistribution
            players={isAcademyTab ? current.academyPlayers : current.players}
            title={isAcademyTab ? 'Cantera' : 'Plantilla'}
          />
        )}
        <div className="navbar__actions">
          <button onClick={() => mode === 'national' ? setEditingNational(true) : setEditingBudget(true)}>Ajustes</button>
          <button style={{marginLeft:8}} onClick={toggleNationalMode}>{mode === 'national' ? 'Club' : 'Selección'}</button>
        </div>
      </div>
      {mode === 'club' && (squadIsFull || academyIsFull) && (
        <div className="navbar__limit-alerts" role="status">
          {squadIsFull && <span>Límite de plantilla alcanzado.</span>}
          {academyIsFull && <span>Límite de cantera alcanzado.</span>}
        </div>
      )}

      {editingBudget && (
        <div className="modal-overlay">
          <div className="modal panel" style={{maxHeight:'90vh',overflowY:'auto'}}>
            <h3 style={{marginTop:0}}>Configuración de carrera</h3>
            <div style={{display:'grid',gap:12,marginTop:12}}>
              <label>Nombre del manager
                <input value={managerName} onChange={e=>setManagerName(e.target.value)} placeholder="Manager" />
              </label>

              <fieldset style={{display:'grid',gap:10,border:'1px solid rgba(255,255,255,0.08)',borderRadius:8}}>
                <legend>Club y competición</legend>
                <label>Tipo de club
                  <select value={clubType} disabled={Boolean(current.activeSeasonId)} onChange={event=>setClubType(event.target.value)}>
                    <option value="created">Club creado</option>
                    <option value="original">Club original del catálogo FIFA 22</option>
                  </select>
                </label>
                {clubType === 'created' ? (
                  <>
                    <label>País
                      <select value={clubCountry} disabled={Boolean(current.activeSeasonId)} onChange={event=>{setClubCountry(event.target.value); setClubLeague('')}}>
                        <option value="">Selecciona un país</option>
                        {leagueCountries.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
                      </select>
                    </label>
                    <label>Liga
                      <select value={clubLeague} disabled={Boolean(current.activeSeasonId) || !clubCountry} onChange={event=>setClubLeague(event.target.value)}>
                        <option value="">Selecciona una liga</option>
                        {(leagueCountries.find(item=>item.name === clubCountry)?.leagues || []).map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
                      </select>
                    </label>
                  </>
                ) : (
                  <label>Buscar club original
                    <input
                      value={catalogClubSearch || (catalogClubs.find(club=>String(club.id) === catalogClubId)?.name || '')}
                      onChange={event=>{setCatalogClubSearch(event.target.value); setCatalogClubId('')}}
                      placeholder="Escribe al menos dos letras"
                      disabled={Boolean(current.activeSeasonId)}
                    />
                    {catalogClubsLoading && <span role="status">Cargando clubes…</span>}
                    {catalogClubsError && <span role="alert">{catalogClubsError}</span>}
                    {originalClubMatches.length > 0 && (
                      <div style={{display:'grid',gap:4,maxHeight:180,overflowY:'auto',marginTop:6}}>
                        {originalClubMatches.map(club=>(
                          <button key={club.id} type="button" onClick={()=>selectCatalogClub(club)} style={{textAlign:'left'}}>
                            {club.name} — {club.league}
                          </button>
                        ))}
                      </div>
                    )}
                    {catalogClubId && <span>Asignado: {clubCountry} · {clubLeague}</span>}
                    {current.activeSeasonId && <span>El club no puede cambiar durante una temporada activa.</span>}
                  </label>
                )}
                {clubType === 'created' && current.activeSeasonId && <span>La liga activa solo cambia al terminar la temporada.</span>}
              </fieldset>

              <label>Escudo del equipo (opcional)
                <input ref={fileRef} type="file" accept="image/*" onChange={onLogoChange} />
              </label>
              {logo && (
                <div style={{display:'flex',alignItems:'center',gap:10}}>
                  <img src={logo} alt="Vista previa del escudo" style={{width:56,height:56,objectFit:'contain',borderRadius:8,background:'rgba(255,255,255,0.04)'}} />
                  <button type="button" onClick={()=>{setLogo(null); if(fileRef.current) fileRef.current.value=''}}>Quitar escudo</button>
                </div>
              )}

              <div style={{padding:10,background:'rgba(0,0,0,0.2)',borderRadius:6}}>
                <div style={{fontSize:12,color:'#9fb0c8'}}>Presupuesto actual</div>
                <strong style={{fontSize:20}}>{formatMoneyDisplay(Number(current.budget || 0))} €</strong>
                <div style={{fontSize:12,color:'#9fb0c8',marginTop:4}}>Las compras y ventas lo modifican automáticamente.</div>
              </div>

              <label>Ajuste manual de presupuesto
                <input type="text" value={manualAmount} onChange={e=>setManualAmount(formatMoneyInput(e.target.value))} placeholder="Cantidad" />
              </label>
              <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                <button type="button" onClick={()=>adjustBudget('add')}>Añadir dinero</button>
                <button type="button" onClick={()=>adjustBudget('subtract')}>Quitar dinero</button>
                <button type="button" onClick={()=>adjustBudget('set')}>Fijar presupuesto</button>
              </div>

              <button
                type="button"
                onClick={()=>{setEditingBudget(false); setEditingShirts(true)}}
              >Asignar camiseta por temporada</button>

              <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
                <button type="button" onClick={()=>setEditingBudget(false)} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
                <button type="button" onClick={saveManagerSettings}>Guardar cambios</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingShirts && (
        <div className="modal-overlay">
          <div className="modal panel season-shirts-modal">
            <h3 style={{marginTop:0}}>Asignar camiseta</h3>
            <p style={{color:'var(--muted)',fontSize:13}}>
              Cada imagen se guarda con su temporada y estará disponible en las fichas de Leyendas.
            </p>
            {(current.seasons || []).slice().reverse().length === 0
              ? <div style={{color:'var(--muted)'}}>Todavía no hay temporadas para asignar camisetas.</div>
              : <div className="season-shirts-list">
                {(current.seasons || []).slice().reverse().map(season=>(
                  <div className="season-shirts-row" key={season.id}>
                    <strong>{season.name}</strong>
                    <div className="season-shirts-row__image">
                      {season.jerseyImage
                        ? <img src={season.jerseyImage} alt={`Camiseta de ${season.name}`} />
                        : <span>Sin asignar</span>}
                    </div>
                    <label className="season-shirts-row__upload">
                      {season.jerseyImage ? 'Cambiar camiseta' : 'Cargar camiseta'}
                      <input type="file" accept="image/*" onChange={event=>{
                        const file = event.target.files?.[0]
                        if(file) assignSeasonJersey(season.id, file)
                        event.target.value = ''
                      }} />
                    </label>
                    {season.jerseyImage && (
                      <button type="button" onClick={()=>removeSeasonJersey(season.id)}>Quitar</button>
                    )}
                  </div>
                ))}
              </div>}
            <div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}>
              <button type="button" onClick={()=>setEditingShirts(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {editingNational && current.nationalTeam && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Ajustes de {current.nationalTeam.name}</h3>
            <label>Escudo de la selección<input type="file" accept="image/*" onChange={onNationalLogoChange} /></label>
            {current.nationalTeam.logo && <img src={current.nationalTeam.logo} alt="Escudo de la selección" style={{width:72,height:72,objectFit:'contain',marginTop:8}} />}
            <div style={{display:'flex',justifyContent:'space-between',gap:8,marginTop:18}}>
              <button onClick={()=>{if(confirm(`¿Estás seguro de que quieres renunciar a ${current.nationalTeam.name}?`)){resignNationalTeam(current.id); setEditingNational(false); onToggleMode?.(); showToast && showToast('Has renunciado a la selección')}}} style={{color:'#ffb0b0'}}>Renunciar a la selección</button>
              <button onClick={()=>setEditingNational(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {nationalSetupOpen && (
        <div className="modal-overlay">
          <div className="modal panel">
            <h3>Activar selección nacional</h3>
            <label>Nombre de la selección
              <input
                autoFocus
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={nationalSuggestions.length > 0}
                aria-controls="national-team-suggestions"
                value={nationalName}
                onChange={event=>{setNationalName(event.target.value); setNationalSelection(null); setNationalSuggestions([]); setNationalActiveIndex(-1)}}
                onKeyDown={handleNationalSearchKeyDown}
                placeholder="Francia"
              />
            </label>
            {nationalSearching && <div role="status">Buscando selecciones...</div>}
            {nationalSearchError && <div role="alert">{nationalSearchError}</div>}
            {!nationalSearching && !nationalSearchError && nationalName.trim().length >= 2 && !nationalSuggestions.length && !nationalSelection && <div role="status">Sin resultados.</div>}
            {nationalSuggestions.length > 0 && (
              <ul id="national-team-suggestions" role="listbox" aria-label="Selecciones FIFA 22" style={{listStyle:'none',padding:0,margin:'6px 0',display:'grid',gap:4}}>
                {nationalSuggestions.map((team,index)=>(
                  <li key={team.id} role="option" aria-selected={nationalActiveIndex === index}>
                    <button
                      type="button"
                      onMouseEnter={()=>setNationalActiveIndex(index)}
                      onClick={()=>{setNationalSelection(team); setNationalName(team.name); setNationalSuggestions([])}}
                      style={{width:'100%',textAlign:'left',background:nationalActiveIndex === index ? 'rgba(31,178,107,0.18)' : 'var(--card)'}}
                    >{team.name}</button>
                  </li>
                ))}
              </ul>
            )}
            <div style={{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}}>
              <button onClick={()=>{setNationalSetupOpen(false); setNationalSelection(null)}}>Cancelar</button>
              <button onClick={saveNationalSetup} disabled={!nationalSelection || normalize(nationalSelection.name) !== normalize(nationalName)}>Activar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
