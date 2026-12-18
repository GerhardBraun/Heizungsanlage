import { useMemo, useState } from 'react'
import {
  FELDER,
  GRUPPEN,
  TEMPERATUR_PLAUSIBEL_MAX,
  VORRAT_VOLL_KG,
  istTemperatur,
  type Feld,
  type TabId,
} from '../felder'
import {
  formatMitEinheit,
  formatWert,
  neueId,
  parseFeldZahl,
  vorWann,
  zeitstempel,
  zeitstempelAusInput,
  zeitstempelZuInput,
} from '../format'
import type { Entwurf, Listen, Messwert } from '../types'

interface Props {
  tab: TabId
  messwerte: Messwert[]
  listen: Listen
  entwurf: Entwurf
  onEntwurfChange: (e: Entwurf) => void
  onSave: (neue: Messwert[], neueListeneintraege: Listen) => Promise<void>
}

const NEUER_EINTRAG = '__neu__'

export default function Erfassen({ tab, messwerte, listen, entwurf, onEntwurfChange, onSave }: Props) {
  const [zeitManuell, setZeitManuell] = useState(false)
  const [zeitInput, setZeitInput] = useState(() => zeitstempelZuInput(zeitstempel()))
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState('')

  const { eingaben } = entwurf
  const gruppen = GRUPPEN.filter((g) => g.tab === tab || g.tab === null)
  const felderDesTabs = FELDER.filter((f) => !f.berechnet && gruppen.some((g) => g.id === f.gruppe))

  // letzter erfasster Wert je Feld – als Orientierung neben dem Eingabefeld
  const letzte = useMemo(() => {
    const map: Record<string, Messwert> = {}
    for (const m of messwerte) {
      if (!map[m.feld] || m.zeit > map[m.feld].zeit) map[m.feld] = m
    }
    return map
  }, [messwerte])

  function aendern(teil: Partial<Entwurf>) {
    onEntwurfChange({ ...entwurf, ...teil })
    setMeldung('')
    setFehler('')
  }

  function setze(feldId: string, wert: string) {
    aendern({ eingaben: { ...eingaben, [feldId]: wert } })
  }

  async function speichern() {
    setMeldung('')
    setFehler('')
    const zeit = zeitManuell ? zeitstempelAusInput(zeitInput) : zeitstempel()
    const neue: Messwert[] = []
    const neueListeneintraege: Listen = {}
    const ungueltig: string[] = []
    const unplausibel: string[] = []

    for (const feld of felderDesTabs) {
      let roh = (eingaben[feld.id] ?? '').trim()
      if (feld.typ === 'liste' && roh === NEUER_EINTRAG) {
        roh = (entwurf.neu[feld.id] ?? '').trim()
        if (roh && !(listen[feld.id] ?? []).includes(roh)) neueListeneintraege[feld.id] = [roh]
      }
      if (roh === '') continue
      if (feld.typ === 'zahl') {
        const n = parseFeldZahl(feld, roh)
        if (n === null) {
          ungueltig.push(feld.label)
          continue
        }
        if (istTemperatur(feld) && n > TEMPERATUR_PLAUSIBEL_MAX) unplausibel.push(`${feld.label}: ${formatMitEinheit(n, feld)}`)
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: n })
      } else {
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: roh })
      }
    }

    if (ungueltig.length) {
      setFehler(`Keine gültige Zahl: ${ungueltig.join(', ')}`)
      return
    }

    // Auffüllen: Vorrat vorher = eingetragener Wert, nachgefüllt bis VORRAT_VOLL_KG
    if (tab === 'lauf' && entwurf.auffuellen) {
      const vorrat = neue.find((m) => m.feld === 'lauf_vorrat')
      if (!vorrat) {
        setFehler('Zum Auffüllen bitte den Vorrat vor dem Auffüllen eintragen.')
        return
      }
      const vorher = vorrat.wert as number
      if (vorher > VORRAT_VOLL_KG) {
        setFehler(`Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.`)
        return
      }
      const menge = Math.round((VORRAT_VOLL_KG - vorher) * 1000) / 1000
      neue.push({ id: neueId(), zeit, feld: 'lauf_nachgefuellt', wert: menge })
    }

    if (!neue.length) {
      setFehler('Es wurde kein Wert eingegeben.')
      return
    }
    if (
      unplausibel.length &&
      !confirm(`Über ${TEMPERATUR_PLAUSIBEL_MAX} °C – wirklich so speichern?\n\n${unplausibel.join('\n')}`)
    ) {
      return
    }

    await onSave(neue, neueListeneintraege)

    // nur die Felder dieser Registerkarte leeren
    const rest = { ...eingaben }
    const restNeu = { ...entwurf.neu }
    for (const f of felderDesTabs) {
      delete rest[f.id]
      delete restNeu[f.id]
    }
    onEntwurfChange({ eingaben: rest, neu: restNeu, auffuellen: tab === 'lauf' ? false : entwurf.auffuellen })
    const aufgefuellt = neue.find((m) => m.feld === 'lauf_nachgefuellt')
    const anzahl = neue.length - (aufgefuellt ? 1 : 0)
    setMeldung(
      `${anzahl} ${anzahl === 1 ? 'Wert' : 'Werte'} gespeichert (${zeit})` +
        (aufgefuellt ? ` – ${formatWert(aufgefuellt)} nachgefüllt auf ${VORRAT_VOLL_KG} kg.` : '.'),
    )
  }

  function zuletzt(feld: Feld) {
    const m = letzte[feld.id]
    if (!m || feld.typ === 'text') return null
    let text = formatWert(m)
    const nach = letzte['lauf_nachgefuellt']
    if (feld.id === 'lauf_vorrat' && nach && nach.zeit === m.zeit) {
      text = `${VORRAT_VOLL_KG} kg (aufgefüllt)`
    }
    return (
      <span className="zuletzt" title={`zuletzt ${text} · ${vorWann(m.zeit)}`}>
        {text} · {vorWann(m.zeit)}
      </span>
    )
  }

  function eingabe(feld: Feld) {
    const wert = eingaben[feld.id] ?? ''
    switch (feld.typ) {
      case 'auswahl':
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
      case 'liste':
        return (
          <div className="liste-eingabe">
            <select value={wert} onChange={(e) => setze(feld.id, e.target.value)}>
              <option value="">– nicht erfassen –</option>
              {(listen[feld.id] ?? []).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
              <option value={NEUER_EINTRAG}>＋ neuer Eintrag …</option>
            </select>
            {wert === NEUER_EINTRAG && (
              <input
                type="text"
                autoFocus
                placeholder={`neuer Eintrag für „${feld.label}“`}
                value={entwurf.neu[feld.id] ?? ''}
                onChange={(e) => aendern({ neu: { ...entwurf.neu, [feld.id]: e.target.value } })}
              />
            )}
          </div>
        )
      case 'text':
        return <textarea rows={2} value={wert} onChange={(e) => setze(feld.id, e.target.value)} />
      case 'zahl': {
        const temperatur = istTemperatur(feld)
        // Vorschau, wie eine Temperatur ohne Komma ausgelegt wird
        const n = temperatur && wert.trim() && !/[.,]/.test(wert) ? parseFeldZahl(feld, wert) : null
        return (
          <div className="zahl-eingabe">
            {n !== null && (
              <span className={n > TEMPERATUR_PLAUSIBEL_MAX ? 'vorschau warnung' : 'vorschau'}>
                = {formatMitEinheit(n, feld)}
              </span>
            )}
            <input
              type="text"
              inputMode="decimal"

              value={wert}
              onChange={(e) => setze(feld.id, e.target.value)}
            />
            <span className="einheit">{feld.einheit}</span>
            {feld.id === 'lauf_vorrat' && (
              <label className="auffuellen">
                <input
                  type="checkbox"
                  checked={entwurf.auffuellen}
                  onChange={(e) => aendern({ auffuellen: e.target.checked })}
                />
                Auffüllen
              </label>
            )}
          </div>
        )
      }
    }
  }

  function feldBlock(feld: Feld) {
    return (
      <div key={feld.id} className="feld">
        {/* Auswahl mit vielen Optionen: Knöpfe über die ganze Breite, Beschriftung darüber */}
        <div className={feld.typ === 'auswahl' && feld.optionen.length > 3 ? 'feld-zeile breit' : 'feld-zeile'}>
          <div className="feld-kopf">
            <span className="feld-label">{feld.label}</span>
            {zuletzt(feld)}
          </div>
          <div className="feld-eingabe">{eingabe(feld)}</div>
        </div>
        {feld.id === 'lauf_vorrat' && entwurf.auffuellen && (
          <span className="hinweis-klein">
            Eingetragen wird der Vorrat <em>vor</em> dem Auffüllen; danach {VORRAT_VOLL_KG} kg.
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="form">
      {gruppen.map((g) => {
        const felder = felderDesTabs.filter((f) => f.gruppe === g.id)
        const regel = felder.filter((f) => !f.gelegentlich)
        const gelegentlich = felder.filter((f) => f.gelegentlich)
        const offen = gelegentlich.some((f) => (eingaben[f.id] ?? '') !== '')
        return (
          <section key={g.id} className={g.tab ? 'geraet' : 'geraet ohne-rahmen'}>
            {g.tab && <h2>{g.name}</h2>}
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
