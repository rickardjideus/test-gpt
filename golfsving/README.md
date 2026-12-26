# Svinganalys

Webbapp som analyserar en filmad golfsving direkt i webbläsaren. Videon lämnar aldrig enheten.

- Höger- och vänsterhänta spelare
- Filmat framifrån eller bakifrån (eller avkänt automatiskt)
- Faser: uppställning, topp, träff, avslut
- Mått framifrån: tempo, huvudets höjd och sidledsrörelse, höftsväng, omvänd pivot, viktförflyttning, främre armen, rotation
- Mått bakifrån: tempo, ryggvinkel (early extension), höfter och huvud mot bollen, bakre knät, händernas väg (över toppen)
- Valfritt slagutfall (slice, hook, toppat, duff, kort) lyfter fram de mått som oftast förklarar det

Kroppspunkterna kommer från MediaPipe Pose Landmarker 1.3.0 (Apache 2.0), som ligger i `vendor/`. Modellfilen heter `pose_landmarker_full.model.wasm` (egentligen en `.task`-fil) eftersom artifact-servern bara levererar vissa filändelser.

## Filer

- `index.html`, `style.css`, `app.js`: gränssnittet
- `analysis.js`: faser och mått, utan beroenden
- `test/analysis.test.mjs`: tester med syntetiska svingar (`npm test`)

Måtten är ungefärliga från en vanlig mobilvideo och har inte kalibrerats mot riktiga svingar än.
