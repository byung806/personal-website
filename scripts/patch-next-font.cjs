// Google Fonts sometimes serves font URLs with no file extension, which crashes next/font at build time
// (loader.js: "Cannot read properties of null (reading '1')"). Next 14.2.35 still has the bug.
// We always ask Google for woff2, so fall back to that. Runs before every build.
const fs = require('fs');
const file = require.resolve('next/dist/compiled/@next/font/dist/google/loader.js');
const src = fs.readFileSync(file, 'utf8');
const before = '.exec(googleFontFileUrl)[1];';
const after = ".exec(googleFontFileUrl)?.[1] ?? 'woff2';";
if (src.includes(before)) fs.writeFileSync(file, src.replace(before, after));
else if (!src.includes(after)) console.warn('patch-next-font: next/font changed, this patch may no longer be needed');
