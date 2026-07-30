import { existsSync } from 'node:fs';
import sharp from 'sharp';
import type { SiteThumbnailCapture } from '../../application/ports/thumbnails';

const localChromiumCandidates = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

export function createPuppeteerSiteThumbnailCapture(
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteThumbnailCapture {
  return {
    async capture(input) {
      const [{ default: puppeteer }, { default: chromium }] =
        await Promise.all([
          import('puppeteer-core'),
          import('@sparticuz/chromium-min'),
        ]);
      const configuredExecutable =
        environment.PUPPETEER_EXECUTABLE_PATH?.trim();
      const localExecutable =
        configuredExecutable ||
        localChromiumCandidates.find((candidate) => existsSync(candidate));
      const executablePath =
        localExecutable ||
        (await chromium.executablePath(
          environment.CHROMIUM_PACK_URL?.trim()
        ));
      const launchArgs = localExecutable
        ? undefined
        : await puppeteer.defaultArgs({
            args: chromium.args,
            headless: 'shell',
          });
      const browser = await puppeteer.launch({
        ...(launchArgs ? { args: launchArgs } : {}),
        executablePath,
        headless: localExecutable ? true : 'shell',
        protocolTimeout: 60_000,
      });
      try {
        const page = await browser.newPage();
        await page.setViewport({
          width: input.width,
          height: input.height,
          deviceScaleFactor: 1,
        });
        await page.goto(input.url, {
          waitUntil: 'networkidle0',
          timeout: 45_000,
        });
        await page.waitForSelector(
          `[data-site-thumbnail-version="${input.versionId}"]`,
          { timeout: 10_000 }
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve())
            )
          );
        });
        await page.addStyleTag({
          content:
            '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}',
        });
        const screenshot = await page.screenshot({
          type: 'png',
          fullPage: false,
        });
        const bytes = await sharp(screenshot)
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
        return {
          bytes: new Uint8Array(bytes),
          contentType: 'image/webp' as const,
          width: input.width,
          height: input.height,
        };
      } finally {
        await browser.close();
      }
    },
  };
}
