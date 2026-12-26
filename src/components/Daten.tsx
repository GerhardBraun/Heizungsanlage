import { useMemo, useState } from 'react'
import { herunterladen } from '../csv'
import { LISTEN_FELDER, feldTitel, type ListenFeld } from '../felder'
import { zeitstempel } from '../format'
import Export from './Export'
import { gleicherEintrag, korrekturFrage, korrigierterEintrag } from '../tippfehler'
import type { Listen, Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  listen: Listen
  onImport: (messwerte: Messwert[], listen: Listen) => Promise<{ neu: number }>
  onListenChange: (listen: Listen) => Promise<void>
  onListenKorrektur: (feldId: string, alt: string, neu: string) => Promise<number>
  onExportiert: (ids: string[]) => Promise<void>
  onDelete: (ids: string[]) => Promise<void>
}

export default function Daten({
  messwerte,
  listen,
  onImport,
  onListenChange,
  onListenKorrektur,
  onExportiert,
  onDelete,
}: Props) {
  const [importText, setImportText] = useState('')
  const [meldung, setMeldung] = useState('')

  const sicherung = useMemo(() => JSON.stringify({ messwerte, listen }, null, 1), [messwerte, listen])
  const dateiDatum = zeitstempel().slice(0, 10)

  async function kopieren() {
    try {
      await navigator.clipboard.writeText(sicherung)
      setMeldung('Sicherung in die Zwischenablage kopiert.')
    } catch {
      setMeldung('Kopieren nicht möglich.')
    }
  }

  async function importieren(text: string) {
    setMeldung('')
    let parsed: { messwerte?: Messwert[]; listen?: Listen; zustaende?: string[] }
    try {
      parsed = JSON.parse(text)
    } catch {
      setMeldung('Der Text ist kein gültiges JSON.')
      return
    }
    const mw = Array.isArray(parsed.messwerte)
      ? parsed.messwerte.filter((m) => m && typeof m.id === 'string' && typeof m.zeit === 'string' && typeof m.feld === 'string')
      : []
    const ls: Listen = {}
    if (parsed.listen && typeof parsed.listen === 'object') {
      for (const [feld, eintraege] of Object.entries(parsed.listen)) {
        if (Array.isArray(eintraege)) ls[feld] = eintraege.filter((e) => typeof e === 'string')
      }
    }
    // Sicherungen der ersten Version enthielten nur die Zustandsliste des P5
    if (Array.isArray(parsed.zustaende)) {
      ls.p5_zustand = [...(ls.p5_zustand ?? []), ...parsed.zustaende.filter((z) => typeof z === 'string')]
    }
    const { neu } = await onImport(mw, ls)
    setImportText('')
    setMeldung(`${neu} neue Werte übernommen (bereits vorhandene übersprungen).`)
  }

  async function dateiImport(datei: File | undefined) {
    if (datei) await importieren(await datei.text())
  }

  return (
    <div className="form">
      <h2>Export (CSV)</h2>
      <Export messwerte={messwerte} onExportiert={onExportiert} onDelete={onDelete} />

      <h2>Sicherung &amp; Übertragung</h2>
      <p className="hinweis">
        Alle Werte und Auswahllisten als JSON – zum Sichern oder zur Übertragung auf ein anderes Gerät. Beim Einlesen
        werden die Daten zusammengeführt, nichts wird überschrieben.
      </p>
      <div className="knopf-zeile">
        <button type="button" onClick={() => herunterladen(sicherung, `Heizung_Sicherung_${dateiDatum}.json`, 'application/json')}>
          Sicherung herunterladen
        </button>
        <button type="button" onClick={kopieren}>
          Kopieren
        </button>
      </div>
      <label>
        Sicherungsdatei einlesen
        <input type="file" accept=".json,application/json" onChange={(e) => dateiImport(e.target.files?.[0])} />
      </label>
      <label>
        oder Sicherungstext einfügen
        <textarea rows={4} value={importText} onChange={(e) => setImportText(e.target.value)} />
      </label>
      <button type="button" disabled={!importText.trim()} onClick={() => importieren(importText)}>
        Text einlesen
      </button>

      {meldung && <div className="meldung">{meldung}</div>}

      {LISTEN_FELDER.length > 0 && (
        <>
          <h2>Auswahllisten</h2>
          <p className="hinweis">Neue Einträge entstehen auch direkt beim Erfassen („＋ neuer Eintrag …“).</p>
        </>
      )}
      {LISTEN_FELDER.map((f) => (
        <ListenPflege
          key={f.id}
          feld={f}
          eintraege={listen[f.id] ?? []}
          onChange={(neu) => onListenChange({ ...listen, [f.id]: neu })}
          onKorrektur={async (alt, neu) => {
            const n = await onListenKorrektur(f.id, alt, neu)
            setMeldung(`„${alt}“ → „${neu}“ korrigiert` + (n ? ` (auch in ${n} erfassten Werten).` : '.'))
          }}
        />
      ))}
    </div>
  )
}

function ListenPflege({
  feld,
  eintraege,
  onChange,
  onKorrektur,
}: {
  feld: ListenFeld
  eintraege: string[]
  onChange: (eintraege: string[]) => Promise<void>
  onKorrektur: (alt: string, neu: string) => Promise<void>
}) {
  const [neuer, setNeuer] = useState('')

  async function hinzufuegen() {
    const z = neuer.trim()
    if (!z || gleicherEintrag(z, eintraege)) return
    const alt = korrigierterEintrag(z, eintraege)
    if (alt && confirm(korrekturFrage(alt, z))) await onKorrektur(alt, z)
    else await onChange([...eintraege, z])
    setNeuer('')
  }

  async function verschieben(i: number, richtung: -1 | 1) {
    const j = i + richtung
    if (j < 0 || j >= eintraege.length) return
    const neu = [...eintraege]
    ;[neu[i], neu[j]] = [neu[j], neu[i]]
    await onChange(neu)
  }

  async function entfernen(z: string) {
    if (confirm(`„${z}“ aus der Auswahlliste entfernen?\n(Bereits erfasste Werte bleiben erhalten.)`)) {
      await onChange(eintraege.filter((x) => x !== z))
    }
  }

  return (
    <details className="listen-pflege">
      <summary>
        {feldTitel(feld)} <span className="anzahl">({eintraege.length})</span>
      </summary>
      {eintraege.map((z, i) => (
        <div key={z} className="listen-zeile">
          <span>{z}</span>
          <button type="button" onClick={() => verschieben(i, -1)} disabled={i === 0} aria-label="nach oben">
            ↑
          </button>
          <button type="button" onClick={() => verschieben(i, 1)} disabled={i === eintraege.length - 1} aria-label="nach unten">
            ↓
          </button>
          <button type="button" className="loeschen" onClick={() => entfernen(z)} aria-label="Entfernen">
            ×
          </button>
        </div>
      ))}
      <div className="knopf-zeile">
        <input
          type="text"
          placeholder="neuer Eintrag"
          value={neuer}
          onChange={(e) => setNeuer(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && hinzufuegen()}
        />
        <button type="button" onClick={hinzufuegen}>
          Hinzufügen
        </button>
      </div>
    </details>
  )
}
