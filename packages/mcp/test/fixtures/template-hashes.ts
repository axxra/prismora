import { PATTERNS } from '@prismora/elements/patterns';

for (const p of PATTERNS) console.log(p.id, Bun.hash(p.html).toString(36));
