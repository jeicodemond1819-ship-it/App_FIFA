import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('./historicalNumbers.js', import.meta.url), 'utf8')
const historicalNumbers = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
)

test('dorsal validation rejects invalid and duplicate numbers with messages', () => {
  for(const value of ['0','100','texto','7.5']){
    const result = historicalNumbers.validateHistoricalNumber(value, [])
    assert.equal(result.valid, false)
    assert.ok(result.message)
  }
  const duplicate = historicalNumbers.validateHistoricalNumber('7', [7])
  assert.equal(duplicate.valid, false)
  assert.match(duplicate.message, /ya está agregado/)
  assert.deepEqual(historicalNumbers.validateHistoricalNumber('8', [7]), {
    valid:true,
    number:8,
    message:'',
  })
})

test('season ordering is chronological even when seasons are stored out of order', () => {
  const seasons = [
    {id:'season-3',name:'2022/23',startedAt:300},
    {id:'season-1',name:'2020/21',startedAt:100},
    {id:'season-2',name:'2021/22',startedAt:200},
  ]
  assert.deepEqual(
    historicalNumbers.sortSeasonsChronologically(seasons).map(season=>season.name),
    ['2020/21','2021/22','2022/23']
  )
})

test('legacy careers without seasons are safe to sort', () => {
  assert.deepEqual(historicalNumbers.sortSeasonsChronologically(undefined), [])
})
