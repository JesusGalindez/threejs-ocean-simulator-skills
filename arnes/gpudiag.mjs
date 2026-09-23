// Diagnóstico GPU: vuelca el estado de chrome://gpu
import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  headless: false,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--no-sandbox', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const page = await browser.newPage();
await page.goto('chrome://gpu');
await page.waitForTimeout(3000);
const txt = await page.evaluate(() => document.body.innerText.slice(0, 3000));
console.log(txt);
await browser.close();
