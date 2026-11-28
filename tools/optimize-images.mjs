// Turns the original photos in /aniana into web-ready AVIF, WebP and JPEG/PNG
// files at several widths. Run with: npm run images
// Originals are never modified. EXIF/GPS data is stripped from every output.
import { readFile, readdir, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(ROOT, 'tools', 'images.config.json');

const QUALITY = Object.freeze({ avif: 50, webp: 75, jpeg: 78 });

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;

async function loadConfig() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  if (!Array.isArray(config.images) || !config.presets) {
    throw new Error('images.config.json needs "images" and "presets"');
  }
  return config;
}

// Rotated per EXIF, converted to sRGB, optionally trimmed of empty edges.
// "upscaleTo" enlarges a small source once with Lanczos + light sharpening,
// which looks crisper than letting the browser stretch it.
async function prepareBase(srcPath, { trim, upscaleTo }) {
  let base = await sharp(srcPath).rotate().toColorspace('srgb').toBuffer();
  if (trim) base = await sharp(base).trim().toBuffer();
  if (!upscaleTo) return base;

  const { width } = await sharp(base).metadata();
  if (width >= upscaleTo) return base;
  return sharp(base)
    .resize({ width: upscaleTo, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.8, m1: 0.6, m2: 2 })
    .toBuffer();
}

function encodersFor(isTransparent, quality) {
  const fallback = isTransparent
    ? { ext: 'png', apply: (img) => img.png({ compressionLevel: 9, palette: true }) }
    : { ext: 'jpg', apply: (img) => img.jpeg({ quality: quality.jpeg, progressive: true, mozjpeg: true }) };
  return [
    { ext: 'avif', apply: (img) => img.avif({ quality: quality.avif, effort: 6 }) },
    { ext: 'webp', apply: (img) => img.webp({ quality: quality.webp, effort: 6 }) },
    fallback,
  ];
}

async function processImage(entry, config) {
  const srcPath = path.join(ROOT, config.sourceDir, entry.src);
  const widths = config.presets[entry.preset];
  if (!widths) throw new Error(`Unknown preset "${entry.preset}" for ${entry.src}`);

  const originalBytes = (await stat(srcPath)).size;
  const base = await prepareBase(srcPath, { trim: entry.trim === true, upscaleTo: entry.upscaleTo });
  const meta = await sharp(base).metadata();
  const isTransparent = meta.hasAlpha === true;
  const quality = { ...QUALITY, ...entry.quality };
  const usableWidths = [...new Set(widths.map((w) => Math.min(w, meta.width)))];

  const outputs = [];
  for (const width of usableWidths) {
    for (const encoder of encodersFor(isTransparent, quality)) {
      const file = `${entry.name}-${width}.${encoder.ext}`;
      // sharp drops all metadata (EXIF, GPS) unless withMetadata() is called.
      const info = await encoder
        .apply(sharp(base).resize({ width, withoutEnlargement: true }))
        .toFile(path.join(ROOT, config.outputDir, file));
      outputs.push({ file, width: info.width, height: info.height, bytes: info.size });
    }
  }

  return {
    name: entry.name,
    fallback: isTransparent ? 'png' : 'jpg',
    widths: usableWidths,
    aspect: { width: meta.width, height: meta.height },
    originalBytes,
    outputs,
  };
}

function printReport(results) {
  console.log('\nimage'.padEnd(28) + 'original'.padStart(10) + '  largest avif / webp');
  for (const r of results) {
    const largest = r.widths.at(-1);
    const size = (ext) => r.outputs.find((o) => o.width === largest && o.file.endsWith(ext))?.bytes ?? 0;
    console.log(
      r.name.padEnd(27) + kb(r.originalBytes).padStart(10) +
      `  ${largest}px: ${kb(size('.avif'))} / ${kb(size('.webp'))}`,
    );
  }
}

const IMAGE_FILE = /\.(jpe?g|png|webp|tiff?)$/i;
const COVER_FILE = /^this/i; // the "this.*" photo is each bag's cover

/** Every photo in a bag folder, cover first, as image entries. */
async function galleryEntries(slug, folder, config) {
  const exclude = new Set(config.galleryExclude || []);
  const files = (await readdir(path.join(ROOT, config.sourceDir, folder)))
    .filter((file) => IMAGE_FILE.test(file) && !exclude.has(file))
    .sort((a, b) => Number(COVER_FILE.test(b)) - Number(COVER_FILE.test(a)) || a.localeCompare(b));
  return files.map((file, index) => ({
    src: `${folder}/${file}`,
    name: `gallery-${slug}-${index + 1}`,
    preset: 'gallery',
  }));
}

/** Skips re-encoding gallery photos whose outputs are newer than the source. */
async function isUpToDate(entry, config) {
  const src = await stat(path.join(ROOT, config.sourceDir, entry.src));
  const { width } = await sharp(path.join(ROOT, config.sourceDir, entry.src)).metadata();
  const widths = [...new Set(config.presets[entry.preset].map((w) => Math.min(w, width)))];
  try {
    const outs = await Promise.all(widths.flatMap((w) => ['avif', 'webp', 'jpg']
      .map((ext) => stat(path.join(ROOT, config.outputDir, `${entry.name}-${w}.${ext}`)))));
    return outs.every((out) => out.mtimeMs >= src.mtimeMs);
  } catch {
    return false;
  }
}

/** Writes js/bag-galleries.js: slug -> list of photos for the bag window. */
async function writeGalleries(galleries, results) {
  const bySlug = Object.fromEntries(Object.entries(galleries).map(([slug, names]) => [
    slug,
    names.map((name) => results[name]).filter(Boolean).map((r) => ({
      name: r.name, widths: r.widths, width: r.aspect.width, height: r.aspect.height,
    })),
  ]));
  const body = '// Generated by tools/optimize-images.mjs. Do not edit by hand.\n'
    + `window.NIANA_GALLERIES = Object.freeze(${JSON.stringify(bySlug, null, 2)});\n`;
  await writeFile(path.join(ROOT, 'js', 'bag-galleries.js'), body);
}

async function runAll(entries, config, { skipFresh }) {
  const results = [];
  for (const entry of entries) {
    try {
      if (skipFresh && await isUpToDate(entry, config)) {
        const meta = await sharp(path.join(ROOT, config.sourceDir, entry.src)).metadata();
        const widths = [...new Set(config.presets[entry.preset].map((w) => Math.min(w, meta.width)))];
        results.push({ name: entry.name, widths, aspect: { width: meta.width, height: meta.height }, skipped: true });
        continue;
      }
      results.push(await processImage(entry, config));
    } catch (error) {
      console.error(`Failed on ${entry.src}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  return results;
}

async function main() {
  const config = await loadConfig();
  await mkdir(path.join(ROOT, config.outputDir), { recursive: true });

  const results = await runAll(config.images, config, { skipFresh: false });

  const galleryNames = {};
  const galleryList = [];
  for (const [slug, folder] of Object.entries(config.galleries || {})) {
    const entries = await galleryEntries(slug, folder, config);
    galleryNames[slug] = entries.map((e) => e.name);
    galleryList.push(...entries);
  }
  const galleryResults = await runAll(galleryList, config, { skipFresh: true });
  await writeGalleries(galleryNames, Object.fromEntries(galleryResults.map((r) => [r.name, r])));

  const manifest = Object.fromEntries(results.map(({ outputs, originalBytes, ...rest }) => [rest.name, rest]));
  await writeFile(path.join(ROOT, config.outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  printReport(results);
  const fresh = galleryResults.filter((r) => !r.skipped).length;
  console.log(`\ngallery photos: ${galleryResults.length} (${fresh} encoded, ${galleryResults.length - fresh} up to date)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
