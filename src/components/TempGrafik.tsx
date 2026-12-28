import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { FELDER, GRUPPEN, type Feld, type GruppeId } from '../felder'
import { formatZahl, zeitMs } from '../format'
import type { Messwert } from '../types'

/*
 * Liniengrafik der Temperaturen eines Bereichs (eine y-Achse, °C).
 * Farben: geprüfte Kategorienpalette (dunkel) in fester Reihenfolge je Bereich – die Farbe
 * folgt der Größe, nicht der Sichtbarkeit. Vier Farben bestehen die Prüfung nur für
 * benachbarte Paare; darum trägt jede Linie zusätzlich ihren Namen am Ende, die vierte
 * ist gestrichelt.
 */
const SERIEN_FARBEN = ['#338ced', '#e76624', '#00a888', '#d28e05']
const STRICHELUNG = [undefined, undefined, undefined, '6 4']

/**
 * Heizkreise: je Haus eine Farbe – Vorlauf durchgezogen, Soll gestrichelt, Rücklauf gepunktet –
 * so bleiben es drei Farben (die ersten drei bestehen die Prüfung auch für alle Paare).
 */
const GESTRICHELT = '6 4'
const GEPUNKTET = '1.5 3.5'
const EIGENER_STIL: Record<string, { farbe: number; strich?: string }> = {
  // AL-KO (5 Linien): Paare in einer Farbe
  alko_sup_max: { farbe: 0 },
  alko_sup_min: { farbe: 0, strich: GESTRICHELT },
  alko_vorlauf: { farbe: 1 },
  alko_ruecklauf: { farbe: 1, strich: GEPUNKTET },
  alko_raumfuehler: { farbe: 2 },
  hk_pfarrhaus_ist: { farbe: 0 },
  hk_pfarrhaus_soll: { farbe: 0, strich: GESTRICHELT },
  hk_pfarrhaus_ruecklauf: { farbe: 0, strich: GEPUNKTET },
  hk_gemeindehaus_ist: { farbe: 1 },
  hk_gemeindehaus_soll: { farbe: 1, strich: GESTRICHELT },
  hk_gemeindehaus_ruecklauf: { farbe: 1, strich: GEPUNKTET },
  hk_aussen: { farbe: 2 },
}

const KURZNAME: Record<string, string> = {
  alko_sup_min: 'SUP min',
  alko_sup_max: 'SUP max',
  alko_raumfuehler: 'Raum',
  alko_vorlauf: 'Vorlauf',
  alko_ruecklauf: 'Rücklauf',
  p5_temperatur: 'Kessel',
  p5_abgas: 'Abgas',
  p5_ruecklauf: 'Rücklauf',
  puffer_a: '1B',
  puffer_e: '1I',
  puffer_h: '2B',
  puffer_j: '2I',
  hk_pfarrhaus_ist: 'Pfarrh. VL',
  hk_pfarrhaus_soll: 'Pfarrh. Soll',
  hk_pfarrhaus_ruecklauf: 'Pfarrh. RL',
  hk_gemeindehaus_ist: 'Gem.h. VL',
  hk_gemeindehaus_soll: 'Gem.h. Soll',
  hk_gemeindehaus_ruecklauf: 'Gem.h. RL',
  hk_aussen: 'Außen',
}

const ZEITRAEUME = [
  { id: '24h', label: '24 Std.', ms: 24 * 3600e3 },
  { id: '7d', label: '7 Tage', ms: 7 * 24 * 3600e3 },
  { id: '30d', label: '30 Tage', ms: 30 * 24 * 3600e3 },
  { id: 'alle', label: 'Alle', ms: 0 },
] as const

const STUNDE = 3600e3
const TAG = 24 * STUNDE
const X_SCHRITTE = [STUNDE, 3 * STUNDE, 6 * STUNDE, 12 * STUNDE, TAG, 2 * TAG, 7 * TAG, 14 * TAG, 30 * TAG]

const HOEHE = 230
const RAND = { links: 34, rechts: 74, oben: 10, unten: 22 }

interface Punkt {
  t: number
  v: number
  zeit: string
}

interface Serie {
  feld: Feld
  farbe: string
  strich?: string
  name: string
  punkte: Punkt[]
}

const temperaturFelder = (g: GruppeId) => FELDER.filter((f) => f.gruppe === g && f.typ === 'zahl' && f.einheit === '°C')
const BEREICHE = GRUPPEN.filter((g) => temperaturFelder(g.id).length > 0)

const zwei = (n: number) => String(n).padStart(2, '0')
const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

function xBeschriftung(t: number, schritt: number): string {
  const d = new Date(t)
  if (schritt < TAG) {
    return d.getHours() === 0 ? `${WOCHENTAG[d.getDay()]} ${d.getDate()}.` : `${zwei(d.getHours())}:00`
  }
  return `${d.getDate()}.${d.getMonth() + 1}.`
}

/** erster Teilstrich ≥ start, in Ortszeit auf volle Stunde/Tag ausgerichtet */
function ersterTeilstrich(start: number, schritt: number): number {
  const d = new Date(start)
  if (schritt < TAG) {
    const h = schritt / STUNDE
    d.setMinutes(0, 0, 0)
    while (d.getTime() < start || d.getHours() % h !== 0) d.setHours(d.getHours() + 1)
  } else {
    d.setHours(0, 0, 0, 0)
    if (d.getTime() < start) d.setDate(d.getDate() + 1)
  }
  return d.getTime()
}

function yTeilung(min: number, max: number) {
  const spanne = Math.max(max - min, 1)
  const schritt = [1, 2, 5, 10, 20, 25, 50].find((s) => spanne / s <= 5) ?? 50
  const lo = Math.floor(min / schritt) * schritt
  const hi = Math.ceil(max / schritt) * schritt
  const ticks: number[] = []
  for (let v = lo; v <= hi + 1e-9; v += schritt) ticks.push(v)
  return { lo, hi: hi === lo ? lo + schritt : hi, ticks }
}

function formatZeitKurz(t: number): string {
  const d = new Date(t)
  return `${WOCHENTAG[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}. ${zwei(d.getHours())}:${zwei(d.getMinutes())}`
}

export default function TempGrafik({ messwerte }: { messwerte: Messwert[] }) {
  const [bereich, setBereich] = useState<GruppeId>('alko')
  const [zeitraum, setZeitraum] = useState<(typeof ZEITRAEUME)[number]['id']>('7d')
  const [ausgeblendet, setAusgeblendet] = useState<string[]>([])
  const [breite, setBreite] = useState(360)
  const [hover, setHover] = useState<number | null>(null)
  const huelle = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = huelle.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBreite(Math.max(240, Math.floor(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const jetzt = Date.now()
  const zr = ZEITRAEUME.find((z) => z.id === zeitraum)!
  const ab = zr.ms ? jetzt - zr.ms : -Infinity

  const serien: Serie[] = temperaturFelder(bereich).map((feld, i) => ({
        feld,
        farbe: SERIEN_FARBEN[EIGENER_STIL[feld.id]?.farbe ?? i % SERIEN_FARBEN.length],
        strich: EIGENER_STIL[feld.id] ? EIGENER_STIL[feld.id].strich : STRICHELUNG[i],
        name: KURZNAME[feld.id] ?? feld.label,
        punkte: messwerte
          .filter((m) => m.feld === feld.id && typeof m.wert === 'number')
          .map((m) => ({ t: zeitMs(m.zeit), v: m.wert as number, zeit: m.zeit }))
          .filter((p) => p.t >= ab)
          .sort((a, b) => a.t - b.t),
  }))

  const sichtbar = serien.filter((s) => !ausgeblendet.includes(s.feld.id) && s.punkte.length > 0)
  const allePunkte = sichtbar.flatMap((s) => s.punkte)

  const plotB = breite - RAND.links - RAND.rechts
  const plotH = HOEHE - RAND.oben - RAND.unten

  // x-Bereich: fester Zeitraum bis jetzt, bei „Alle“ die Daten
  let x0 = zr.ms ? jetzt - zr.ms : Math.min(...allePunkte.map((p) => p.t))
  let x1 = zr.ms ? jetzt : Math.max(...allePunkte.map((p) => p.t))
  if (!(x1 > x0)) {
    x0 -= STUNDE
    x1 += STUNDE
  }
  const { lo, hi, ticks: yTicks } = yTeilung(
    Math.min(...allePunkte.map((p) => p.v)),
    Math.max(...allePunkte.map((p) => p.v)),
  )
  const sx = (t: number) => RAND.links + ((t - x0) / (x1 - x0)) * plotB
  const sy = (v: number) => RAND.oben + (1 - (v - lo) / (hi - lo)) * plotH

  const xSchritt = X_SCHRITTE.find((s) => (x1 - x0) / s <= Math.max(3, Math.floor(plotB / 70))) ?? 30 * TAG
  const xTicks: number[] = []
  for (let t = ersterTeilstrich(x0, xSchritt); t <= x1; t += xSchritt) xTicks.push(t)

  // Namen am Linienende: am letzten Wert, gegen Überlappung auseinandergeschoben
  const endLabels = sichtbar
    .map((s) => ({ s, y: sy(s.punkte[s.punkte.length - 1].v) }))
    .sort((a, b) => a.y - b.y)
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < 13) endLabels[i].y = endLabels[i - 1].y + 13
  }

  // Fadenkreuz: rastet auf den nächsten Messzeitpunkt ein
  function zeiger(e: PointerEvent<SVGSVGElement>) {
    if (!allePunkte.length) return
    const rect = e.currentTarget.getBoundingClientRect()
    const t = x0 + ((e.clientX - rect.left - RAND.links) / plotB) * (x1 - x0)
    let best = allePunkte[0].t
    for (const p of allePunkte) if (Math.abs(p.t - t) < Math.abs(best - t)) best = p.t
    setHover(best)
  }
  const toleranz = Math.max((x1 - x0) / 40, 30 * 60e3)
  const hoverWerte =
    hover === null
      ? []
      : sichtbar
          .map((s) => {
            let best: Punkt | null = null
            for (const p of s.punkte) if (!best || Math.abs(p.t - hover) < Math.abs(best.t - hover)) best = p
            return best && Math.abs(best.t - hover) <= toleranz ? { s, p: best } : null
          })
          .filter((x): x is { s: Serie; p: Punkt } => !!x)

  const punkteZeigen = sichtbar.every((s) => s.punkte.length <= 40)

  return (
    <div className="grafik">
      <div className="grafik-filter">
        <div className="segmented klein">
          {BEREICHE.map((g) => (
            <button
              key={g.id}
              type="button"
              className={bereich === g.id ? 'active' : ''}
              onClick={() => {
                setBereich(g.id)
                setHover(null)
              }}
            >
              {g.kurz}
            </button>
          ))}
        </div>
        <select value={zeitraum} onChange={(e) => setZeitraum(e.target.value as typeof zeitraum)}>
          {ZEITRAEUME.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>
      </div>

      {serien.length > 1 && (
        <div className="legende">
          {serien.map((s) => {
            const aus = ausgeblendet.includes(s.feld.id)
            return (
              <button
                key={s.feld.id}
                type="button"
                className={aus ? 'aus' : ''}
                aria-pressed={!aus}
                title={aus ? 'einblenden' : 'ausblenden'}
                onClick={() =>
                  setAusgeblendet((a) => (aus ? a.filter((x) => x !== s.feld.id) : [...a, s.feld.id]))
                }
              >
                <svg width="16" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="16" y2="3" stroke={s.farbe} strokeWidth="2" strokeDasharray={s.strich} />
                </svg>
                {s.name}
                {s.punkte.length === 0 && <span className="leer-hinweis"> –</span>}
              </button>
            )
          })}
        </div>
      )}

      <div className="grafik-flaeche" ref={huelle}>
        {allePunkte.length === 0 ? (
          <p className="hinweis grafik-leer">Keine Temperaturen in diesem Zeitraum.</p>
        ) : (
          <svg
            width={breite}
            height={HOEHE}
            role="img"
            aria-label={`Temperaturverlauf ${GRUPPEN.find((g) => g.id === bereich)?.name}`}
            onPointerMove={zeiger}
            onPointerDown={zeiger}
            onPointerLeave={() => setHover(null)}
          >
            {/* Raster und Achsen – zurückhaltend */}
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={RAND.links} x2={RAND.links + plotB} y1={sy(v)} y2={sy(v)} className="raster" />
                <text x={RAND.links - 5} y={sy(v)} className="achse" textAnchor="end" dominantBaseline="middle">
                  {formatZahl(v, 0)}°
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t} x={sx(t)} y={HOEHE - 6} className="achse" textAnchor="middle">
                {xBeschriftung(t, xSchritt)}
              </text>
            ))}

            {sichtbar.map((s) => (
              <g key={s.feld.id}>
                <polyline
                  points={s.punkte.map((p) => `${sx(p.t)},${sy(p.v)}`).join(' ')}
                  fill="none"
                  stroke={s.farbe}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={s.strich}
                />
                {punkteZeigen &&
                  s.punkte.map((p) => (
                    <circle key={p.t} cx={sx(p.t)} cy={sy(p.v)} r="4" fill={s.farbe} className="punkt" />
                  ))}
              </g>
            ))}

            {endLabels.map(({ s, y }) => (
              <text key={s.feld.id} x={RAND.links + plotB + 6} y={y} className="endlabel" dominantBaseline="middle">
                {s.name}
              </text>
            ))}

            {hover !== null && (
              <g>
                <line x1={sx(hover)} x2={sx(hover)} y1={RAND.oben} y2={RAND.oben + plotH} className="fadenkreuz" />
                {hoverWerte.map(({ s, p }) => (
                  <circle key={s.feld.id} cx={sx(p.t)} cy={sy(p.v)} r="5" fill={s.farbe} className="punkt" />
                ))}
              </g>
            )}
          </svg>
        )}

        {hover !== null && hoverWerte.length > 0 && (
          <div
            className="tooltip"
            style={
              sx(hover) > breite / 2
                ? { right: breite - sx(hover) + 10, top: RAND.oben }
                : { left: sx(hover) + 10, top: RAND.oben }
            }
          >
            <div className="tooltip-zeit">{formatZeitKurz(hover)}</div>
            {hoverWerte.map(({ s, p }) => (
              <div key={s.feld.id} className="tooltip-zeile">
                <svg width="12" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="12" y2="3" stroke={s.farbe} strokeWidth="2" strokeDasharray={s.strich === GEPUNKTET ? s.strich : s.strich ? '3 2' : undefined} />
                </svg>
                <span>{s.name}</span>
                <span className="tooltip-wert">{formatZahl(p.v, s.feld.typ === 'zahl' ? s.feld.dezimalen : 1)} °C</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
