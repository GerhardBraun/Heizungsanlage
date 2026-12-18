// Definition aller erfassten Größen. Neue Größen werden hier ergänzt –
// Formular, Verlauf und Export richten sich automatisch danach.

export type GeraetId = 'alko' | 'p5'

export interface Geraet {
  id: GeraetId
  name: string
}

export const GERAETE: Geraet[] = [
  { id: 'alko', name: 'AL-KO Luftheizgerät' },
  { id: 'p5', name: 'P5 Pellet Kessel' },
]

interface FeldBasis {
  id: string
  geraet: GeraetId
  label: string
  /** nur gelegentlich gemessen – im Formular eingeklappt */
  gelegentlich?: boolean
}

export interface AuswahlFeld extends FeldBasis {
  typ: 'auswahl'
  optionen: string[]
}

export interface ListenFeld extends FeldBasis {
  /** Auswahl aus einer Liste, die im Gebrauch erweitert wird */
  typ: 'liste'
}

export interface ZahlFeld extends FeldBasis {
  typ: 'zahl'
  einheit: string
  dezimalen: number
}

export type Feld = AuswahlFeld | ListenFeld | ZahlFeld

export const FELDER: Feld[] = [
  { id: 'alko_betriebsart', geraet: 'alko', label: 'Betriebsart', typ: 'auswahl', optionen: ['Komfort', 'Aus'] },
  { id: 'alko_stufe', geraet: 'alko', label: 'Stufe', typ: 'auswahl', optionen: ['0', '1', '2'] },
  { id: 'alko_sup_min', geraet: 'alko', label: 'SUP-Temperatur min', typ: 'zahl', einheit: '°C', dezimalen: 1 },
  { id: 'alko_sup_max', geraet: 'alko', label: 'SUP-Temperatur max', typ: 'zahl', einheit: '°C', dezimalen: 1 },
  { id: 'alko_raumfuehler', geraet: 'alko', label: 'Raumfühler', typ: 'zahl', einheit: '°C', dezimalen: 1 },
  { id: 'alko_vorlauf', geraet: 'alko', label: 'Vorlauf', typ: 'zahl', einheit: '°C', dezimalen: 1 },

  { id: 'p5_zustand', geraet: 'p5', label: 'Zustand', typ: 'liste' },
  { id: 'p5_temperatur', geraet: 'p5', label: 'Temperatur', typ: 'zahl', einheit: '°C', dezimalen: 1 },
  { id: 'p5_sollansteuerung', geraet: 'p5', label: 'Sollansteuerung', typ: 'zahl', einheit: '%', dezimalen: 0 },
  { id: 'p5_abgas', geraet: 'p5', label: 'Abgastemperatur', typ: 'zahl', einheit: '°C', dezimalen: 1, gelegentlich: true },
  { id: 'p5_restsauerstoff', geraet: 'p5', label: 'Restsauerstoff', typ: 'zahl', einheit: '%', dezimalen: 1, gelegentlich: true },
  { id: 'p5_ruecklauf', geraet: 'p5', label: 'Rücklauftemperatur', typ: 'zahl', einheit: '°C', dezimalen: 1, gelegentlich: true },
]

export const FELD_NACH_ID: Record<string, Feld> = Object.fromEntries(FELDER.map((f) => [f.id, f]))

export function geraetName(id: GeraetId): string {
  return GERAETE.find((g) => g.id === id)?.name ?? id
}
