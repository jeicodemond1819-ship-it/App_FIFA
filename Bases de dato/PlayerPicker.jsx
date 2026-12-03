// Selector con búsqueda. Úsalo donde hoy buscas jugadores (p. ej. intereses de fichajes).
// Props: onSelect(careerPlayer), onCreateManual(textoBuscado)
import { useEffect, useState } from "react";
import { searchCatalog } from "./catalogService";
import { createFromCatalogId } from "./careerPlayer";

export default function PlayerPicker({ onSelect, onCreateManual, placeholder = "Buscar jugador…" }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {      // debounce 150 ms
      try {
        const r = await searchCatalog(q);
        if (!cancelled) setResults(r);
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    }, 150);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  const pick = async (item) => {
    setBusy(true);
    try {
      onSelect(await createFromCatalogId(item.id));
      setQ(""); setResults([]);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} disabled={busy} />
      {error && <p role="alert">{error}</p>}
      <ul>
        {results.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => pick(p)} disabled={busy}>
              {p.n} · {p.pos.join("/")} · {p.o}/{p.p} · {p.a} años · {p.c || "Sin club"} · {p.nat}
            </button>
          </li>
        ))}
      </ul>
      {q.trim().length >= 2 && (
        <button type="button" onClick={() => onCreateManual?.(q.trim())}>
          Crear jugador manualmente: «{q.trim()}»
        </button>
      )}
    </div>
  );
}
