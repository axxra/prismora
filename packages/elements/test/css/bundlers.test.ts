/**
 * Every stylesheet an app can import by default bundles without an error or a warning in the CSS bundlers apps use:
 * Bun's (`bun build x.css`, also how some frameworks build CSS) and Lightning CSS (Vite, Parcel and others). What
 * one of them cannot parse yet lives only in an opt-in sheet (tools/css-sheets.ts) that nothing else imports.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from 'lightningcss';
import { OPT_IN } from '../../../../tools/css-sheets';
import { withoutComments } from '../../../../tools/css-rules';

const dist = join(import.meta.dir, '../../css/dist');
const sheets = [
  ...readdirSync(dist).filter((f) => f.endsWith('.css')),
  ...readdirSync(join(dist, 'components')).filter((f) => f.endsWith('.css')).map((f) => `components/${f}`),
].sort();
const optIn = (f: string) => OPT_IN.has(f.replace(/^components\//, '').replace(/\.css$/, ''));
const defaults = sheets.filter((f) => !optIn(f));

/** Where an @property is not at the top level of the sheet (inside @layer, @media or a nested rule). */
function nestedProperties(css: string): number[] {
  const src = withoutComments(css);
  const at: number[] = [];
  let depth = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '@' && depth > 0 && src.startsWith('@property', i)) at.push(i);
  }
  return at;
}

describe('every default stylesheet bundles cleanly', () => {
  test('there are sheets to bundle, and the opt-in ones exist', () => {
    expect(defaults.length).toBeGreaterThan(90);
    for (const n of OPT_IN) expect(sheets).toContain(`components/${n}.css`);
  });

  for (const f of defaults) {
    test(f, async () => {
      const file = join(dist, f);
      const css = readFileSync(file, 'utf8');
      expect(nestedProperties(css)).toEqual([]);
      // No default path reaches an opt-in sheet.
      for (const n of OPT_IN) expect(css).not.toContain(`${n}.css`);

      const out = await Bun.build({ entrypoints: [file], throw: false });
      expect(out.logs.map((l) => `${l.level}: ${l.message}`)).toEqual([]);
      expect(out.success).toBe(true);

      const lightning = bundle({ filename: file, errorRecovery: false });
      expect(lightning.warnings.map((w) => w.message)).toEqual([]);
    });
  }
});
