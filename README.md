# Var ligger staden?

Ett kartspel för två spelare. En ort i Sverige eller en huvudstad i Europa visas, och båda sätter en nål där de tror att den ligger. Den som hamnar närmast i kilometer vinner rundan.

- **Samma skärm:** spelarna turas om på en enhet.
- **Online:** en spelare skapar ett spel och får en fyrsiffrig kod. Den andra öppnar samma adress, väljer Online och skriver in koden. Ingen inloggning behövs.

Onlineläget kopplar ihop de två webbläsarna direkt med [PeerJS](https://peerjs.com/) och använder PeerJS gratis kopplingsserver för att de ska hitta varandra. Ingen speldata sparas någonstans.

## Filer

- `index.html`: hela spelet.
- `data/sverige.json`: detaljerad Sverigekarta, med kustlinje från OpenStreetMap via geo-maps och landskapsgränser från perliedman/svenska-landskap.

Europakartan kommer från Natural Earth.

## Publicera med GitHub Pages

Settings → Pages → Deploy from a branch → välj gren och mapp.
