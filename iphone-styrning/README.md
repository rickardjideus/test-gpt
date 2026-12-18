# Styr din iPhone från Macen

Den här guiden sätter upp Appium så att ett skript på Macen kan se iPhonens skärm och trycka i valfri app. Det är samma grund som en AI-agent behöver: skärmbild in, beslut, tryck ut.

Räkna med 30 till 60 minuter första gången. Det mesta är nedladdning.

## Det här behöver du

- En Mac med en aktuell version av macOS
- En iPhone och en USB-kabel
- Ditt vanliga Apple-ID (gratis räcker)

---

## Steg 1: Installera Xcode

1. Installera **Xcode** från App Store (stort, runt 10 GB).
2. Öppna Xcode en gång och godkänn licensen. Låt den installera tilläggskomponenterna och **iOS-plattformen** när den frågar.
3. Öppna Terminal och kör:

   ```bash
   sudo xcode-select -s /Applications/Xcode.app
   xcodebuild -version
   ```

   Du ska se ett versionsnummer.

## Steg 2: Logga in med ditt Apple-ID i Xcode

1. Xcode → **Settings** → **Accounts**.
2. Klicka på **+**, välj **Apple ID** och logga in.
3. Du får nu ett team som heter något i stil med *"Ditt Namn (Personal Team)"*.

## Steg 3: Förbered iPhonen

1. Koppla iPhonen till Macen med kabeln. Lås upp telefonen och tryck **Lita på** när frågan kommer.
2. I Xcode: **Window** → **Devices and Simulators**. Telefonen ska synas i listan. Vänta tills Xcode har förberett den (kan ta några minuter första gången).
3. På iPhonen: **Inställningar** → **Integritet och säkerhet** → **Utvecklarläge** → slå på. Telefonen startar om. Bekräfta efter omstarten.

   Syns inte Utvecklarläge? Då har telefonen inte kopplats till Xcode än. Gör punkt 2 först.

## Steg 4: Installera Node.js och Appium

1. Installera Node.js (version 20 eller senare). Enklast är installationsfilen från [nodejs.org](https://nodejs.org), eller med Homebrew: `brew install node`.
2. Installera Appium och drivrutinen för iPhone:

   ```bash
   npm install -g appium
   appium driver install xcuitest
   ```

3. Kontrollera att allt finns på plats:

   ```bash
   appium driver doctor xcuitest
   ```

   Rader markerade som obligatoriska ska vara gröna. Valfria saker kan du hoppa över.

## Steg 5: Signera hjälpappen WebDriverAgent

Appium installerar en liten hjälpapp på telefonen som utför trycken. Med ett gratis konto måste du signera den själv en gång.

1. Öppna hjälpappens projekt i Xcode:

   ```bash
   appium driver run xcuitest open-wda
   ```

2. I Xcode, välj projektet **WebDriverAgent** längst upp till vänster och sedan målet **WebDriverAgentRunner**.
3. Fliken **Signing & Capabilities**:
   - Bocka i **Automatically manage signing**.
   - Välj ditt **Personal Team** under Team.
   - Ändra **Bundle Identifier** till något unikt, till exempel `se.dittnamn.WebDriverAgentRunner`. Skriv upp det.
4. Gör samma sak för målet **WebDriverAgentLib** (välj team, bundle-id kan lämnas).
5. Välj din iPhone som enhet högst upp i Xcode och kör **Product** → **Test** (eller Cmd+U).
6. Första gången stoppas det med ett fel om att utvecklaren inte är betrodd. På iPhonen: **Inställningar** → **Allmänt** → **VPN och enhetshantering** → välj ditt Apple-ID → **Lita på**.
7. Kör **Product** → **Test** igen. När det står *"ServerURLHere->..."* i loggen fungerar det. Stoppa testet med den fyrkantiga stoppknappen.

## Steg 6: Ta fram dina tre värden

Skriptet behöver tre uppgifter.

**iPhonens UDID:**

```bash
xcrun xctrace list devices
```

Leta upp din iPhone i listan. UDID är den långa koden inom sista parentesen, till exempel `00008110-000A1B2C3D4E5F6G`.

**Ditt Team ID** (10 tecken):

```bash
security find-certificate -c "Apple Development" -p | openssl x509 -noout -subject
```

Team ID står efter `OU=` i svaret.

**Bundle-id** är det du valde i steg 5.

Gå sedan till den här mappen och skapa filen `.env`:

```bash
cd iphone-styrning
cp .env.example .env
open -e .env
```

Byt ut exempelvärdena mot dina egna och spara.

## Steg 7: Kör det första skriptet

1. Installera skriptets beroenden (en gång):

   ```bash
   npm install
   ```

2. Starta Appium i ett **eget** Terminal-fönster och låt det stå igång:

   ```bash
   appium
   ```

3. Lås upp iPhonen och kör skriptet i det första fönstret:

   ```bash
   npm start
   ```

Skriptet öppnar Inställningar, tar en skärmbild, trycker på **Allmänt**, tar en ny skärmbild och går tillbaka. Resultatet hamnar i mappen `skarmbilder/`:

| Fil | Innehåll |
|---|---|
| `1-installningar.png` | Skärmbild av Inställningar |
| `1-installningar.xml` | Skärmens struktur: alla knappar, texter och deras positioner |
| `2-allmant.png` | Efter trycket på Allmänt |
| `3-tillbaka.png` | Efter trycket på bakåtknappen |

Första körningen tar längre tid eftersom hjälpappen byggs och installeras.

---

## Vanliga problem

**"Unable to launch WebDriverAgent" eller signeringsfel**
Gör om steg 5 och kontrollera att `WDA_BUNDLE_ID` i `.env` är exakt samma som i Xcode.

**Det fungerade förra veckan men inte nu**
Med gratiskonto gäller signeringen i 7 dagar. Kör **Product** → **Test** i Xcode igen (steg 5, punkt 5 till 7).

**"Could not find a device with UDID..."**
Kontrollera UDID med `xcrun xctrace list devices`, att telefonen är upplåst och att kabeln sitter i.

**Skriptet hittar inte "Allmänt"**
Telefonen kanske visar en annan vy. Gå till startsidan i Inställningar och kör igen. Öppna `1-installningar.xml` för att se vilka texter som finns på skärmen.

**Trycket på bakåtknappen hamnar fel**
Koordinaterna (30, 70) passar de flesta iPhone-modeller men inte alla. Justera i `forsta-skript.js`.

## Två saker att veta om koordinater

- Tryck anges i **punkter**. Skärmbilden är i **pixlar**, oftast tre gånger större. En punkt på (300, 600) i skärmbilden motsvarar alltså ungefär (100, 200) i ett tryck. Skriptet skriver ut skärmens storlek i punkter när det startar.
- Ett element som hittas via sin text (som "Allmänt") är stabilare än en koordinat. Använd koordinater när det inte finns någon text att söka på.

## Nästa steg

När det här fungerar är grunden klar för en AI-agent:

1. Ta en skärmbild och läs strukturen
2. Skicka bilden och ett mål ("öppna Kalender och skapa ett möte i morgon kl 10") till en AI-modell
3. Modellen svarar med nästa åtgärd: tryck, svep eller skriv text
4. Utför åtgärden och börja om från punkt 1
