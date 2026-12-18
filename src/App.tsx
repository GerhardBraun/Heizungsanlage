import { useEffect, useState } from 'react'
import Daten from './components/Daten'
import Erfassen from './components/Erfassen'
import Verlauf from './components/Verlauf'
import { ERFASSUNGS_TABS, type TabId } from './felder'
import { loadListen, loadMesswerte, saveListen, saveMesswerte } from './storage'
import { LEERER_ENTWURF, type Entwurf, type Listen, type Messwert } from './types'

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
  const [tab, setTab] = useState<Tab>('geraete')
  const [messwerte, setMesswerte] = useState<Messwert[]>([])
  const [listen, setListen] = useState<Listen>({})
  const [entwurf, setEntwurf] = useState<Entwurf>(LEERER_ENTWURF)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [m, l] = await Promise.all([loadMesswerte(), loadListen()])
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
  async function addMesswerte(neue: Messwert[], neueListeneintraege: Listen) {
    const updated = [...(await loadMesswerte()), ...neue]
    await saveMesswerte(updated)
    setMesswerte(updated)
    if (Object.keys(neueListeneintraege).length) {
      await updateListen(listenZusammenfuehren(await loadListen(), neueListeneintraege))
    }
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
          />
        )}
        {tab === 'verlauf' && <Verlauf messwerte={messwerte} onDelete={deleteMesswerte} />}
        {tab === 'daten' && (
          <Daten messwerte={messwerte} listen={listen} onImport={importDaten} onListenChange={updateListen} />
        )}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
