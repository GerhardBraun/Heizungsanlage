export interface Messwert {
  id: string
  /** Zeitstempel im Format YYYY-MM-DD hh:mm:ss (Ortszeit) */
  zeit: string
  /** id aus FELDER */
  feld: string
  /** Zahl bei Zahlfeldern, Text bei Auswahl- und Listenfeldern */
  wert: number | string
}
