import { del, get, set } from 'idb-keyval'
import type { Listen, Messwert } from './types'

const MESSWERTE_KEY = 'messwerte'
const LISTEN_KEY = 'listen'
/** frühere Speicherung: nur die Zustandsliste des P5 */
const ALT_ZUSTAENDE_KEY = 'zustaende'

export async function loadMesswerte(): Promise<Messwert[]> {
  return (await get<Messwert[]>(MESSWERTE_KEY)) ?? []
}

export async function saveMesswerte(messwerte: Messwert[]): Promise<void> {
  await set(MESSWERTE_KEY, messwerte)
}

export async function loadListen(): Promise<Listen> {
  const listen = await get<Listen>(LISTEN_KEY)
  if (listen) return listen
  const alt = await get<string[]>(ALT_ZUSTAENDE_KEY)
  if (alt) {
    const migriert: Listen = { p5_zustand: alt }
    await set(LISTEN_KEY, migriert)
    await del(ALT_ZUSTAENDE_KEY)
    return migriert
  }
  return {}
}

export async function saveListen(listen: Listen): Promise<void> {
  await set(LISTEN_KEY, listen)
}
