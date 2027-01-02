// Definition aller erfassten Größen. Neue Größen werden hier ergänzt –
// Formular, Verlauf und Export richten sich automatisch danach.

export type TabId = 'geraete' | 'heizkreise' | 'lauf' | 'notiz'

/**
 * sofort: jeder Wert wird beim Antippen bzw. Verlassen des Felds gespeichert (Messreihen);
 * sonst sammelt die Karte die Eingaben und speichert sie erst mit dem Knopf „Speichern“.
 */
export const ERFASSUNGS_TABS: { id: TabId; label: string; sofort: boolean }[] = [
  { id: 'geraete', label: 'Geräte', sofort: true },
  { id: 'heizkreise', label: 'Heizkreise', sofort: false },
  { id: 'lauf', label: 'Lauf', sofort: false },
  { id: 'notiz', label: 'Freitext', sofort: false },
]

export type GruppeId = 'alko' | 'p5' | 'puffer' | 'heizkreise' | 'lauf' | 'brennstoff' | 'gottesdienst' | 'notiz'

export interface Gruppe {
  id: GruppeId
  name: string
  /** Kurzname für Verlauf und Export */
  kurz: string
  /** Registerkarte */
  tab: TabId
  /** Überschrift im Formular, falls anders als name */
  ueberschrift?: string
}

export const GRUPPEN: Gruppe[] = [
  { id: 'alko', name: 'AL-KO Luftheizgerät', kurz: 'AL-KO', tab: 'geraete' },
  { id: 'p5', name: 'P5 Pellet Kessel', kurz: 'P5', tab: 'geraete' },
  { id: 'puffer', name: 'Pufferspeicher', kurz: 'Puffer', tab: 'geraete' },
  { id: 'heizkreise', name: 'Heizkreise', kurz: 'Heizkreis', tab: 'heizkreise' },
  // Karte Lauf wie die Registerseiten im Kesseldisplay: P5 (Betriebsstunden, Brennerstarts) und Brennstoff-Vorrat
  { id: 'lauf', name: 'Lauf', kurz: 'Lauf', tab: 'lauf', ueberschrift: 'P5 Pellet Kessel' },
  { id: 'brennstoff', name: 'Brennstoff-Vorrat', kurz: 'Brennstoff', tab: 'lauf' },
  { id: 'gottesdienst', name: 'Gottesdienst', kurz: 'Gottesdienst', tab: 'lauf' },
  { id: 'notiz', name: 'Freitext', kurz: 'Freitext', tab: 'notiz' },
]

/** Füllmenge des Vorratsbehälters nach dem Auffüllen */
export const VORRAT_VOLL_KG = 95

/**
 * Ereignisse an einem Feld (Kästchen neben dem Feld): eingetragen wird der Stand *vor* dem
 * Ereignis; zusätzlich wird das Ereignisfeld (berechnet) mit gleichem Zeitstempel gespeichert.
 * Danach gilt `danach` als aktueller Stand (Platzhalter, Kurzeingabe, „unverändert“).
 */
export interface Ereignis {
  feld: string
  ereignisFeld: string
  /** Beschriftung des Kästchens */
  label: string
  /** „aufgefüllt“ – für Meldungen und die Altersangabe */
  partizip: string
  danach: number
  /** Wert des Ereignisfelds aus dem Stand vorher */
  menge: (vorher: number) => number
  /** Fehlermeldung, wenn der Stand vorher das Ereignis nicht zulässt */
  pruefe?: (vorher: number) => string | null
  hinweis: string
}

export const EREIGNISSE: Ereignis[] = [
  {
    feld: 'lauf_vorrat',
    ereignisFeld: 'lauf_nachgefuellt',
    label: 'Auffüllen',
    partizip: 'aufgefüllt',
    danach: VORRAT_VOLL_KG,
    menge: (vorher) => Math.round((VORRAT_VOLL_KG - vorher) * 1000) / 1000,
    pruefe: (vorher) =>
      vorher > VORRAT_VOLL_KG ? `Der Vorrat liegt schon über ${VORRAT_VOLL_KG} kg – Auffüllen nicht möglich.` : null,
    hinweis: `Eingetragen wird der Vorrat vor dem Auffüllen; danach ${VORRAT_VOLL_KG} kg.`,
  },
  {
    feld: 'lauf_tageszaehler',
    ereignisFeld: 'lauf_tageszaehler_zurueckgesetzt',
    label: 'Zurücksetzen',
    partizip: 'zurückgesetzt',
    danach: 0,
    menge: (vorher) => vorher,
    hinweis: 'Eingetragen wird der Tageszähler vor dem Zurücksetzen; danach 0,00 t.',
  },
]

export const EREIGNIS_ZU: Record<string, Ereignis> = Object.fromEntries(EREIGNISSE.map((e) => [e.feld, e]))

interface FeldBasis {
  id: string
  gruppe: GruppeId
  label: string
  /** Kurzbeschriftung, wenn das Feld mit anderen in einer Zeile steht (siehe ZEILEN) */
  kurz?: string
  /** nur beim Beobachten des Aufheizvorgangs eingeblendet (Kästchen „Aufheizvorgang beobachten“) */
  aufheizen?: boolean
  /** wird nicht eingegeben, sondern beim Speichern berechnet */
  berechnet?: boolean
  /** letzten Wert nicht anzeigen (kein Platzhalter, keine Markierung, keine Altersangabe) */
  ohneLetztenWert?: boolean
  /** Knopf „unverändert“: übernimmt den letzten Wert, um ihn zu einem neuen Zeitpunkt zu bestätigen */
  unveraendert?: boolean
}

export interface AuswahlFeld extends FeldBasis {
  typ: 'auswahl'
  optionen: string[]
  /**
   * kleiner Knopf zwischen den beiden Optionen: schaltet beide ein und speichert diesen Wert
   * (z. B. „Be- und Entladen“); ein großer Knopf allein schaltet ihn wieder aus
   */
  beides?: string
  /** der eingeschaltete kleine Knopf, nochmals gedrückt, schaltet alles aus und speichert diesen Wert */
  keines?: string
}

export interface ListenOption {
  wert: string
  /** Anzeige in der Liste, z. B. mit Nummer; ohne Angabe der Wert */
  text?: string
}

export interface ListenFeld extends FeldBasis {
  /** Auswahlliste; ohne `fest` wird sie im Gebrauch erweitert */
  typ: 'liste'
  /** feste Einträge (nicht erweiterbar, keine Pflege unter „Daten“) */
  fest?: ListenOption[]
  /** letzter Eintrag „Sonstiges …“ öffnet ein Eingabefeld für einen bisher nicht gesehenen Wert */
  sonstiges?: boolean
}

/** Ablauf des P5 im Kesseldisplay – nummeriert ab „AGR reinigen“ */
const P5_ABLAUF = ['AGR reinigen', 'Vorbereiten', 'Anheizen', 'Vorwärmen', 'Zünden', 'Startphase Heizen', 'Heizen', 'Stokerleeren', 'Abstellen Warten', 'Abreinigen']

export interface ZahlFeld extends FeldBasis {
  typ: 'zahl'
  einheit: string
  /** feste Nachkommastellen; ohne Angabe: wie eingegeben (max. 3) */
  dezimalen?: number
  /**
   * Temperatur mit üblichem Wertebereich [von, bis]. Eingabe ohne Komma: digital gemessene
   * (dezimalen 1) zuerst als Zehntel gelesen (142 → 14,2), analog abgelesene (dezimalen 0) als
   * ganze Grad; liegt das nicht im Bereich, die andere Lesart (60 → 60,0; 600 → 60), wenn diese
   * passt. Werte außerhalb des Bereichs werden nur nach Rückfrage gespeichert.
   */
  bereich?: [number, number]
  /**
   * Nur Anzeige eines anderen Felds in anderer Einheit (siehe AUCH_ANZEIGEN): gespeichert wird
   * `feld` mit Wert × faktor; angezeigt wird dessen Wert ÷ faktor.
   */
  ansichtVon?: { feld: string; faktor: number }
  /** Eingabe nicht uminterpretieren (keine Lesart nach Bereich); der Bereich dient nur der Rückfrage */
  wieEingegeben?: boolean
  /** 0 ist außerhalb des Bereichs ausdrücklich erlaubt (z. B. Soll 0 = Heizkreis aus) */
  nullErlaubt?: boolean
  /**
   * fortlaufender Zählerstand: kürzere Eingabe ersetzt nur die letzten Stellen des
   * letzten Werts, mit Übertrag. Ohne Komma zählen die Ziffern in der letzten Stelle
   * (bei 1 Nachkommastelle: Zehntel): letzter 1234,8 → „5“ = 1235,5; „47“ = 1234,7 → 1244,7
   */
  fortlaufend?: boolean
}

export interface TextFeld extends FeldBasis {
  typ: 'text'
}

export type Feld = AuswahlFeld | ListenFeld | ZahlFeld | TextFeld

/** digital gemessene Temperatur: eine Nachkommastelle */
const temp = (
  id: string,
  gruppe: GruppeId,
  label: string,
  bereich: [number, number],
  weiteres: Partial<ZahlFeld> = {},
): ZahlFeld => ({ id, gruppe, label, typ: 'zahl', einheit: '°C', dezimalen: 1, bereich, ...weiteres })

/** an einem analogen Thermometer abgelesene Temperatur: ganze Grad */
const analog = (id: string, gruppe: GruppeId, label: string, bereich: [number, number]): ZahlFeld =>
  temp(id, gruppe, label, bereich, { dezimalen: 0 })

// Bereiche digitaler Temperaturen so gewählt, dass „bis“ < 10 × „von“: dann ist eine Eingabe
// ohne Komma nie doppeldeutig (60 kann nicht 6,0 sein). Nur die Außentemperatur bleibt doppeldeutig.
const RAUM: [number, number] = [4, 39]
const LUFT: [number, number] = [5, 49]
const WASSER: [number, number] = [10, 99.9]

export const FELDER: Feld[] = [
  { id: 'alko_betriebsart', gruppe: 'alko', label: 'Betriebsart', typ: 'auswahl', optionen: ['Aus', 'Start', 'Komfort'] },
  { id: 'alko_stufe', gruppe: 'alko', label: 'Stufe', typ: 'auswahl', optionen: ['0', '1', '2', '3'] },
  { id: 'alko_pumpe', gruppe: 'alko', label: 'Pumpe', typ: 'auswahl', optionen: ['Auto', 'Aus', 'Ein'] },
  { ...analog('alko_vorlauf', 'alko', 'Vorlauf', [5, 99]), kurz: 'Vorlauf' },
  { ...analog('alko_ruecklauf', 'alko', 'Rücklauf', [5, 99]), kurz: 'Rücklauf' },
  temp('alko_sup_min', 'alko', 'SUP-Temperatur min', LUFT, { kurz: 'min' }),
  temp('alko_sup_max', 'alko', 'SUP-Temperatur max', [8, 79.9], { kurz: 'max' }),
  temp('alko_raumfuehler', 'alko', 'Raumfühler', RAUM),

  {
    id: 'p5_zustand',
    gruppe: 'p5',
    label: 'Zustand',
    typ: 'liste',
    fest: [
      { wert: 'Betriebsbereit' },
      ...P5_ABLAUF.map((wert, i) => ({ wert, text: `${i + 1} ${wert}` })),
      { wert: 'Rost reinigen' },
    ],
    sonstiges: true,
  },
  // Saugzug- und Sollansteuerung: ganze Prozent 0–100, so übernommen, wie eingegeben
  { id: 'p5_saugzug', gruppe: 'p5', label: 'Saugzugsteuerung', typ: 'zahl', einheit: '%', dezimalen: 0, bereich: [0, 100], wieEingegeben: true, aufheizen: true },
  { id: 'p5_sollansteuerung', gruppe: 'p5', label: 'Sollansteuerung', typ: 'zahl', einheit: '%', dezimalen: 0, bereich: [0, 100], wieEingegeben: true },
  analog('p5_vorlauf', 'p5', 'Vorlauf', [5, 99]),
  temp('p5_temperatur', 'p5', 'Temperatur', WASSER),
  // Abgastemperatur: 20–199,9 °C ist eindeutig (125 → 125,0; 1250 → 125,0; 60 → 60,0)
  temp('p5_abgas', 'p5', 'Abgastemperatur', [20, 199.9], { aufheizen: true }),
  // Restsauerstoff 0,0–21,0 %: ohne Komma immer Zehntel (85 → 8,5; 8 → 0,8), weil 1–21 auch als ganze Zahl möglich wäre
  { id: 'p5_restsauerstoff', gruppe: 'p5', label: 'Restsauerstoff', typ: 'zahl', einheit: '%', dezimalen: 1, bereich: [0, 21], aufheizen: true },
  temp('p5_ruecklauf', 'p5', 'Rücklauftemperatur', WASSER, { aufheizen: true }),

  { id: 'puffer_zustand', gruppe: 'puffer', label: 'Ladeaktivität', typ: 'auswahl', optionen: ['Beladen', 'Entladen'], beides: 'Be- und Entladen', keines: 'Keine Ladung' },
  {
    id: 'puffer_anforderung',
    gruppe: 'puffer',
    label: 'akt. Zustand',
    typ: 'liste',
    fest: [{ wert: 'keine Anforderung' }, { wert: 'Anforderung vorhanden' }, { wert: 'Anforderung für vollständiges Laden' }],
  },
  { id: 'puffer_ladezustand', gruppe: 'puffer', label: 'Ladezustand', typ: 'zahl', einheit: '%', dezimalen: 0 },
  temp('puffer_a', 'puffer', 'Fühler 1B', WASSER, { kurz: '1B' }),
  temp('puffer_e', 'puffer', 'Fühler 1I', WASSER, { kurz: '1I' }),
  temp('puffer_h', 'puffer', 'Fühler 2B', WASSER, { kurz: '2B' }),
  temp('puffer_j', 'puffer', 'Fühler 2I', WASSER, { kurz: '2I' }),
  // Druck in bar: einstellig ganze bar (3 → 3,0), zweistellig immer ÷10 (25 → 2,5)
  { id: 'puffer_druck', gruppe: 'puffer', label: 'Druck', typ: 'zahl', einheit: 'bar', dezimalen: 1, bereich: [1, 5] },

  // Reihenfolge wie auf dem Kesseldisplay: zuerst Ist (Vorlauf), dann Soll; *_ist = Vorlauf
  // Soll 0 = Heizkreis aus
  temp('hk_pfarrhaus_ist', 'heizkreise', 'Pfarrhaus Vorlauf', WASSER, { kurz: 'Ist' }),
  temp('hk_pfarrhaus_soll', 'heizkreise', 'Pfarrhaus Soll', WASSER, { kurz: 'Soll', nullErlaubt: true }),
  temp('hk_gemeindehaus_ist', 'heizkreise', 'Gemeindehaus Vorlauf', WASSER, { kurz: 'Ist' }),
  temp('hk_gemeindehaus_soll', 'heizkreise', 'Gemeindehaus Soll', WASSER, { kurz: 'Soll', nullErlaubt: true }),
  temp('hk_aussen', 'heizkreise', 'Außentemperatur', [-30, 40]),
  // Rückläufe: an den analogen Thermometern abgelesen, deshalb zuletzt
  { ...analog('hk_gemeindehaus_ruecklauf', 'heizkreise', 'Gemeindehaus Rücklauf', [5, 99]), kurz: 'Gem' },
  { ...analog('hk_pfarrhaus_ruecklauf', 'heizkreise', 'Pfarrhaus Rücklauf', [5, 99]), kurz: 'Pf' },

  { id: 'lauf_betriebsstunden', gruppe: 'lauf', label: 'Betriebsstunden', typ: 'zahl', einheit: 'h', dezimalen: 1, fortlaufend: true, unveraendert: true },
  { id: 'lauf_brennerstarts', gruppe: 'lauf', label: 'Brennerstarts', typ: 'zahl', einheit: '', dezimalen: 0, fortlaufend: true, unveraendert: true },
  { id: 'lauf_gesamtverbrauch', gruppe: 'brennstoff', label: 'Gesamtverbrauch', typ: 'zahl', einheit: 't', dezimalen: 2, fortlaufend: true, unveraendert: true },
  { id: 'lauf_tageszaehler', gruppe: 'brennstoff', label: 'Tageszähler', typ: 'zahl', einheit: 't', dezimalen: 2, fortlaufend: true, unveraendert: true },
  { id: 'lauf_tageszaehler_zurueckgesetzt', gruppe: 'brennstoff', label: 'Zurückgesetzt (Stand davor)', typ: 'zahl', einheit: 't', dezimalen: 2, berechnet: true },
  { id: 'lauf_vorrat', gruppe: 'brennstoff', label: 'Vorrat', typ: 'zahl', einheit: 'kg', unveraendert: true },
  { id: 'lauf_nachgefuellt', gruppe: 'brennstoff', label: 'Nachgefüllt', typ: 'zahl', einheit: 'kg', berechnet: true },

  { id: 'gd_besucher', gruppe: 'gottesdienst', label: 'Besucherzahl', typ: 'zahl', einheit: '', dezimalen: 0, ohneLetztenWert: true },
  {
    id: 'gd_empfinden',
    gruppe: 'gottesdienst',
    label: 'Empfinden',
    typ: 'auswahl',
    optionen: ['zu kalt', 'kühl', 'ausreichend', 'angenehm', 'zu warm'],
    ohneLetztenWert: true,
  },

  { id: 'notiz', gruppe: 'notiz', label: 'Freitext', typ: 'text', ohneLetztenWert: true },
]

/**
 * Felder, die im Formular gemeinsam in einer Zeile stehen. Die Zeile erscheint an der Stelle
 * ihres ersten Felds in FELDER; die Reihenfolge in FELDER bestimmt weiter Verlauf und Export.
 * null = leerer Platz (damit Felder untereinander gleich breit bleiben); titel = Überschrift darüber.
 */
export const ZEILEN: {
  label: string
  titel?: string
  felder: (string | null)[]
  /** 2 × 2, spaltenweise gefüllt */
  raster?: boolean
  /** Linie darüber */
  trenner?: boolean
  /** breitere Feldbeschriftungen (für Wörter wie „Vorlauf“); Zeilen mit gleichem Wert stehen bündig */
  langeBeschriftung?: boolean
}[] = [
  { label: 'Heizkreis', felder: ['alko_vorlauf', 'alko_ruecklauf'], langeBeschriftung: true },
  { label: 'SUP-Temperatur', felder: ['alko_sup_min', 'alko_sup_max'], langeBeschriftung: true },
  // raster: 2 × 2, spaltenweise gefüllt – 1B 2B / 1I 2I, die Tab-Taste geht aber 1B → 1I → 2B → 2I (ids puffer_a/e/h/j wie früher A/E/H/J) (wie im Kesseldisplay)
  { label: 'Fühler', felder: ['puffer_a', 'puffer_e', 'puffer_h', 'puffer_j'], raster: true },
  { label: 'Pfarrhaus', titel: 'Vorlauf', felder: ['hk_pfarrhaus_ist', 'hk_pfarrhaus_soll'] },
  { label: 'Gemeindehaus', felder: ['hk_gemeindehaus_ist', 'hk_gemeindehaus_soll'] },
  { label: 'Außentemperatur', felder: ['hk_aussen', null] },
  // trenner: Linie darüber (Rückläufe werden an den analogen Thermometern abgelesen, nicht im Display)
  { label: 'Rücklauf', felder: ['hk_gemeindehaus_ruecklauf', 'hk_pfarrhaus_ruecklauf'], trenner: true },
]

/**
 * Felder, die zusätzlich in einer anderen Gruppe angezeigt werden (direkt nach `nach`).
 * Es bleibt dasselbe Feld: gleiche Werte, gleicher Verlauf.
 */
export const AUCH_ANZEIGEN: { feld: Feld; nach: string }[] = [
  // Vorrat beim P5 in Prozent wie im Kesseldisplay (100 % = 95 kg); gespeichert wird lauf_vorrat in kg
  {
    feld: {
      id: 'p5_vorrat_prozent',
      gruppe: 'p5',
      label: 'Vorrat',
      typ: 'zahl',
      einheit: '%',
      dezimalen: 0,
      bereich: [0, 100],
      aufheizen: true,
      ansichtVon: { feld: 'lauf_vorrat', faktor: VORRAT_VOLL_KG / 100 },
    },
    nach: 'p5_ruecklauf',
  },
]

/** Feld, unter dem gespeichert wird (bei einer Ansicht das angezeigte Feld) */
export function speicherFeld(f: Feld): string {
  return f.typ === 'zahl' && f.ansichtVon ? f.ansichtVon.feld : f.id
}

/** Korrekturzeitraum beim Beobachten des Aufheizvorgangs – kürzer, damit Messwerte eines schnellen Anstiegs erhalten bleiben */
export const KORREKTUR_SEKUNDEN_AUFHEIZEN = 10

/**
 * Zeitraum, in dem ein neuer Wert frühere Einträge desselben Felds ersetzt (Fehlerkorrektur).
 * Auf Karten mit Sofort-Speichern fasst er außerdem nacheinander eingetragene Werte zu einem
 * Paket unter dem jüngsten Zeitstempel zusammen.
 */
export const KORREKTUR_SEKUNDEN = 20

export const FELD_NACH_ID: Record<string, Feld> = Object.fromEntries(FELDER.map((f) => [f.id, f]))

/** im Gebrauch erweiterbare Listen (Pflege unter „Daten“) */
export const LISTEN_FELDER = FELDER.filter((f): f is ListenFeld => f.typ === 'liste' && !f.fest)

/** Einträge einer Auswahlliste: feste oder bisher erfasste */
export function listenEintraege(f: ListenFeld, listen: Record<string, string[]>): ListenOption[] {
  return f.fest ?? (listen[f.id] ?? []).map((wert) => ({ wert }))
}

/** alle Felder, die auf einer Karte erfasst werden – mit mitangezeigten Feldern und Ereignissen */
export function felderDerKarte(tab: TabId): Set<string> {
  const ids = new Set<string>()
  for (const f of FELDER) {
    const t = GRUPPEN.find((g) => g.id === f.gruppe)?.tab
    if (t === tab) ids.add(f.id)
  }
  for (const a of AUCH_ANZEIGEN) if (GRUPPEN.find((g) => g.id === a.feld.gruppe)?.tab === tab) ids.add(speicherFeld(a.feld))
  for (const e of EREIGNISSE) if (ids.has(e.feld)) ids.add(e.ereignisFeld)
  return ids
}

export function gruppe(id: GruppeId): Gruppe {
  return GRUPPEN.find((g) => g.id === id)!
}

/** "P5 · Zustand" */
export function feldTitel(f: Feld): string {
  return f.gruppe === 'notiz' ? f.label : `${gruppe(f.gruppe).kurz} · ${f.label}`
}

/** Felder mit üblichem Bereich – Temperaturen, Restsauerstoff, Saugzugsteuerung (Lesart der Eingabe ohne Komma, siehe ZahlFeld.bereich) */
export function istTemperatur(f: Feld): boolean {
  return f.typ === 'zahl' && f.bereich !== undefined
}

/** liegt ein Wert außerhalb des üblichen Bereichs eines Felds? */
export function ausserhalb(f: Feld, n: number): boolean {
  if (f.typ !== 'zahl' || f.bereich === undefined || (n === 0 && f.nullErlaubt)) return false
  return n < f.bereich[0] || n > f.bereich[1]
}

