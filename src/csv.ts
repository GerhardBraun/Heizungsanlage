import { FELDER, feldTitel } from './felder'
import { formatZahl } from './format'
import type { Messwert } from './types'

function csvZelle(s: string): string {
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Tabelle (Semikolon, Dezimalkomma): eine Zeile je Zeitstempel, eine Spalte je Größe */
export function erzeugeCsv(messwerte: Messwert[]): string {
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
  // BOM, damit Excel die Umlaute richtig liest
  return '\uFEFF' + [kopf, ...rows].map((r) => r.map(csvZelle).join(';')).join('\r\n')
}

export function herunterladen(inhalt: string, name: string, typ: string) {
  const blob = new Blob([inhalt], { type: typ })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
