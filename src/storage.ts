import { get, set } from 'idb-keyval'
import type { Messwert } from './types'

const MESSWERTE_KEY = 'messwerte'
const ZUSTAENDE_KEY = 'zustaende'

export async function loadMesswerte(): Promise<Messwert[]> {
  return (await get<Messwert[]>(MESSWERTE_KEY)) ?? []
}

export async function saveMesswerte(messwerte: Messwert[]): Promise<void> {
  await set(MESSWERTE_KEY, messwerte)
}

export async function loadZustaende(): Promise<string[]> {
  return (await get<string[]>(ZUSTAENDE_KEY)) ?? []
}

export async function saveZustaende(zustaende: string[]): Promise<void> {
  await set(ZUSTAENDE_KEY, zustaende)
}
