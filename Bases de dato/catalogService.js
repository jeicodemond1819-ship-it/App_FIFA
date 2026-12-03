// Catalog data is fetched only after the first search and cached for the session.
import {getCountryCatalogNames} from "../src/utils/countries.js";

export const normalize = value =>
  (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

let dataPromise = null;

function prepare(raw) {
  const c = Object.fromEntries(raw.cols.map((key, index) => [key, index]));
  const nationById = new Map(raw.nations.map(([id, name]) => [id, name]));
  const nationByName = new Map(raw.nations.map(([id, name]) => [normalize(name), id]));
  const leagues = raw.leagues.map(([id, name]) => ({ id, name }));
  const clubByIdx = raw.clubs.map(([id, name, leagueIndex]) => ({
    id,
    name,
    leagueId: leagues[leagueIndex].id,
    league: leagues[leagueIndex].name,
  }));
  const byId = new Map();
  const squadsByName = new Map();
  const playersByNationId = new Map();
  const index = raw.players.map(row => {
    const club = row[c.club] >= 0 ? clubByIdx[row[c.club]] : null;
    const nation = raw.nations[row[c.nation]];
    const positions = row[c.positions] ? row[c.positions].split(",") : [];
    const nationalTeam = row[c.nationalTeam] || "";
    const item = {
      id: row[c.id],
      n: row[c.name],
      a: row[c.age],
      o: row[c.ovr],
      p: row[c.pot],
      pos: positions.slice(0, 3),
      c: club ? club.name : row[c.freeAgent] ? "Agente libre" : null,
      l: club ? club.league : null,
      nat: nation?.[1] || "",
      nid: nation?.[0] ?? null,
      sq: nationalTeam && normalize(nationalTeam) === normalize(nation?.[1]) ? 1 : 0,
      s: normalize([row[c.name], row[c.longName]].filter(Boolean).join(" ")),
    };
    if (nation?.[0] != null) {
      if (!playersByNationId.has(nation[0])) playersByNationId.set(nation[0], []);
      playersByNationId.get(nation[0]).push(item.id);
    }
    if (nationalTeam) {
      const key = normalize(nationalTeam);
      if (!squadsByName.has(key)) squadsByName.set(key, { name: nationalTeam, players: [] });
      squadsByName.get(key).players.push(item.id);
    }
    byId.set(item.id, { row, item, club, positions, nation });
    return item;
  });
  const nationalTeams = [];
  for (const [nationId, nationName] of nationById) {
    const predefinedSquad = squadsByName.get(normalize(nationName));
    const squad = predefinedSquad?.players?.length >= 2
      ? predefinedSquad.players
      : (playersByNationId.get(nationId) || []);
    if (squad.length < 2) continue;
    nationalTeams.push({
      id: nationId,
      name: nationName,
      nationId,
      squad: [...squad],
    });
  }
  return { raw, c, byId, index, nationalTeams, leagues };
}

export function loadCatalog() {
  if (!dataPromise) {
    dataPromise = Promise.all([
      import("./fifa22-catalog.json?url").then(({ default: url }) => fetch(url)),
      import("./player-market-values.json?url").then(({ default: url }) => fetch(url)),
      import("./player-face-urls.json?url").then(({ default: url }) => fetch(url)),
    ])
      .then(async ([catalogResponse, valuesResponse, faceUrlsResponse]) => {
        if (!catalogResponse.ok) throw new Error("No se pudo cargar el catálogo FIFA 22");
        if (!valuesResponse.ok) throw new Error("No se pudieron cargar los valores de jugadores");
        if (!faceUrlsResponse.ok) throw new Error("No se pudieron cargar las imágenes de jugadores");
        const [raw, marketValues, faceUrls] = await Promise.all([
          catalogResponse.json(),
          valuesResponse.json(),
          faceUrlsResponse.json(),
        ]);
        return { ...prepare(raw), marketValues, faceUrls };
      })
      .catch(error => {
        dataPromise = null;
        throw error;
      });
  }
  return dataPromise;
}

export async function getNationalTeams() {
  const { nationalTeams } = await loadCatalog();
  return nationalTeams.map(team => ({ ...team, squad: [...team.squad] }));
}

export async function getCatalogClubs() {
  const { raw } = await loadCatalog();
  const leagues = raw.leagues.map(([id, name]) => ({ id, name }));
  return raw.clubs.map(([id, name, leagueIndex]) => ({
    id,
    name,
    leagueId: leagues[leagueIndex]?.id ?? null,
    league: leagues[leagueIndex]?.name ?? "",
  }));
}

export async function getCatalogLeagues() {
  const { leagues } = await loadCatalog();
  return leagues.map(({ name }) => name);
}

export async function searchNationalTeams(query) {
  const q = normalize(query);
  if (q.length < 2) return [];
  const words = q.split(/\s+/);
  const { nationalTeams } = await loadCatalog();
  return nationalTeams
    .filter(team => words.every(word => normalize(team.name).includes(word)))
    .map(team => ({
      team,
      score: (normalize(team.name) === q ? 3000 : normalize(team.name).startsWith(q) ? 2000 : 1000) + team.squad.length,
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ team }) => ({ ...team, squad: [...team.squad] }));
}

// Return a new object so edits in a career can never mutate catalog data.
export async function getCatalogPlayer(id) {
  const { byId, c, raw, marketValues, faceUrls } = await loadCatalog();
  const entry = byId.get(Number(id));
  if (!entry) return null;
  const { row, club, positions, nation } = entry;
  const attributes = Object.fromEntries(raw.attrKeys.map((key, index) => [key, row[c.attrs][index]]));
  const nationalTeam = row[c.nationalTeam] || null;
  return {
    id: row[c.id],
    name: row[c.name],
    longName: row[c.longName] || row[c.name],
    age: row[c.age],
    nationality: nation?.[1] || "",
    nationalityId: nation?.[0] ?? null,
    positions: [...positions],
    position: positions[0] || null,
    ovr: row[c.ovr],
    pot: row[c.pot],
    club: club ? { ...club, jerseyNumber: row[c.jersey] } : null,
    nationalTeam,
    freeAgent: !!row[c.freeAgent],
    foot: row[c.foot] == null ? null : row[c.foot] === 1 ? "Derecho" : "Izquierdo",
    weakFoot: row[c.weakFoot],
    skillMoves: row[c.skillMoves],
    workRates: {
      attack: ["Medio", "Alto", "Bajo"][row[c.workAtt]],
      defense: ["Medio", "Alto", "Bajo"][row[c.workDef]],
    },
    internationalRep: row[c.intRep],
    heightCm: row[c.heightCm],
    weightKg: row[c.weightKg],
    gender: row[c.female] ? "F" : "M",
    attributes,
    marketValue: marketValues[String(row[c.id])] ?? null,
    faceUrl: faceUrls[String(row[c.id])] ?? null,
  };
}

export async function searchCatalog(query, { nationId, limit = 20, position, minOvr } = {}) {
  const q = normalize(query);
  if (q.length < 2) return [];
  const words = q.split(/\s+/);
  const { index } = await loadCatalog();
  return index
    .filter(player => {
      if (nationId != null && Number(player.nid) !== Number(nationId)) return false;
      if (position && !player.pos.includes(position)) return false;
      if (minOvr && player.o < minOvr) return false;
      return words.every(word => player.s.includes(word));
    })
    .map(player => ({
      player,
      score: (normalize(player.n) === q ? 3000 : normalize(player.n).startsWith(q) ? 2000 : 1000) + player.o,
    }))
    .sort((a, b) => {
      if (nationId != null && a.player.sq !== b.player.sq) return b.player.sq - a.player.sq;
      return b.score - a.score;
    })
    .slice(0, limit)
    .map(({ player }) => ({ ...player, pos: [...player.pos] }));
}

export async function filterCatalog({
  query,
  nationId,
  minOvr,
  maxOvr,
  minPot,
  maxPot,
  minAge,
  maxAge,
  position,
  nationality,
  leagues,
  sortBy = "ovr",
  sortDir = "desc",
  page = 1,
  pageSize = 15,
} = {}) {
  const { index, leagues: catalogLeagues } = await loadCatalog();
  const positions = position == null
    ? null
    : new Set((Array.isArray(position) ? position : [position]).map(value => String(value).toUpperCase()));
  const countryNames = nationality ? new Set(getCountryCatalogNames(nationality).map(normalize)) : null;
  const leagueNames = leagues == null ? null : new Set(leagues.map(normalize));
  const allLeaguesSelected = leagueNames &&
    catalogLeagues.every(league => leagueNames.has(normalize(league.name)));
  const searchWords = normalize(query).split(/\s+/).filter(Boolean);
  const filtered = index.filter(player => {
    if (nationId != null && Number(player.nid) !== Number(nationId)) return false;
    if (searchWords.length && !searchWords.every(word => player.s.includes(word))) return false;
    if (minOvr != null && player.o < Number(minOvr)) return false;
    if (maxOvr != null && player.o > Number(maxOvr)) return false;
    if (minPot != null && player.p < Number(minPot)) return false;
    if (maxPot != null && player.p > Number(maxPot)) return false;
    if (minAge != null && player.a < Number(minAge)) return false;
    if (maxAge != null && player.a > Number(maxAge)) return false;
    if (positions && !player.pos.some(code => positions.has(code))) return false;
    if (countryNames && !countryNames.has(normalize(player.nat))) return false;
    if (leagueNames && !allLeaguesSelected &&
      (!player.l || !leagueNames.has(normalize(player.l)))) return false;
    return true;
  });
  const field = sortBy === "pot" ? "p" : "o";
  const direction = sortDir === "asc" ? 1 : -1;
  filtered.sort((left, right) =>
    direction * (left[field] - right[field]) || left.n.localeCompare(right.n)
  );

  const safePageSize = Math.max(1, Math.floor(Number(pageSize) || 15));
  const pages = Math.ceil(filtered.length / safePageSize);
  const safePage = Math.min(
    Math.max(1, Math.floor(Number(page) || 1)),
    Math.max(1, pages)
  );
  const start = (safePage - 1) * safePageSize;

  return {
    items: filtered.slice(start, start + safePageSize).map(player => ({ ...player, pos: [...player.pos] })),
    total: filtered.length,
    page: safePage,
    pages,
    pageSize: safePageSize,
  };
}
