import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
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
import type { Entwurf, Listen, Messwert } from '../types'

interface Props {
  tab: TabId
  messwerte: Messwert[]
  listen: Listen
  entwurf: Entwurf
  onEntwurfChange: Dispatch<SetStateAction<Entwurf>>
  /** speichert und gibt die Zahl der per 20-Sekunden-Regel ersetzten Einträge zurück */
  onSave: (neue: Messwert[], neueListeneintraege: Listen) => Promise<number>
  onDelete: (ids: string[]) => Promise<void>
}

const NEUER_EINTRAG = '__neu__'
const KORREKTUR_MS = KORREKTUR_SEKUNDEN * 1000

/** Jedes Feld wird sofort gespeichert: Knöpfe und Listen beim Antippen, Eingabefelder beim Verlassen. */
export default function Erfassen({ tab, messwerte, listen, entwurf, onEntwurfChange, onSave, onDelete }: Props) {
  const [zeitManuell, setZeitManuell] = useState(false)
  const [zeitInput, setZeitInput] = useState(() => zeitstempelZuInput(zeitstempel()))
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [blink, setBlink] = useState<string[]>([])
  // Zeitpunkt (Date.now) und Eintrag der letzten Speicherung je Feld – für das Auffüllen
  const gespeichert = useRef<Record<string, { t: number; m: Messwert }>>({})
  const [, setTick] = useState(0)
  // laufendes Speichern des Vorrats und aktueller Entwurf – für das Auffüllen-Kästchen, dessen
  // Klick das Verlassen (und damit Speichern) des Vorrat-Felds auslöst
  const vorratLaeuft = useRef<Promise<void> | null>(null)
  const entwurfRef = useRef(entwurf)
  entwurfRef.current = entwurf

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
  }

  function leere(feldId: string) {
    onEntwurfChange((e) => {
      const eingaben = { ...e.eingaben }
      const neu = { ...e.neu }
      delete eingaben[feldId]
      delete neu[feldId]
      return { ...e, eingaben, neu }
    })
  }

  function aktuelleZeit(): string {
    return zeitManuell ? zeitstempelAusInput(zeitInput) : zeitstempel()
  }

  async function speichern(neue: Messwert[], neueListeneintraege: Listen = {}) {
    const ersetzt = await onSave(neue, neueListeneintraege)
    const jetzt = Date.now()
    for (const m of neue) gespeichert.current[m.feld] = { t: jetzt, m }
    setBlink(neue.map((m) => m.feld))
    setFehler(null)
    // nach Ablauf der Korrekturfrist neu zeichnen (Auffüllen-Kästchen)
    setTimeout(() => setTick((x) => x + 1), KORREKTUR_MS + 100)
    const text = neue
      .filter((m) => m.feld !== 'lauf_nachgefuellt')
      .map((m) => `${FELD_NACH_ID[m.feld]?.label ?? m.feld}: ${formatWert(m)}`)
      .join(', ')
    const nach = neue.find((m) => m.feld === 'lauf_nachgefuellt')
    setMeldung(
      `✓ ${text}${nach ? ` · ${formatWert(nach)} nachgefüllt` : ''}` +
        (ersetzt ? ' – korrigiert' : ' – gespeichert') +
        (zeitManuell ? ` (${neue[0].zeit})` : ''),
    )
  }

  /** zuletzt gespeicherter Vorrat, wenn noch innerhalb der Korrekturfrist */
  function frischerVorrat(): Messwert | null {
    const g = gespeichert.current['lauf_vorrat']
    return g && Date.now() - g.t <= KORREKTUR_MS ? g.m : null
  }

  function nachfuellEintrag(vorrat: Messwert): Messwert {
    const menge = Math.round((VORRAT_VOLL_KG - (vorrat.wert as number)) * 1000) / 1000
    return { id: neueId(), zeit: vorrat.zeit, feld: 'lauf_nachgefuellt', wert: menge }
  }

  async function auswahlSpeichern(feld: Feld, wert: string) {
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert }])
  }

  async function listeSpeichern(feld: Feld, wert: string) {
    if (wert === NEUER_EINTRAG) {
      setze(feld.id, NEUER_EINTRAG)
      return
    }
    if (!wert) return
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert }])
    leere(feld.id)
  }

  async function neuerListeneintragSpeichern(feld: Feld) {
    const wert = (entwurf.neu[feld.id] ?? '').trim()
    if (!wert) {
      leere(feld.id)
      return
    }
    const neu = (listen[feld.id] ?? []).includes(wert) ? {} : { [feld.id]: [wert] }
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert }], neu)
    leere(feld.id)
  }

  async function textSpeichern(feld: Feld) {
    const wert = (eingaben[feld.id] ?? '').trim()
    if (!wert) return
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert }])
    leere(feld.id)
  }

  async function zahlSpeichern(feld: ZahlFeld) {
    const roh = (eingaben[feld.id] ?? '').trim()
    if (!roh) return
    const letzter = letzte[feld.id]
    const n = parseFeldZahl(feld, roh, typeof letzter?.wert === 'number' ? letzter.wert : undefined)
    if (n === null) {
      setFehler({ feld: feld.id, text: `${feld.label}: „${roh}“ ist keine gültige Zahl.` })
      return
    }
    if (
      istTemperatur(feld) &&
      n > TEMPERATUR_PLAUSIBEL_MAX &&
      !confirm(`${feld.label}: ${formatMitEinheit(n, feld)} – über ${TEMPERATUR_PLAUSIBEL_MAX} °C. Wirklich so speichern?`)
    ) {
      return
    }
    const neue: Messwert[] = [{ id: neueId(), zeit: aktuelleZeit(), feld: feld.id, wert: n }]
    if (feld.id === 'lauf_vorrat' && entwurf.auffuellen) {
      if (n > VORRAT_VOLL_KG) {
        setFehler({ feld: feld.id, text: `Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.` })
        return
      }
      neue.push(nachfuellEintrag(neue[0]))
    }
    const vorgang = (async () => {
      await speichern(neue)
      leere(feld.id)
      if (feld.id === 'lauf_vorrat') onEntwurfChange((e) => ({ ...e, auffuellen: false }))
    })()
    if (feld.id === 'lauf_vorrat') vorratLaeuft.current = vorgang
    await vorgang
  }

  /**
   * Auffüllen: vor der Vorrat-Eingabe angekreuzt → gilt für den nächsten Vorrat;
   * nach dem Speichern des Vorrats (innerhalb der Korrekturfrist) → gilt für diesen.
   */
  async function auffuellenUmschalten(an: boolean) {
    // Wurde der Vorrat gerade (durch das Verlassen des Felds) gespeichert, ist das Feld leer –
    // auch wenn der neu gezeichnete Entwurf noch nicht vorliegt.
    const geradeGespeichert = vorratLaeuft.current
    if (geradeGespeichert) await geradeGespeichert
    vorratLaeuft.current = null
    const vorrat = frischerVorrat()
    const offen = !geradeGespeichert && (entwurfRef.current.eingaben['lauf_vorrat'] ?? '').trim() !== ''
    if (vorrat && !offen) {
      const nach = messwerte.find((m) => m.feld === 'lauf_nachgefuellt' && m.zeit === vorrat.zeit)
      if (an && !nach) {
        if ((vorrat.wert as number) > VORRAT_VOLL_KG) {
          setFehler({ feld: 'lauf_vorrat', text: `Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.` })
          return
        }
        await speichern([nachfuellEintrag(vorrat)])
      } else if (!an && nach) {
        await onDelete([nach.id])
        setMeldung('Auffüllen zurückgenommen.')
      }
      return
    }
    onEntwurfChange((e) => ({ ...e, auffuellen: an }))
  }

  function auffuellenAngezeigt(): boolean {
    if (entwurf.auffuellen) return true
    const vorrat = frischerVorrat()
    return !!vorrat && messwerte.some((m) => m.feld === 'lauf_nachgefuellt' && m.zeit === vorrat.zeit)
  }

  /** letzter Wert als Platzhalter im Feld */
  function platzhalter(feld: Feld): string {
    const m = letzte[feld.id]
    if (!m) return ''
    if (feld.id === 'lauf_vorrat') {
      const nach = letzte['lauf_nachgefuellt']
      if (nach && nach.zeit === m.zeit) return String(VORRAT_VOLL_KG)
    }
    if (feld.typ === 'zahl' && typeof m.wert === 'number') return formatZahl(m.wert, feld.dezimalen)
    return String(m.wert)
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

  function eingabe(feld: Feld) {
    const wert = eingaben[feld.id] ?? ''
    const klassen = [blink.includes(feld.id) ? 'gespeichert' : '', fehler?.feld === feld.id ? 'ungueltig' : '']
      .filter(Boolean)
      .join(' ')
    switch (feld.typ) {
      case 'auswahl': {
        const zuletzt = letzte[feld.id]?.wert
        return (
          <div className={`segmented ${klassen}`}>
            {feld.optionen.map((o) => (
              <button
                key={o}
                type="button"
                className={zuletzt === o ? 'active' : ''}
                onClick={() => auswahlSpeichern(feld, o)}
              >
                {o}
              </button>
            ))}
          </div>
        )
      }
      case 'liste':
        return (
          <div className="liste-eingabe">
            <select
              className={`${wert ? '' : 'leer'} ${klassen}`}
              value={wert}
              onChange={(e) => listeSpeichern(feld, e.target.value)}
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
                onBlur={() => neuerListeneintragSpeichern(feld)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            )}
          </div>
        )
      case 'text':
        return (
          <textarea
            rows={2}
            className={klassen}
            placeholder={platzhalter(feld)}
            value={wert}
            onChange={(e) => setze(feld.id, e.target.value)}
            onBlur={() => textSpeichern(feld)}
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
        return (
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
              onBlur={() => zahlSpeichern(feld)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {feld.einheit && <span className="einheit">{feld.einheit}</span>}
            {feld.id === 'lauf_vorrat' && (
              <label className="auffuellen">
                <input
                  type="checkbox"
                  checked={auffuellenAngezeigt()}
                  onChange={(e) => auffuellenUmschalten(e.target.checked)}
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
    const breit = feld.typ === 'auswahl' && feld.optionen.length > 3
    return (
      <div key={feld.id} className="feld">
        {/* Auswahl mit vielen Optionen: Knöpfe über die ganze Breite, Beschriftung darüber */}
        <div className={breit ? 'feld-zeile breit' : 'feld-zeile'}>
          <div className="feld-kopf">
            <span className="feld-label">{feld.label}</span>
            {alter([feld])}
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
  function zeilenBlock(label: string, felder: Feld[]) {
    const f = felder.find((x) => fehler?.feld === x.id)
    return (
      <div key={felder[0].id} className="feld">
        <div className="feld-zeile">
          <div className="feld-kopf">
            <span className="feld-label">{label}</span>
            {alter(felder)}
          </div>
          <div className="feld-eingabe mehrfach">
            {felder.map((x) => (
              <div key={x.id} className="teilfeld">
                <span className="teil-label">{x.kurz}</span>
                {eingabe(x)}
              </div>
            ))}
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
        ergebnis.push(zeilenBlock(zeile.label, zeile.felder.map((id) => FELD_NACH_ID[id])))
      }
    }
    return ergebnis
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
            {bloecke(regel)}
            {gelegentlich.length > 0 && (
              <details className="gelegentlich" open={offen || undefined}>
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

      <p className="hinweis">
        Jeder Wert wird sofort gespeichert. Ein neuer Wert innerhalb von {KORREKTUR_SEKUNDEN} Sekunden ersetzt den vorigen
        desselben Felds.
      </p>

      <div className="status-leiste">{meldung && <div className="meldung">{meldung}</div>}</div>
    </div>
  )
}
