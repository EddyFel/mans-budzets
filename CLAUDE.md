# Projekta piezīmes Claude

- Lietotājs: Edijs, atbildi latviski. UI teksti latviski.
- Statiska PWA bez build soļa, publicēta caur GitHub Pages. Nekādu framework/npm.
- Faili: `index.html` (struktūra), `style.css`, `app.js` (visa loģika), `sw.js` (offline kešs), `manifest.json`, `icons/`.
- Dati: localStorage atslēga `mans-budzets-v1`, objekts `{income, bills, budgets, expenses, paid}`. `paid[YYYY-MM][billId]` = ķeksīši pa mēnešiem. Nemainīt struktūru bez migrācijas — lietotājam tur ir īsti dati.
- Atkārtotie ieraksti (bills, budgets, recurring income) satur `from`/`to` (YYYY-MM), lai saglabātos vēsture.
- Katrā izmaiņā: palielini `APP_VERSION` (app.js) UN `VERSION` (sw.js) uz vienādu vērtību, citādi telefonā paliek vecā versija.
- Labo tikai vajadzīgās rindas, nepārraksti failus pilnībā.
