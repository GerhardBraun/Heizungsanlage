import { useMemo, useState } from 'react'
import { FELDER, GERAETE, type Feld } from '../felder'
import { formatWert, neueId, parseZahl, vorWann, zeitstempel, zeitstempelAusInput, zeitstempelZuInput } from '../format'
import type { Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  zustaende: string[]
  onSave: (neue: Messwert[], neueZustaende: string[]) => Promise<void>
}

const NEUER_ZUSTAND = '__neu__'

export default function Erfassen({ messwerte, zustaende, onSave }: Props) {
  const [eingaben, setEingaben] = useState<Record<string, string>>({})
  const [neuerZustand, setNeuerZustand] = useState('')
  const [zeitManuell, setZeitManuell] = useState(false)
  const [zeitInput, setZeitInput] = useState(() => zeitstempelZuInput(zeitstempel()))
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState('')

  // letzter erfasster Wert je Feld – als Orientierung neben dem Eingabefeld
  const letzte = useMemo(() => {
    const map: Record<string, Messwert> = {}
    for (const m of messwerte) {
      if (!map[m.feld] || m.zeit > map[m.feld].zeit) map[m.feld] = m
    }
    return map
  }, [messwerte])

  function setze(feldId: string, wert: string) {
    setEingaben((e) => ({ ...e, [feldId]: wert }))
    setMeldung('')
    setFehler('')
  }

  async function speichern() {
    setMeldung('')
    setFehler('')
    const zeit = zeitManuell ? zeitstempelAusInput(zeitInput) : zeitstempel()
    const neue: Messwert[] = []
    const neueZustaende: string[] = []
    const ungueltig: string[] = []

    for (const feld of FELDER) {
      let roh = (eingaben[feld.id] ?? '').trim()
      if (feld.typ === 'liste' && roh === NEUER_ZUSTAND) {
        roh = neuerZustand.trim()
        if (roh && !zustaende.includes(roh)) neueZustaende.push(roh)
      }
      if (roh === '') continue
      if (feld.typ === 'zahl') {
        const n = parseZahl(roh)
        if (n === null) {
          ungueltig.push(feld.label)
          continue
        }
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: n })
      } else {
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: roh })
      }
    }

    if (ungueltig.length) {
      setFehler(`Keine gültige Zahl: ${ungueltig.join(', ')}`)
      return
    }
    if (!neue.length) {
      setFehler('Es wurde kein Wert eingegeben.')
      return
    }
    await onSave(neue, neueZustaende)
    setEingaben({})
    setNeuerZustand('')
    setMeldung(`${neue.length} ${neue.length === 1 ? 'Wert' : 'Werte'} gespeichert (${zeit}).`)
  }

  function zuletzt(feld: Feld) {
    const m = letzte[feld.id]
    if (!m) return null
    return (
      <span className="zuletzt">
        zuletzt {formatWert(m)} · {vorWann(m.zeit)}
      </span>
    )
  }

  function eingabe(feld: Feld) {
    const wert = eingaben[feld.id] ?? ''
    if (feld.typ === 'auswahl') {
      return (
        <div className="segmented">
          {feld.optionen.map((o) => (
            <button
              key={o}
              type="button"
              className={wert === o ? 'active' : ''}
              onClick={() => setze(feld.id, wert === o ? '' : o)}
            >
              {o}
            </button>
          ))}
        </div>
      )
    }
    if (feld.typ === 'liste') {
      return (
        <>
          <select value={wert} onChange={(e) => setze(feld.id, e.target.value)}>
            <option value="">– nicht erfassen –</option>
            {zustaende.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
            <option value={NEUER_ZUSTAND}>＋ neuer Eintrag …</option>
          </select>
          {wert === NEUER_ZUSTAND && (
            <input
              type="text"
              autoFocus
              placeholder="neuer Zustand"
              value={neuerZustand}
              onChange={(e) => setNeuerZustand(e.target.value)}
            />
          )}
        </>
      )
    }
    return (
      <div className="zahl-eingabe">
        <input
          type="text"
          inputMode="decimal"
          placeholder={feld.dezimalen > 0 ? '00,0' : '0'}
          value={wert}
          onChange={(e) => setze(feld.id, e.target.value)}
        />
        <span className="einheit">{feld.einheit}</span>
      </div>
    )
  }

  function feldBlock(feld: Feld) {
    return (
      <div key={feld.id} className="feld">
        <div className="feld-kopf">
          <span className="feld-label">{feld.label}</span>
          {zuletzt(feld)}
        </div>
        {eingabe(feld)}
      </div>
    )
  }

  return (
    <div className="form">
      {GERAETE.map((g) => {
        const regel = FELDER.filter((f) => f.geraet === g.id && !f.gelegentlich)
        const gelegentlich = FELDER.filter((f) => f.geraet === g.id && f.gelegentlich)
        const offen = gelegentlich.some((f) => (eingaben[f.id] ?? '') !== '')
        return (
          <section key={g.id} className="geraet">
            <h2>{g.name}</h2>
            {regel.map(feldBlock)}
            {gelegentlich.length > 0 && (
              <details className="gelegentlich" open={offen || undefined}>
                <summary>Gelegentliche Messungen</summary>
                {gelegentlich.map(feldBlock)}
              </details>
            )}
          </section>
        )
      })}

      <label className="checkbox">
        <input
          type="checkbox"
          checked={zeitManuell}
          onChange={(e) => {
            setZeitManuell(e.target.checked)
            if (e.target.checked) setZeitInput(zeitstempelZuInput(zeitstempel()))
          }}
        />
        Zeitpunkt manuell angeben (sonst: jetzt)
      </label>
      {zeitManuell && (
        <input type="datetime-local" step="1" value={zeitInput} onChange={(e) => setZeitInput(e.target.value)} />
      )}

      {fehler && <div className="meldung fehler">{fehler}</div>}
      {meldung && <div className="meldung">{meldung}</div>}

      <div className="speichern-leiste">
        <button type="button" className="primary" onClick={speichern}>
          Speichern
        </button>
      </div>
    </div>
  )
}
