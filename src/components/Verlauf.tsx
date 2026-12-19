import { useMemo, useState } from 'react'
import { EREIGNIS_ZU, FELD_NACH_ID, FELDER, GRUPPEN, feldTitel, type GruppeId } from '../felder'
import { formatWert, formatZeit } from '../format'
import TempGrafik from './TempGrafik'
import type { Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  onDelete: (ids: string[]) => Promise<void>
}

const SEITE = 50

export default function Verlauf({ messwerte, onDelete }: Props) {
  const [geraet, setGeraet] = useState<GruppeId | ''>('')
  const [feld, setFeld] = useState('')
  const [anzahl, setAnzahl] = useState(SEITE)

  const gruppen = useMemo(() => {
    const gefiltert = messwerte.filter((m) => {
      const f = FELD_NACH_ID[m.feld]
      if (feld) return m.feld === feld
      if (geraet) return f?.gruppe === geraet
      return true
    })
    const map = new Map<string, Messwert[]>()
    for (const m of gefiltert) {
      const liste = map.get(m.zeit) ?? []
      liste.push(m)
      map.set(m.zeit, liste)
    }
    const reihenfolge = new Map(FELDER.map((f, i) => [f.id, i]))
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([zeit, werte]) => ({
        zeit,
        werte: werte.sort((a, b) => (reihenfolge.get(a.feld) ?? 99) - (reihenfolge.get(b.feld) ?? 99)),
      }))
  }, [messwerte, geraet, feld])

  async function loeschen(m: Messwert) {
    const f = FELD_NACH_ID[m.feld]
    // mit dem Stand auch das zugehörige Ereignis löschen (Nachfüllmenge, Zurücksetzen)
    const ereignis = EREIGNIS_ZU[m.feld]
    const nach = ereignis
      ? messwerte.find((x) => x.feld === ereignis.ereignisFeld && x.zeit === m.zeit)
      : undefined
    const text = `${f?.label ?? m.feld} = ${formatWert(m)}${nach && ereignis ? ` (und ${ereignis.partizip})` : ''}`
    if (confirm(`${text}\n(${formatZeit(m.zeit)})\n\nLöschen?`)) {
      await onDelete(nach ? [m.id, nach.id] : [m.id])
    }
  }

  const feldOptionen = FELDER.filter((f) => !geraet || f.gruppe === geraet)

  return (
    <div className="form">
      <h2>Temperaturen</h2>
      <TempGrafik messwerte={messwerte} />

      <h2>Alle Einträge</h2>
      <div className="filter-zeile">
        <select
          value={geraet}
          onChange={(e) => {
            setGeraet(e.target.value as GruppeId | '')
            setFeld('')
          }}
        >
          <option value="">Alle Bereiche</option>
          {GRUPPEN.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select value={feld} onChange={(e) => setFeld(e.target.value)}>
          <option value="">Alle Werte</option>
          {feldOptionen.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {gruppen.length === 0 && <p className="hinweis">Noch keine Werte erfasst.</p>}

      {gruppen.slice(0, anzahl).map((g) => (
        <div key={g.zeit} className="eintrag">
          <div className="eintrag-zeit">{formatZeit(g.zeit)}</div>
          {g.werte.map((m) => {
            const f = FELD_NACH_ID[m.feld]
            return (
              <div key={m.id} className="eintrag-wert">
                <span className="eintrag-label">{f ? feldTitel(f) : m.feld}</span>
                <span className={f?.typ === 'text' ? 'eintrag-text' : 'eintrag-zahl'}>{formatWert(m)}</span>
                <button type="button" className="loeschen" aria-label="Löschen" onClick={() => loeschen(m)}>
                  ×
                </button>
              </div>
            )
          })}
        </div>
      ))}

      {gruppen.length > anzahl && (
        <button type="button" onClick={() => setAnzahl((a) => a + SEITE)}>
          Ältere anzeigen ({gruppen.length - anzahl} weitere Zeitpunkte)
        </button>
      )}
    </div>
  )
}
