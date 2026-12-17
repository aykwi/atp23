import { mkdir, copyFile } from 'node:fs/promises';
const files = ['index.html', 'styles.css', 'app.js', 'effects.js', 'engine.js', 'questions.json', 'questions-zhanekeshova.json', 'favicon.svg', 'manrope-cyrillic.woff2', 'manrope-latin.woff2', 'FONT-LICENSE.txt'];
await mkdir('dist', { recursive: true });
for (const file of files) await copyFile(file, `dist/${file}`);
console.log('Built static site in dist/');
