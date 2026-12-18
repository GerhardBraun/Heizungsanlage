# Heizungsanlage

Kleine PWA zum Erfassen von Beobachtungswerten der neuen Heizungsanlage.
Jeder Wert wird mit Zeitstempel (`YYYY-MM-DD hh:mm:ss`) lokal im Browser (IndexedDB) gespeichert.

## Erfasste Größen

**AL-KO Luftheizgerät:** Betriebsart (Komfort/Aus), Stufe (0/1/2), SUP-Temperatur min und max, Raumfühler, Vorlauf (je °C)

**P5 Pellet Kessel:** Zustand (erweiterbare Liste), Temperatur (°C), Sollansteuerung (%)
– gelegentlich: Abgastemperatur (°C), Restsauerstoff (%), Rücklauftemperatur (°C)

Neue Größen werden in [`src/felder.ts`](src/felder.ts) ergänzt.

## Daten

- **Export:** CSV für Excel (Semikolon, Dezimalkomma; eine Zeile je Zeitstempel, eine Spalte je Größe)
- **Sicherung/Übertragung:** JSON-Datei oder Text; beim Einlesen wird zusammengeführt

## Entwicklung

```
npm install
npm run dev
```

Deploy: Push auf `main` → GitHub Actions baut und veröffentlicht auf GitHub Pages
(`https://gerhardbraun.github.io/Heizungsanlage/`).
