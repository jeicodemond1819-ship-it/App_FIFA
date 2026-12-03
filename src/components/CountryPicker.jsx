import React, {useEffect, useMemo, useState} from 'react'
import {normalize} from '../../Bases de dato/catalogService'
import {OTHER_FIFA_NATIONALITIES, UN_MEMBER_STATES} from '../utils/countries'

export default function CountryPicker({value = '', onChange, placeholder = 'Buscar país…', includeAll = false}){
  const [query, setQuery] = useState(value)
  const [open, setOpen] = useState(false)
  const countries = useMemo(() => [
    ...(includeAll ? ['Todas'] : []),
    ...new Set([...UN_MEMBER_STATES, ...OTHER_FIFA_NATIONALITIES]),
  ], [includeAll])

  useEffect(() => setQuery(value), [value])

  const results = useMemo(() => {
    const term = normalize(query)
    return countries
      .filter(country => !term || normalize(country).includes(term))
      .slice(0, term ? 20 : 12)
  }, [countries, query])

  function select(country){
    const nextValue = country === 'Todas' ? '' : country
    setQuery(nextValue)
    setOpen(false)
    onChange(nextValue)
  }

  function handleKeyDown(event){
    if(event.key === 'Escape') setOpen(false)
    if(event.key === 'Enter' && open && results.length){
      event.preventDefault()
      select(results[0])
    }
  }

  return (
    <div className="country-picker">
      <input
        type="search"
        value={query}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && results.length > 0}
        onFocus={()=>setOpen(true)}
        onBlur={()=>setTimeout(()=>setOpen(false),120)}
        onKeyDown={handleKeyDown}
        onChange={event=>{
          setQuery(event.target.value)
          setOpen(true)
          if(!event.target.value) onChange('')
        }}
      />
      {open && results.length > 0 && (
        <ul className="country-picker__suggestions" role="listbox">
          {results.map(country=>(
            <li key={country} role="option" aria-selected={country === value}>
              <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>select(country)}>
                {country}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
