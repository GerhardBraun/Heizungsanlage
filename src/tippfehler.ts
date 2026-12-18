/**
 * Erkennung offensichtlicher Schreibfehler-Korrekturen in Auswahllisten:
 * Ein neuer Eintrag, der sich von einem bestehenden nur durch wenige Buchstaben (vertauscht,
 * fehlend, zu viel, falsch) unterscheidet, gilt als Korrektur dieses Eintrags. Weicht er nur in
 * Groß-/Kleinschreibung oder Leerzeichen ab, ist er derselbe Eintrag (gleicherEintrag).
 */

function normal(s: string): string {
  return s.trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ')
}

/** Editierabstand mit Vertauschung benachbarter Buchstaben (optimal string alignment) */
function abstand(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const k = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + k)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[a.length][b.length]
}

function ziffern(s: string): string {
  return (s.match(/\d+/g) ?? []).join(' ')
}

/** erlaubte Abweichung je nach Länge: kurze Wörter 1 Buchstabe, ab 8 Zeichen 2 */
function grenze(laenge: number): number {
  if (laenge < 4) return 0
  return laenge < 8 ? 1 : 2
}

/**
 * Bestehender Eintrag, dessen Korrektur `neu` offensichtlich ist – oder null.
 * Bei mehreren Kandidaten der ähnlichste; ist das nicht eindeutig, null.
 */
export function korrigierterEintrag(neu: string, liste: string[]): string | null {
  const n = normal(neu)
  if (!n || liste.includes(neu.trim())) return null
  let bester: string | null = null
  let besterAbstand = Infinity
  let eindeutig = true
  for (const alt of liste) {
    const a = normal(alt)
    // abweichende Zahlen („Stufe 1“ / „Stufe 2“) sind verschiedene Einträge, kein Tippfehler
    if (ziffern(a) !== ziffern(n)) continue
    if (a === n) return null // nur Groß-/Kleinschreibung oder Leerzeichen: siehe gleicherEintrag
    const d = abstand(a, n)
    if (d > grenze(Math.min(a.length, n.length))) continue
    if (d < besterAbstand) {
      bester = alt
      besterAbstand = d
      eindeutig = true
    } else if (d === besterAbstand) {
      eindeutig = false
    }
  }
  return bester && eindeutig ? bester : null
}

/** bestehender Eintrag, der sich nur in Groß-/Kleinschreibung oder Leerzeichen unterscheidet */
export function gleicherEintrag(neu: string, liste: string[]): string | null {
  const n = normal(neu)
  return liste.find((x) => normal(x) === n) ?? null
}

export function korrekturFrage(alt: string, neu: string): string {
  return (
    `„${neu.trim()}“ sieht aus wie eine Korrektur von „${alt}“.\n\n` +
    `OK: „${alt}“ in der Liste und in allen erfassten Werten zu „${neu.trim()}“ korrigieren – ohne neuen Eintrag.\n` +
    `Abbrechen: als eigenen neuen Eintrag übernehmen.`
  )
}
