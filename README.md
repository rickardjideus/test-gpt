# Var ligger staden?

Ett kartspel för två spelare. En ort i Sverige eller en huvudstad i Europa visas, och båda sätter en nål där de tror att den ligger. Den som hamnar närmast i kilometer vinner rundan.

- **Samma skärm:** spelarna turas om på en enhet.
- **Online:** en spelare skapar ett spel och får en fyrsiffrig kod. Den andra öppnar samma adress, väljer Online och skriver in koden. Ingen inloggning behövs.

Onlineläget skickar spelarnas drag via en publik MQTT-server (HiveMQ, med EMQX och Mosquitto som reserv). Det fungerar genom alla vanliga nät, även mobilnät och jobbnät. Varje spelare delar bara sitt namn, sin låsta gissning och om den är redo för nästa ort. Servern är öppen, så skicka inget hemligt som spelarnamn.

## Filer

- `index.html`: hela spelet.
- `data/sverige.json`: detaljerad Sverigekarta, med kustlinje från OpenStreetMap via geo-maps och landskapsgränser från perliedman/svenska-landskap.

Europakartan kommer från Natural Earth.

## Publicera med GitHub Pages

Settings → Pages → Deploy from a branch → välj gren och mapp.
