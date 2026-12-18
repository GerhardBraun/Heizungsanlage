import { useMemo, useState } from 'react'
import { FELDER } from '../felder'
import { formatZahl, zeitstempel } from '../format'
import type { Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  zustaende: string[]
  onImport: (messwerte: Messwert[], zustaende: string[]) => Promise<{ neu: number }>
  onZustaendeChange: (zustaende: string[]) => Promise<void>
}

function csvZelle(s: string): string {
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Tabelle für Excel: eine Zeile je Zeitstempel, eine Spalte je Größe */
function erzeugeCsv(messwerte: Messwert[]): string {
  const kopf = [
    'Zeitstempel',
    ...FELDER.map((f) => `${f.geraet === 'alko' ? 'AL-KO' : 'P5'} ${f.label}${f.typ === 'zahl' ? ` [${f.einheit}]` : ''}`),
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

export default function Daten({ messwerte, zustaende, onImport, onZustaendeChange }: Props) {
  const [importText, setImportText] = useState('')
  const [meldung, setMeldung] = useState('')
  const [neuerZustand, setNeuerZustand] = useState('')

  const sicherung = useMemo(() => JSON.stringify({ messwerte, zustaende }, null, 1), [messwerte, zustaende])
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
    let parsed: { messwerte?: Messwert[]; zustaende?: string[] }
    try {
      parsed = JSON.parse(text)
    } catch {
      setMeldung('Der Text ist kein gültiges JSON.')
      return
    }
    const mw = Array.isArray(parsed.messwerte)
      ? parsed.messwerte.filter((m) => m && typeof m.id === 'string' && typeof m.zeit === 'string' && typeof m.feld === 'string')
      : []
    const zs = Array.isArray(parsed.zustaende) ? parsed.zustaende.filter((z) => typeof z === 'string') : []
    const { neu } = await onImport(mw, zs)
    setImportText('')
    setMeldung(`${neu} neue Werte übernommen (bereits vorhandene übersprungen).`)
  }

  async function dateiImport(datei: File | undefined) {
    if (datei) await importieren(await datei.text())
  }

  async function zustandHinzufuegen() {
    const z = neuerZustand.trim()
    if (!z || zustaende.includes(z)) return
    await onZustaendeChange([...zustaende, z])
    setNeuerZustand('')
  }

  async function zustandVerschieben(i: number, richtung: -1 | 1) {
    const j = i + richtung
    if (j < 0 || j >= zustaende.length) return
    const neu = [...zustaende]
    ;[neu[i], neu[j]] = [neu[j], neu[i]]
    await onZustaendeChange(neu)
  }

  async function zustandEntfernen(z: string) {
    if (confirm(`„${z}“ aus der Auswahlliste entfernen?\n(Bereits erfasste Werte bleiben erhalten.)`)) {
      await onZustaendeChange(zustaende.filter((x) => x !== z))
    }
  }

  return (
    <div className="form">
      <h2>Export</h2>
      <p className="hinweis">{messwerte.length} Werte gespeichert.</p>
      <button
        type="button"
        className="primary"
        disabled={!messwerte.length}
        onClick={() => herunterladen('﻿' + erzeugeCsv(messwerte), `Heizung_${dateiDatum}.csv`, 'text/csv;charset=utf-8')}
      >
        Tabelle für Excel (CSV) herunterladen
      </button>

      <h2>Sicherung &amp; Übertragung</h2>
      <p className="hinweis">
        Alle Werte und die Zustandsliste als JSON – zum Sichern oder zur Übertragung auf ein anderes Gerät. Beim Einlesen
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

      <h2>Zustände P5</h2>
      <p className="hinweis">Auswahlliste für „Zustand“. Neue Einträge entstehen auch direkt beim Erfassen.</p>
      {zustaende.map((z, i) => (
        <div key={z} className="listen-zeile">
          <span>{z}</span>
          <button type="button" onClick={() => zustandVerschieben(i, -1)} disabled={i === 0} aria-label="nach oben">
            ↑
          </button>
          <button
            type="button"
            onClick={() => zustandVerschieben(i, 1)}
            disabled={i === zustaende.length - 1}
            aria-label="nach unten"
          >
            ↓
          </button>
          <button type="button" className="loeschen" onClick={() => zustandEntfernen(z)} aria-label="Entfernen">
            ×
          </button>
        </div>
      ))}
      <div className="knopf-zeile">
        <input
          type="text"
          placeholder="neuer Zustand"
          value={neuerZustand}
          onChange={(e) => setNeuerZustand(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && zustandHinzufuegen()}
        />
        <button type="button" onClick={zustandHinzufuegen}>
          Hinzufügen
        </button>
      </div>
    </div>
  )
}
