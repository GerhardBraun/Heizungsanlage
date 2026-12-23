import type { TabId } from './felder'

export interface Messwert {
  id: string
  /** Zeitstempel im Format YYYY-MM-DD hh:mm:ss (Ortszeit) */
  zeit: string
  /** id aus FELDER */
  feld: string
  /** Zahl bei Zahlfeldern, Text bei Auswahl-, Listen- und Textfeldern */
  wert: number | string
  /** Zeitstempel des letzten Exports (CSV geteilt oder heruntergeladen) */
  exportiert?: string
}

/** Auswahllisten, die im Gebrauch erweitert werden – je Listenfeld (id aus FELDER) */
export type Listen = Record<string, string[]>

/** Eingaben im Erfassungsformular, noch nicht gespeichert */
export type Eingaben = Record<string, string>

/** Formularzustand – liegt in App.tsx, damit er beim Wechsel der Registerkarte erhalten bleibt */
export interface Entwurf {
  eingaben: Eingaben
  /** Text für „neuer Eintrag“ je Listenfeld */
  neu: Eingaben
  /** angekreuztes Ereignis-Kästchen je Feld (siehe EREIGNISSE): Ereignis oder dessen Rücknahme */
  aktion: Record<string, 'ereignis' | 'rueckgaengig'>
}

export const LEERER_ENTWURF: Entwurf = { eingaben: {}, neu: {}, aktion: {} }

/** Ergebnis des Speicherns: ersetzte Einträge (Korrektur), Größe des Pakets nach dem Zusammenfassen (0 = keins) */
export interface SpeicherErgebnis {
  ersetzt: number
  paket: number
}

/** Optionen beim Speichern: Karte für das Zusammenfassen zum Paket (nur Sofort-Speichern), Korrekturzeitraum */
export interface SpeicherOptionen {
  karte?: TabId
  korrekturSekunden?: number
}
