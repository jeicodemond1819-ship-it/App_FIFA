const single = (name, transitions = {}) => ({name, mode:'single', matches:1, ...transitions})
const replayable = name => ({name, mode:'single', matches:1, replayOnDraw:true})
const directPenalties = name => single(name, {tieBreak:'penalties'})
const legs = (name, transitions = {}) => ({name, mode:'twoLeg', matches:2, ...transitions})
const groups = (name, matches, advancement, teamCount = 4) => ({
  name,
  mode:'groups',
  matches,
  teamCount,
  advancement,
})

const final = single('Final')
export const CUP_FORMAT_VERSION = 2
function knockoutRounds(names, finalRound = 'Final'){
  return names.map(name => name === finalRound ? final : single(name))
}

function englandCupFormat(name, league, hasEuropeanCompetition){
  const tier = ({'Premier League':1,'EFL Championship':2,'EFL League One':3,'EFL League Two':4})[league]
  if(name === 'Emirates FA Cup'){
    const rounds = tier >= 3
      ? ['Ronda 1','Ronda 2','Ronda 3','Ronda 4','Ronda 5 (Octavos)','Cuartos']
      : ['Ronda 3','Ronda 4','Ronda 5 (Octavos)','Cuartos']
    const phases = [
      ...rounds.map((round,index) => index < (tier >= 3 ? 4 : 2)
        ? replayable(round)
        : single(round)
      ),
      single('Semifinal'),
      final,
    ]
    return {
      phases,
      startPhase:0,
      ...(tier === 3
        ? {startPhaseOptions:[0,1],requiresStartPhaseSelection:true}
        : {}),
    }
  }
  if(name === 'Carabao Cup'){
    const start = tier === 1 ? (hasEuropeanCompetition ? 2 : 1) : 0
    return {phases:[
      directPenalties('Ronda 1'),
      directPenalties('Ronda 2'),
      directPenalties('Ronda 3'),
      directPenalties('Ronda 4 (Octavos)'),
      directPenalties('Cuartos'),
      legs('Semifinal'),
      final,
    ],startPhase:start}
  }
  if(name === 'Papa John’s Trophy'){
    return {phases:[
      groups('Fase de grupos',2,{1:1,2:1},3),
      directPenalties('Ronda 2'),
      directPenalties('Ronda 3 (Octavos)'),
      directPenalties('Cuartos'),
      directPenalties('Semifinal'),
      final,
    ],startPhase:0}
  }
  return null
}

function getConfiguredFormat(name, country, league, hasEuropeanCompetition){
  if(name.startsWith('Playoff de ')){
    const normalizedCountry = String(country || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
    if(normalizedCountry === 'alemania'){
      return {phases:[legs('Eliminatoria')],startPhase:0}
    }
    if(['espana','inglaterra'].includes(normalizedCountry)){
      return {phases:[legs('Semifinal'),single('Final')],startPhase:0}
    }
  }
  if(name === 'Copa Internacional Europea'){
    return {
      phases:[
        groups('Fase de grupos',3,{1:1,2:1}),
        single('Semifinal'),
        final,
      ],
      startPhase:0,
    }
  }
  if(name.startsWith('UEFA Champions League')){
    return {
      phases:[
        legs('Ronda de Play-off', {
          lossTo:{competition:'UEFA Europa League',phaseIndex:1},
        }),
        groups('Fase de grupos',6,{1:2,2:2,3:{competition:'UEFA Europa League',phaseIndex:2}}),
        legs('Octavos de final'),
        legs('Cuartos de final'),
        legs('Semifinal'),
        final,
      ],
      startPhase:1,
    }
  }
  if(name === 'UEFA Europa League' || name === 'UEFA Europa Conference League'){
    const isEuropaLeague = name === 'UEFA Europa League'
    return {
      phases:[
        legs('Ronda de Play-off', {
          lossTo:{competition:'UEFA Europa Conference League',phaseIndex:1},
        }),
        groups('Fase de grupos',6,isEuropaLeague
          ? {1:3,2:2,3:{competition:'UEFA Europa Conference League',phaseIndex:2}}
          : {1:3,2:2}),
        legs('Ronda eliminatoria de Play-off (Dieciseisavos)'),
        legs('Octavos de final'),
        legs('Cuartos de final'),
        legs('Semifinal'),
        final,
      ],
      startPhase:1,
    }
  }
  if(name === 'UEFA Super Cup') return {phases:[single('Supercopa')],startPhase:0}
  if(name === 'CONMEBOL Recopa') return {phases:[legs('Final')],startPhase:0}
  if([
    'Community Shield',
    'Belgian Super Cup',
    'Supercopa de España',
    'Trophée des Champions',
    'Supercoppa Italiana',
    'Johan Cruyff Shield',
    'Superpuchar Polski',
    'Supertaça Cândido de Oliveira',
    'Supercupa României',
    'Turkish Super Cup',
  ].includes(name)){
    return {phases:[single('Final')],startPhase:0}
  }
  if(name === 'CONMEBOL Libertadores'){
    return {
      phases:[
        groups('Fase de grupos',6,{1:1,2:1,3:{competition:'CONMEBOL Sudamericana',phaseIndex:1}}),
        legs('Octavos de final', {tieBreak:'penalties'}),
        legs('Cuartos de final', {tieBreak:'penalties'}),
        legs('Semifinal', {tieBreak:'penalties'}),
        final,
      ],
      startPhase:0,
    }
  }
  if(name === 'CONMEBOL Sudamericana'){
    return {
      phases:[
        groups('Fase de grupos',6,{1:1}),
        legs('Octavos de final', {tieBreak:'penalties'}),
        legs('Cuartos de final', {tieBreak:'penalties'}),
        legs('Semifinal', {tieBreak:'penalties'}),
        final,
      ],
      startPhase:0,
    }
  }

  const england = englandCupFormat(name, league, hasEuropeanCompetition)
  if(england) return england

  if(name === 'Copa de España'){
    const startsInEurope = Boolean(hasEuropeanCompetition) && league === 'LaLiga Santander'
    return {
      phases:knockoutRounds(['Ronda 1','Ronda 2','Dieciseisavos','Octavos','Cuartos','Semifinal','Final'])
        .map(phase => phase.name === 'Semifinal' ? legs(phase.name) : phase),
      startPhase:league === 'LaLiga SmartBank' ? 0 : startsInEurope ? 2 : 1,
    }
  }
  if(name === 'DFB-Pokal') return {
    phases:knockoutRounds(['Ronda 1','Ronda 2','Octavos','Cuartos','Semifinal','Final'])
      .map(phase => phase.name === 'Semifinal' ? legs(phase.name) : phase),
    startPhase:0,
  }
  if(name === 'Supercup') return {phases:[directPenalties('Supercopa')],startPhase:0}
  if(name === 'Coppa Italia'){
    return {
      phases:knockoutRounds(['Ronda 1','Ronda 2','Octavos','Cuartos','Semifinal','Final'])
        .map(phase => phase.name === 'Semifinal' ? legs(phase.name) : phase),
      startPhase:league === 'Serie A TIM' ? 2 : 0,
    }
  }
  if(name === 'Coupe Nationale'){
    return {
      phases:knockoutRounds(['Ronda 1 (Dieciseisavos)','Octavos','Cuartos','Semifinal','Final']),
      startPhase:0,
    }
  }
  if(name === 'Taça Portuguesa'){
    return {phases:[
      single('Ronda 1'),single('Ronda 2'),single('Octavos'),single('Cuartos'),
      legs('Semifinal'),final,
    ],startPhase:0}
  }
  if(name === 'Oranje Beker'){
    return {phases:knockoutRounds(['Ronda 1','Ronda 2','Octavos','Cuartos','Semifinal','Final']),startPhase:0}
  }
  if(name === 'Croky Cup'){
    return {phases:[
      single('Ronda 1'),single('Octavos'),single('Cuartos'),legs('Semifinal'),final,
    ],startPhase:0}
  }
  if(name === 'Türk Cupasi'){
    return {phases:[
      single('Ronda 1'),single('Octavos'),legs('Cuartos'),legs('Semifinal'),final,
    ],startPhase:0}
  }
  if(['Österreich-Pokal','Sydbank Pokalen','NM','Schweizer Pokal','Puchar Kraju'].includes(name)){
    return {phases:knockoutRounds(['Ronda 1','Octavos','Cuartos','Semifinal','Final']),startPhase:0}
  }
  if(['Scottish Cup','Cupa Națională'].includes(name)){
    return {phases:knockoutRounds(['Ronda 1','Ronda 2','Cuartos','Semifinal','Final']),startPhase:0}
  }
  if(name === 'Sveriges Cup'){
    return {phases:[
      groups('Fase de grupos',3,{1:1}),
      single('Cuartos'),single('Semifinal'),final,
    ],startPhase:0}
  }
  if(name === 'EA SPORTS Cup'){
    return {phases:knockoutRounds(['Ronda 1','Cuartos','Semifinal','Final']),startPhase:0}
  }
  if(name === 'U.S. Open Cup'){
    return {phases:knockoutRounds(['Ronda 1','Octavos','Cuartos','Semifinal','Final']),startPhase:0}
  }
  if(name === 'Levain Cup'){
    return {phases:[
      groups('Fase de grupos',6,{1:1,2:1}),
      legs('Ronda de Play-off'),
      legs('Cuartos'),
      legs('Semifinal'),
      final,
    ],startPhase:0}
  }
  return null
}

export function getCupFormat(name, country, league, competitions = []){
  if(!name || name === 'FIFA World Cup') return null
  const hasEuropeanCompetition = competitions.some(competition =>
    /^(UEFA|CONMEBOL) (Champions League|Europa League|Europa Conference League|Libertadores|Sudamericana)$/i.test(competition.name)
  )
  const format = getConfiguredFormat(name, country, league, hasEuropeanCompetition)
  if(!format) return null
  const startPhase = Math.max(0, Math.min(format.startPhase || 0, format.phases.length - 1))
  return {...format, startPhase}
}

export function getCupProgress(state, format){
  if(!format) return null
  const phaseIndex = Number.isInteger(state?.stageIndex)
    ? state.stageIndex
    : format.startPhase
  const phase = format.phases[phaseIndex]
  if(!phase) return {phaseIndex, phase:null, matchIndex:0, complete:true}
  const stageMatchIndex = Number(state?.stageMatchIndex) || 0
  const stage = state?.currentStage
  return {
    phaseIndex,
    phase,
    stageMatchIndex,
    phaseMatchNumber:stageMatchIndex + 1,
    leg:phase.mode === 'twoLeg' ? stageMatchIndex + 1 : 0,
    complete:stage === 'complete' || stage === 'eliminated' || stage === 'relegated',
    waitingForGroupPosition:phase.mode === 'groups' &&
      (stage === 'group-placement' || stageMatchIndex >= phase.matches),
  }
}

function resolvePhase(state, format, phaseIndex, match, matches){
  if(phaseIndex >= format.phases.length){
    return {
      ...state,
      matches,
      currentStage:'complete',
      eliminated:false,
      result:{champion:true, round:match.round, lastMatch:match},
      currentRound:match.round,
    }
  }
  return {
    ...state,
    matches,
    stageIndex:phaseIndex,
    stageMatchIndex:0,
    currentStage:'playing',
    currentRound:format.phases[phaseIndex].name,
    eliminated:false,
  }
}

export function appendFormattedCupMatch(state, match, format){
  if(!format || state?.closed) return null
  const progress = getCupProgress(state, format)
  const phase = progress.phase
  if(!phase || progress.complete || progress.waitingForGroupPosition) return null
  if(phase.tieBreak === 'penalties' && match.duration === '120') return null
  const phaseIndex = progress.phaseIndex
  const matchNumber = progress.phaseMatchNumber
  const storedMatch = {
    ...match,
    round:phase.name,
    stage:phase.mode,
    phaseIndex,
    phaseMatch:matchNumber,
    leg:phase.mode === 'twoLeg' ? matchNumber : null,
    replayOnDraw:Boolean(phase.replayOnDraw),
    knockout:phase.mode !== 'groups',
    final:phaseIndex === format.phases.length - 1 && phase.mode !== 'groups',
  }
  if(phase.replayOnDraw && progress.stageMatchIndex === 1){
    const firstMatch = [...(state.matches || [])].reverse().find(item =>
      item.phaseIndex === phaseIndex && item.phaseMatch === 1
    )
    if(!firstMatch ||
      firstMatch.opponent !== match.opponent ||
      Number(firstMatch.goalsFor || 0) !== Number(firstMatch.goalsAgainst || 0)){
      return null
    }
  }
  const matches = [...(state.matches || []), storedMatch]

  if(phase.mode === 'groups'){
    const stageMatchIndex = progress.stageMatchIndex + 1
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      stageIndex:phaseIndex,
      stageMatchIndex,
      currentStage:stageMatchIndex >= phase.matches ? 'group-placement' : 'playing',
      currentRound:phase.name,
    }
  }

  if(phase.mode === 'twoLeg' && matchNumber === 1){
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      stageIndex:phaseIndex,
      stageMatchIndex:1,
      currentStage:'playing',
      currentRound:phase.name,
    }
  }

  let winner
  if(phase.mode === 'twoLeg'){
    const firstLeg = [...(state.matches || [])].reverse().find(item =>
      item.phaseIndex === phaseIndex && item.leg === 1
    )
    if(!firstLeg || firstLeg.opponent !== match.opponent) return null
    const aggregateFor = Number(firstLeg.goalsFor || 0) + Number(match.goalsFor || 0)
    const aggregateAgainst = Number(firstLeg.goalsAgainst || 0) + Number(match.goalsAgainst || 0)
    if(aggregateFor !== aggregateAgainst){
      winner = aggregateFor > aggregateAgainst
    }else if(match.duration === 'penalties' &&
      Number(match.penaltiesFor) !== Number(match.penaltiesAgainst)){
      winner = Number(match.penaltiesFor) > Number(match.penaltiesAgainst)
    }else if(match.duration === '120' && phase.aggregateDrawWinner){
      winner = phase.aggregateDrawWinner === 'club'
    }else{
      return null
    }
  }else{
    const goalsFor = Number(match.goalsFor || 0)
    const goalsAgainst = Number(match.goalsAgainst || 0)
    if(goalsFor !== goalsAgainst){
      winner = goalsFor > goalsAgainst
    }else if(match.duration === 'penalties' &&
      Number(match.penaltiesFor) !== Number(match.penaltiesAgainst)){
      winner = Number(match.penaltiesFor) > Number(match.penaltiesAgainst)
    }else if(phase.replayOnDraw && match.duration === '90' && progress.stageMatchIndex === 0){
      winner = null
    }else{
      winner = null
    }
  }

  if(winner === null && phase.replayOnDraw && progress.stageMatchIndex === 0 && match.duration === '90'){
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      stageIndex:phaseIndex,
      stageMatchIndex:progress.stageMatchIndex + 1,
      currentStage:'playing',
      currentRound:`${phase.name} · Desempate`,
    }
  }
  if(typeof winner !== 'boolean') return null
  if(!winner && phase.lossTo){
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      currentStage:'relegated',
      eliminated:true,
      currentRound:phase.name,
      relegatedTo:phase.lossTo.competition,
      relegatedPhaseIndex:phase.lossTo.phaseIndex,
      result:{
        champion:false,
        round:phase.name,
        lastMatch:storedMatch,
        relegatedTo:phase.lossTo.competition,
      },
    }
  }
  if(!winner){
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      currentStage:'eliminated',
      eliminated:true,
      currentRound:phase.name,
      result:{champion:false, round:phase.name, lastMatch:storedMatch},
    }
  }
  if(phaseIndex === format.phases.length - 1){
    return {
      ...state,
      matches,
      formatVersion:CUP_FORMAT_VERSION,
      currentStage:'complete',
      eliminated:false,
      currentRound:phase.name,
      result:{champion:true, round:phase.name, lastMatch:storedMatch},
    }
  }
  return resolvePhase(state, format, phaseIndex + 1, storedMatch, matches)
}

export function groupCupMatches(matches, format){
  const allMatches = Array.isArray(matches) ? matches : []
  const groupedMatches = new Set()
  const groups = []
  allMatches.forEach(match => {
    if(groupedMatches.has(match)) return
    const phase = Number.isInteger(match.phaseIndex)
      ? format?.phases[match.phaseIndex]
      : null
    const mode = phase?.mode || match.stage
    const type = mode === 'groups'
      ? 'groups'
      : mode === 'twoLeg'
        ? 'twoLeg'
        : phase?.replayOnDraw || match.replayOnDraw ? 'replay' : 'single'
    const samePhase = candidate => Number.isInteger(match.phaseIndex) &&
      Number.isInteger(candidate.phaseIndex)
      ? candidate.phaseIndex === match.phaseIndex
      : candidate.round === match.round && candidate.stage === match.stage
    const phaseMatches = type === 'single'
      ? [match]
      : allMatches.filter(samePhase)
    phaseMatches.forEach(item => groupedMatches.add(item))
    groups.push({
      type,
      round:phase?.name || match.round || 'Partido',
      matches:phaseMatches,
    })
  })
  return groups
}

export function getTwoLegAggregate(matches){
  const firstLeg = (matches || []).find(match => match.leg === 1)
  if(!firstLeg) return null
  const secondLeg = (matches || []).find(match => match.leg === 2)
  return {
    goalsFor:Number(firstLeg.goalsFor || 0) + Number(secondLeg?.goalsFor || 0),
    goalsAgainst:Number(firstLeg.goalsAgainst || 0) + Number(secondLeg?.goalsAgainst || 0),
    complete:Boolean(secondLeg),
  }
}

export function advanceCupFromGroups(state, position, format){
  if(!format || state?.closed) return null
  const progress = getCupProgress(state, format)
  const phase = progress.phase
  const groupPosition = Number(position)
  if(!phase || phase.mode !== 'groups' || !progress.waitingForGroupPosition ||
    !Number.isInteger(groupPosition) || groupPosition < 1 ||
    groupPosition > (phase.teamCount || 4)) return null
  const next = phase.advancement?.[groupPosition]
  if(next && typeof next === 'object' && typeof next.competition === 'string'){
    return {
      ...state,
      formatVersion:CUP_FORMAT_VERSION,
      groupPosition,
      currentStage:'relegated',
      eliminated:true,
      currentRound:phase.name,
      relegatedTo:next.competition,
      relegatedPhaseIndex:next.phaseIndex,
      result:{
        champion:false,
        round:phase.name,
        lastMatch:state.matches?.at(-1) || null,
        relegatedTo:next.competition,
      },
    }
  }
  if(!Number.isInteger(next)){
    return {
      ...state,
      formatVersion:CUP_FORMAT_VERSION,
      groupPosition,
      currentStage:'eliminated',
      eliminated:true,
      currentRound:phase.name,
      result:{champion:false, round:phase.name, lastMatch:state.matches?.at(-1) || null},
    }
  }
  return {
    ...state,
    formatVersion:CUP_FORMAT_VERSION,
    groupPosition,
    stageIndex:next,
    stageMatchIndex:0,
    currentStage:'playing',
    eliminated:false,
    currentRound:format.phases[next]?.name || phase.name,
  }
}
