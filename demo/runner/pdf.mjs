// HTML (printpagina van het rapport) naar pdf. Gebruik: node pdf.mjs in.html uit.pdf
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const [input, output] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(await readFile(input, 'utf8'), { waitUntil: 'networkidle', timeout: 30000 });
  await page.pdf({ path: output, format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '18mm', left: '16mm', right: '16mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font:8px sans-serif;color:#777;width:100%;padding:0 16mm;display:flex;justify-content:space-between"><span>Draad Testsuite</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>' });
} finally {
  await browser.close();
}
