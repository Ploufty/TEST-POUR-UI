// Met à jour la page d'accueil à partir du dossier Outils/  →  npm run generer
//   outils.js : liste des outils rangés par catégorie (lue par la page)
//   sw.js     : version et liste des fichiers pour le hors ligne (dont la police, lue dans style.css)
// « npm run verifier » vérifie seulement, sans rien écrire.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { RACINE, construireCatalogue } from './catalogue.mjs';

const verifierSeulement = process.argv.includes('--verifier');
const lire = f => readFileSync(join(RACINE, f), 'utf8');
const ecrits = [];
const ecrire = (f, contenu) => {
  if (existsSync(join(RACINE, f)) && lire(f) === contenu) return;
  writeFileSync(join(RACINE, f), contenu); ecrits.push(f);
};

/* ---------- 1. Catalogue ---------- */
const { categories, erreurs, avertissements } = construireCatalogue();
avertissements.forEach(a => console.log('  ⚠ ' + a));
if (erreurs.length) {
  console.error(`\n✖ ${erreurs.length} problème(s) à corriger :\n${erreurs.map(e => '  • ' + e).join('\n')}\n`);
  process.exit(1);
}
const nb = categories.reduce((n, c) => n + c.outils.length, 0);
console.log(`  ✔ ${nb} outil(s) dans ${categories.length} catégorie(s)`);
if (verifierSeulement) process.exit(0);

/* ---------- 2. outils.js ---------- */
ecrire('outils.js', `// Fichier généré automatiquement à partir du dossier Outils/ : ne pas modifier à la main.
// Pour ajouter un outil : voir AJOUTER-UN-OUTIL.md
window.APPS1D = ${JSON.stringify({ categories }, null, 2).replace(/</g, '\\u003c')};
`);

/* ---------- 3. Service worker ---------- */
const locaux = ['index.html', 'style.css', 'prefs.js', 'script.js', 'outils.js', 'manifest.webmanifest',
  ...readdirSync(join(RACINE, 'icones')).map(f => 'icones/' + f), ...(existsSync(join(RACINE, 'logo.png')) ? ['logo.png'] : [])];
const empreinte = createHash('sha256');
locaux.forEach(f => empreinte.update(readFileSync(join(RACINE, f))));
const polices = [...lire('style.css').matchAll(/url\((https:\/\/[^)]+\.woff2)\)/g)].map(m => m[1]); // seule source : les @font-face de style.css
const core = ['./', ...locaux.map(f => './' + f), ...polices];
ecrire('sw.js', lire('sw.js')
  .replace(/const VERSION = [^;]+;/, `const VERSION = 'apps1d-${empreinte.digest('hex').slice(0, 10)}';`)
  .replace(/const CORE = \[[^\]]*\];/, `const CORE = ${JSON.stringify(core)};`));

console.log(ecrits.length ? `  ✔ mis à jour : ${ecrits.join(', ')}` : '  ✔ déjà à jour, rien à modifier');
