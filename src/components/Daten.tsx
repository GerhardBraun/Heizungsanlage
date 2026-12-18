import { useMemo, useState } from 'react'
import { FELDER, LISTEN_FELDER, feldTitel, type ListenFeld } from '../felder'
import { formatZahl, zeitstempel } from '../format'
import { gleicherEintrag, korrekturFrage, korrigierterEintrag } from '../tippfehler'
import type { Listen, Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  listen: Listen
  onImport: (messwerte: Messwert[], listen: Listen) => Promise<{ neu: number }>
  onListenChange: (listen: Listen) => Promise<void>
  onListenKorrektur: (feldId: string, alt: string, neu: string) => Promise<number>
}

function csvZelle(s: string): string {
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Tabelle für Excel: eine Zeile je Zeitstempel, eine Spalte je Größe */
function erzeugeCsv(messwerte: Messwert[]): string {
  const kopf = [
    'Zeitstempel',
    ...FELDER.map((f) => `${feldTitel(f).replace(' · ', ' ')}${f.typ === 'zahl' && f.einheit ? ` [${f.einheit}]` : ''}`),
  ]
  const zeilen = new Map<string, Record<string, string>>()
  for (const m of messwerte) {
    const f = FELDER.find((x) => x.id === m.feld)
    const zeile = zeilen.get(m.zeit) ?? {}
    zeile[m.feld] =
      f?.typ === 'zahl' && typeof m.wert === 'number'
        ? formatZahl(m.wert, f.dezimalen).replace(/\./g, '')
        : String(m.wert)
    zeilen.set(m.zeit, zeile)
  }
  const rows = [...zeilen.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([zeit, werte]) => [zeit, ...FELDER.map((f) => werte[f.id] ?? '')])
  return [kopf, ...rows].map((r) => r.map(csvZelle).join(';')).join('\r\n')
}

function herunterladen(inhalt: string, name: string, typ: string) {
  const blob = new Blob([inhalt], { type: typ })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Daten({ messwerte, listen, onImport, onListenChange, onListenKorrektur }: Props) {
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
      <h2>Export</h2>
      <p className="hinweis">{messwerte.length} Werte gespeichert.</p>
      <button
        type="button"
        className="primary"
        disabled={!messwerte.length}
        onClick={() => herunterladen('\uFEFF' + erzeugeCsv(messwerte), `Heizung_${dateiDatum}.csv`, 'text/csv;charset=utf-8')}
      >
        Tabelle für Excel (CSV) herunterladen
      </button>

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

      <h2>Auswahllisten</h2>
      <p className="hinweis">Neue Einträge entstehen auch direkt beim Erfassen („＋ neuer Eintrag …“).</p>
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
