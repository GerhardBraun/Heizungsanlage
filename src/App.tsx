import { useEffect, useState } from 'react'
import Daten from './components/Daten'
import Erfassen from './components/Erfassen'
import Verlauf from './components/Verlauf'
import { loadMesswerte, loadZustaende, saveMesswerte, saveZustaende } from './storage'
import type { Messwert } from './types'

type Tab = 'erfassen' | 'verlauf' | 'daten'

const TABS: { id: Tab; label: string }[] = [
  { id: 'erfassen', label: 'Erfassen' },
  { id: 'verlauf', label: 'Verlauf' },
  { id: 'daten', label: 'Daten' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('erfassen')
  const [messwerte, setMesswerte] = useState<Messwert[]>([])
  const [zustaende, setZustaende] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [m, z] = await Promise.all([loadMesswerte(), loadZustaende()])
      setMesswerte(m)
      setZustaende(z)
      setLoaded(true)
    })()
  }, [])

  // Stand immer frisch aus IndexedDB lesen, damit kurz aufeinanderfolgende
  // Speichervorgänge sich nicht gegenseitig überschreiben.
  async function addMesswerte(neue: Messwert[], neueZustaende: string[]) {
    const aktuell = await loadMesswerte()
    const updated = [...aktuell, ...neue]
    await saveMesswerte(updated)
    setMesswerte(updated)
    if (neueZustaende.length) {
      const z = await loadZustaende()
      await updateZustaende([...z, ...neueZustaende.filter((x) => !z.includes(x))])
    }
  }

  async function deleteMesswert(id: string) {
    const updated = (await loadMesswerte()).filter((m) => m.id !== id)
    await saveMesswerte(updated)
    setMesswerte(updated)
  }

  async function updateZustaende(updated: string[]) {
    await saveZustaende(updated)
    setZustaende(updated)
  }

  async function importDaten(importWerte: Messwert[], importZustaende: string[]) {
    const aktuell = await loadMesswerte()
    const ids = new Set(aktuell.map((m) => m.id))
    const neu = importWerte.filter((m) => !ids.has(m.id))
    const updated = [...aktuell, ...neu]
    await saveMesswerte(updated)
    setMesswerte(updated)
    const z = await loadZustaende()
    await updateZustaende([...z, ...importZustaende.filter((x) => !z.includes(x))])
    return { neu: neu.length }
  }

  if (!loaded) {
    return <div className="loading">Lade…</div>
  }

  return (
    <div className="app">
      <main className="content">
        {tab === 'erfassen' && <Erfassen messwerte={messwerte} zustaende={zustaende} onSave={addMesswerte} />}
        {tab === 'verlauf' && <Verlauf messwerte={messwerte} onDelete={deleteMesswert} />}
        {tab === 'daten' && (
          <Daten
            messwerte={messwerte}
            zustaende={zustaende}
            onImport={importDaten}
            onZustaendeChange={updateZustaende}
          />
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
