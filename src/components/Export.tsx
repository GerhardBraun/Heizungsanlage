import { useMemo, useState } from 'react'
import { erzeugeCsv, herunterladen } from '../csv'
import { formatZeit } from '../format'
import { bildePakete, PAUSE_MINUTEN, type Paket } from '../pakete'
import type { Messwert } from '../types'

interface Props {
  messwerte: Messwert[]
  onExportiert: (ids: string[]) => Promise<void>
  onDelete: (ids: string[]) => Promise<void>
}

const SEITE = 20

/**
 * Export nach Datenpaketen: Pakete zum Exportieren ankreuzen, als CSV teilen (z. B. an die
 * Claude-App) oder herunterladen. Vollständig exportierte Pakete können gelöscht werden.
 */
export default function Export({ messwerte, onExportiert, onDelete }: Props) {
  const pakete = useMemo(() => bildePakete(messwerte), [messwerte])
  // vorausgewählt: alle Pakete mit noch nicht exportierten Werten
  const [exportAuswahl, setExportAuswahl] = useState<string[]>(() =>
    pakete.filter((p) => p.exportiert < p.werte.length).map((p) => p.id),
  )
  const [loeschAuswahl, setLoeschAuswahl] = useState<string[]>([])
  const [anzahl, setAnzahl] = useState(SEITE)
  const [meldung, setMeldung] = useState('')

  const vollstaendig = (p: Paket) => p.exportiert === p.werte.length
  const zuExportieren = pakete.filter((p) => exportAuswahl.includes(p.id))
  const zuLoeschen = pakete.filter((p) => loeschAuswahl.includes(p.id) && vollstaendig(p))
  const exportWerte = zuExportieren.flatMap((p) => p.werte)
  const loeschWerte = zuLoeschen.flatMap((p) => p.werte)

  function umschalten(liste: string[], id: string): string[] {
    return liste.includes(id) ? liste.filter((x) => x !== id) : [...liste, id]
  }

  function dateiname(): string {
    const zeiten = exportWerte.map((m) => m.zeit).sort()
    const von = zeiten[0].slice(0, 10)
    const bis = zeiten[zeiten.length - 1].slice(0, 10)
    return `Heizung_${von}${bis !== von ? `_bis_${bis}` : ''}.csv`
  }

  async function exportiert(weg: string) {
    await onExportiert(exportWerte.map((m) => m.id))
    setMeldung(
      `✓ ${zuExportieren.length} ${zuExportieren.length === 1 ? 'Paket' : 'Pakete'} (${exportWerte.length} Werte) ${weg}.`,
    )
    setExportAuswahl([])
  }

  async function teilen() {
    setMeldung('')
    const name = dateiname()
    const datei = new File([erzeugeCsv(exportWerte)], name, { type: 'text/csv' })
    if (!navigator.canShare?.({ files: [datei] })) {
      setMeldung('Teilen von Dateien wird von diesem Browser nicht unterstützt – bitte „Herunterladen“ verwenden.')
      return
    }
    try {
      await navigator.share({ files: [datei], title: name })
      await exportiert('geteilt')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setMeldung('Teilen abgebrochen – nichts als exportiert markiert.')
      else setMeldung(`Teilen fehlgeschlagen (${e instanceof Error ? e.message : String(e)}) – bitte „Herunterladen“ verwenden.`)
    }
  }

  async function laden() {
    setMeldung('')
    herunterladen(erzeugeCsv(exportWerte), dateiname(), 'text/csv;charset=utf-8')
    await exportiert('heruntergeladen')
  }

  async function loeschen() {
    const text = zuLoeschen.map((p) => `${p.tag} ${p.name}`).join(', ')
    if (!confirm(`${zuLoeschen.length} ${zuLoeschen.length === 1 ? 'Paket' : 'Pakete'} mit ${loeschWerte.length} Werten endgültig löschen?\n\n${text}`)) {
      return
    }
    await onDelete(loeschWerte.map((m) => m.id))
    setLoeschAuswahl([])
    setMeldung(`✓ ${loeschWerte.length} Werte gelöscht.`)
  }

  if (!pakete.length) return <p className="hinweis">Noch keine Werte erfasst.</p>

  return (
    <div className="export">
      <p className="hinweis">
        Werte mit weniger als {PAUSE_MINUTEN} Minuten Abstand bilden ein Paket. Löschen ist erst möglich, wenn ein Paket
        vollständig exportiert ist.
      </p>

      <div className="paket-kopf">
        <span />
        <span>Export</span>
        <span>Löschen</span>
      </div>
      {pakete.slice(0, anzahl).map((p, i) => {
        const neuerTag = i === 0 || pakete[i - 1].tag !== p.tag
        const exportZeit = p.werte.reduce((a, m) => (m.exportiert && m.exportiert > a ? m.exportiert : a), '')
        return (
          <div key={p.id} className={neuerTag ? 'paket-zeile neuer-tag' : 'paket-zeile'}>
            <div className="paket-info">
              <span className="paket-tag">{neuerTag ? p.tag : ''}</span>
              <span className="paket-name">{p.name}</span>
              <span className="paket-meta">
                {p.werte.length} {p.werte.length === 1 ? 'Wert' : 'Werte'}
                {vollstaendig(p)
                  ? ` · exportiert ${formatZeit(exportZeit).slice(0, 16)}`
                  : p.exportiert
                    ? ` · ${p.werte.length - p.exportiert} neu`
                    : ''}
              </span>
            </div>
            <input
              type="checkbox"
              aria-label={`${p.tag} ${p.name} exportieren`}
              checked={exportAuswahl.includes(p.id)}
              onChange={() => setExportAuswahl((a) => umschalten(a, p.id))}
            />
            <input
              type="checkbox"
              aria-label={`${p.tag} ${p.name} löschen`}
              disabled={!vollstaendig(p)}
              checked={loeschAuswahl.includes(p.id) && vollstaendig(p)}
              onChange={() => setLoeschAuswahl((a) => umschalten(a, p.id))}
            />
          </div>
        )
      })}
      {pakete.length > anzahl && (
        <button type="button" onClick={() => setAnzahl((a) => a + SEITE)}>
          Ältere anzeigen ({pakete.length - anzahl} weitere Pakete)
        </button>
      )}

      <div className="knopf-zeile">
        <button type="button" className="primary" disabled={!exportWerte.length} onClick={teilen}>
          An App teilen …
        </button>
        <button type="button" disabled={!exportWerte.length} onClick={laden}>
          Herunterladen
        </button>
      </div>
      {zuLoeschen.length > 0 && (
        <button type="button" className="gefahr" onClick={loeschen}>
          {zuLoeschen.length} {zuLoeschen.length === 1 ? 'Paket' : 'Pakete'} löschen ({loeschWerte.length} Werte)
        </button>
      )}
      {meldung && <div className="meldung">{meldung}</div>}
    </div>
  )
}
