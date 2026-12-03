import React, { useEffect, useState } from 'react'
import { getCatalogClubs, normalize } from '../../Bases de dato/catalogService'

export default function CatalogClubPicker({id, value, onChange, placeholder='Buscar club del catálogo...'}){
  const [clubs, setClubs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    getCatalogClubs()
      .then(items => {
        if(!cancelled) setClubs(items)
      })
      .catch(reason => {
        if(!cancelled) setError(reason.message || 'No se pudo cargar el catálogo de clubes')
      })
      .finally(() => {
        if(!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  const query = normalize(value)
  const suggestions = query.length < 2
    ? []
    : clubs
      .map(club => ({
        ...club,
        displayName: normalize(club.name) === normalize("M'gladbach")
          ? 'Borussia Mönchengladbach'
          : club.name,
      }))
      .filter(club => normalize(`${club.name} ${club.displayName} ${club.league}`).includes(query))
      .sort((first, second) =>
        Number(!normalize(first.displayName).startsWith(query)) -
          Number(!normalize(second.displayName).startsWith(query)) ||
        first.displayName.localeCompare(second.displayName)
      )
      .slice(0, 10)

  function selectClub(clubName){
    onChange(clubName)
    setOpen(false)
  }

  function handleKeyDown(event){
    if(event.key === 'Escape') setOpen(false)
    if(event.key === 'Enter' && open && suggestions.length){
      event.preventDefault()
      selectClub(suggestions[0].name)
    }
  }

  return (
    <>
      <div className="country-picker">
        <input
          type="search"
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={`${id}-suggestions`}
          onFocus={()=>setOpen(true)}
          onBlur={()=>setTimeout(()=>setOpen(false),120)}
          onKeyDown={handleKeyDown}
          onChange={event=>{onChange(event.target.value); setOpen(true)}}
        />
        {open && suggestions.length > 0 && (
          <ul id={`${id}-suggestions`} className="country-picker__suggestions" role="listbox" aria-label="Clubes del catálogo">
            {suggestions.map(club=>(
              <li key={club.id} role="option" aria-selected={club.displayName === value}>
                <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>selectClub(club.displayName)}>
                  {club.displayName}{club.league ? ` · ${club.league}` : ''}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {loading && <div role="status" style={{fontSize:12,color:'#9fb0c8',marginTop:4}}>Cargando catálogo de clubes...</div>}
      {error && <div role="alert" style={{fontSize:12,color:'#ffb0b0',marginTop:4}}>{error}</div>}
      {!loading && !error && query.length >= 2 && open && !suggestions.length && (
        <div role="status" style={{fontSize:12,color:'#9fb0c8',marginTop:4}}>No hay coincidencias; puedes introducir el club manualmente.</div>
      )}
    </>
  )
}
