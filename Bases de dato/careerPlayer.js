// Jugador DENTRO de una carrera. El catálogo es de referencia: aquí se copia lo necesario
// y se guardan valores propios. Editar un jugador de carrera no toca el catálogo ni otras carreras.
import { getCatalogPlayer } from "./catalogService";

const uid = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

// Valores editables por carrera (el resto se lee del catálogo vía catalogId).
export function buildCareerPlayerFromCatalog(cat, overrides = {}) {
  return {
    id: `car_${uid()}`,           // id propio de la carrera
    origin: "real",
    catalogId: cat.id,             // referencia al catálogo (solo lectura)
    name: cat.name,
    nationality: cat.nationality,
    club: cat.club ? cat.club.name : "",
    league: cat.club ? cat.club.league : "",
    positions: cat.positions,
    position: cat.position,        // posición asignada en la plantilla (editable)
    age: cat.age,
    ovr: cat.ovr,
    pot: cat.pot,
    marketValue: cat.marketValue ?? null,
    jerseyNumber: cat.club?.jerseyNumber ?? null,
    attributes: { ...cat.attributes },
    ...overrides,
  };
}

export async function createFromCatalogId(catalogId, overrides) {
  const cat = await getCatalogPlayer(catalogId);
  if (!cat) throw new Error(`Jugador ${catalogId} no encontrado en el catálogo`);
  return buildCareerPlayerFromCatalog(cat, overrides);
}

// Jugadores que no existen en el catálogo: canteranos, ficticios, generados por IA...
export function createManualPlayer(data, _source = "manual") {
  return {
    id: `car_${uid()}`,
    origin: "original",
    name: "", nationality: "", club: "", league: "",
    positions: data.position ? [data.position] : [],
    position: "", age: 18, ovr: 50, pot: 60, marketValue: null, jerseyNumber: null,
    attributes: null,
    ...data,
  };
}

// Restablecer a los valores del catálogo (solo si viene de él)
export async function resetToCatalog(player) {
  if (!player.catalogId) return player;
  const cat = await getCatalogPlayer(player.catalogId);
  return cat ? { ...buildCareerPlayerFromCatalog(cat), id: player.id, jerseyNumber: player.jerseyNumber } : player;
}
