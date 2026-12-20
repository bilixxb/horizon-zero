// Build a single self-contained HTML file (fonts, CSS and JS inlined).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
let css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
// Inline local WOFF2 fonts.
css = css.replace(/url\(['"]?\.\.\/assets\/fonts\/([^'")]+)['"]?\)/g, (m, name) => {
  const file = path.join(ROOT, 'assets', 'fonts', name);
  if (!fs.existsSync(file)) throw new Error('Missing font ' + file);
  return "url(data:font/woff2;base64," + fs.readFileSync(file).toString('base64') + ")";
});
html = html.replace(/<link rel="stylesheet" href="styles\.css">/, () => '<style>\n' + css + '\n</style>');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, rel) => {
  const js = fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/<\/script/gi, '<\\/script');
  return '<script>\n' + js + '\n</script>';
});
if (/src="js\/|href="styles\.css"/.test(html)) throw new Error('Un-inlined local asset remains');
const out = path.join(ROOT, 'horizon-zero.html');
fs.writeFileSync(out, html);
// index.html is byte-identical so GitHub Pages serves the game at the site root.
fs.writeFileSync(path.join(ROOT, 'index.html'), html);
const kb = (fs.statSync(out).size / 1024).toFixed(1);
console.log('Built ' + out + ' (' + kb + ' KB)');
