import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = dirname(fileURLToPath(import.meta.url));
const sortie = join(racine, '_site');
const modules = ['portrait', 'partage', 'app'];
let html = readFileSync(join(racine, 'index.html'), 'utf8');
const feuille = '<link rel="stylesheet" href="css/style.css">';

if (!html.includes(feuille)) {
  throw new Error('La feuille css/style.css est absente de index.html.');
}
const css = readFileSync(join(racine, 'css', 'style.css'), 'utf8');
html = html.replace(feuille, `<style>\n${css}\n</style>`);

for (const module of modules) {
  const balise = `<script src="js/${module}.js"></script>`;
  if (!html.includes(balise)) {
    throw new Error(`La balise du module js/${module}.js est absente de index.html.`);
  }
  const source = readFileSync(join(racine, 'js', `${module}.js`), 'utf8');
  html = html.replace(balise, `<script>\n${source}\n</script>`);
}

if (/href="css\/style\.css"|src="js\/(?:portrait|partage|app)\.js"/.test(html)) {
  throw new Error('Des fichiers CSS ou JavaScript n’ont pas été intégrés au HTML.');
}

mkdirSync(sortie, { recursive: true });
writeFileSync(join(sortie, 'index.html'), html, 'utf8');
writeFileSync(join(sortie, 'mode-local.js'), `window.gabaritMinuit = ${JSON.stringify(html)};\n`, 'utf8');
