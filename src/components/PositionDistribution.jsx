import React from 'react'
import { mapFifaPosition } from '../utils/playerPositions'

const POSITION_GROUPS = [
  {label:'Porteros', code:'POR', color:'#87CEEB', positions:['POR']},
  {label:'Defensas', code:'DEF', color:'#FFD700', positions:['CAI','LI','DFC','LD','CAD']},
  {label:'Mediocampistas', code:'MED', color:'#00FF00', positions:['MCD','MI','MC','MD','MCO']},
  {label:'Delanteros', code:'DEL', color:'#FF0000', positions:['SD','EI','ED','DC']},
]

const OTHER_COLOR = '#7b8798'
const RADIUS = 34
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function getPositionCounts(players){
  const counts = POSITION_GROUPS.map(group => ({...group, count:0}))
  let otherCount = 0

  for(const player of players || []){
    const position = mapFifaPosition(String(player?.position || '').trim())
    const group = counts.find(item => item.positions.includes(position))
    if(group) group.count += 1
    else otherCount += 1
  }

  return {groups:counts, otherCount, total:counts.reduce((sum, group) => sum + group.count, 0) + otherCount}
}

function DonutChart({players, title}){
  const {groups, otherCount, total} = getPositionCounts(players)
  const segments = [
    ...groups.map(group => ({...group})),
    ...(otherCount ? [{label:'Otros', code:'OTR', color:OTHER_COLOR, count:otherCount}] : []),
  ]
  let offset = 0

  return (
    <section className="position-distribution position-distribution--compact" aria-label={`${title}: ${total} jugadores`}>
      <div className="position-distribution__label">{title}</div>
      <div className="position-distribution__content">
        <svg className="position-distribution__chart" viewBox="0 0 100 100" role="img" aria-label={`Distribución posicional de ${title}`}>
          <title>{`Distribución por posición: ${title}`}</title>
          <circle className="position-distribution__track" cx="50" cy="50" r={RADIUS} />
          {total > 0 && segments.map(segment => {
            if(!segment.count) return null
            const percentage = segment.count / total
            const dashLength = percentage * CIRCUMFERENCE
            const circle = (
              <circle
                key={segment.code}
                cx="50"
                cy="50"
                r={RADIUS}
                fill="none"
                stroke={segment.color}
                strokeWidth="13"
                strokeDasharray={`${dashLength} ${CIRCUMFERENCE - dashLength}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 50 50)"
              />
            )
            offset += dashLength
            return circle
          })}
          <text className="position-distribution__total" x="50" y="48">{total}</text>
        </svg>
        <ul className="position-distribution__legend">
          {groups.map(group => (
            <li key={group.code}>
              <span className="position-distribution__swatch" style={{'--position-color':group.color}} />
              <span>{group.code} · {group.label}</span>
              <strong>{group.count}</strong>
            </li>
          ))}
          {otherCount > 0 && (
            <li>
              <span className="position-distribution__swatch" style={{'--position-color':OTHER_COLOR}} />
              <span>OTR · Otros</span>
              <strong>{otherCount}</strong>
            </li>
          )}
        </ul>
      </div>
    </section>
  )
}

export default function PositionDistribution({players, title}){
  return <DonutChart players={players} title={title} />
}
