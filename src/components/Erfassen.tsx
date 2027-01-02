import { useEffect, useMemo, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react'
import {
  AUCH_ANZEIGEN,
  ausserhalb,
  EREIGNIS_ZU,
  EREIGNISSE,
  ERFASSUNGS_TABS,
  FELD_NACH_ID,
  FELDER,
  GRUPPEN,
  KORREKTUR_SEKUNDEN,
  KORREKTUR_SEKUNDEN_AUFHEIZEN,
  listenEintraege,
  ZEILEN,
  type Ereignis,
  type Feld,
  type TabId,
  type ZahlFeld,
} from '../felder'
import {
  formatMitEinheit,
  formatWert,
  formatZahl,
  formatZeit,
  neueId,
  parseFeldZahl,
  vorWann,
  zeitstempel,
  zeitstempelAusInput,
  zeitstempelZuInput,
} from '../format'
import { gleicherEintrag, korrekturFrage, korrigierterEintrag } from '../tippfehler'
import type { Entwurf, Listen, Messwert, SpeicherErgebnis, SpeicherOptionen } from '../types'

interface Props {
  tab: TabId
  messwerte: Messwert[]
  listen: Listen
  entwurf: Entwurf
  onEntwurfChange: Dispatch<SetStateAction<Entwurf>>
  /** speichert und gibt die Zahl der per 20-Sekunden-Regel ersetzten Einträge zurück */
  onSave: (neue: Messwert[], neueListeneintraege: Listen, optionen?: SpeicherOptionen) => Promise<SpeicherErgebnis>
  onDelete: (ids: string[]) => Promise<void>
  /** Schreibfehler eines Listeneintrags korrigieren; gibt die Zahl der angepassten Werte zurück */
  onListenKorrektur: (feldId: string, alt: string, neu: string) => Promise<number>
}

const NEUER_EINTRAG = '__neu__'
const AUFHEIZEN_KEY = 'heizung.aufheizen'

/**
 * Karten mit „sofort“ (Messreihen) speichern jedes Feld beim Antippen bzw. Verlassen;
 * die übrigen sammeln die Eingaben und speichern sie gemeinsam mit „Speichern“.
 */
export default function Erfassen({
  tab,
  messwerte,
  listen,
  entwurf,
  onEntwurfChange,
  onSave,
  onDelete,
  onListenKorrektur,
}: Props) {
  const [zeitManuell, setZeitManuell] = useState(false)
  const [zeitInput, setZeitInput] = useState(() => zeitstempelZuInput(zeitstempel()))
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState<{ feld: string; text: string } | null>(null)
  const [blink, setBlink] = useState<string[]>([])
  // „Aufheizvorgang beobachten“: blendet die Felder mit `aufheizen` ein und speichert jeden Wert
  // mit eigenem Zeitstempel (kein Zusammenfassen zum Paket) – bleibt beim Neuladen erhalten
  const [aufheizen, setAufheizenState] = useState(() => localStorage.getItem(AUFHEIZEN_KEY) === '1')

  function setAufheizen(an: boolean) {
    setAufheizenState(an)
    localStorage.setItem(AUFHEIZEN_KEY, an ? '1' : '0')
  }

  const sofort = ERFASSUNGS_TABS.find((t) => t.id === tab)?.sofort ?? false
  const { eingaben } = entwurf
  const gruppen = GRUPPEN.filter((g) => g.tab === tab)
  const felderDesTabs = FELDER.filter((f) => !f.berechnet && gruppen.some((g) => g.id === f.gruppe))

  // letzter erfasster Wert je Feld
  const letzte = useMemo(() => {
    const map: Record<string, Messwert> = {}
    for (const m of messwerte) {
      if (!map[m.feld] || m.zeit > map[m.feld].zeit) map[m.feld] = m
    }
    // Ansichten (Vorrat in %): Stand des angezeigten Felds umgerechnet, nach einem Ereignis dessen Wert danach
    for (const { feld } of AUCH_ANZEIGEN) {
      if (feld.typ !== 'zahl' || !feld.ansichtVon) continue
      const { feld: ziel, faktor } = feld.ansichtVon
      const m = map[ziel]
      if (!m || typeof m.wert !== 'number') continue
      const e = EREIGNIS_ZU[ziel]
      const ev = e && map[e.ereignisFeld]
      const kg = e && ev && ev.zeit === m.zeit ? e.danach : m.wert
      map[feld.id] = { ...m, feld: feld.id, wert: kg / faktor }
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
    const { ersetzt, paket } = await onSave(
      neue,
      neueListeneintraege,
      sofort && aufheizen
        ? { korrekturSekunden: KORREKTUR_SEKUNDEN_AUFHEIZEN }
        : { karte: sofort ? tab : undefined },
    )
    setBlink(neue.map((m) => m.feld))
    setFehler(null)
    const ereignisse = EREIGNISSE.filter((e) => neue.some((m) => m.feld === e.ereignisFeld))
    const eigene = neue.filter((m) => !EREIGNISSE.some((e) => e.ereignisFeld === m.feld))
    const text =
      eigene.length > 2
        ? `${eigene.length} Werte`
        : eigene.map((m) => `${FELD_NACH_ID[m.feld]?.label ?? m.feld}: ${formatWert(m)}`).join(', ')
    setMeldung(
      `✓ ${text}${ereignisse.map((e) => ` · ${FELD_NACH_ID[e.feld].label} ${e.partizip}`).join('')}` +
        (ersetzt ? ' – korrigiert' : ' – gespeichert') +
        (paket > eigene.length ? ` · eine Zeile mit ${paket} Werten` : '') +
        (zeitManuell || !sofort ? ` (${neue[0].zeit})` : ''),
    )
  }

  /** Eingabe eines Zahlfelds auswerten; null bei Fehler oder abgelehnter Rückfrage */
  function zahlAuswerten(feld: ZahlFeld, roh: string): number | null {
    const n = parseFeldZahl(feld, roh, stand(feld.id))
    if (n === null) {
      setFehler({ feld: feld.id, text: `${feld.label}: „${roh}“ ist keine gültige Zahl.` })
      return null
    }
    if (
      ausserhalb(feld, n) &&
      !confirm(
        `${feld.label}: ${formatMitEinheit(n, feld)} – außerhalb des üblichen Bereichs ` +
          `(${formatZahl(feld.bereich![0])} bis ${formatZahl(feld.bereich![1])} ${feld.einheit}). Wirklich so speichern?`,
      )
    ) {
      return null
    }
    return n
  }

  // --- sofort speichern (Messreihen) ---

  async function sofortSpeichern(feld: Feld, wert: string | number, neueListeneintraege: Listen = {}) {
    // Ansicht (Vorrat in %): als angezeigtes Feld in dessen Einheit speichern
    const ansicht = feld.typ === 'zahl' ? feld.ansichtVon : undefined
    const gespeichert =
      ansicht && typeof wert === 'number'
        ? { feld: ansicht.feld, wert: Math.round(wert * ansicht.faktor * 100) / 100 }
        : { feld: feld.id, wert }
    await speichern([{ id: neueId(), zeit: aktuelleZeit(), ...gespeichert }], neueListeneintraege)
    if (ansicht) setBlink([feld.id])
    leere([feld.id])
  }

  async function feldVerlassen(feld: Feld) {
    if (!sofort) return
    const roh = (eingaben[feld.id] ?? '').trim()
    if (!roh) return
    if (feld.typ === 'zahl') {
      const n = zahlAuswerten(feld, roh)
      if (n === null) return
      const e = EREIGNIS_ZU[feld.id]
      if (e && entwurf.aktion[feld.id] === 'ereignis') {
        // Stand vorher + Ereignis, gleicher Zeitstempel
        const zeit = aktuelleZeit()
        const ev = ereignisEintrag(e, n, zeit)
        if (!ev) return
        await speichern([{ id: neueId(), zeit, feld: feld.id, wert: n }, ev])
        leere([feld.id])
        setzeAktion(feld.id, null)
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
    if (feld.typ === 'liste' && feld.fest) {
      // „Sonstiges“: nur speichern, die feste Liste bleibt unverändert
      await sofortSpeichern(feld, gleicherEintrag(eingabe, feld.fest.map((o) => o.wert)) ?? eingabe)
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
      if (feld.typ === 'liste' && feld.fest && roh === NEUER_EINTRAG) {
        roh = (entwurf.neu[feld.id] ?? '').trim()
        roh = gleicherEintrag(roh, feld.fest.map((o) => o.wert)) ?? roh
      } else if (feld.typ === 'liste' && roh === NEUER_EINTRAG) {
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

    // Ereignisse (Auffüllen, Zurücksetzen) und deren Rücknahme
    const rueckgaengig: { e: Ereignis; ev: Messwert }[] = []
    for (const e of EREIGNISSE) {
      if (!felderDesTabs.some((f) => f.id === e.feld)) continue
      const aktion = entwurf.aktion[e.feld]
      if (aktion === 'ereignis') {
        const stand = neue.find((m) => m.feld === e.feld)
        const name = FELD_NACH_ID[e.feld].label
        if (!stand) {
          setFehler({ feld: e.feld, text: `Zum ${e.label} bitte ${name} vor dem ${e.label} eintragen.` })
          return
        }
        const ev = ereignisEintrag(e, stand.wert as number, zeit)
        if (!ev) return
        neue.push(ev)
      } else if (aktion === 'rueckgaengig') {
        const ev = aktuellesEreignis(e)
        if (ev) rueckgaengig.push({ e, ev })
      }
    }

    if (!neue.length && !rueckgaengig.length) {
      setMeldung('Es wurde kein Wert eingegeben.')
      return
    }
    if (rueckgaengig.length) {
      await onDelete(rueckgaengig.map((x) => x.ev.id))
      setBlink(rueckgaengig.map((x) => x.e.feld))
    }
    if (neue.length) await speichern(neue, neueListeneintraege)
    if (rueckgaengig.length) {
      const text = rueckgaengig.map((x) => `${FELD_NACH_ID[x.e.feld].label}: ${x.e.label} rückgängig gemacht`).join(', ')
      setMeldung((m) => (neue.length ? `${m} · ${text}` : `✓ ${text}`))
    }
    leere(felderDesTabs.map((f) => f.id))
    onEntwurfChange((e) => ({ ...e, aktion: {} }))
  }

  // --- Ereignisse (Auffüllen, Zurücksetzen) ---

  /** Ereignis-Eintrag zum Stand vorher; null (mit Fehlermeldung), wenn nicht zulässig */
  function ereignisEintrag(e: Ereignis, vorher: number, zeit: string): Messwert | null {
    const problem = e.pruefe?.(vorher)
    if (problem) {
      setFehler({ feld: e.feld, text: problem })
      return null
    }
    return { id: neueId(), zeit, feld: e.ereignisFeld, wert: e.menge(vorher) }
  }

  /** das Ereignis des zuletzt gespeicherten Stands – nur dieses kann rückgängig gemacht werden */
  function aktuellesEreignis(e: Ereignis): Messwert | null {
    const m = letzte[e.feld]
    const ev = letzte[e.ereignisFeld]
    return m && ev && ev.zeit === m.zeit ? ev : null
  }

  /** aktueller Stand eines Zahlfelds: nach einem Ereignis dessen Wert danach (95 kg, 0 t) */
  function stand(feldId: string): number | undefined {
    const e = EREIGNIS_ZU[feldId]
    if (e && aktuellesEreignis(e)) return e.danach
    const w = letzte[feldId]?.wert
    return typeof w === 'number' ? w : undefined
  }

  function setzeAktion(feldId: string, aktion: 'ereignis' | 'rueckgaengig' | null) {
    onEntwurfChange((x) => {
      const neu = { ...x.aktion }
      if (aktion) neu[feldId] = aktion
      else delete neu[feldId]
      return { ...x, aktion: neu }
    })
  }

  /** „rückgängig“ auf Karten ohne Speichern-Knopf: sofort nach Rückfrage */
  async function sofortRueckgaengig(e: Ereignis) {
    const ev = aktuellesEreignis(e)
    const name = FELD_NACH_ID[e.feld].label
    if (!ev || !confirm(`${name}: das letzte ${e.label} (${formatZeit(ev.zeit)}) rückgängig machen?`)) return
    await onDelete([ev.id])
    setBlink([e.feld])
    setMeldung(`✓ ${name}: ${e.label} rückgängig gemacht`)
  }

  // --- Darstellung ---

  /** letzter Wert als Platzhalter im Feld */
  function platzhalter(feld: Feld): string {
    const m = letzte[feld.id]
    if (!m || feld.ohneLetztenWert) return ''
    const n = stand(feld.id)
    if (feld.typ === 'zahl' && n !== undefined) return formatZahl(n, feld.dezimalen)
    return String(m.wert)
  }

  /** letzter Wert als Eingabetext (Dezimalkomma, ohne Tausenderpunkt) – für „unverändert“ */
  function letzterAlsEingabe(feld: Feld): string {
    const m = letzte[feld.id]
    if (!m) return ''
    const n = stand(feld.id)
    if (feld.typ === 'zahl' && n !== undefined) return formatZahl(n, feld.dezimalen).replace(/\./g, '')
    return String(m.wert)
  }

  /** Alter des letzten Werts (bei Zeilen mit mehreren Feldern: des neuesten) */
  function alter(felder: Feld[]) {
    const ms = felder.map((f) => letzte[f.id]).filter((m): m is Messwert => !!m)
    if (!ms.length) return null
    const neuester = ms.reduce((a, b) => (a.zeit > b.zeit ? a : b))
    const e = felder.map((f) => EREIGNIS_ZU[f.id]).find((x) => x && aktuellesEreignis(x)?.zeit === neuester.zeit)
    return (
      <span className="zuletzt">
        {e ? `${e.partizip} ` : ''}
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
        if (feld.beides) {
          // zwei große Knöpfe, dazwischen ein kleiner für beide zugleich (eigener Wert)
          const beides = feld.beides
          const [links, rechts] = feld.optionen
          const gezeigt = sofort ? zuletzt : wert || undefined
          const an = (o: string) => gezeigt === o || gezeigt === beides
          const markiert = (o: string) => (!sofort && !wert && (zuletzt === o || zuletzt === beides) ? 'zuletzt' : '')
          // eingeschaltetes „+“ nochmals gedrückt: alles aus („Keine Ladung“)
          const ziel = (o: string) => (o === beides && feld.keines && gezeigt === beides ? feld.keines : o)
          const waehle = (o: string) => {
            const w = ziel(o)
            if (sofort) sofortSpeichern(feld, w)
            else setze(feld.id, wert === w ? '' : w)
          }
          return (
            <div className={`segmented beides ${klassen}`}>
              {[links, beides, rechts].map((o) => (
                <button
                  key={o}
                  type="button"
                  className={[o === beides ? 'mitte' : '', (o === beides ? gezeigt === beides : an(o)) ? 'active' : markiert(o)]
                    .filter(Boolean)
                    .join(' ')}
                  title={o}
                  aria-label={o}
                  onClick={() => waehle(o)}
                >
                  {o === beides ? '+' : o}
                </button>
              ))}
            </div>
          )
        }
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
              {listenEintraege(feld, listen).map((o) => (
                <option key={o.wert} value={o.wert}>
                  {o.text ?? o.wert}
                </option>
              ))}
              {!feld.fest && <option value={NEUER_EINTRAG}>＋ neuer Eintrag …</option>}
              {feld.fest && feld.sonstiges && <option value={NEUER_EINTRAG}>Sonstiges …</option>}
            </select>
            {wert === NEUER_EINTRAG && (
              <input
                type="text"
                autoFocus
                placeholder={feld.fest ? 'Zustand beschreiben' : `neuer Eintrag für „${feld.label}“`}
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
            rows={tab === 'notiz' ? 8 : 2}
            className={klassen}
            value={wert}
            onChange={(e) => setze(feld.id, e.target.value)}
            onBlur={() => feldVerlassen(feld)}
          />
        )
      case 'zahl': {
        // Vorschau, wie die Eingabe ausgelegt wird (Temperatur, Zählerstand, feste Nachkommastellen)
        const n = wert.trim() ? parseFeldZahl(feld, wert, stand(feld.id)) : null
        const zeigeVorschau = n !== null && formatZahl(n, feld.dezimalen) !== wert.trim()
        // „unverändert“ nur auf Karten mit Speichern-Knopf; dort rückt „Auffüllen“ in eine eigene Zeile
        const mitUnveraendert = feld.unveraendert && !sofort
        const platzFuerUnveraendert = !sofort && !feld.unveraendert && felderDesTabs.some((f) => f.unveraendert)
        const letzterText = letzterAlsEingabe(feld)
        const ereignis = EREIGNIS_ZU[feld.id]
        const aktion = entwurf.aktion[feld.id]
        const kaestchen = ereignis && (
          // mousedown abfangen: das Antippen eines Kästchens soll das Feld nicht verlassen
          // (und damit auf der Karte Geräte nicht schon ohne das Ereignis speichern)
          <div className="ereignis-zeile" onMouseDown={(e) => e.preventDefault()}>
            <label className="auffuellen">
              <input
                type="checkbox"
                checked={aktion === 'ereignis'}
                onChange={(e) => setzeAktion(feld.id, e.target.checked ? 'ereignis' : null)}
              />
              {ereignis.label}
            </label>
            <label className={aktuellesEreignis(ereignis) ? 'auffuellen' : 'auffuellen gesperrt'}>
              <input
                type="checkbox"
                disabled={!aktuellesEreignis(ereignis)}
                checked={aktion === 'rueckgaengig'}
                onChange={(e) => {
                  if (sofort) sofortRueckgaengig(ereignis)
                  else setzeAktion(feld.id, e.target.checked ? 'rueckgaengig' : null)
                }}
              />
              rückgängig
            </label>
          </div>
        )
        return (
          <>
            <div className="zahl-eingabe">
              {zeigeVorschau && (
                <span className={ausserhalb(feld, n) ? 'vorschau warnung' : 'vorschau'}>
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
              {/* auch ohne Einheit: gleicher Platz, damit die Felder gleich breit sind */}
              <span className="einheit">{feld.einheit}</span>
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
              {platzFuerUnveraendert && (
                // unsichtbarer Platzhalter: gleich breit wie die Felder mit Knopf „unverändert“
                <button type="button" className="unveraendert platzhalter" tabIndex={-1} aria-hidden="true">
                  unverändert
                </button>
              )}
            </div>
            {kaestchen}
          </>
        )
      }
    }
  }

  function feldBlock(feld: Feld) {
    const breit = feld.typ === 'auswahl' && feld.optionen.length > 4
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
        {EREIGNIS_ZU[feld.id] && entwurf.aktion[feld.id] === 'ereignis' && (
          <span className="hinweis-klein">{EREIGNIS_ZU[feld.id].hinweis}</span>
        )}
        {EREIGNIS_ZU[feld.id] && entwurf.aktion[feld.id] === 'rueckgaengig' && (
          <span className="hinweis-klein">
            Das letzte {EREIGNIS_ZU[feld.id].label} wird beim Speichern entfernt.
          </span>
        )}
        {fehler?.feld === feld.id && <span className="fehler-klein">{fehler.text}</span>}
      </div>
    )
  }

  /** mehrere Felder in einer Zeile (siehe ZEILEN) */
  function zeilenBlock(
    label: string,
    titel: string | undefined,
    plaetze: (Feld | null)[],
    raster = false,
    trenner = false,
    langeBeschriftung = false,
  ) {
    const felder = plaetze.filter((x): x is Feld => !!x)
    const f = felder.find((x) => fehler?.feld === x.id)
    return (
      <div key={felder[0].id} className={trenner ? 'feld trenner' : 'feld'}>
        {titel && <div className="zeilen-titel">{titel}</div>}
        <div className="feld-zeile">
          <div className="feld-kopf">
            <span className="feld-label">{label}</span>
            {alter(felder)}
          </div>
          <div className={`feld-eingabe mehrfach${raster ? ' raster' : ''}${langeBeschriftung ? ' lang' : ''}`}>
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
        ergebnis.push(
          zeilenBlock(
            zeile.label,
            zeile.titel,
            zeile.felder.map((id) => (id ? FELD_NACH_ID[id] : null)),
            zeile.raster,
            zeile.trenner,
            zeile.langeBeschriftung,
          ),
        )
      }
      for (const a of AUCH_ANZEIGEN.filter((x) => x.nach === feld.id)) ergebnis.push(feldBlock(a.feld))
    }
    return ergebnis
  }

  return (
    <div className="form">
      {gruppen.map((g) => {
        const felder = felderDesTabs.filter((f) => f.gruppe === g.id)
        const mitAufheizen = felder.some((f) => f.aufheizen)
        return (
          <section key={g.id} className={g.id === 'notiz' ? 'geraet ohne-rahmen' : 'geraet'}>
            {g.id !== 'notiz' && <h2>{g.ueberschrift ?? g.name}</h2>}
            {mitAufheizen && (
              <label className="checkbox aufheizen">
                <input type="checkbox" checked={aufheizen} onChange={(e) => setAufheizen(e.target.checked)} />
                Aufheizvorgang beobachten
              </label>
            )}
            {bloecke(felder.filter((f) => aufheizen || !f.aufheizen))}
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
          Jeder Wert wird sofort gespeichert. Ein neuer Wert innerhalb von{' '}
          {aufheizen ? KORREKTUR_SEKUNDEN_AUFHEIZEN : KORREKTUR_SEKUNDEN} Sekunden ersetzt den vorigen desselben Felds.{' '}
          {aufheizen
            ? 'Aufheizvorgang: jeder Wert behält seinen eigenen Zeitstempel.'
            : `Werte, die kurz nacheinander (höchstens ${KORREKTUR_SEKUNDEN} Sekunden Abstand) eingetragen werden, stehen zusammen unter dem jüngsten Zeitstempel.`}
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
