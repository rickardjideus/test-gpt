# Närmast vinner

Ett geografispel där man sätter en nål där man tror att en plats ligger. Den som kommer närmast vinner etappen, och varje gissning ger 0–100 poäng efter avståndet.

- **Resmål:** Sverige, Europa och Världen i bild (foton av landmärken på en jordglob).
- **Spellägen:** ensam, två på samma skärm eller online med en fyrsiffrig kod.
- **Duelltyper:** Precisionsduell (högst totalpoäng vinner) och Klassisk duell (flest vunna etapper vinner, vid lika avgör poängen).
- **Frågebanker:** duellerna (samma skärm och online) och ensamläget har var sin bank utan gemensamma platser, så att man inte kan träna på duellernas destinationer.

Onlineläget skickar spelarnas drag via en publik MQTT-server (HiveMQ, med EMQX och Mosquitto som reserv). Varje spelare delar bara sitt namn, sin låsta gissning och om den är redo för nästa etapp. Startsidan visar anonymt hur många som har spelet öppet och vilka onlineresor som väntar på en medresenär. Servern är öppen, så skicka inget hemligt som spelarnamn.

### Onlineläget: säkerhet och begränsningar

- Onlineresor är **privata som standard**. De syns bara i listan över öppna resor om värden kryssar i det.
- Koden har fyra siffror och servern är publik utan inloggning. Den som gissar eller får tag på en kod kan försöka gå ombord, men en resa tar bara emot två resenärer. Ingen kan se något annat än namn, gissningar och resmål.
- Meddelanden som är större än 4 KB, eller inte är JSON-objekt, ignoreras. Rumsinställningar kontrolleras innan de används.
- Varje anslutning har en "sista vilja" som tar bort spelarens rumspost om anslutningen bryts. Klienten ansluter igen automatiskt och lägger tillbaka sin post när sidan blir synlig igen och när nätet kommer tillbaka.
- Servrar: värden använder den första som svarar. Gästen söker värden på alla servrar i tur och ordning, och inbjudningslänken (`&s=`) talar om vilken server värden använder.
- I Världen får båda spelarna alltid samma fråga. Om fotot inte går att ladda hos någon av dem blir etappen en namnfråga för båda.

## Version 2.1

Kvalitetssäkring och spelkänsla, utan ny design:

- Resan fylls på från närmaste svårighetsgrad när en svårighetsgrad har för få resmål, och inställningarna säger det i förväg.
- Nålen kan inte sättas förrän kartan och fotot har laddats. Kartdatan hämtas igen automatiskt vid nätfel.
- Dubbeltryck kan inte hoppa över resultatet eller förbi boardingkortet. Poängtavlan synkas vid varje ny etapp.
- Avstånd som skulle se lika ut efter avrundning visas med fler decimaler.
- Resultatsekvensen tar cirka 2,5 s, och den kan hoppas över.
- Situationsanpassade meddelanden visas vid knappa marginaler, ledarskiften, upphämtningar, matchboll och avgjorda resor.
- Avslutade etapper i progressindikatorn och i loggen öppnar etappens resultat.
- Tangentbord på kartan: pilarna flyttar kartan, + och − zoomar, Enter sätter nålen vid siktet, och Enter igen låser.
- Kontrasten är justerad enligt WCAG AA.
- Återställningspunkt för 2.0: grenen `release-2.0`.

### Svårighetsgrader (december 2026)

Nivåerna är kalibrerade efter hur kända platserna är på svenska Wikipedia: läsningar under 60 dagar och antal språkversioner av artikeln. Inom varje bank rangordnas platserna, och antalet per nivå är detsamma som tidigare (Europa, ensam: minst 15 lätta). Platser utan säker Wikipedia-träff behöll sin nivå. Kalibreringen kan göras om längre fram.

## Filer

- `index.html`, `style.css`, `app.js`: spelet (version 2.0).
- `places.js`: destinationer och fakta. Nya duellplatser läggs alltid sist i sina listor, eftersom onlinespelet skickar index i listan.
- `data/`: kartor. Sverigekartan har kustlinje från OpenStreetMap via geo-maps och landskapsgränser från perliedman/svenska-landskap. Europa- och världskartan kommer från Natural Earth.
- `original/`: den första versionen av spelet, som inte längre uppdateras.
- `v2/`: skickar vidare till huvudadressen, så att gamla länkar fungerar.

Foton i Världen i bild hämtas från Wikipedia och Wikimedia Commons när spelet körs, med fotograf och licens angivna.

## Publicera med GitHub Pages

Settings → Pages → Deploy from a branch → välj gren och mapp.
