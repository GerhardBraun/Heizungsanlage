import { useEffect, useMemo, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import {
  AUCH_ANZEIGEN,
  ERFASSUNGS_TABS,
  FELD_NACH_ID,
  FELDER,
  GRUPPEN,
  KORREKTUR_SEKUNDEN,
  TEMPERATUR_PLAUSIBEL_MAX,
  VORRAT_VOLL_KG,
  ZEILEN,
  istTemperatur,
  type Feld,
  type TabId,
  type ZahlFeld,
} from '../felder'
import {
  formatMitEinheit,
  formatWert,
  formatZahl,
  neueId,
  parseFeldZahl,
  vorWann,
  zeitstempel,
  zeitstempelAusInput,
  zeitstempelZuInput,
} from '../format'
import { gleicherEintrag, korrekturFrage, korrigierterEintrag } from '../tippfehler'
import type { Entwurf, Listen, Messwert } from '../types'

interface Props {
  tab: TabId
  messwerte: Messwert[]
  listen: Listen
  entwurf: Entwurf
  onEntwurfChange: Dispatch<SetStateAction<Entwurf>>
  /** speichert und gibt die Zahl der per 20-Sekunden-Regel ersetzten Einträge zurück */
  onSave: (neue: Messwert[], neueListeneintraege: Listen) => Promise<number>
  /** Schreibfehler eines Listeneintrags korrigieren; gibt die Zahl der angepassten Werte zurück */
  onListenKorrektur: (feldId: string, alt: string, neu: string) => Promise<number>
}

const NEUER_EINTRAG = '__neu__'
const AUFGEKLAPPT_KEY = 'heizung.aufgeklappt'

/**
 * Karten mit „sofort“ (Messreihen) speichern jedes Feld beim Antippen bzw. Verlassen;
 * die übrigen sammeln die Eingaben und speichern sie gemeinsam mit „Speichern“.
 */
export default function Erfassen({ tab, messwerte, listen, entwurf, onEntwurfChange, onSave, onListenKorrektur }: Props) {
  const [zeitManuell, setZeitManuell] = useState(false)
  const [zeitInput, setZeitInput] = useState(() => zeitstempelZuInput(zeitstempel()))
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [blink, setBlink] = useState<string[]>([])
  // aufgeklappte „Gelegentliche Messungen“ je Gruppe – bleibt beim Speichern und Neuladen erhalten
  const [aufgeklappt, setAufgeklappt] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(AUFGEKLAPPT_KEY) ?? '[]')
    } catch {
      return []
    }
  })

  function klappen(gruppeId: string, offen: boolean) {
    setAufgeklappt((a) => {
      if (offen === a.includes(gruppeId)) return a
      const neu = offen ? [...a, gruppeId] : a.filter((x) => x !== gruppeId)
      localStorage.setItem(AUFGEKLAPPT_KEY, JSON.stringify(neu))
      return neu
    })
  }

  const sofort = ERFASSUNGS_TABS.find((t) => t.id === tab)?.sofort ?? false
  const { eingaben } = entwurf
  const gruppen = GRUPPEN.filter((g) => g.tab === tab || g.tab === null)
  const felderDesTabs = FELDER.filter((f) => !f.berechnet && gruppen.some((g) => g.id === f.gruppe))

  // letzter erfasster Wert je Feld
  const letzte = useMemo(() => {
    const map: Record<string, Messwert> = {}
    for (const m of messwerte) {
      if (!map[m.feld] || m.zeit > map[m.feld].zeit) map[m.feld] = m
    }
    return map
  }, [messwerte])

  useEffect(() => {
    if (!blink.length) return
    const t = setTimeout(() => setBlink([]), 1200)
    return () => clearTimeout(t)
  }, [blink])

  function setze(feldId: string, wert: string) {
    onEntwurfChange((e) => ({ ...e, eingaben: { ...e.eingaben, [feldId]: wert } }))
    if (fehler?.feld === feldId) setFehler(null)
    if (!sofort) setMeldung('')
  }

  function leere(feldIds: string[]) {
    onEntwurfChange((e) => {
      const eingaben = { ...e.eingaben }
      const neu = { ...e.neu }
      for (const id of feldIds) {
        delete eingaben[id]
        delete neu[id]
      }
      return { ...e, eingaben, neu }
    })
  }

  function aktuelleZeit(): string {
    return zeitManuell ? zeitstempelAusInput(zeitInput) : zeitstempel()
  }

  async function speichern(neue: Messwert[], neueListeneintraege: Listen = {}) {
    const ersetzt = await onSave(neue, neueListeneintraege)
    setBlink(neue.map((m) => m.feld))
    setFehler(null)
    const eigene = neue.filter((m) => m.feld !== 'lauf_nachgefuellt')
    const nach = neue.find((m) => m.feld === 'lauf_nachgefuellt')
    const text =
      eigene.length > 2
        ? `${eigene.length} Werte`
        : eigene.map((m) => `${FELD_NACH_ID[m.feld]?.label ?? m.feld}: ${formatWert(m)}`).join(', ')
    setMeldung(
      `✓ ${text}${nach ? ` · ${formatWert(nach)} nachgefüllt` : ''}` +
        (ersetzt ? ' – korrigiert' : ' – gespeichert') +
        (zeitManuell || !sofort ? ` (${neue[0].zeit})` : ''),
    )
  }

  /** Eingabe eines Zahlfelds auswerten; null bei Fehler oder abgelehnter Rückfrage */
  function zahlAuswerten(feld: ZahlFeld, roh: string): number | null {
    const letzter = letzte[feld.id]
    const n = parseFeldZahl(feld, roh, typeof letzter?.wert === 'number' ? letzter.wert : undefined)
    if (n === null) {
      setFehler({ feld: feld.id, text: `${feld.label}: „${roh}“ ist keine gültige Zahl.` })
      return null
    }
    if (
      istTemperatur(feld) &&
      n > TEMPERATUR_PLAUSIBEL_MAX &&
      !confirm(`${feld.label}: ${formatMitEinheit(n, feld)} – über ${TEMPERATUR_PLAUSIBEL_MAX} °C. Wirklich so speichern?`)
    ) {
      return null
    }
    return n
  }

  // --- sofort speichern (Messreihen) ---

  async function sofortSpeichern(feld: Feld, wert: string | number, neueListeneintraege: Listen = {}) {
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert }], neueListeneintraege)
    leere([feld.id])
  }

  async function feldVerlassen(feld: Feld) {
    if (!sofort) return
    const roh = (eingaben[feld.id] ?? '').trim()
    if (!roh) return
    if (feld.typ === 'zahl') {
      const n = zahlAuswerten(feld, roh)
      if (n === null) return
      if (feld.id === 'lauf_vorrat' && entwurf.auffuellen) {
        // Vorrat mit Auffüllen: Vorrat vorher + Nachfüllmenge, gleicher Zeitstempel
        if (n > VORRAT_VOLL_KG) {
          setFehler({ feld: feld.id, text: `Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.` })
          return
        }
        const zeit = aktuelleZeit()
        const menge = Math.round((VORRAT_VOLL_KG - n) * 1000) / 1000
        await speichern([
          { id: neueId(), zeit, feld: feld.id, wert: n },
          { id: neueId(), zeit, feld: 'lauf_nachgefuellt', wert: menge },
        ])
        leere([feld.id])
        onEntwurfChange((e) => ({ ...e, auffuellen: false }))
        return
      }
      await sofortSpeichern(feld, n)
    } else {
      await sofortSpeichern(feld, roh)
    }
  }

  async function neuerListeneintragVerlassen(feld: Feld) {
    if (!sofort) return
    const eingabe = (entwurf.neu[feld.id] ?? '').trim()
    if (!eingabe) {
      leere([feld.id])
      return
    }
    const wert = gleicherEintrag(eingabe, listen[feld.id] ?? []) ?? eingabe
    if (await alsKorrektur(feld, wert)) return
    await sofortSpeichern(feld, wert, (listen[feld.id] ?? []).includes(wert) ? {} : { [feld.id]: [wert] })
  }

  /**
   * Ist ein neuer Listeneintrag offensichtlich die Korrektur eines Schreibfehlers, wird nach
   * Rückfrage nur die Liste (samt erfasster Werte) korrigiert – ohne neuen Zeitstempel.
   */
  async function alsKorrektur(feld: Feld, wert: string): Promise<boolean> {
    const alt = korrigierterEintrag(wert, listen[feld.id] ?? [])
    if (!alt || !confirm(korrekturFrage(alt, wert))) return false
    const anzahl = await onListenKorrektur(feld.id, alt, wert)
    leere([feld.id])
    setMeldung(`✓ ${feld.label}: „${alt}“ → „${wert}“ korrigiert` + (anzahl ? ` (auch in ${anzahl} erfassten Werten)` : ''))
    return true
  }

  // --- gesammelt speichern (Knopf „Speichern“) ---

  async function alleSpeichern() {
    setMeldung('')
    setFehler(null)
    const zeit = aktuelleZeit()
    const neue: Messwert[] = []
    const neueListeneintraege: Listen = {}

    for (const feld of felderDesTabs) {
      let roh = (eingaben[feld.id] ?? '').trim()
      if (feld.typ === 'liste' && roh === NEUER_EINTRAG) {
        roh = (entwurf.neu[feld.id] ?? '').trim()
        roh = gleicherEintrag(roh, listen[feld.id] ?? []) ?? roh
        if (roh && (await alsKorrektur(feld, roh))) continue
        if (roh && !(listen[feld.id] ?? []).includes(roh)) neueListeneintraege[feld.id] = [roh]
      }
      if (roh === '') continue
      if (feld.typ === 'zahl') {
        const n = zahlAuswerten(feld, roh)
        if (n === null) return
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: n })
      } else {
        neue.push({ id: neueId(), zeit, feld: feld.id, wert: roh })
      }
    }

    // Auffüllen: Vorrat vorher = eingetragener Wert, nachgefüllt bis VORRAT_VOLL_KG
    if (entwurf.auffuellen) {
      const vorrat = neue.find((m) => m.feld === 'lauf_vorrat')
      if (!vorrat) {
        setFehler({ feld: 'lauf_vorrat', text: 'Zum Auffüllen bitte den Vorrat vor dem Auffüllen eintragen.' })
        return
      }
      if ((vorrat.wert as number) > VORRAT_VOLL_KG) {
        setFehler({ feld: 'lauf_vorrat', text: `Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.` })
        return
      }
      const menge = Math.round((VORRAT_VOLL_KG - (vorrat.wert as number)) * 1000) / 1000
      neue.push({ id: neueId(), zeit, feld: 'lauf_nachgefuellt', wert: menge })
    }

    if (!neue.length) {
      setMeldung('Es wurde kein Wert eingegeben.')
      return
    }
    await speichern(neue, neueListeneintraege)
    leere(felderDesTabs.map((f) => f.id))
    onEntwurfChange((e) => ({ ...e, auffuellen: false }))
  }

  // --- Darstellung ---

  /** letzter Wert als Platzhalter im Feld */
  function platzhalter(feld: Feld): string {
    const m = letzte[feld.id]
    if (!m || feld.ohneLetztenWert) return ''
    if (feld.id === 'lauf_vorrat') {
      const nach = letzte['lauf_nachgefuellt']
      if (nach && nach.zeit === m.zeit) return String(VORRAT_VOLL_KG)
    }
    if (feld.typ === 'zahl' && typeof m.wert === 'number') return formatZahl(m.wert, feld.dezimalen)
    return String(m.wert)
  }

  /** letzter Wert als Eingabetext (Dezimalkomma, ohne Tausenderpunkt) – für „unverändert“ */
  function letzterAlsEingabe(feld: Feld): string {
    const m = letzte[feld.id]
    if (!m) return ''
    if (feld.id === 'lauf_vorrat') {
      const nach = letzte['lauf_nachgefuellt']
      if (nach && nach.zeit === m.zeit) return String(VORRAT_VOLL_KG)
    }
    return typeof m.wert === 'number' ? String(m.wert).replace('.', ',') : String(m.wert)
  }

  /** Alter des letzten Werts (bei Zeilen mit mehreren Feldern: des neuesten) */
  function alter(felder: Feld[]) {
    const ms = felder.map((f) => letzte[f.id]).filter((m): m is Messwert => !!m)
    if (!ms.length) return null
    const neuester = ms.reduce((a, b) => (a.zeit > b.zeit ? a : b))
    const nach = letzte['lauf_nachgefuellt']
    const aufgefuellt = felder.some((f) => f.id === 'lauf_vorrat') && nach && nach.zeit === neuester.zeit
    return (
      <span className="zuletzt">
        {aufgefuellt ? 'aufgefüllt ' : ''}
        {vorWann(neuester.zeit)}
      </span>
    )
  }

  function enterVerlaesst(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') e.currentTarget.blur()
  }

  function eingabe(feld: Feld) {
    const wert = eingaben[feld.id] ?? ''
    const klassen = [blink.includes(feld.id) ? 'gespeichert' : '', fehler?.feld === feld.id ? 'ungueltig' : '']
      .filter(Boolean)
      .join(' ')
    switch (feld.typ) {
      case 'auswahl': {
        const zuletzt = feld.ohneLetztenWert ? undefined : letzte[feld.id]?.wert
        return (
          <div className={`segmented ${klassen}`}>
            {feld.optionen.map((o) => {
              // sofort: der letzte Zustand ist gefüllt markiert;
              // gesammelt: die Auswahl ist gefüllt, der letzte gespeicherte Zustand umrandet
              let klasse = ''
              if (sofort) klasse = zuletzt === o ? 'active' : ''
              else if (wert === o) klasse = 'active'
              else if (!wert && zuletzt === o) klasse = 'zuletzt'
              return (
                <button
                  key={o}
                  type="button"
                  className={klasse}
                  onClick={() => (sofort ? sofortSpeichern(feld, o) : setze(feld.id, wert === o ? '' : o))}
                >
                  {o}
                </button>
              )
            })}
          </div>
        )
      }
      case 'liste':
        return (
          <div className="liste-eingabe">
            <select
              className={`${wert ? '' : 'leer'} ${klassen}`}
              value={wert}
              onChange={(e) => {
                const v = e.target.value
                if (sofort && v && v !== NEUER_EINTRAG) sofortSpeichern(feld, v)
                else setze(feld.id, v)
              }}
            >
              <option value="">{platzhalter(feld) || '– auswählen –'}</option>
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
                onChange={(e) => {
                  const v = e.target.value
                  onEntwurfChange((x) => ({ ...x, neu: { ...x.neu, [feld.id]: v } }))
                }}
                onBlur={() => neuerListeneintragVerlassen(feld)}
                onKeyDown={sofort ? enterVerlaesst : undefined}
              />
            )}
          </div>
        )
      case 'text':
        return (
          <textarea
            rows={2}
            className={klassen}
            value={wert}
            onChange={(e) => setze(feld.id, e.target.value)}
            onBlur={() => feldVerlassen(feld)}
          />
        )
      case 'zahl': {
        // Vorschau, wie eine Kurzeingabe ausgelegt wird (Temperatur ohne Komma, Zählerstand)
        const letzter = letzte[feld.id]?.wert
        const n =
          (istTemperatur(feld) || feld.fortlaufend) && wert.trim() && !/[.,]/.test(wert)
            ? parseFeldZahl(feld, wert, typeof letzter === 'number' ? letzter : undefined)
            : null
        const zeigeVorschau = n !== null && formatZahl(n, feld.dezimalen) !== wert.trim()
        // „unverändert“ nur auf Karten mit Speichern-Knopf; dort rückt „Auffüllen“ in eine eigene Zeile
        const mitUnveraendert = feld.unveraendert && !sofort
        const letzterText = letzterAlsEingabe(feld)
        const auffuellen = feld.id === 'lauf_vorrat' && (
          // mousedown abfangen: das Antippen des Kästchens soll das Vorrat-Feld nicht
          // verlassen (und damit auf der Karte Geräte nicht schon ohne Auffüllen speichern)
          <label
            className={mitUnveraendert ? 'auffuellen eigene-zeile' : 'auffuellen'}
            onMouseDown={(e) => e.preventDefault()}
          >
            <input
              type="checkbox"
              checked={entwurf.auffuellen}
              onChange={(e) => {
                const an = e.target.checked
                onEntwurfChange((x) => ({ ...x, auffuellen: an }))
              }}
            />
            Auffüllen
          </label>
        )
        return (
          <>
            <div className="zahl-eingabe">
              {zeigeVorschau && (
                <span className={istTemperatur(feld) && n > TEMPERATUR_PLAUSIBEL_MAX ? 'vorschau warnung' : 'vorschau'}>
                  = {formatZahl(n, feld.dezimalen)}
                </span>
              )}
              <input
                type="text"
                inputMode="decimal"
                className={klassen}
                placeholder={platzhalter(feld)}
                value={wert}
                onChange={(e) => setze(feld.id, e.target.value)}
                onBlur={() => feldVerlassen(feld)}
                onKeyDown={sofort ? enterVerlaesst : undefined}
              />
              {feld.einheit && <span className="einheit">{feld.einheit}</span>}
              {mitUnveraendert && (
                <button
                  type="button"
                  className={wert !== '' && wert === letzterText ? 'unveraendert active' : 'unveraendert'}
                  disabled={!letzterText}
                  title="letzten Wert zum neuen Zeitpunkt bestätigen"
                  onClick={() => setze(feld.id, wert === letzterText ? '' : letzterText)}
                >
                  unverändert
                </button>
              )}
              {!mitUnveraendert && auffuellen}
            </div>
            {mitUnveraendert && auffuellen}
          </>
        )
      }
    }
  }

  function feldBlock(feld: Feld) {
    const breit = feld.typ === 'auswahl' && feld.optionen.length > 3
    return (
      <div key={feld.id} className="feld">
        {/* Auswahl mit vielen Optionen: Knöpfe über die ganze Breite, Beschriftung darüber */}
        <div className={breit ? 'feld-zeile breit' : 'feld-zeile'}>
          <div className="feld-kopf">
            <span className="feld-label">{feld.label}</span>
            {!feld.ohneLetztenWert && alter([feld])}
          </div>
          <div className="feld-eingabe">{eingabe(feld)}</div>
        </div>
        {feld.id === 'lauf_vorrat' && entwurf.auffuellen && (
          <span className="hinweis-klein">
            Eingetragen wird der Vorrat <em>vor</em> dem Auffüllen; danach {VORRAT_VOLL_KG} kg.
          </span>
        )}
        {fehler?.feld === feld.id && <span className="fehler-klein">{fehler.text}</span>}
      </div>
    )
  }

  /** mehrere Felder in einer Zeile (siehe ZEILEN) */
  function zeilenBlock(label: string, titel: string | undefined, plaetze: (Feld | null)[]) {
    const felder = plaetze.filter((x): x is Feld => !!x)
    const f = felder.find((x) => fehler?.feld === x.id)
    return (
      <div key={felder[0].id} className="feld">
        {titel && <div className="zeilen-titel">{titel}</div>}
        <div className="feld-zeile">
          <div className="feld-kopf">
            <span className="feld-label">{label}</span>
            {alter(felder)}
          </div>
          <div className="feld-eingabe mehrfach">
            {plaetze.map((x, i) =>
              x ? (
                <div key={x.id} className="teilfeld">
                  <span className="teil-label">{x.kurz}</span>
                  {eingabe(x)}
                </div>
              ) : (
                <div key={`leer${i}`} className="teilfeld" />
              ),
            )}
          </div>
        </div>
        {f && <span className="fehler-klein">{fehler?.text}</span>}
      </div>
    )
  }

  /** Felder einer Gruppe in Zeilen: Felder aus ZEILEN zusammen an der Stelle des ersten */
  function bloecke(felder: Feld[]) {
    const ergebnis = []
    for (const feld of felder) {
      const zeile = ZEILEN.find((z) => z.felder.includes(feld.id))
      if (!zeile) {
        ergebnis.push(feldBlock(feld))
      } else if (zeile.felder[0] === feld.id) {
        ergebnis.push(zeilenBlock(zeile.label, zeile.titel, zeile.felder.map((id) => (id ? FELD_NACH_ID[id] : null))))
      }
      for (const a of AUCH_ANZEIGEN.filter((x) => x.nach === feld.id)) ergebnis.push(feldBlock(FELD_NACH_ID[a.feld]))
    }
    return ergebnis
  }

  return (
    <div className="form">
      {gruppen.map((g) => {
        const felder = felderDesTabs.filter((f) => f.gruppe === g.id)
        const regel = felder.filter((f) => !f.gelegentlich)
        const gelegentlich = felder.filter((f) => f.gelegentlich)
        return (
          <section key={g.id} className={g.tab ? 'geraet' : 'geraet ohne-rahmen'}>
            {g.tab && <h2>{g.name}</h2>}
            {bloecke(regel)}
            {gelegentlich.length > 0 && (
              <details
                className="gelegentlich"
                open={aufgeklappt.includes(g.id)}
                onToggle={(e) => klappen(g.id, e.currentTarget.open)}
              >
                <summary>Gelegentliche Messungen</summary>
                {bloecke(gelegentlich)}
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

      {sofort && (
        <p className="hinweis">
          Jeder Wert wird sofort gespeichert. Ein neuer Wert innerhalb von {KORREKTUR_SEKUNDEN} Sekunden ersetzt den
          vorigen desselben Felds.
        </p>
      )}

      <div className="status-leiste">
        {meldung && <div className="meldung">{meldung}</div>}
        {!sofort && (
          <button type="button" className="primary" onClick={alleSpeichern}>
            Speichern
          </button>
        )}
      </div>
    </div>
  )
}
