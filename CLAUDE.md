# Projekta piezīmes Claude

- Lietotājs: Edijs, atbildi latviski. UI teksti latviski.
- Statiska PWA bez build soļa, publicēta caur GitHub Pages. Nekādu framework/npm.
- Faili: `index.html` (struktūra), `style.css`, `app.js` (visa loģika), `sw.js` (offline kešs), `manifest.json`, `icons/`.
- Dati: localStorage atslēga `mans-budzets-v1`, objekts `{income, bills, budgets, expenses, paid, goals, contrib, annual}`. `paid[YYYY-MM][billId]` = ķeksīši pa mēnešiem (gada maksājumiem atslēga `a_<id>`). `contrib` = krājmērķu iemaksas `{goalId, ym, amount}`. Jauni lauki tiek pievienoti caur `blank()` (automātiska migrācija). Nemainīt struktūru bez migrācijas — lietotājam tur ir īsti dati.
- Atkārtotie ieraksti (bills, budgets, recurring income) satur `from`/`to` (YYYY-MM), lai saglabātos vēsture.
- Katrā izmaiņā: palielini `APP_VERSION` (app.js) UN `VERSION` (sw.js) uz vienādu vērtību, citādi telefonā paliek vecā versija.
- v1.2: vēlmju saraksts `wishes` {name,amount,added,status:wait|bought|skipped}; `contrib.extra=true` = papildu iemaksas (mēneša atlikums, atteiktas vēlmes); `lastClosed` mēneša noslēgumam; `lastBackup`; ātrā ievade (`quickAdd`, `lastBudget`).
- Labo tikai vajadzīgās rindas, nepārraksti failus pilnībā.
