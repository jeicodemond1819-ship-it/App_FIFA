import React, { useState } from 'react'
import { formatMoneyInput, parseMoneyValue } from '../utils/format'
import CatalogClubPicker from './CatalogClubPicker'

export default function TransferModal({type='sell', player, defaultPercent=0.8, onClose, onConfirm, onRequestRelease, onRequestRetire}){
  const [club, setClub] = useState('')
  const [price, setPrice] = useState('')
  const [percent, setPercent] = useState(Math.round(defaultPercent * 100))
  const [duration, setDuration] = useState('Corto Plazo')
  const [withOption, setWithOption] = useState(false)
  const [optionPrice, setOptionPrice] = useState('')
  const [withinWindow, setWithinWindow] = useState('')

  function confirm(){
    if(!withinWindow){ alert('Indica si estás dentro o fuera del periodo de traspasos'); return }
    // basic validation
    if(!club){ alert('Introduce el club'); return }
    if(type==='sell'){
      const p = parseMoneyValue(price)
      if(isNaN(p) || p < 0){ alert('Introduce un precio válido'); return }
      const pctFraction = Number(percent||0) / 100
      onConfirm({buyerClub:club, price: p, percent: pctFraction, withinWindow})
    }else if(type==='loan' || type==='loan_in'){
      const fee = parseMoneyValue(price)
      if(isNaN(fee) || fee < 0){ alert('Introduce una cantidad válida'); return }
      const option = parseMoneyValue(optionPrice)
      if(type==='loan_in' && withOption && (isNaN(option) || option <= 0)){
        alert('Introduce el precio de la opción de compra'); return
      }
      onConfirm({club, fee, duration, loanWithOption: withOption, purchaseOptionPrice: withOption ? option : 0, withinWindow})
    }
    onClose()
  }

  const nf = new Intl.NumberFormat('es-ES')
  const displayedReceived = Math.round(parseMoneyValue(price) * (Number(percent||0)/100))

  return (
    <div className="modal-overlay">
      <div className="modal panel">
        <h3 style={{margin:0}}>{type==='sell' ? 'Vender jugador' : type==='loan_in' ? 'Traer jugador cedido' : 'Ceder jugador'}</h3>
        <div style={{display:'grid',gap:12,marginTop:12}}>
          <label style={{fontSize:13}}>Jugador
            <div style={{padding:8,background:'rgba(255,255,255,0.02)',borderRadius:6,fontWeight:700}}>{player?.name || ''}</div>
          </label>
          <label>Club{type==='loan' ? ' (cedido a)' : type==='loan_in' ? ' (cedido de)' : ''}
            <CatalogClubPicker id="transfer-club" value={club} onChange={setClub} />
          </label>
          {type==='sell' && (
            <label>Precio de venta
              <input value={price} onChange={e=>setPrice(formatMoneyInput(e.target.value))} />
            </label>
          )}
          {(type==='loan' || type==='loan_in') && (
            <label>{type==='loan_in' ? 'Coste de la cesión' : 'Coste recibido'}
              <input type="text" value={price} onChange={e=>setPrice(formatMoneyInput(e.target.value))} />
            </label>
          )}
          {(type==='loan' || type==='loan_in') && (
            <label>Duración de la cesión
              <select value={duration} onChange={e=>setDuration(e.target.value)}>
                <option>Corto Plazo</option>
                <option>1 Temporada</option>
                <option>2 Temporadas</option>
              </select>
            </label>
          )}
          {type==='loan_in' && (
            <>
              <label style={{display:'flex',alignItems:'center',gap:8}}>
                <input type="checkbox" checked={withOption} onChange={e=>setWithOption(e.target.checked)} />
                Incluir opción de compra
              </label>
              {withOption && <label>Precio de la opción de compra
                <input type="text" value={optionPrice} onChange={e=>setOptionPrice(formatMoneyInput(e.target.value))} />
              </label>}
            </>
          )}
          {type==='sell' && (
            <label>Porcentaje recibido (%)
              <input type="number" min="0" max="100" value={percent} onChange={e=>setPercent(Number(e.target.value))} />
            </label>
          )}

          <label>Periodo de traspasos
            <select value={withinWindow} onChange={e=>setWithinWindow(e.target.value)}>
              <option value="">Selecciona una opción</option>
              <option value="inside">Dentro del periodo</option>
              <option value="outside">Fuera del periodo</option>
            </select>
          </label>
          {withinWindow === 'outside' && <div style={{fontSize:12,color:'#9fb0c8'}}>La operación quedará pendiente hasta que confirmes la transferencia.</div>}

          {type==='sell' && (
            <div style={{padding:10,background:'rgba(0,0,0,0.35)',borderRadius:6,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <div style={{fontSize:12,color:'#9fb0c8'}}>Dinero que recibirá el club</div>
                <div style={{fontWeight:800,fontSize:18}}>{nf.format(displayedReceived)} €</div>
              </div>
              <div style={{fontSize:12,color:'#9fb0c8'}}>({percent}% del precio de venta)</div>
            </div>
          )}

          <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
            {type==='sell' && onRequestRelease && <button type="button" onClick={()=>onRequestRelease(player)} style={{marginRight:'auto'}}>Liberar / terminar contrato</button>}
            {type==='sell' && onRequestRetire && <button type="button" onClick={()=>onRequestRetire(player)}>Retirar</button>}
            <button onClick={onClose} style={{background:'transparent',border:'1px solid rgba(255,255,255,0.06)'}}>Cancelar</button>
            <button onClick={confirm}>{type==='sell'? 'Confirmar venta' : type==='loan_in' ? 'Confirmar cesión recibida' : 'Confirmar cesión'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
