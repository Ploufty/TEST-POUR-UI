// Contrôle de sécurité rapide du projet (tout ce que Pages ou la Forge peut publier)  →  npm run securite
// ✖ bloque la publication · ⚠ à examiner · ✔ conforme
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join, extname } from 'node:path';
import { RACINE, relatif as rel, lireJSON } from './catalogue.mjs';

const bloquants = [], aExaminer = [];

/* ---------- Inventaire des fichiers publiés ---------- */
const fichiers = [];
(function parcourir(d) {
  for (const f of readdirSync(d)) {
    if (f === '.git' || f === 'node_modules') continue;
    const p = join(d, f), st = lstatSync(p);
    if (st.isSymbolicLink()) bloquants.push(`${rel(p)} : lien symbolique publié.`);
    else if (st.isDirectory()) parcourir(p);
    else fichiers.push({ p, taille: st.size });
  }
})(RACINE);

// 1. Types de fichiers sensibles : secrets et sauvegardes (bloquants), documents et archives zip (à examiner)
const BLOQUANTS = /(^|\/)\.env(\..*)?$|\.(env|pem|key|p12|pfx|sql|sqlite|db|bak|7z|tar|gz|log|psd)$/i;
const A_EXAMINER = /\.(zip|docx?|xlsx?|odt|ods)$/i;
for (const { p } of fichiers) {
  if (BLOQUANTS.test(rel(p))) bloquants.push(`${rel(p)} : fichier à ne jamais publier (secret, sauvegarde, données ?).`);
  else if (A_EXAMINER.test(p)) aExaminer.push(`${rel(p)} : document ou archive publié, vérifier qu'il ne contient pas de données personnelles.`);
}

// 2. Secrets oubliés dans le code (clés, jetons, mots de passe)
const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'clé privée'],
  [/\bglpat-[\w-]{20,}/, 'jeton GitLab'], [/\bgh[pousr]_[A-Za-z0-9]{36}/, 'jeton GitHub'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'clé AWS'], [/\bAIza[0-9A-Za-z_-]{35}\b/, 'clé Google'], [/\bsk-[A-Za-z0-9_-]{20,}/, 'clé d\'API (OpenAI/Anthropic…)'],
  [/(pass(word|wd)?|mot_?de_?passe|secret|api[_-]?key|token)\s*[:=]\s*["'][^"'\s]{8,}["']/i, 'mot de passe ou clé en clair']
];
const TEXTE = new Set(['.html', '.htm', '.js', '.mjs', '.json', '.css', '.txt', '.md', '.xml', '.svg', '.csv', '.webmanifest']);
for (const { p, taille } of fichiers) {
  if (!TEXTE.has(extname(p).toLowerCase()) || taille > 5e6) continue;
  const t = readFileSync(p, 'utf8');
  for (const [re, nom] of SECRETS) if (re.test(t)) bloquants.push(`${rel(p)} : ${nom} détecté(e).`);
  // 3. Ressources non chiffrées (http://) : bloquées par les navigateurs sur un site https
  if (/\.(html?|js|css)$/i.test(p) && /(src|href)\s*=\s*["']http:\/\/(?!localhost|127\.0\.0\.1)/i.test(t)) aExaminer.push(`${rel(p)} : ressource chargée en http:// (non sécurisé).`);
  // 4. Scripts externes sans contrôle d'intégrité
  if (/\.html?$/i.test(p)) for (const m of t.matchAll(/<script\b[^>]*\bsrc=["'](https?:)?\/\/[^"']+["'][^>]*>/gi))
    if (!/\bintegrity=/.test(m[0])) aExaminer.push(`${rel(p)} : script externe sans « integrity » (${/src=["']([^"']+)/.exec(m[0])[1]}).`);
}

// 5. Page d'accueil durcie
const accueil = readFileSync(join(RACINE, 'index.html'), 'utf8'), horsScripts = accueil.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
if (!/http-equiv="Content-Security-Policy"/.test(accueil)) bloquants.push('index.html : politique de sécurité (CSP) absente.');
if (/\son[a-z]+\s*=/i.test(horsScripts)) bloquants.push('index.html : gestionnaire d\'événement dans le HTML (onclick=…), incompatible avec la CSP.');
if (/<script\b[^>]*\bsrc=["'](https?:)?\/\//i.test(accueil)) bloquants.push('index.html : script externe chargé.');
if (/javascript:/i.test(horsScripts)) bloquants.push('index.html : lien javascript: présent.');

// 6. Gros fichiers (lenteur sur les réseaux d'école)
for (const { p, taille } of fichiers) if (taille > 10e6) aExaminer.push(`${rel(p)} : ${(taille / 1e6).toFixed(1)} Mo, à alléger si possible.`);

// 7. Dépendances npm : le projet n'en a aucune (règle du projet), toute dépendance ajoutée est bloquée
const pkg = lireJSON(join(RACINE, 'package.json'));
const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
if (deps.length) bloquants.push(`package.json : dépendance(s) ${deps.join(', ')} — le projet doit rester sans dépendance.`);

/* ---------- Bilan ---------- */
console.log(`\nContrôle de sécurité du projet (${fichiers.length} fichiers)`);
if (!bloquants.some(b => b.startsWith('index.html'))) console.log('  ✔ accueil : politique de sécurité (CSP), aucun script externe ni événement dans le HTML');
if (!bloquants.length) console.log('  ✔ aucun secret, fichier sensible ni lien symbolique publié');
if (!deps.length) console.log('  ✔ aucune dépendance externe');
aExaminer.forEach(a => console.log('  ⚠ ' + a));
bloquants.forEach(b => console.log('  ✖ ' + b));
if (bloquants.length) { console.error(`\n✖ ${bloquants.length} problème(s) bloquant(s) : publication refusée.\n`); process.exit(1); }
console.log(`\n✔ Aucun problème bloquant${aExaminer.length ? ` (${aExaminer.length} point(s) à examiner)` : ''}.\n`);
