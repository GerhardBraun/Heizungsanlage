import { useEffect, useState } from 'react'
import type { Messwert } from '../types'

/** Montags ab dieser Stunde wird an das Zurücksetzen des Tageszählers erinnert */
const AB_STUNDE = 5
/** „Später erinnern“ blendet die Erinnerung so lange aus */
const SPAETER_MINUTEN = 60

const ERLEDIGT_KEY = 'heizung.erinnerung.tageszaehler.erledigt'
const SPAETER_KEY = 'heizung.erinnerung.tageszaehler.spaeter'

const p = (n: number) => String(n).padStart(2, '0')
const datum = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`

/**
 * Erinnerung „Tageszähler zurücksetzen“ am Montagmorgen. Sie verschwindet mit „Erledigt“,
 * für eine Stunde mit „Später erinnern“ – und von selbst, sobald an diesem Montag
 * auf der Karte „Lauf“ ein Zurücksetzen gespeichert wurde.
 */
export default function Erinnerung({ messwerte }: { messwerte: Messwert[] }) {
  const [jetzt, setJetzt] = useState(() => new Date())
  const [, neuZeichnen] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setJetzt(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  if (jetzt.getDay() !== 1 || jetzt.getHours() < AB_STUNDE) return null
  const heute = datum(jetzt)
  if (localStorage.getItem(ERLEDIGT_KEY) === heute) return null
  if (Number(localStorage.getItem(SPAETER_KEY) ?? 0) > jetzt.getTime()) return null
  if (messwerte.some((m) => m.feld === 'lauf_tageszaehler_zurueckgesetzt' && m.zeit.startsWith(heute))) return null

  return (
    <div className="erinnerung" role="alert">
      <span>⏰ Tageszähler zurücksetzen</span>
      <div className="erinnerung-knoepfe">
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(SPAETER_KEY, String(Date.now() + SPAETER_MINUTEN * 60_000))
            neuZeichnen((n) => n + 1)
          }}
        >
          Später erinnern
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => {
            localStorage.setItem(ERLEDIGT_KEY, heute)
            neuZeichnen((n) => n + 1)
          }}
        >
          Erledigt
        </button>
      </div>
    </div>
  )
}
