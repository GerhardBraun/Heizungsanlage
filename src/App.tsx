import { useEffect, useState } from 'react'
import Daten from './components/Daten'
import Erfassen from './components/Erfassen'
import Erinnerung from './components/Erinnerung'
import Verlauf from './components/Verlauf'
import { EREIGNIS_ZU, EREIGNISSE, ERFASSUNGS_TABS, felderDerKarte, KORREKTUR_SEKUNDEN, type TabId } from './felder'
import { parseZahl, zeitMs, zeitstempel } from './format'
import { loadListen, loadMesswerte, saveListen, saveMesswerte } from './storage'
import { LEERER_ENTWURF, type Entwurf, type Listen, type Messwert, type SpeicherErgebnis, type SpeicherOptionen } from './types'

type Tab = TabId | 'verlauf' | 'daten'

const TABS: { id: Tab; label: string }[] = [
  ...ERFASSUNGS_TABS,
  { id: 'verlauf', label: 'Verlauf' },
  { id: 'daten', label: 'Daten' },
]

/** neue Einträge an die bestehenden Listen anhängen (ohne Doppelte) */
function listenZusammenfuehren(alt: Listen, neu: Listen): Listen {
  const ergebnis: Listen = { ...alt }
  for (const [feld, eintraege] of Object.entries(neu)) {
    const liste = ergebnis[feld] ?? []
    ergebnis[feld] = [...liste, ...eintraege.filter((e) => !liste.includes(e))]
  }
  return ergebnis
}

export default function App() {
  // Kopfzeile bei eingeblendeter Tastatur am oberen Rand des sichtbaren Bereichs halten: wo der
  // Browser den sichtbaren Bereich verschiebt statt die Seite zu verkleinern, um diesen Versatz verschieben
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const anpassen = () => document.documentElement.style.setProperty('--vv-top', `${Math.max(0, vv.offsetTop)}px`)
    vv.addEventListener('resize', anpassen)
    vv.addEventListener('scroll', anpassen)
    anpassen()
    return () => {
      vv.removeEventListener('resize', anpassen)
      vv.removeEventListener('scroll', anpassen)
    }
  }, [])

  const [tab, setTab] = useState<Tab>('geraete')
  const [messwerte, setMesswerte] = useState<Messwert[]>([])
  const [listen, setListen] = useState<Listen>({})
  const [entwurf, setEntwurf] = useState<Entwurf>(LEERER_ENTWURF)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [geladen, l] = await Promise.all([loadMesswerte(), loadListen()])
      // Ladezustand war früher ein Listenfeld (Text) – Zahlen wie „75“ oder „75 %“ übernehmen
      let geaendert = false
      const m = geladen.map((x) => {
        if (x.feld !== 'puffer_ladezustand' || typeof x.wert !== 'string') return x
        const n = parseZahl(x.wert.replace('%', ''))
        if (n === null) return x
        geaendert = true
        return { ...x, wert: n }
      })
      if (geaendert) await saveMesswerte(m)
      setMesswerte(m)
      setListen(l)
      setLoaded(true)
    })()
  }, [])

  async function updateListen(updated: Listen) {
    await saveListen(updated)
    setListen(updated)
  }

  // Stand immer frisch aus IndexedDB lesen, damit kurz aufeinanderfolgende
  // Speichervorgänge sich nicht gegenseitig überschreiben.
  // 20-Sekunden-Regel: ein neuer Wert ersetzt Einträge desselben Felds aus den
  // KORREKTUR_SEKUNDEN davor – er gilt als Korrektur einer Fehleingabe.
  /**
   * Neue Werte speichern. 20-Sekunden-Regel: ein neuer Wert ersetzt Einträge desselben Felds aus den
   * 20 Sekunden davor. Mit `karte` (Karte mit Sofort-Speichern) wird außerdem das Paket der Karte mit
   * dem jüngsten Zeitstempel, wenn höchstens 20 Sekunden alt, auf den neuen Zeitstempel gezogen:
   * so entsteht eine Zeile mit allen Werten statt vieler Zeilen mit je einem Wert.
   */
  async function addMesswerte(
    neue: Messwert[],
    neueListeneintraege: Listen,
    { karte, korrekturSekunden = KORREKTUR_SEKUNDEN }: SpeicherOptionen = {},
  ): Promise<SpeicherErgebnis> {
    let aktuell = await loadMesswerte()
    const ersetzt = new Set<string>()
    let paket = 0
    if (karte && neue.length) {
      const zeit = neue[0].zeit
      const t = zeitMs(zeit)
      const ids = felderDerKarte(karte)
      const juengste = aktuell.filter((m) => ids.has(m.feld)).reduce<string | null>((z, m) => (!z || m.zeit > z ? m.zeit : z), null)
      const d = juengste ? t - zeitMs(juengste) : -1
      const imPaket = juengste ? aktuell.filter((m) => m.zeit === juengste) : []
      // nur zusammenfassen, wenn das Paket ganz von dieser Karte stammt (nicht etwa ein Lauf-Paket mit Vorrat)
      if (d >= 0 && d <= korrekturSekunden * 1000 && imPaket.every((m) => ids.has(m.feld))) {
        const neueFelder = new Set(neue.map((m) => m.feld))
        const ereignisseNeu = new Set([...neueFelder].map((f) => EREIGNIS_ZU[f]?.ereignisFeld).filter(Boolean))
        const paketIds = new Set(imPaket.map((m) => m.id))
        aktuell = aktuell.flatMap((m) => {
          if (!paketIds.has(m.id)) return [m]
          // Wert für dasselbe Feld schon im Paket → der neue gilt als Korrektur
          if (neueFelder.has(m.feld) || ereignisseNeu.has(m.feld)) {
            if (!EREIGNISSE.some((e) => e.ereignisFeld === m.feld)) ersetzt.add(m.id)
            return []
          }
          return [{ ...m, zeit, exportiert: undefined }]
        })
        const istWert = (m: Messwert) => !EREIGNISSE.some((e) => e.ereignisFeld === m.feld)
        paket = aktuell.filter((m) => m.zeit === zeit && istWert(m)).length + neue.filter(istWert).length
      }
    }
    for (const n of neue) {
      const t = zeitMs(n.zeit)
      for (const m of aktuell) {
        const d = t - zeitMs(m.zeit)
        if (m.feld === n.feld && d >= 0 && d <= korrekturSekunden * 1000) {
          ersetzt.add(m.id)
          // mit einem ersetzten Stand auch dessen Ereignis (Nachfüllmenge, Zurücksetzen)
          const ereignis = EREIGNIS_ZU[m.feld]
          if (ereignis) {
            aktuell
              .filter((x) => x.feld === ereignis.ereignisFeld && x.zeit === m.zeit)
              .forEach((x) => ersetzt.add(x.id))
          }
        }
      }
    }
    const updated = [...aktuell.filter((m) => !ersetzt.has(m.id)), ...neue]
    await saveMesswerte(updated)
    setMesswerte(updated)
    if (Object.keys(neueListeneintraege).length) {
      await updateListen(listenZusammenfuehren(await loadListen(), neueListeneintraege))
    }
    return { ersetzt: ersetzt.size, paket }
  }

  /**
   * Schreibfehler in einer Auswahlliste korrigieren: Eintrag umbenennen und die damit
   * erfassten Werte mitkorrigieren (ohne neuen Zeitstempel). Gibt die Zahl der Werte zurück.
   */
  async function korrigiereListeneintrag(feldId: string, alt: string, neu: string): Promise<number> {
    const l = await loadListen()
    const liste = (l[feldId] ?? []).map((x) => (x === alt ? neu : x))
    await updateListen({ ...l, [feldId]: liste.filter((x, i) => liste.indexOf(x) === i) })
    let anzahl = 0
    const updated = (await loadMesswerte()).map((m) => {
      if (m.feld !== feldId || m.wert !== alt) return m
      anzahl++
      return { ...m, wert: neu }
    })
    await saveMesswerte(updated)
    setMesswerte(updated)
    return anzahl
  }

  async function markiereExportiert(ids: string[]) {
    const menge = new Set(ids)
    const zeit = zeitstempel()
    const updated = (await loadMesswerte()).map((m) => (menge.has(m.id) ? { ...m, exportiert: zeit } : m))
    await saveMesswerte(updated)
    setMesswerte(updated)
  }

  async function deleteMesswerte(ids: string[]) {
    const updated = (await loadMesswerte()).filter((m) => !ids.includes(m.id))
    await saveMesswerte(updated)
    setMesswerte(updated)
  }

  async function importDaten(importWerte: Messwert[], importListen: Listen) {
    const aktuell = await loadMesswerte()
    const ids = new Set(aktuell.map((m) => m.id))
    const neu = importWerte.filter((m) => !ids.has(m.id))
    const updated = [...aktuell, ...neu]
    await saveMesswerte(updated)
    setMesswerte(updated)
    await updateListen(listenZusammenfuehren(await loadListen(), importListen))
    return { neu: neu.length }
  }

  if (!loaded) {
    return <div className="loading">Lade…</div>
  }

  return (
    <div className="app">
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {loaded && <Erinnerung messwerte={messwerte} />}
      <main className="content">
        {ERFASSUNGS_TABS.some((t) => t.id === tab) && (
          <Erfassen
            key={tab}
            tab={tab as TabId}
            messwerte={messwerte}
            listen={listen}
            entwurf={entwurf}
            onEntwurfChange={setEntwurf}
            onSave={addMesswerte}
            onDelete={deleteMesswerte}
            onListenKorrektur={korrigiereListeneintrag}
          />
        )}
        {tab === 'verlauf' && <Verlauf messwerte={messwerte} onDelete={deleteMesswerte} />}
        {tab === 'daten' && (
          <Daten
            messwerte={messwerte}
            listen={listen}
            onImport={importDaten}
            onListenChange={updateListen}
            onListenKorrektur={korrigiereListeneintrag}
            onExportiert={markiereExportiert}
            onDelete={deleteMesswerte}
          />
        )}
      </main>
    </div>
  )
}
