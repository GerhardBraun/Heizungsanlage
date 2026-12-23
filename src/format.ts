import { ausserhalb, FELD_NACH_ID, istTemperatur, type ZahlFeld } from './felder'
import type { Messwert } from './types'

const zwei = (n: number) => String(n).padStart(2, '0')

/** Date → "YYYY-MM-DD hh:mm:ss" (Ortszeit) */
export function zeitstempel(d: Date = new Date()): string {
  return (
    `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())} ` +
    `${zwei(d.getHours())}:${zwei(d.getMinutes())}:${zwei(d.getSeconds())}`
  )
}

/** Wert eines <input type="datetime-local" step="1"> → Zeitstempel */
export function zeitstempelAusInput(v: string): string {
  const [datum, zeit = '00:00:00'] = v.split('T')
  return `${datum} ${zeit.length === 5 ? zeit + ':00' : zeit}`
}

/** Zeitstempel → Wert für <input type="datetime-local" step="1"> */
export function zeitstempelZuInput(z: string): string {
  return z.replace(' ', 'T')
}

/** "21,5" oder "21.5" → 21.5; leer oder ungültig → null */
export function parseZahl(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/**
 * Eingabe eines Zahlfelds auslegen. Temperaturen haben immer eine Nachkommastelle:
 * ohne Komma eingegeben wird durch 10 geteilt (141 → 14,1; 150 → 15,0).
 */
export function parseFeldZahl(feld: ZahlFeld, text: string, letzter?: number): number | null {
  const n = parseZahl(text)
  if (n === null) return null
  const ohneKomma = !/[.,]/.test(text)
  if (istTemperatur(feld) && feld.wieEingegeben) return feld.dezimalen === 0 ? Math.round(n) : n
  if (istTemperatur(feld)) {
    const analog = feld.dezimalen === 0
    if (!ohneKomma) return analog ? Math.round(n) : n
    // Lesarten in Vorzugsreihenfolge; die erste im üblichen Bereich gilt, sonst die bevorzugte
    const lesarten = analog ? [n, ...(n % 10 === 0 ? [n / 10] : [])] : [n / 10, n]
    return lesarten.find((x) => !ausserhalb(feld, x)) ?? lesarten[0]
  }
  if (feld.fortlaufend && ohneKomma) {
    // Ziffern ohne Komma zählen in der letzten Stelle (bei 1 Nachkommastelle: Zehntel)
    const faktor = 10 ** (feld.dezimalen ?? 0)
    if (letzter === undefined) return n / faktor
    return zaehlerstand(text.trim(), Math.round(letzter * faktor)) / faktor
  }
  return n
}

/**
 * Kurzeingabe eines Zählerstands (ganzzahlig, in Einheiten der letzten Stelle): weniger Ziffern
 * als der letzte Stand ersetzen dessen letzte Stellen; liegt das Ergebnis darunter, gilt der
 * Übertrag auf die nächste Stelle. Letzter 12348: "5" → 12355, "2" → 12352, "47" → 12447
 */
export function zaehlerstand(ziffern: string, letzter: number): number {
  const n = Number(ziffern)
  const stellen = ziffern.length
  if (!/^\d+$/.test(ziffern) || stellen >= String(Math.trunc(letzter)).length) return n
  const schritt = 10 ** stellen
  let kandidat = Math.floor(letzter / schritt) * schritt + n
  if (kandidat < letzter) kandidat += schritt
  return kandidat
}

/** dezimalen fest oder – ohne Angabe – wie eingegeben, höchstens 3 */
export function formatZahl(n: number, dezimalen?: number): string {
  return n.toLocaleString('de-DE', {
    minimumFractionDigits: dezimalen ?? 0,
    maximumFractionDigits: dezimalen ?? 3,
  })
}

export function formatMitEinheit(n: number, feld: ZahlFeld): string {
  const z = formatZahl(n, feld.dezimalen)
  return feld.einheit ? `${z} ${feld.einheit}` : z
}

/** Wert mit Einheit für die Anzeige */
export function formatWert(m: Messwert): string {
  const feld = FELD_NACH_ID[m.feld]
  if (feld?.typ === 'zahl' && typeof m.wert === 'number') {
    return formatMitEinheit(m.wert, feld)
  }
  return String(m.wert)
}

/** "2026-12-18 14:05:09" → "18.12.2026 14:05:09" */
export function formatZeit(z: string): string {
  const [datum, zeit] = z.split(' ')
  const [j, mo, t] = datum.split('-')
  return `${t}.${mo}.${j} ${zeit}`
}

/** Kurze relative Angabe wie "vor 5 Min." / "vor 3 Std." / "vor 2 Tagen" */
export function zeitMs(z: string): number {
  return new Date(z.replace(' ', 'T')).getTime()
}

export function vorWann(z: string): string {
  const min = Math.round((Date.now() - zeitMs(z)) / 60000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  const std = Math.round(min / 60)
  if (std < 48) return `vor ${std} Std.`
  return `vor ${Math.round(std / 24)} Tagen`
}

export function neueId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
