import { zeitMs } from './format'
import type { Messwert } from './types'

/**
 * Zusammenhängende Datenpakete: Werte, zwischen denen höchstens PAUSE_MINUTEN liegen,
 * gehören zu einem Paket (z. B. Morgenrunde, Abendrunde, ein Lauf zum Gottesdienst).
 */
export const PAUSE_MINUTEN = 90

/** Pakete bis zu dieser Dauer heißen nach Tageszeit („morgens“), längere nach Uhrzeit („15:00–19:00“) */
const KURZ_MINUTEN = 60

export interface Paket {
  /** stabil, solange das Paket nicht wächst: Zeitstempel des ersten Werts */
  id: string
  von: string
  bis: string
  werte: Messwert[]
  /** Tag, z. B. „Do 17.12.“ */
  tag: string
  /** „morgens“ oder „15:00–19:00“ */
  name: string
  /** Zahl der bereits exportierten Werte */
  exportiert: number
}

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

function tageszeit(stunde: number): string {
  if (stunde >= 4 && stunde < 10) return 'morgens'
  if (stunde < 12 && stunde >= 10) return 'vormittags'
  if (stunde >= 12 && stunde < 14) return 'mittags'
  if (stunde >= 14 && stunde < 18) return 'nachmittags'
  if (stunde >= 18 && stunde < 23) return 'abends'
  return 'nachts'
}

function bezeichnung(von: string, bis: string): { tag: string; name: string } {
  const d = new Date(zeitMs(von))
  const tag = `${WOCHENTAG[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`
  const dauer = (zeitMs(bis) - zeitMs(von)) / 60000
  const name = dauer <= KURZ_MINUTEN ? tageszeit(d.getHours()) : `${von.slice(11, 16)}–${bis.slice(11, 16)}`
  return { tag, name }
}

/** Pakete, neueste zuerst */
export function bildePakete(messwerte: Messwert[]): Paket[] {
  const sortiert = [...messwerte].sort((a, b) => (a.zeit < b.zeit ? -1 : a.zeit > b.zeit ? 1 : 0))
  const gruppen: Messwert[][] = []
  for (const m of sortiert) {
    const letzte = gruppen[gruppen.length - 1]
    if (letzte && zeitMs(m.zeit) - zeitMs(letzte[letzte.length - 1].zeit) <= PAUSE_MINUTEN * 60000) {
      letzte.push(m)
    } else {
      gruppen.push([m])
    }
  }
  return gruppen
    .map((werte) => {
      const von = werte[0].zeit
      const bis = werte[werte.length - 1].zeit
      return {
        id: von,
        von,
        bis,
        werte,
        ...bezeichnung(von, bis),
        exportiert: werte.filter((m) => m.exportiert).length,
      }
    })
    .reverse()
}
