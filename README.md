# Heizungsanlage

Kleine PWA zum Erfassen von Beobachtungswerten der neuen Heizungsanlage.
Jeder Wert wird mit Zeitstempel (`YYYY-MM-DD hh:mm:ss`) lokal im Browser (IndexedDB) gespeichert.

## Erfasste Größen

**Registerkarte Geräte**
- *AL-KO Luftheizgerät:* Betriebsart (Aus/Start/Komfort), Stufe (0/1/2/3), Pumpe (Auto/Aus/Ein), Heizkreis Vorlauf und Rücklauf, SUP-Temperatur min und max, Raumfühler
- *P5 Pellet Kessel:* Zustand (feste Liste im Ablauf des Kesseldisplays, nummeriert ab „AGR reinigen“; „Sonstiges …“ für einen bisher nicht gesehenen Zustand), Sollansteuerung (%), Vorlauf, Temperatur;
  mit dem Kästchen „Aufheizvorgang beobachten“ zusätzlich Saugzugsteuerung (%), Abgastemperatur,
  Restsauerstoff (%), Rücklauftemperatur, Vorrat in % wie im Kesseldisplay
  (100 % = 95 kg; gespeichert wird derselbe Vorrat in kg wie auf *Lauf*, ohne Auffüllen/rückgängig)
- *Pufferspeicher:* Ladeaktivität (Beladen | + | Entladen; „+“ speichert „Be- und Entladen“, eingeschaltetes „+“ nochmals gedrückt: alles aus, „Keine Ladung“), akt. Zustand (keine Anforderung / Anforderung vorhanden / Anforderung für vollständiges Laden), Ladezustand (%), Fühler 1B / 2B und 1I / 2I, Druck (bar, 1,0–5,0: `3` → 3,0, `25` → 2,5)

**Registerkarte Heizkreise:** je Pfarrhaus und Gemeindehaus Vorlauf Ist und Soll (Soll 0 = aus); Außentemperatur; Rücklauf Gem und Pf in einer Zeile (an den analogen Thermometern abgelesen, Anordnung wie am Verteiler) (°C)

**Registerkarte Lauf** (wie die Registerseiten im Kesseldisplay): *P5 Pellet Kessel* mit Betriebsstunden und Brennerstarts;
*Brennstoff-Vorrat* mit Gesamtverbrauch (t), Tageszähler (t), Vorrat (kg)
– je Feld ein Knopf „unverändert“, der den letzten Wert zum neuen Zeitpunkt übernimmt
– Vorrat mit „Auffüllen“: eingetragen wird der Vorrat vor dem Auffüllen, zusätzlich gespeichert die Nachfüllmenge bis 95 kg
– Tageszähler mit „Zurücksetzen“: eingetragen wird der Stand vor dem Zurücksetzen, danach gilt 0,00 t
– je ein Kästchen „rückgängig“ entfernt beim Speichern das letzte Auffüllen bzw. Zurücksetzen (auf *Geräte* sofort nach Rückfrage)
außerdem *Gottesdienst:* Besucherzahl, Empfinden (zu kalt / kühl / ausreichend / angenehm / zu warm)

**Registerkarte Freitext:** eigene Karte mit Speichern-Knopf. Bei Freitext, Besucherzahl und Empfinden wird der letzte Wert nicht angezeigt.

Feste Auswahllisten stehen in `felder.ts` (`fest`); Listen ohne `fest` würden im Gebrauch erweitert und unter *Daten* gepflegt.

**Erinnerung am Montagmorgen:** montags ab 4 Uhr erscheint oben „Tageszähler zurücksetzen“ mit „Später erinnern“ (eine Stunde) und „Erledigt“. Sie verschwindet auch von selbst, sobald an diesem Montag auf „Lauf“ ein Zurücksetzen gespeichert wurde. Nur bei geöffneter App – eine PWA ohne Server kann keine Benachrichtigung schicken.

Ist ein neuer Eintrag offensichtlich die Korrektur eines Schreibfehlers eines bestehenden
(ein bis zwei Buchstaben vertauscht, fehlend, zu viel oder falsch; abweichende Zahlen zählen nie),
fragt die App nach und korrigiert dann nur die Liste und die damit erfassten Werte – ohne neuen
Zeitstempel. Weicht die Eingabe nur in Groß-/Kleinschreibung ab, gilt der bestehende Eintrag.

**Temperaturen** haben je Feld einen üblichen Bereich (`bereich` in src/felder.ts):
– digital gemessene haben eine Nachkommastelle; ohne Komma wird zuerst durch 10 geteilt (`142` → 14,2 °C),
  liegt das außerhalb des Bereichs, gilt die Zahl selbst (Puffer `60` → 60,0 °C)
– analog abgelesene (Vorlauf und Rücklauf AL-KO, Vorlauf P5, Rücklauf der Heizkreise) sind ganze Grad; `600` → 60 °C
– Werte außerhalb des Bereichs werden nur nach Rückfrage gespeichert
– die Bereiche sind so gewählt, dass keine Eingabe doppeldeutig ist; einzige Ausnahme ist die
  Außentemperatur (`12` → 1,2 °C) – dort zeigt die Vorschau die Lesart
– Abgastemperatur 20 bis 199,9 °C: `125` → 125,0 °C, `1250` → 125,0 °C

**Saugzug- und Sollansteuerung:** ganze Prozent 0 bis 100, so übernommen, wie eingegeben (über 100 nur nach Rückfrage).

**Restsauerstoff** (0,0 bis 21,0 %): ohne Komma immer Zehntel – `85` → 8,5 %, `8` → 0,8 %, `210` → 21,0 %.

Während der Eingabe steht links im Feld, wie die Eingabe gelesen wird (z. B. „= 14,2“).

**Fühler 1B/1I/2B/2I** (bis Dez. 2026 A/E/H/J, gleiche Felder) stehen als 1B 2B / 1I 2I, die Tab-Taste springt aber 1B → 1I → 2B → 2I (wie im Kesseldisplay).

**Speichern:** Auf der Karte *Geräte* (Messreihen) wird jeder Wert sofort gespeichert – Knöpfe und
Listen beim Antippen, Eingabefelder beim Verlassen (oder mit Enter). Ein neuer Wert innerhalb von
20 Sekunden ersetzt frühere Einträge desselben Felds (Korrektur einer Fehleingabe). Der letzte Wert
steht grau-kursiv im Feld bzw. ist als Knopf farbig markiert.
Werte, die auf *Geräte* in kurzen Abständen nacheinander eingetragen werden (jeweils höchstens
20 Sekunden nach dem vorigen), werden zu einem Paket unter dem jüngsten Zeitstempel zusammengefasst –
im Verlauf und im Export eine Zeile mit allen Werten. Kommt dabei ein Feld erneut, das schon im Paket
steht, gilt der neue Wert als Korrektur. Ein Wert nach mehr als 20 Sekunden beginnt ein neues Paket
(Messreihe). Bei „Aufheizvorgang beobachten“ wird nicht zusammengefasst: jeder Wert behält seinen
eigenen Zeitstempel (sekundengenaue Messreihe), und die Korrektur je Feld gilt nur 10 Sekunden.
Die Karten *Heizkreise* und *Lauf* (mit Gottesdienst) sammeln die Eingaben und speichern sie erst mit „Speichern“.

**Zählerstände als Kurzeingabe:** Ziffern ohne Komma ersetzen die letzten Stellen des letzten Stands,
mit Übertrag; mit Komma gilt der Wert, wie er eingegeben ist.
– Betriebsstunden (eine Nachkommastelle): letzter 1234,8: `5` → 1235,5, `47` → 1244,7
– Brennerstarts (ganze Zahlen): letzter 412: `5` → 415, `07` → 507
– Gesamtverbrauch und Tageszähler (zwei Nachkommastellen): letzter 2,62: `5` → 2,65, `42` → 3,42;
nach dem Zurücksetzen zählt der Tageszähler ab 0,00

**Verlauf:** Grafik der Temperaturen je Bereich (AL-KO, P5, Puffer, Heizkreise – dort je Haus eine Farbe: Vorlauf durchgezogen, Soll gestrichelt, Rücklauf gepunktet) über 24 Std. / 7 / 30 Tage / alles,
mit Werten beim Antippen; darunter alle Einträge.

Neue Größen werden in [`src/felder.ts`](src/felder.ts) ergänzt.

## Daten

- **Export:** CSV (Semikolon, Dezimalkomma; eine Zeile je Zeitstempel, eine Spalte je Größe), nach
  Datenpaketen auswählbar: Werte mit weniger als 90 Minuten Abstand bilden ein Paket („Do 17.12. morgens“,
  „15:00–19:00“, „abends“). „An App teilen …“ öffnet das Teilen-Menü des Handys (z. B. zur Claude-App),
  „Herunterladen“ speichert die Datei. Exportierte Werte werden markiert; vollständig exportierte Pakete
  lassen sich löschen.
- **Sicherung/Übertragung:** JSON-Datei oder Text; beim Einlesen wird zusammengeführt

## Entwicklung

```
npm install
npm run dev
```

`npm run dev` läuft auf http://localhost:5190/Heizungsanlage/ (`npm run preview` auf Port 5191) – fester Port, damit es keine Überschneidung mit Sternsinger (5173) und Kirchenführer (5180/5181) gibt.

Deploy: Push auf `main` → GitHub Actions baut und veröffentlicht auf GitHub Pages
(`https://gerhardbraun.github.io/Heizungsanlage/`).
