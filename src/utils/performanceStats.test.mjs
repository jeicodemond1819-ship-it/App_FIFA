import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'

const leagueCatalogSource = await readFile(new URL('./leagueCatalog.js', import.meta.url), 'utf8')
const leagueCatalogUrl = `data:text/javascript;base64,${Buffer.from(leagueCatalogSource).toString('base64')}`
const leagueCatalog = await import(leagueCatalogUrl)
const source = await readFile(new URL('./performanceStats.js', import.meta.url), 'utf8')
const statsUrl = `data:text/javascript;base64,${Buffer.from(
  source.replace("from './leagueCatalog'", `from '${leagueCatalogUrl}'`)
).toString('base64')}`
const statsModule = await import(statsUrl)
const dorsalNumbersSource = await readFile(new URL('./historicalNumbers.js', import.meta.url), 'utf8')
const dorsalNumbersUrl = `data:text/javascript;base64,${Buffer.from(dorsalNumbersSource).toString('base64')}`
const historicalSource = await readFile(new URL('./historicalPlayers.js', import.meta.url), 'utf8')
const historicalUrl = `data:text/javascript;base64,${Buffer.from(
  historicalSource
    .replace("from './performanceStats'", `from '${statsUrl}'`)
    .replace("from './historicalNumbers'", `from '${dorsalNumbersUrl}'`)
).toString('base64')}`
const historicalPlayers = await import(historicalUrl)
const cupFormatsSource = await readFile(new URL('./cupFormats.js', import.meta.url), 'utf8')
const cupFormats = await import(`data:text/javascript;base64,${Buffer.from(cupFormatsSource).toString('base64')}`)
const opponentClubsSource = await readFile(new URL('./opponentClubs.js', import.meta.url), 'utf8')
const opponentClubs = await import(`data:text/javascript;base64,${Buffer.from(opponentClubsSource).toString('base64')}`)
const leagueMovementSource = await readFile(new URL('./leagueMovement.js', import.meta.url), 'utf8')
const leagueMovement = await import(`data:text/javascript;base64,${Buffer.from(
  leagueMovementSource.replace("from './leagueCatalog'", `from '${leagueCatalogUrl}'`)
).toString('base64')}`)
const honorSource = await readFile(new URL('./playerHonor.js', import.meta.url), 'utf8')
const honor = await import(`data:text/javascript;base64,${Buffer.from(honorSource).toString('base64')}`)

test('promoted-player totals sum stats across seasons and weight ratings by played matches', () => {
  const stats = honor.getPlayerCareerStatsByPlayer([
    {playerCompetitionStats:{
      fieldPlayer:{Liga:{matches:20,goals:1,assists:0,cleanSheets:0}},
    }},
    {playerCompetitionStats:{
      fieldPlayer:{Copa:{matches:30,goals:2,assists:3,cleanSheets:1}},
    }},
    {playerCompetitionStats:{
      fieldPlayer:{Continental:{matches:45,goals:6,assists:4,cleanSheets:2}},
    }},
  ]).get('fieldPlayer')

  assert.deepEqual(
    [stats.matches,stats.goals,stats.assists],
    [95,9,7]
  )

  const weightedRating = honor.getPlayerCareerStatsByPlayer([
    {playerCompetitionStats:{player:{Liga:{matches:10,averageRating:6}}}},
    {playerCompetitionStats:{}},
    {playerCompetitionStats:{player:{Copa:{matches:30,averageRating:8}}}},
  ]).get('player').averageRating
  assert.equal(weightedRating, 7.5)
  assert.notEqual(weightedRating, 7)
})

test('promoted-player totals tolerate empty seasons and preserve clean-sheet accumulation', () => {
  const totals = honor.getPlayerCareerStatsByPlayer([
    {playerCompetitionStats:{goalkeeper:{Liga:{matches:10,cleanSheets:4,averageRating:7}}}},
    {playerCompetitionStats:{}},
    {playerCompetitionStats:{goalkeeper:{Copa:{matches:8,cleanSheets:5}}}},
  ]).get('goalkeeper')
  assert.equal(totals.cleanSheets, 9)

  const fieldPlayer = honor.getPlayerCareerStatsByPlayer([
    {playerCompetitionStats:{field:{Liga:{matches:8,cleanSheets:2}}}},
  ]).get('field')
  assert.equal(fieldPlayer.cleanSheets, 2)
})

test('promoted-player totals return safe zeroes and no rating for missing or legacy-only data', () => {
  const empty = honor.getPlayerCareerStats([], 'missing')
  assert.deepEqual(empty, {
    matches:0,
    goals:0,
    assists:0,
    cleanSheets:0,
    averageRating:null,
  })

  const legacySeasons = [
    null,
    {playerCompetitionStats:{player:{'Registro anterior':{matches:100,averageRating:9}}}},
    {},
  ]
  const oldShape = honor.getPlayerCareerStats(legacySeasons, 'player')
  assert.equal(oldShape.matches, 0)
  assert.equal(oldShape.averageRating, null)

  const partial = honor.getPlayerCareerStats([
    {playerCompetitionStats:{player:{Liga:{matches:4}}}},
  ], 'player')
  assert.deepEqual(partial, {
    matches:4,
    goals:0,
    assists:0,
    cleanSheets:0,
    averageRating:null,
  })
})

test('honor tier thresholds include their boundary matches', () => {
  assert.equal(honor.getHonorTier(49), null)
  assert.equal(honor.getHonorTier(50), 'bronce')
  assert.equal(honor.getHonorTier(149), 'bronce')
  assert.equal(honor.getHonorTier(150), 'plata')
  assert.equal(honor.getHonorTier(299), 'plata')
  assert.equal(honor.getHonorTier(300), 'oro')
  assert.equal(honor.getHonorTier(-1), null)
})

test('honor match totals combine club seasons and competitions but skip unscoped legacy stats', () => {
  const totals = honor.getHonorMatchesByPlayer([
    {playerCompetitionStats:{
      playerA:{Liga:{matches:32}, Copa:{matches:18}, 'Registro anterior':{matches:400}},
      playerB:{Liga:{matches:49}},
    }},
    {playerCompetitionStats:{
      playerA:{Liga:{matches:100}, Amistosos:{matches:50}},
    }},
  ])
  assert.equal(totals.get('playerA'), 200)
  assert.equal(totals.get('playerB'), 49)

  const fixtureSeasons = [
    {playerCompetitionStats:{
      playerA:{Liga:{matches:20}, Copa:{matches:30}},
    }},
    {playerCompetitionStats:{
      playerA:{Continental:{matches:45}},
    }},
  ]
  const fixtureTotals = honor.getPlayerCareerStatsByPlayer(fixtureSeasons)
  assert.equal(fixtureTotals.get('playerA').matches, 95)
  assert.equal(
    fixtureTotals.get('playerA').matches,
    honor.getHonorMatchesByPlayer(fixtureSeasons).get('playerA')
  )
  assert.equal(honor.getHonorTier(fixtureTotals.get('playerA').matches), 'bronce')
  assert.equal(honor.HONOR_THRESHOLDS.bronce, 50)
})

test('league goals, goal difference, and points use competition-specific player stats', () => {
  const summary = statsModule.getTeamCompetitionSummary(
    {name:'Premier League', type:'league', standings:{played:4, won:2, drawn:1, lost:1, goalsAgainst:3, goalsForExtra:1}},
    {
      first:{'Premier League':{goals:4}, 'Carabao Cup':{goals:8}},
      second:{'Premier League':{goals:2}},
    }
  )

  assert.equal(summary.goalsFor, 7)
  assert.equal(summary.goalDifference, 4)
  assert.equal(summary.points, 7)
})

test('performance competitions follow the documented country and league order', () => {
  const cases = [
    ['Inglaterra','Premier League',['Community Shield','UEFA Super Cup','Premier League','Carabao Cup','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Emirates FA Cup']],
    ['Inglaterra','EFL Championship',['Community Shield','UEFA Super Cup','EFL Championship','Carabao Cup','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Emirates FA Cup']],
    ['Inglaterra','EFL League One',['Community Shield','UEFA Super Cup','EFL League One','Carabao Cup','Papa John’s Trophy','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Emirates FA Cup']],
    ['Alemania','Bundesliga',['Supercup','UEFA Super Cup','DFB-Pokal','Bundesliga','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Alemania','Bundesliga 2',['Supercup','UEFA Super Cup','Bundesliga 2','DFB-Pokal','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Alemania','3. Liga',['3. Liga','DFB-Pokal','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['España','LaLiga Santander',['UEFA Super Cup','LaLiga Santander','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Copa de España']],
    ['Italia','Serie A TIM',['UEFA Super Cup','Coppa Italia','Serie A TIM','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Francia','Ligue 2 BKT',['UEFA Super Cup','Ligue 2 BKT','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Coupe Nationale']],
    ['Austria','Ö. Bundesliga',['UEFA Super Cup','Österreich-Pokal','Ö. Bundesliga','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Bélgica','1A Pro League',['UEFA Super Cup','1A Pro League','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Croky Cup']],
    ['Dinamarca','3F Superliga',['UEFA Super Cup','3F Superliga','Sydbank Pokalen','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Escocia','Cinsh Prem',['UEFA Super Cup','Cinsh Prem','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Scottish Cup']],
    ['Noruega','Eliteserien',['UEFA Super Cup','Eliteserien','NM','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Países Bajos','Eredivisien',['UEFA Super Cup','Eredivisien','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Oranje Beker']],
    ['Polonia','PKO Ekstraklasa',['UEFA Super Cup','PKO Ekstraklasa','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Puchar Kraju']],
    ['Portugal','Liga Portugal',['UEFA Super Cup','Liga Portugal','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Taça Portuguesa']],
    ['República de Irlanda','SSE Airtricity PD',['UEFA Super Cup','SSE Airtricity PD','EA SPORTS Cup','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Rumania','Liga I',['UEFA Super Cup','Liga I','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Cupa Națională']],
    ['Suecia','Allsvenskan',['UEFA Super Cup','Sveriges Cup','Allsvenskan','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Suiza','CSSL',['UEFA Super Cup','CSSL','Schweizer Pokal','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League']],
    ['Turquía','Süper Lig',['UEFA Super Cup','Süper Lig','UEFA Champions League','UEFA Europa League','UEFA Europa Conference League','Türk Cupasi']],
    ['Argentina','LPF',['LPF','CONMEBOL Recopa','CONMEBOL Libertadores','CONMEBOL Sudamericana']],
    ['Brasil','Liga do Brasil',['Liga do Brasil','CONMEBOL Recopa','CONMEBOL Libertadores','CONMEBOL Sudamericana']],
    ['EE.UU','MLS',['MLS','U.S. Open Cup']],
    ['Japón','Meiji Yasuda J1',['Meiji Yasuda J1','Levain Cup']],
    ['México','Liga MX Apertura',['Liga MX Apertura','Liga MX Clausura']],
  ]

  for(const [country, league, expected] of cases){
    const competitions = [...expected, 'Copa Internacional Europea'].reverse().map(name => ({name}))
    const expectedOrder = [
      league,
      ...expected.filter(name => name !== league),
      'Copa Internacional Europea',
    ]
    assert.deepEqual(
      statsModule.sortCompetitionsForPerformance(competitions, country, league).map(item => item.name),
      expectedOrder,
      `${country} · ${league}`
    )
  }

  assert.deepEqual(
    statsModule.sortCompetitionsForPerformance([
      {name:'Copa Internacional Europea'},
      {name:'Otra copa'},
      {name:'Mi Liga'},
    ], 'País desconocido', 'Mi Liga').map(item => item.name),
    ['Mi Liga','Otra copa','Copa Internacional Europea']
  )
})

test('competition leaders use player totals and preserve entered competition ranks', () => {
  const leaders = statsModule.getCompetitionLeaders(
    [
      {id:'a',name:'A',position:'DC'},
      {id:'b',name:'B',position:'POR'},
      {id:'c',name:'C',position:'DFC'},
    ],
    {playerCompetitionStats:{
      a:{League:{matches:4,goals:2,goalRank:10,assists:1,cleanSheets:0}},
      b:{League:{matches:5,goals:5,goalRank:3,assists:3,assistRank:8,cleanSheets:2,cleanSheetRank:5}},
      c:{League:{matches:10,cleanSheets:9,cleanSheetRank:1}},
    }},
    'League'
  )

  assert.equal(leaders.goals.player.id, 'b')
  assert.equal(leaders.goals.competitionRank, 3)
  assert.equal(leaders.assists.competitionRank, 8)
  assert.equal(leaders.cleanSheets.competitionRank, 5)
  assert.equal(leaders.cleanSheets.player.id, 'b')
})

test('historical player totals sum official seasons and weight rating by appearances', () => {
  const career = {
    seasons:[
      {
        id:'s1',
        name:'2022/23',
        players:[{id:'p1',name:'Leyenda',number:'7'}],
        playerCompetitionStats:{
          p1:{
            League:{matches:2,goals:1,assists:1,cleanSheets:0,averageRating:6.5},
            Cup:{matches:1,goals:1,assists:0,cleanSheets:0,averageRating:9},
            Amistosos:{matches:30,goals:50,averageRating:10},
            'Copa Internacional Europea':{matches:10,goals:20,averageRating:10},
          },
        },
      },
      {
        id:'s2',
        name:'2023/24',
        completedAt:10,
        playerCompetitionStats:{
          p1:{League:{matches:3,goals:2,assists:2,cleanSheets:2,averageRating:8}},
        },
      },
    ],
  }
  const totals = historicalPlayers.getHistoricalPlayerStats(career, 'p1')
  assert.deepEqual(totals, {
    matches:6,
    goals:4,
    assists:3,
    cleanSheets:2,
    averageRating:46 / 6,
  })
  assert.deepEqual(
    historicalPlayers.getHistoricalPlayerStats(career, 'p1', ['s1']),
    {matches:3,goals:2,assists:2,cleanSheets:2,averageRating:8}
  )

  const record = {playerId:'p1',snapshot:{id:'p1'}}
  assert.deepEqual(
    historicalPlayers.getHistoricalPlayerSeasonHistory(career, record)
      .map(({season, number, stats}) => [season.name, number, stats.matches]),
    [['2022/23','7',3],['2023/24','',3]]
  )
})

test('historical player candidates and seasons can be recovered from exits and transfers', () => {
  const career = {
    seasons:[
      {id:'s1',name:'2021/22'},
      {id:'s2',name:'2022/23'},
    ],
    transfers:[{
      type:'sell',
      playerId:'sold-player',
      seasonId:'s1',
      date:100,
      playerSnapshot:{id:'sold-player',name:'Jugador vendido',number:'9',photo:'saved-photo'},
    }],
    playerExitHistory:[{
      playerId:'sold-player',
      seasonId:'s2',
      date:'2023-06-30',
      snapshot:{id:'sold-player',name:'Jugador vendido',number:'11',age:28},
    }],
  }
  const [candidate] = historicalPlayers.getHistoricalPlayerCandidates(career)
  assert.equal(candidate.name, 'Jugador vendido')
  assert.equal(candidate.age, 28)
  assert.deepEqual(
    historicalPlayers.getHistoricalPlayerSeasonHistory(career, {
      playerId:'sold-player',
      snapshot:candidate,
    }).map(({season, number}) => [season.name, number]),
    [['2021/22','9'],['2022/23','11']]
  )
})

test('dorsal history uses the closing-season number and excludes an earlier automatic number', () => {
  const career = {
    seasons:[{
      id:'s1',
      name:'2020/21',
      startedAt:100,
      completed:true,
      players:[{id:'player-x',name:'X',number:'8',position:'DC',nationality:'ES'}],
      playerCompetitionStats:{'player-x':{League:{matches:10,goals:1,assists:2}}},
    }],
    transfers:[{
      id:'arrival',
      type:'buy',
      playerId:'player-x',
      seasonId:'s1',
      date:110,
      player:{id:'player-x',name:'X',number:'3'},
    }],
  }
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, career), [])
  assert.equal(historicalPlayers.getDorsalHistory(8, career)[0].matches, 10)
})

test('dorsal history requires a completed season and at least one match', () => {
  const career = {
    seasons:[
      {
        id:'zero',
        name:'2021/22',
        startedAt:100,
        completed:true,
        players:[{id:'player-y',name:'Y',number:3}],
        playerCompetitionStats:{'player-y':{League:{matches:0}}},
      },
      {
        id:'played',
        name:'2022/23',
        startedAt:200,
        completed:true,
        players:[{id:'player-z',name:'Z',number:3,position:'MC',nationality:'AR'}],
        playerCompetitionStats:{'player-z':{League:{matches:12,goals:4,assists:6}}},
      },
      {
        id:'current',
        name:'2023/24',
        startedAt:300,
        completed:false,
        players:[{id:'player-current',name:'Current',number:3}],
        playerCompetitionStats:{'player-current':{League:{matches:5}}},
      },
    ],
  }
  const rows = historicalPlayers.getDorsalHistory(3, career)
  assert.deepEqual(rows.map(({season,name,matches,goals,assists}) =>
    [season,name,matches,goals,assists]
  ), [['2022/23','Z',12,4,6]])
})

test('dorsal history returns multiple seasons and players sharing a closing number', () => {
  const career = {
    seasons:[
      {
        id:'s1',
        name:'2020/21',
        startedAt:100,
        completed:true,
        players:[{id:'w',name:'W',number:3}],
        playerCompetitionStats:{w:{League:{matches:4,goals:1,assists:1}}},
      },
      {
        id:'s2',
        name:'2021/22',
        startedAt:200,
        completed:true,
        players:[
          {id:'a',name:'A',number:3},
          {id:'b',name:'B',number:'3'},
        ],
        playerCompetitionStats:{
          a:{League:{matches:7,goals:2,assists:3}},
          b:{League:{matches:9,goals:4,assists:2}},
        },
      },
      {
        id:'s4',
        name:'2023/24',
        startedAt:400,
        completed:true,
        players:[{id:'w',name:'W',number:'3'}],
        playerCompetitionStats:{w:{Cup:{matches:6,goals:2,assists:0}}},
      },
    ],
  }
  const rows = historicalPlayers.getDorsalHistory(3, career)
  assert.deepEqual(rows.map(({season,name,matches})=>[season,name,matches]), [
    ['2020/21','W',4],
    ['2021/22','A',7],
    ['2021/22','B',9],
    ['2023/24','W',6],
  ])
})

test('dorsal history sorts scrambled seasons and excludes seasons without a closing number', () => {
  const career = {
    seasons:[
      {
        id:'late',
        name:'2023/24',
        startedAt:300,
        completed:true,
        players:[{id:'late-player',name:'Late',number:3}],
        playerCompetitionStats:{'late-player':{League:{matches:2}}},
      },
      {
        id:'missing',
        name:'2021/22',
        startedAt:100,
        completed:true,
        players:[{id:'missing-player',name:'Missing',number:''}],
        playerCompetitionStats:{'missing-player':{League:{matches:8}}},
      },
      {
        id:'early',
        name:'2022/23',
        startedAt:200,
        completed:true,
        players:[{id:'early-player',name:'Early',number:3}],
        playerCompetitionStats:{'early-player':{League:{matches:3}}},
      },
    ],
  }
  assert.deepEqual(
    historicalPlayers.getDorsalHistory(3, career).map(row=>row.name),
    ['Early','Late']
  )
  assert.equal(historicalPlayers.hasUnregisteredSeasonDorsals(career), true)
})

test('dorsal history is empty for unknown numbers and safe for legacy careers', () => {
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, {}), [])
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, {
    seasons:[{}],
  }), [])
})

test('dorsal candidates preserve automatic inclusion and manual exclusion', () => {
  const career = {
    seasons:[{
      id:'played',
      name:'2022/23',
      startedAt:100,
      completed:true,
      players:[{id:'player-a',name:'A',number:3}],
      playerCompetitionStats:{'player-a':{League:{matches:8,goals:2,assists:1}}},
    }],
  }
  const automatic = historicalPlayers.getDorsalHistory(3, career)
  assert.deepEqual(automatic.map(row=>row.name), ['A'])
  const excludedCareer = {
    ...career,
    ajustesDorsalesHistoricos:{3:{'player-a|played':false}},
  }
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, excludedCareer), [])
  assert.equal(
    historicalPlayers.getDorsalCandidates(3, career)[0].origin,
    'Cumple la regla'
  )
})

test('manual inclusion can include a current-season player before the season closes', () => {
  const career = {
    activeSeasonId:'current',
    players:[{id:'current-player',name:'Current',number:3}],
    seasons:[{
      id:'current',
      name:'2024/25',
      startedAt:200,
      completed:false,
      players:[{id:'current-player',name:'Current',number:3}],
      playerCompetitionStats:{
        'current-player':{League:{matches:5,goals:1,assists:2}},
      },
    }],
    ajustesDorsalesHistoricos:{3:{'current-player|current':true}},
  }
  const [row] = historicalPlayers.getDorsalHistory(3, career)
  assert.equal(row.name, 'Current')
  assert.equal(row.matches, 5)
  assert.equal(row.origin, 'Temporada en curso')
  assert.equal(row.manuallyAdjusted, true)
})

test('manual inclusion supports an ex-player with saved season statistics', () => {
  const career = {
    seasons:[{
      id:'midseason',
      name:'2023/24',
      startedAt:100,
      completed:true,
      players:[{id:'former',name:'Former',number:8,position:'DC',nationality:'ES'}],
      playerCompetitionStats:{
        former:{League:{matches:12,goals:3,assists:4}},
      },
    }],
    ajustesDorsalesHistoricos:{3:{'former|midseason':true}},
  }
  const [row] = historicalPlayers.getDorsalHistory(3, career)
  assert.deepEqual(
    [row.name,row.matches,row.goals,row.assists,row.manuallyAdjusted],
    ['Former',12,3,4,true]
  )
  assert.equal(row.origin, 'Otras temporadas')
  assert.equal(
    historicalPlayers.getDorsalPlayersForSeason(career, 'midseason')[0].name,
    'Former'
  )
})

test('manual inclusion can recover retained stats when a player snapshot is missing', () => {
  const career = {
    seasons:[{
      id:'orphan-season',
      name:'2022/23',
      startedAt:100,
      completed:true,
      playerCompetitionStats:{
        'former-player':{League:{matches:6,goals:1,assists:2}},
      },
    }],
    ajustesDorsalesHistoricos:{3:{'former-player|orphan-season':true}},
  }
  const [row] = historicalPlayers.getDorsalHistory(3, career)
  assert.deepEqual([row.playerId,row.matches,row.goals,row.assists], [
    'former-player',6,1,2,
  ])
})

test('manual overrides remain authoritative after a season is finalized', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2023/24',
      startedAt:100,
      completed:false,
      players:[{id:'player',name:'Player',number:3}],
      playerCompetitionStats:{player:{League:{matches:4}}},
    }],
    activeSeasonId:'season',
    players:[{id:'player',name:'Player',number:3}],
    ajustesDorsalesHistoricos:{3:{'player|season':false}},
  }
  career.seasons[0].completed = true
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, career), [])
})

test('removing a dorsal override restores the automatic result', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2022/23',
      startedAt:100,
      completed:true,
      players:[{id:'player',name:'Player',number:3}],
      playerCompetitionStats:{player:{League:{matches:4}}},
    }],
    ajustesDorsalesHistoricos:{3:{'player|season':false}},
  }
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, career), [])
  delete career.ajustesDorsalesHistoricos['3']
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, career).map(row=>row.name), ['Player'])
})

test('orphaned dorsal overrides are ignored safely', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2022/23',
      startedAt:100,
      completed:true,
      players:[{id:'player',name:'Player',number:3}],
      playerCompetitionStats:{player:{League:{matches:4}}},
    }],
    ajustesDorsalesHistoricos:{3:{
      'missing-player|season':true,
      'player|missing-season':true,
    }},
  }
  assert.deepEqual(
    historicalPlayers.getDorsalHistory(3, career).map(row=>row.name),
    ['Player']
  )
  assert.deepEqual(historicalPlayers.getDorsalHistory(8, career), [])
})

test('manual player addition rejects duplicate player-season pairs', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2022/23',
      startedAt:100,
      completed:true,
      players:[{id:'player',name:'Player',number:8}],
      playerCompetitionStats:{player:{League:{matches:4}}},
    }],
  }
  const candidates = historicalPlayers.getDorsalCandidates(3, career, {
    'player|season':true,
  })
  const result = historicalPlayers.validateManualDorsalAddition('player', 'season', candidates)
  assert.equal(result.valid, false)
  assert.match(result.message, /ya está agregado/)
})

test('manually adjusted dorsal rows remain chronologically ordered', () => {
  const career = {
    seasons:[
      {
        id:'late',
        name:'2023/24',
        startedAt:300,
        completed:true,
        players:[{id:'late-player',name:'Late',number:8}],
        playerCompetitionStats:{'late-player':{League:{matches:3}}},
      },
      {
        id:'early',
        name:'2021/22',
        startedAt:100,
        completed:true,
        players:[{id:'early-player',name:'Early',number:8}],
        playerCompetitionStats:{'early-player':{League:{matches:2}}},
      },
    ],
    ajustesDorsalesHistoricos:{3:{
      'late-player|late':true,
      'early-player|early':true,
    }},
  }
  assert.deepEqual(
    historicalPlayers.getDorsalHistory(3, career).map(row=>row.season),
    ['2021/22','2023/24']
  )
})

test('dorsal adjustments are isolated by number and legacy careers remain supported', () => {
  const career = {
    seasons:[{
      id:'season',
      name:'2022/23',
      startedAt:100,
      completed:true,
      players:[{id:'player',name:'Player',number:8}],
      playerCompetitionStats:{player:{League:{matches:4}}},
    }],
    ajustesDorsalesHistoricos:{3:{'player|season':true}},
  }
  assert.equal(historicalPlayers.getDorsalHistory(3, career).length, 1)
  const dorsalEight = historicalPlayers.getDorsalHistory(8, career)
  assert.equal(dorsalEight.length, 1)
  assert.equal(dorsalEight[0].manuallyAdjusted, false)
  assert.deepEqual(historicalPlayers.getDorsalHistory(3, {}), [])
  assert.equal(
    historicalPlayers.validateManualDorsalAddition('player', 'season', []).valid,
    true
  )
})

test('dorsal history and Leyendas use the same per-season number source', () => {
  const career = {
    seasons:[{
      id:'s1',
      name:'2020/21',
      startedAt:100,
      completed:true,
      players:[{id:'player',name:'Legend',number:3}],
      playerCompetitionStats:{player:{League:{matches:11,goals:5,assists:2}}},
    }],
    historicalPlayers:[{playerId:'player',snapshot:{id:'player',name:'Legend'}}],
  }
  const [record] = career.historicalPlayers
  const legendarySeasons = historicalPlayers.getHistoricalPlayerSeasonHistory(career, record)
    .filter(({season,number,stats}) => season.completed && String(number) === '3' && stats.matches > 0)
    .map(({season,number})=>[season.name,number])
  const dorsalSeasons = historicalPlayers.getDorsalHistory(3, career)
    .map(({season,number})=>[season,number])
  assert.deepEqual(dorsalSeasons, legendarySeasons)
})

test('competition close locks only that competition and leaves other competitions editable', () => {
  const season = {
    completed:false,
    teamCompetitions:{
      League:{type:'league',closed:false},
      Cup:{type:'cup',closed:false},
    },
  }
  const closed = statsModule.closeTeamCompetition(season, 'Cup', {champion:false}, 123)

  assert.equal(closed.teamCompetitions.Cup.closed, true)
  assert.equal(closed.teamCompetitions.Cup.closedAt, 123)
  assert.equal(closed.teamCompetitions.League.closed, false)
  assert.equal(statsModule.updateTeamCompetition(closed, 'Cup', {matches:[]}), null)
  assert.notEqual(statsModule.updateTeamCompetition(closed, 'League', {standings:{played:2}}), null)
})

test('cup match results retain rounds, detect penalties, and stop after elimination', () => {
  const firstLeg = statsModule.appendCompetitionMatch(
    {type:'cup', matches:[]},
    {round:'Octavos', opponent:'Rival', goalsFor:1, goalsAgainst:1, duration:'penalties', penaltiesFor:5, penaltiesAgainst:4, knockout:true}
  )
  assert.equal(firstLeg.matches[0].round, 'Octavos')
  assert.equal(statsModule.getMatchWinner(firstLeg.matches[0]), true)
  assert.equal(firstLeg.eliminated, false)

  const elimination = statsModule.appendCompetitionMatch(firstLeg, {
    round:'Cuartos',
    opponent:'Otro rival',
    goalsFor:0,
    goalsAgainst:2,
    duration:'90',
    knockout:true,
  })
  assert.equal(elimination.eliminated, true)
  assert.equal(statsModule.appendCompetitionMatch(elimination, {round:'Semifinal'}), null)
})

test('European International Cup migration clears old matches once', () => {
  const migrated = statsModule.migrateInternationalCupCompetition({
    type:'cup',
    matches:[{opponent:'Old opponent',goalsFor:2,goalsAgainst:1}],
    closed:true,
    currentRound:'Final',
    result:{champion:true},
  })

  assert.equal(migrated.matches.length, 0)
  assert.equal(migrated.closed, false)
  assert.equal(migrated.currentStage, 'groups')
  assert.equal(migrated.result, null)
  assert.deepEqual(
    statsModule.migrateInternationalCupCompetition({...migrated,matches:[{opponent:'New opponent'}]}).matches,
    [{opponent:'New opponent'}]
  )
})

test('European International Cup has three group games, one semi and one final', () => {
  let state = {type:'cup',formatVersion:1,currentStage:'groups',matches:[]}
  for(let matchNumber = 1; matchNumber <= 3; matchNumber += 1){
    state = statsModule.appendInternationalCupMatch(state, {
      round:'Fase de grupos',
      stage:'groups',
      opponent:`Rival ${matchNumber}`,
      goalsFor:1,
      goalsAgainst:0,
      duration:'90',
      knockout:false,
    })
  }
  assert.equal(state.currentStage, 'group-placement')
  assert.equal(state.matches.length, 3)

  state = statsModule.advanceInternationalCupFromGroups(state, 2)
  assert.equal(state.currentStage, 'semi-final')
  state = statsModule.appendInternationalCupMatch(state, {
    round:'Semifinal',
    opponent:'Rival semifinal',
    goalsFor:1,
    goalsAgainst:0,
    duration:'90',
    knockout:true,
  })
  assert.equal(state.currentStage, 'final')
  state = statsModule.appendInternationalCupMatch(state, {
    round:'Final',
    opponent:'Rival final',
    goalsFor:2,
    goalsAgainst:1,
    duration:'90',
    knockout:true,
    final:true,
  })
  assert.equal(state.currentStage, 'complete')
  assert.equal(state.result.champion, true)
  assert.equal(state.matches.length, 5)
})

test('all catalog cup competitions described in Rondas de copas have automatic formats', () => {
  const competitionNames = [
    'DFB-Pokal','Supercup','Österreich-Pokal','Croky Cup','Sydbank Pokalen',
    'U.S. Open Cup','Scottish Cup','Copa de España','Coupe Nationale',
    'Emirates FA Cup','Carabao Cup','Papa John’s Trophy','Coppa Italia','Levain Cup',
    'NM','Oranje Beker','Puchar Kraju','Taça Portuguesa','EA SPORTS Cup',
    'Cupa Națională','Sveriges Cup','Schweizer Pokal','Türk Cupasi',
    'Community Shield','Belgian Super Cup','Supercopa de España','Trophée des Champions',
    'Supercoppa Italiana','Johan Cruyff Shield','Superpuchar Polski',
    'Supertaça Cândido de Oliveira','Supercupa României','Turkish Super Cup',
    'UEFA Champions League','UEFA Europa League','UEFA Europa Conference League',
    'UEFA Super Cup','CONMEBOL Libertadores','CONMEBOL Sudamericana','CONMEBOL Recopa',
    'Copa Internacional Europea',
  ]

  for(const name of competitionNames){
    assert.ok(cupFormats.getCupFormat(name,'Inglaterra','Premier League'), `${name} should have automatic phases`)
  }
})

test('national super cups are available only when the previous season qualified the club', () => {
  const unavailable = leagueCatalog.getClubCompetitions('Inglaterra','Premier League')
  assert.equal(unavailable.some(item => item.name === 'Community Shield'), false)

  const qualified = leagueCatalog.getClubCompetitions('Inglaterra','EFL Championship',['Community Shield'])
  const communityShield = qualified.find(item => item.name === 'Community Shield')
  assert.equal(communityShield.type, 'cup')
  assert.match(communityShield.requirement, /Premier League.*Emirates FA Cup/)
})

test('previous Vitrina titles unlock super cups for seasons created before qualification was saved', () => {
  const previousSeason = {
    id:'previous',
    country:'Inglaterra',
    league:'Premier League',
    completed:true,
    teamCompetitions:{'Premier League':{standings:{position:1}}},
  }
  const activeSeason = {
    id:'active',
    country:'Inglaterra',
    league:'Premier League',
    qualifiedCompetitions:[],
  }
  const qualified = statsModule.getSeasonQualifiedCompetitions(
    activeSeason,
    [previousSeason,activeSeason],
    [{seasonId:'previous',type:'league',name:'Premier League',finalPosition:'1.º'}]
  )

  assert.ok(qualified.includes('Community Shield'))
})

test('national super cups unlock from either the first-division champion or national cup winner', () => {
  const cases = [
    ['Alemania','Bundesliga','DFB-Pokal','Supercup'],
    ['Bélgica','1A Pro League','Croky Cup','Belgian Super Cup'],
    ['España','LaLiga Santander','Copa de España','Supercopa de España'],
    ['Francia','Ligue 1 Uber Eats','Coupe Nationale','Trophée des Champions'],
    ['Inglaterra','Premier League','Emirates FA Cup','Community Shield'],
    ['Italia','Serie A TIM','Coppa Italia','Supercoppa Italiana'],
    ['Países Bajos','Eredivisien','Oranje Beker','Johan Cruyff Shield'],
    ['Polonia','PKO Ekstraklasa','Puchar Kraju','Superpuchar Polski'],
    ['Portugal','Liga Portugal','Taça Portuguesa','Supertaça Cândido de Oliveira'],
    ['Rumania','Liga I','Cupa Națională','Supercupa României'],
    ['Turquía','Süper Lig','Türk Cupasi','Turkish Super Cup'],
  ]

  for(const [country,league,nationalCup,superCup] of cases){
    const leagueChampion = statsModule.getEuropeanQualificationDetails({country,league,position:1})
    const cupWinner = statsModule.getEuropeanQualificationDetails({
      country,
      league,
      position:5,
      trophies:[{type:'cup',name:nationalCup}],
    })
    assert.ok(leagueChampion.additionalCompetitions.includes(superCup), `${country} league champion`)
    assert.ok(cupWinner.additionalCompetitions.includes(superCup), `${country} cup winner`)
  }
})

test('national super cup formats are single-match finals', () => {
  for(const name of ['Community Shield','Supercopa de España','Supercoppa Italiana','Trophée des Champions']){
    const format = cupFormats.getCupFormat(name,'Inglaterra','Premier League')
    assert.deepEqual(format.phases, [{name:'Final',mode:'single',matches:1}])
  }
})

test('cup opponent search is country-scoped for domestic cups and global for international cups', () => {
  const clubs = [
    {id:1,name:'Manchester City',league:'Premier League',country:'Inglaterra'},
    {id:2,name:'Manchester United',league:'Premier League',country:'Inglaterra'},
    {id:3,name:'Real Madrid',league:'LaLiga Santander',country:'España'},
  ]

  assert.deepEqual(
    opponentClubs.filterOpponentClubs(clubs,{country:'Inglaterra',query:'man'}),
    clubs.slice(0,2)
  )
  assert.deepEqual(
    opponentClubs.filterOpponentClubs(clubs,{country:'Inglaterra',query:'real'}),
    []
  )
  assert.deepEqual(
    opponentClubs.filterOpponentClubs(clubs,{country:'Inglaterra',global:true,query:'real'}),
    [clubs[2]]
  )
  assert.equal(opponentClubs.filterOpponentClubs(clubs,{country:'Inglaterra',query:'m'}).length,0)
})

test('domestic cups select opening phase by division and European participation', () => {
  assert.equal(cupFormats.getCupProgress({}, cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','EFL League One')).phase.name, 'Ronda 1')
  const leagueOneFaCup = cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','EFL League One')
  assert.deepEqual(leagueOneFaCup.startPhaseOptions, [0,1])
  assert.equal(leagueOneFaCup.requiresStartPhaseSelection, true)
  assert.equal(cupFormats.getCupProgress(
    {stageIndex:1},
    {...leagueOneFaCup,startPhase:1}
  ).phase.name, 'Ronda 2')
  const leagueTwoFaCup = cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','EFL League Two')
  assert.equal(leagueTwoFaCup.requiresStartPhaseSelection, undefined)
  assert.equal(cupFormats.getCupProgress({},leagueTwoFaCup).phase.name, 'Ronda 1')
  assert.equal(cupFormats.getCupProgress({},cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','EFL Championship')).phase.name, 'Ronda 3')
  assert.equal(cupFormats.getCupProgress({}, cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','Premier League')).phase.name, 'Ronda 3')
  const faCup = cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','Premier League')
  assert.equal(faCup.phases.find(phase => phase.name === 'Semifinal').mode, 'single')
  assert.equal(cupFormats.getCupProgress({}, cupFormats.getCupFormat('Carabao Cup','Inglaterra','Premier League')).phase.name, 'Ronda 2')
  assert.equal(cupFormats.getCupProgress({}, cupFormats.getCupFormat(
    'Carabao Cup','Inglaterra','Premier League',[{name:'UEFA Champions League'}]
  )).phase.name, 'Ronda 3')
})

test('cup elimination tie-break rules match each competition phase', () => {
  const faCup = cupFormats.getCupFormat('Emirates FA Cup','Inglaterra','EFL League One')
  assert.equal(faCup.phases.find(phase=>phase.name === 'Ronda 4').replayOnDraw, true)
  assert.equal(faCup.phases.find(phase=>phase.name === 'Ronda 5 (Octavos)').replayOnDraw, undefined)

  const carabao = cupFormats.getCupFormat('Carabao Cup','Inglaterra','EFL League One')
  assert.ok(carabao.phases.slice(0,5).every(phase=>phase.tieBreak === 'penalties'))
  assert.equal(carabao.phases.find(phase=>phase.name === 'Semifinal').tieBreak, undefined)

  const papaJohns = cupFormats.getCupFormat('Papa John’s Trophy','Inglaterra','EFL League One')
  assert.ok(papaJohns.phases.slice(1,5).every(phase=>phase.tieBreak === 'penalties'))
  assert.equal(papaJohns.phases.at(-1).tieBreak, undefined)

  const germanSuperCup = cupFormats.getCupFormat('Supercup','Alemania','Bundesliga')
  assert.equal(germanSuperCup.phases[0].tieBreak, 'penalties')
  assert.equal(cupFormats.getCupFormat('UEFA Super Cup','Inglaterra','Premier League').phases[0].tieBreak, undefined)

  for(const name of ['CONMEBOL Libertadores','CONMEBOL Sudamericana']){
    const format = cupFormats.getCupFormat(name,'Brasil','LPF')
    assert.ok(format.phases.filter(phase=>phase.mode === 'twoLeg')
      .every(phase=>phase.tieBreak === 'penalties'))
    assert.equal(format.phases.at(-1).tieBreak, undefined)
  }
})

test('direct-penalty cup phases advance from a tied 90-minute result', () => {
  const format = cupFormats.getCupFormat('Carabao Cup','Inglaterra','EFL League One')
  assert.equal(cupFormats.appendFormattedCupMatch({}, {
    opponent:'Rival',
    goalsFor:1,
    goalsAgainst:1,
    duration:'120',
  },format), null)

  const advanced = cupFormats.appendFormattedCupMatch({}, {
    opponent:'Rival',
    goalsFor:1,
    goalsAgainst:1,
    duration:'penalties',
    penaltiesFor:5,
    penaltiesAgainst:4,
  },format)
  assert.equal(advanced.stageIndex, 1)
  assert.equal(advanced.matches[0].tieBreak, undefined)
  assert.equal(advanced.matches[0].duration, 'penalties')

  const southAmericanFormat = cupFormats.getCupFormat(
    'CONMEBOL Libertadores','Brasil','LPF'
  )
  const tiedAggregate = {
    stageIndex:1,
    stageMatchIndex:1,
    currentStage:'playing',
    matches:[{
      phaseIndex:1,
      leg:1,
      opponent:'Rival',
      goalsFor:1,
      goalsAgainst:0,
    }],
  }
  const advancedFromAggregate = cupFormats.appendFormattedCupMatch(tiedAggregate, {
    opponent:'Rival',
    goalsFor:0,
    goalsAgainst:1,
    duration:'penalties',
    penaltiesFor:4,
    penaltiesAgainst:3,
  },southAmericanFormat)
  assert.equal(advancedFromAggregate.stageIndex, 2)
})

test('Papa John’s Trophy uses a three-team group with exactly two matches', () => {
  const format = cupFormats.getCupFormat(
    'Papa John’s Trophy',
    'Inglaterra',
    'EFL League One'
  )
  const group = format.phases[0]
  assert.equal(group.teamCount, 3)
  assert.equal(group.matches, 2)

  let state = {}
  for(let matchNumber = 0; matchNumber < group.matches; matchNumber += 1){
    state = cupFormats.appendFormattedCupMatch(state, {
      opponent:`Rival ${matchNumber + 1}`,
      goalsFor:1,
      goalsAgainst:0,
      duration:'90',
    },format)
  }
  assert.equal(cupFormats.getCupProgress(state,format).waitingForGroupPosition, true)
  assert.equal(cupFormats.appendFormattedCupMatch(state, {
    opponent:'Tercer rival',
    goalsFor:1,
    goalsAgainst:0,
    duration:'90',
  },format), null)
  assert.equal(cupFormats.advanceCupFromGroups(state,3,format).currentStage, 'eliminated')
  assert.equal(cupFormats.advanceCupFromGroups(state,2,format).currentRound, 'Ronda 2')
})

test('European group placements transfer teams to the correct automatic competition phase', () => {
  const cases = [
    ['UEFA Champions League',3,'UEFA Europa League',2],
    ['UEFA Europa League',3,'UEFA Europa Conference League',2],
    ['CONMEBOL Libertadores',3,'CONMEBOL Sudamericana',1],
  ]

  for(const [name,position,target,phaseIndex] of cases){
    const format = cupFormats.getCupFormat(name,'Inglaterra','Premier League')
    let state = {
      type:'cup',
      matches:[],
      stageIndex:format.startPhase,
      stageMatchIndex:0,
      currentStage:'playing',
    }
    const phase = format.phases[format.startPhase]
    for(let matchNumber = 0; matchNumber < phase.matches; matchNumber += 1){
      state = cupFormats.appendFormattedCupMatch(state, {
        opponent:`Rival ${matchNumber + 1}`,
        goalsFor:1,
        goalsAgainst:0,
        duration:'90',
      },format)
    }
    const advanced = cupFormats.advanceCupFromGroups(state,position,format)

    assert.equal(advanced.currentStage,'relegated')
    assert.equal(advanced.relegatedTo,target)
    assert.equal(advanced.relegatedPhaseIndex,phaseIndex)
    assert.equal(advanced.result.relegatedTo,target)
  }
})

test('league positions follow direct promotion and relegation rules and identify playoff entrants', () => {
  const decision = leagueMovement.getLeagueSeasonDecision

  assert.deepEqual(decision({country:'Inglaterra',league:'EFL Championship',position:1}), {
    type:'movement',
    nextLeague:'Premier League',
    outcome:'promotion',
  })
  const englandPlayoff = decision({country:'Inglaterra',league:'EFL Championship',position:6})
  assert.equal(englandPlayoff.type, 'playoff')
  assert.equal(englandPlayoff.playoff.opponentPosition, 3)
  assert.equal(englandPlayoff.playoff.winLeague, 'Premier League')
  assert.equal(englandPlayoff.playoff.clubHigherSeed, false)

  const leagueTwoPlayoff = decision({country:'Inglaterra',league:'EFL League Two',position:4})
  assert.equal(leagueTwoPlayoff.playoff.opponentPosition, 7)

  const spanishPlayoff = decision({country:'España',league:'LaLiga SmartBank',position:3})
  assert.equal(spanishPlayoff.playoff.tieBreak, 'higher-seed')
  assert.equal(spanishPlayoff.playoff.clubHigherSeed, true)

  const germanSurvival = decision({country:'Alemania',league:'Bundesliga',position:16})
  assert.equal(germanSurvival.playoff.opponentLeague, 'Bundesliga 2')
  assert.equal(germanSurvival.playoff.winLeague, 'Bundesliga')
  assert.equal(germanSurvival.playoff.lossLeague, 'Bundesliga 2')

  const germanPromotion = decision({country:'Alemania',league:'Bundesliga 2',position:3})
  assert.equal(germanPromotion.playoff.opponentLeague, 'Bundesliga')
  assert.equal(germanPromotion.playoff.winLeague, 'Bundesliga')
  assert.equal(germanPromotion.playoff.lossLeague, 'Bundesliga 2')
  const germanLeagueTwoSurvival = decision({country:'Alemania',league:'Bundesliga 2',position:16})
  assert.equal(germanLeagueTwoSurvival.playoff.opponentLeague, '3. Liga')
  const germanThirdDivisionPromotion = decision({country:'Alemania',league:'3. Liga',position:3})
  assert.equal(germanThirdDivisionPromotion.playoff.winLeague, 'Bundesliga 2')
  assert.deepEqual(decision({country:'Alemania',league:'Bundesliga',position:17}), {
    type:'movement',
    nextLeague:'Bundesliga 2',
    outcome:'relegation',
  })
  assert.deepEqual(decision({country:'Brasil',league:'LPF',position:1}), {
    type:'stay',
    nextLeague:'LPF',
    outcome:'stay',
  })
})

test('promotion and relegation playoffs use the right format and Spanish extra-time seed rule', () => {
  const englandFormat = cupFormats.getCupFormat(
    'Playoff de ascenso (EFL Championship)',
    'Inglaterra',
    'EFL Championship'
  )
  assert.deepEqual(englandFormat.phases.map(phase=>phase.mode), ['twoLeg','single'])
  const germanFormat = cupFormats.getCupFormat(
    'Playoff de permanencia (Bundesliga)',
    'Alemania',
    'Bundesliga'
  )
  assert.deepEqual(germanFormat.phases.map(phase=>phase.mode), ['twoLeg'])

  const spanishFormat = {
    ...cupFormats.getCupFormat('Playoff de ascenso (LaLiga SmartBank)','España','LaLiga SmartBank'),
    phases:[
      {...cupFormats.getCupFormat('Playoff de ascenso (LaLiga SmartBank)','España','LaLiga SmartBank').phases[0],aggregateDrawWinner:'club'},
      {name:'Final',mode:'single',matches:1},
    ],
  }
  const tiedAggregate = {
    type:'cup',
    stageIndex:0,
    stageMatchIndex:1,
    currentStage:'playing',
    matches:[{phaseIndex:0,leg:1,opponent:'Rival',goalsFor:1,goalsAgainst:0}],
  }
  const advanced = cupFormats.appendFormattedCupMatch(tiedAggregate, {
    opponent:'Rival',
    goalsFor:0,
    goalsAgainst:1,
    duration:'120',
  },spanishFormat)
  assert.equal(advanced.stageIndex, 1)

  const lowerSeedFormat = {
    ...spanishFormat,
    phases:[{...spanishFormat.phases[0],aggregateDrawWinner:'opponent'},spanishFormat.phases[1]],
  }
  const eliminated = cupFormats.appendFormattedCupMatch(tiedAggregate, {
    opponent:'Rival',
    goalsFor:0,
    goalsAgainst:1,
    duration:'120',
  },lowerSeedFormat)
  assert.equal(eliminated.currentStage, 'eliminated')
})

test('European playoff losses transfer to the documented group stage', () => {
  const cases = [
    ['UEFA Champions League','UEFA Europa League'],
    ['UEFA Europa League','UEFA Europa Conference League'],
  ]

  for(const [name,target] of cases){
    const format = {
      ...cupFormats.getCupFormat(name,'Portugal','Liga Portugal'),
      startPhase:0,
    }
    let state = cupFormats.appendFormattedCupMatch({}, {
      opponent:'Rival',
      goalsFor:0,
      goalsAgainst:1,
      duration:'90',
    },format)
    state = cupFormats.appendFormattedCupMatch(state, {
      opponent:'Rival',
      goalsFor:0,
      goalsAgainst:1,
      duration:'90',
    },format)

    assert.equal(state.currentStage,'relegated')
    assert.equal(state.relegatedTo,target)
    assert.equal(state.relegatedPhaseIndex,1)
  }
})

test('two-leg rounds progress automatically by aggregate score and then advance phase', () => {
  const format = {startPhase:0,phases:[{name:'Semifinal',mode:'twoLeg',matches:2},{name:'Final',mode:'single',matches:1}]}
  let state = cupFormats.appendFormattedCupMatch({}, {
    opponent:'Rival',goalsFor:2,goalsAgainst:0,duration:'90',
  },format)
  assert.equal(cupFormats.getCupProgress(state,format).leg,2)
  assert.deepEqual(cupFormats.getTwoLegAggregate(state.matches),{
    goalsFor:2,goalsAgainst:0,complete:false,
  })
  state = cupFormats.appendFormattedCupMatch(state,{
    opponent:'Rival',goalsFor:0,goalsAgainst:1,duration:'90',
  },format)
  assert.deepEqual(cupFormats.getTwoLegAggregate(state.matches),{
    goalsFor:2,goalsAgainst:1,complete:true,
  })
  assert.equal(state.currentRound,'Final')
  assert.equal(cupFormats.getCupProgress(state,format).phase.name,'Final')
})

test('cup match history groups group stages, two legs, and replays by phase', () => {
  const format = {phases:[
    {name:'Fase de grupos',mode:'groups',matches:2},
    {name:'Semifinal',mode:'twoLeg',matches:2},
    {name:'Final',mode:'single',matches:2,replayOnDraw:true},
    {name:'Supercopa',mode:'single',matches:1},
  ]}
  const matches = [
    {id:'g1',phaseIndex:0,stage:'groups',round:'Fase de grupos',phaseMatch:1},
    {id:'g2',phaseIndex:0,stage:'groups',round:'Fase de grupos',phaseMatch:2},
    {id:'s1',phaseIndex:1,stage:'twoLeg',round:'Semifinal',leg:1,phaseMatch:1},
    {id:'s2',phaseIndex:1,stage:'twoLeg',round:'Semifinal',leg:2,phaseMatch:2},
    {id:'f1',phaseIndex:2,stage:'single',round:'Final',phaseMatch:1,replayOnDraw:true},
    {id:'f2',phaseIndex:2,stage:'single',round:'Final',phaseMatch:2,replayOnDraw:true},
    {id:'c1',phaseIndex:3,stage:'single',round:'Supercopa',phaseMatch:1},
  ]

  const groups = cupFormats.groupCupMatches(matches,format)
  assert.deepEqual(groups.map(group => [group.type,group.round,group.matches.length]), [
    ['groups','Fase de grupos',2],
    ['twoLeg','Semifinal',2],
    ['replay','Final',2],
    ['single','Supercopa',1],
  ])
})

test('cup replays reuse the drawn match opponent', () => {
  const format = {startPhase:0,phases:[{name:'Ronda 1',mode:'single',matches:2,replayOnDraw:true}]}
  let state = cupFormats.appendFormattedCupMatch({}, {
    opponent:'Rival',goalsFor:1,goalsAgainst:1,duration:'90',
  },format)

  assert.equal(state.stageMatchIndex,1)
  assert.equal(cupFormats.appendFormattedCupMatch(state,{
    opponent:'Otro rival',goalsFor:2,goalsAgainst:1,duration:'90',
  },format),null)
  state = cupFormats.appendFormattedCupMatch(state,{
    opponent:'Rival',goalsFor:2,goalsAgainst:1,duration:'90',
  },format)
  assert.equal(state.currentStage,'complete')
  assert.equal(state.matches[1].replayOnDraw,true)
})

test('cup rounds skip replay when the first match is not drawn', () => {
  const format = {startPhase:0,phases:[
    {name:'Ronda 1',mode:'single',matches:1,replayOnDraw:true},
    {name:'Final',mode:'single',matches:1},
  ]}
  const state = cupFormats.appendFormattedCupMatch({}, {
    opponent:'Rival',goalsFor:2,goalsAgainst:1,duration:'90',
  },format)

  assert.equal(state.stageIndex,1)
  assert.equal(state.stageMatchIndex,0)
  assert.equal(state.currentRound,'Final')
  assert.equal(state.matches.length,1)
  assert.equal(cupFormats.appendFormattedCupMatch({
    ...state,
    stageIndex:0,
    stageMatchIndex:1,
  },{
    opponent:'Rival',goalsFor:1,goalsAgainst:0,duration:'90',
  },format),null)
})

test('completed seasons reject further competition changes and preserve frozen data', () => {
  const season = {completed:false, playerCompetitionStats:{a:{League:{goals:4}}}, teamCompetitions:{League:{closed:false}}}
  const frozen = statsModule.freezeSeason(season, {completedAt:456})

  assert.equal(frozen.completed, true)
  assert.equal(frozen.completedAt, 456)
  assert.deepEqual(frozen.playerCompetitionStats, season.playerCompetitionStats)
  assert.equal(statsModule.updateTeamCompetition(frozen, 'League', {standings:{played:1}}), null)
})

test('competition stat normalization validates rank and non-negative counts', () => {
  assert.deepEqual(statsModule.normalizeCompetitionStats({
    matches:-1,
    goals:2.7,
    goalRank:0,
    assistRank:'4',
    cleanSheetRank:'invalid',
  }), {
    matches:0,
    goals:2,
    assists:0,
    cleanSheets:0,
    averageRating:0,
    goalRank:null,
    assistRank:4,
    cleanSheetRank:null,
  })
})

test('team results never exceed played matches and player clean sheets never exceed appearances', () => {
  const teamState = statsModule.normalizeTeamCompetition({
    type:'league',
    standings:{played:26,won:17,drawn:6,lost:8},
  })
  assert.deepEqual(
    [teamState.standings.won,teamState.standings.drawn,teamState.standings.lost],
    [17,6,3]
  )
  assert.ok(
    teamState.standings.won + teamState.standings.drawn + teamState.standings.lost <=
      teamState.standings.played
  )

  const updatedSeason = statsModule.updateTeamCompetition({
    completed:false,
    teamCompetitions:{League:{standings:{played:10,won:4,drawn:3,lost:3}}},
  },'League',{
    standings:{played:4,won:3,drawn:2,lost:1},
  })
  const updatedStanding = updatedSeason.teamCompetitions.League.standings
  assert.equal(updatedStanding.won + updatedStanding.drawn + updatedStanding.lost, 4)

  const playerStats = statsModule.normalizeCompetitionStats({matches:4,cleanSheets:9})
  assert.equal(playerStats.cleanSheets,4)
})

test('European qualification uses documented places and selects the highest competition award', () => {
  const seasonCompetitions = {
    'Emirates FA Cup':{closed:true,result:{champion:true}},
    'Carabao Cup':{closed:true,result:{champion:true}},
  }

  assert.equal(statsModule.getEuropeanQualification({country:'Inglaterra',position:1,competitions:seasonCompetitions}), 'UEFA Champions League')
  assert.equal(statsModule.getEuropeanQualification({country:'Inglaterra',position:8,competitions:seasonCompetitions}), 'UEFA Europa League')
  assert.equal(statsModule.getEuropeanQualification({country:'Inglaterra',position:6,competitions:{}}), '')
  assert.equal(statsModule.getEuropeanQualification({country:'Inglaterra',position:7,competitions:{}}), '')
  assert.equal(statsModule.getEuropeanQualification({
    country:'Inglaterra',
    position:12,
    competitions:{'UEFA Europa League':{closed:true,result:{champion:true}}},
  }), 'UEFA Champions League')
  assert.equal(statsModule.getEuropeanQualification({
    country:'Inglaterra',
    position:12,
    competitions:{'UEFA Europa Conference League':{closed:true,result:{champion:true}}},
  }), 'UEFA Europa League')
  assert.equal(statsModule.getEuropeanQualification({country:'Francia',position:5,competitions:{}}), 'UEFA Europa Conference League')
  assert.equal(statsModule.getEuropeanQualification({country:'Francia',position:6,competitions:{}}), '')
  assert.equal(statsModule.getEuropeanQualification({country:'Francia',position:7,competitions:{}}), '')
})

test('European qualification uses cup trophies and keeps only the highest English tournament', () => {
  const trophies = [
    {type:'cup',name:'Emirates FA Cup'},
    {type:'cup',name:'Carabao Cup'},
  ]

  assert.equal(statsModule.getEuropeanQualification({
    country:'Inglaterra',
    position:12,
    trophies,
  }), 'UEFA Europa League')
  assert.equal(statsModule.getEuropeanQualification({
    country:'Inglaterra',
    position:12,
    trophies:[{type:'cup',name:'Carabao Cup'}],
  }), 'UEFA Europa Conference League')
  assert.equal(statsModule.getEuropeanQualification({
    country:'Inglaterra',
    position:12,
    trophies:[{type:'league',name:'Emirates FA Cup'}],
  }), '')
})

test('documented qualifying places preserve playoff entry phase and continental awards', () => {
  const qualification = statsModule.getEuropeanQualificationDetails

  assert.deepEqual(qualification({country:'Portugal',position:2}), {
    competition:'UEFA Champions League',
    phaseIndex:0,
    additionalCompetitions:[],
  })
  assert.deepEqual(qualification({country:'Francia',position:3}), {
    competition:'UEFA Champions League',
    phaseIndex:0,
    additionalCompetitions:[],
  })
  assert.deepEqual(qualification({country:'Noruega',position:1}), {
    competition:'UEFA Champions League',
    phaseIndex:0,
    additionalCompetitions:[],
  })
  assert.equal(qualification({country:'Brasil',position:8}).competition, 'CONMEBOL Sudamericana')
  assert.equal(qualification({country:'Argentina',position:6}).competition, 'CONMEBOL Sudamericana')
  assert.equal(qualification({country:'Inglaterra',league:'EFL Championship',position:1}).competition, '')

  const continentalWinner = qualification({
    country:'Inglaterra',
    position:12,
    competitions:{'UEFA Europa League':{closed:true,result:{champion:true}}},
  })
  assert.equal(continentalWinner.competition, 'UEFA Champions League')
  assert.deepEqual(continentalWinner.additionalCompetitions, ['UEFA Super Cup'])

  const conmebolWinner = qualification({
    country:'Argentina',
    position:12,
    competitions:{'CONMEBOL Libertadores':{closed:true,result:{champion:true}}},
  })
  assert.equal(conmebolWinner.competition, 'CONMEBOL Libertadores')
  assert.deepEqual(conmebolWinner.additionalCompetitions, ['CONMEBOL Recopa'])

  const cupWinnerWithoutLeaguePosition = qualification({
    country:'Inglaterra',
    competitions:{'Emirates FA Cup':{closed:true,result:{champion:true}}},
  })
  assert.equal(cupWinnerWithoutLeaguePosition.competition, 'UEFA Europa League')
  assert.ok(cupWinnerWithoutLeaguePosition.additionalCompetitions.includes('Community Shield'))

  const vitrinalLeagueWinner = qualification({
    country:'Inglaterra',
    league:'Premier League',
    trophies:[{type:'league',name:'Premier League',finalPosition:'1.º'}],
  })
  assert.ok(vitrinalLeagueWinner.additionalCompetitions.includes('Community Shield'))

  const secondDivisionChampion = qualification({
    country:'Inglaterra',
    league:'EFL Championship',
    position:1,
  })
  assert.equal(secondDivisionChampion.additionalCompetitions.includes('Community Shield'), false)

  const germanSuperCupQualifier = qualification({
    country:'Alemania',
    league:'Bundesliga',
    position:1,
  })
  assert.ok(germanSuperCupQualifier.additionalCompetitions.includes('Supercup'))
})
