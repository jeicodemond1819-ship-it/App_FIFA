import assert from 'node:assert/strict'
import {after, before, test} from 'node:test'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
let vite
let DorsalPlayerList
let DorsalPlayerRow
let RetiredNumbers
let ToastProvider
let getDorsalHistory

before(async () => {
  vite = await createServer({
    root,
    configFile:false,
    appType:'custom',
    logLevel:'silent',
    server:{middlewareMode:true},
  })
  ;({DorsalPlayerList, DorsalPlayerRow} = await vite.ssrLoadModule('/src/components/RetiredNumbers.jsx'))
  ;({default:RetiredNumbers} = await vite.ssrLoadModule('/src/components/RetiredNumbers.jsx'))
  ;({ToastProvider} = await vite.ssrLoadModule('/src/context/ToastContext.jsx'))
  ;({getDorsalHistory} = await vite.ssrLoadModule('/src/utils/historicalPlayers.js'))
})

after(async () => {
  await vite?.close()
})

function renderRow(player){
  return renderToStaticMarkup(React.createElement(DorsalPlayerRow, {player}))
}

function renderNumberCard(career){
  return renderToStaticMarkup(React.createElement(
    ToastProvider,
    null,
    React.createElement(RetiredNumbers, {career, updateCareer:() => {}})
  ))
}

function structure(markup){
  return [...markup.matchAll(/<\/?([a-z][a-z0-9]*)(?:\s+class="([^"]*)")?[^>]*>/gi)]
    .map(([, tag, className]) => [tag, className || ''])
}

test('normal player rows for automatic and included players render without edit markers', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2022/23',
      completed:true,
      players:[
        {id:'automatic',name:'Ana',number:7,position:'MC',nationality:'ES'},
        {id:'included',name:'Luis',number:8,position:'DC',nationality:'AR'},
        {id:'no-stats',name:'Sofia',number:8,position:'MC',nationality:'ES'},
      ],
      playerCompetitionStats:{
        automatic:{League:{matches:4,goals:1,assists:2}},
        included:{League:{matches:3,goals:0,assists:1}},
      },
    }],
    ajustesDorsalesHistoricos:{7:{'included|season':true,'no-stats|season':true}},
  }
  const players = getDorsalHistory(7, career)
  const rows = players.map(renderRow)
  const list = renderToStaticMarkup(React.createElement(DorsalPlayerList, {players}))

  assert.equal(rows.length, 3)
  assert.doesNotMatch(list, /manual|ajustad|editad|agregad/i)
  assert.deepEqual(structure(rows[0]), structure(rows[1]))
  assert.deepEqual(structure(rows[1]), structure(rows[2]))
  assert.match(list, /PJ <strong>4<\/strong>/)
  assert.match(list, /G <strong>1<\/strong>/)
  assert.match(list, /A <strong>2<\/strong>/)
  assert.match(list, /PJ <strong>3<\/strong>/)
  assert.match(list, /PJ <strong>—<\/strong>/)
  assert.match(list, /G <strong>—<\/strong>/)
  assert.match(list, /A <strong>—<\/strong>/)
})

test('dorsal card render is unchanged by saved player adjustments', () => {
  const baseCareer = {dorsalesHistoricosNuevos:[7], seasons:[]}
  const adjustedCareer = {
    ...baseCareer,
    ajustesDorsalesHistoricos:{7:{'included|season':true}},
  }

  assert.equal(renderNumberCard(baseCareer), renderNumberCard(adjustedCareer))
})
