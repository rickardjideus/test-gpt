# Närmast vinner

Ett geografispel där man sätter en nål där man tror att en plats ligger. Den som kommer närmast vinner etappen, och varje gissning ger 0–100 poäng efter avståndet.

- **Resmål:** Sverige, Europa och Världen i bild (foton av landmärken på en jordglob).
- **Spellägen:** ensam, två på samma skärm eller online med en fyrsiffrig kod.
- **Frågebanker:** duellerna (samma skärm och online) och ensamläget har var sin bank utan gemensamma platser, så att man inte kan träna på duellernas destinationer.

Onlineläget skickar spelarnas drag via en publik MQTT-server (HiveMQ, med EMQX och Mosquitto som reserv). Varje spelare delar bara sitt namn, sin låsta gissning och om den är redo för nästa etapp. Startsidan visar anonymt hur många som har spelet öppet och vilka onlineresor som väntar på en medresenär. Servern är öppen, så skicka inget hemligt som spelarnamn.

## Filer

- `index.html`, `style.css`, `app.js`: spelet (version 2.0).
- `places.js`: destinationer och fakta. Nya duellplatser läggs alltid sist i sina listor, eftersom onlinespelet skickar index i listan.
- `data/`: kartor. Sverigekartan har kustlinje från OpenStreetMap via geo-maps och landskapsgränser från perliedman/svenska-landskap. Europa- och världskartan kommer från Natural Earth.
- `original/`: den första versionen av spelet, som inte längre uppdateras.
- `v2/`: skickar vidare till huvudadressen, så att gamla länkar fungerar.

Foton i Världen i bild hämtas från Wikipedia och Wikimedia Commons när spelet körs, med fotograf och licens angivna.

## Publicera med GitHub Pages

Settings → Pages → Deploy from a branch → välj gren och mapp.
