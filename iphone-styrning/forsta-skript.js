// Första skriptet: styr en iPhone från Macen via Appium.
//
// Skriptet gör följande:
//   1. Ansluter till Appium-servern och startar appen Inställningar på iPhonen
//   2. Tar en skärmbild och sparar skärmens struktur (alla knappar och texter)
//   3. Trycker på "Allmänt" (eller "General" om telefonen är på engelska)
//   4. Tar en ny skärmbild, går tillbaka och trycker på en koordinat
//
// Steg 2 och 4 är grunden för en AI-agent: titta på skärmen, bestäm nästa
// steg, tryck. Se README.md för hur allt installeras.
//
// Kör med:  npm start   (Appium måste vara igång i ett annat terminalfönster)

import { remote } from 'webdriverio';
import { mkdir, writeFile } from 'node:fs/promises';

const { IPHONE_UDID, TEAM_ID, WDA_BUNDLE_ID } = process.env;

if (!IPHONE_UDID || !TEAM_ID || !WDA_BUNDLE_ID) {
  console.error('Saknar inställningar. Kopiera .env.example till .env och fyll i värdena (README.md, steg 6).');
  process.exit(1);
}

const MAPP = 'skarmbilder';

const capabilities = {
  platformName: 'iOS',
  'appium:automationName': 'XCUITest',
  'appium:udid': IPHONE_UDID,
  'appium:bundleId': 'com.apple.Preferences', // appen Inställningar
  'appium:xcodeOrgId': TEAM_ID,
  'appium:xcodeSigningId': 'Apple Development',
  'appium:updatedWDABundleId': WDA_BUNDLE_ID,
  'appium:newCommandTimeout': 300,
  'appium:wdaLaunchTimeout': 120000, // första starten tar tid medan hjälpappen byggs
};

async function skarmbild(driver, namn) {
  const fil = `${MAPP}/${namn}.png`;
  await driver.saveScreenshot(fil);
  console.log(`  Skärmbild sparad: ${fil}`);
}

// Trycker på en punkt på skärmen. x och y anges i "punkter", inte pixlar.
// En skärmbild från en iPhone är oftast 3 gånger så stor som punktmåtten.
async function tryckPa(driver, x, y) {
  await driver
    .action('pointer', { parameters: { pointerType: 'touch' } })
    .move({ x: Math.round(x), y: Math.round(y) })
    .down()
    .pause(80)
    .up()
    .perform();
}

async function main() {
  await mkdir(MAPP, { recursive: true });

  console.log('Ansluter till iPhonen (första gången kan det ta ett par minuter)...');
  const driver = await remote({
    hostname: '127.0.0.1',
    port: 4723,
    logLevel: 'warn',
    capabilities,
  });

  try {
    const { width, height } = await driver.getWindowSize();
    console.log(`Ansluten. Skärmens storlek: ${width} x ${height} punkter`);

    // 1. Titta på skärmen
    console.log('Steg 1: tar skärmbild och läser av skärmens innehåll');
    await skarmbild(driver, '1-installningar');
    const struktur = await driver.getPageSource();
    await writeFile(`${MAPP}/1-installningar.xml`, struktur);
    console.log(`  Skärmens struktur sparad: ${MAPP}/1-installningar.xml`);

    // 2. Hitta och tryck på ett element via dess text
    console.log('Steg 2: trycker på "Allmänt"');
    const allmant = await driver.$(
      "-ios predicate string:type == 'XCUIElementTypeCell' AND (label == 'Allmänt' OR label == 'General')"
    );
    await allmant.waitForDisplayed({ timeout: 10000 });
    await allmant.click();
    await driver.pause(1000);
    await skarmbild(driver, '2-allmant');

    // 3. Gå tillbaka genom att trycka på en koordinat (bakåtknappen uppe till vänster)
    console.log('Steg 3: trycker på bakåtknappen via koordinat');
    await tryckPa(driver, 30, 70);
    await driver.pause(1000);
    await skarmbild(driver, '3-tillbaka');

    console.log('Klart. Titta i mappen skarmbilder/.');
  } finally {
    await driver.deleteSession();
  }
}

main().catch((fel) => {
  console.error('\nNågot gick fel:', fel.message);
  console.error('Se avsnittet "Vanliga problem" i README.md.');
  process.exit(1);
});
