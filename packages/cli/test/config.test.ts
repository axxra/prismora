/** The theme config of a project as the commands read it: any name, and what they say about a field they cannot use. */
import { describe, expect, test } from 'bun:test';
import { cli, doctor, init, pkg, read, workspace, write } from './workspace';

const { project } = workspace('config');
const config = (fields: object) => `import { defineTheme } from '@prismora/elements/theme';\n\nexport default defineTheme(${JSON.stringify(fields, null, 2)});\n`;

describe('the name of a theme', () => {
  for (const name of ['Smith & Sons', "Baker's", 'Ocean (dark)', 'web/app', 'a */ b { color: red }', 'Café 🎨', 'e\u0301te\u0301']) {
    test(`${name} is built, shared and imported again`, () => {
      const dir = project(`name-${Bun.hash(name)}`, { 'prismora.theme.ts': config({ name, seed: '#0ea5e9', themes: { [name]: { seed: '#e11d48' } } }) });
      const built = cli(dir, ['theme', 'build', '-o', 'theme.css']);
      expect(built.code, built.err).toBe(0);
      // The name stands in one comment, on the first line. The file is known as generated, so it can be built again.
      expect(read(dir, 'theme.css').indexOf('*/')).toBe(read(dir, 'theme.css').indexOf('\n') - 2);
      expect(cli(dir, ['theme', 'build', '-o', 'theme.css']).code).toBe(0);
      const made = JSON.parse(cli(dir, ['theme', 'generate', '--seed', '#0ea5e9', '--name', name, '--json']).out);
      expect(made.config.name).toBe(name);
      const imported = cli(dir, ['theme', 'import', made.shareUrl, '--config', 'shared.json', '-o', 'shared.css']);
      expect(imported.code, imported.err).toBe(0);
      expect(JSON.parse(read(dir, 'shared.json')).name).toBe(name);
    });
  }
});

describe('a field that the theme does not use', () => {
  const fields = {
    $schema: 'x', _note: 'our brand', seed: '#0ea5e9', sufrace: 'glass', radius: 'huge', typography: { font: 'nope', scale: 1.1 }, status: null,
    components: { buton: { variant: 'soft' }, tabs: { variant: 'pils' } }, themes: { 'High contrast': { seed: '#111', contrast: 'high' } },
  };
  const notes = [
    'sufrace: unknown option. Did you mean surface?',
    'radius: "huge" is not used. It takes a number or { base, surface, control, chip }.',
    'typography.font: "nope" is not one of its values. It takes system, inter, figtree, jakarta, manrope, grotesk, friendly, editorial.',
    'themes["High contrast"].contrast: "high" is not one of its values. It takes normal, more.',
    'components.buton: no component takes defaults by this name. Did you mean button?',
    'components.tabs.variant: "pils" is not one of its values. Did you mean pills?',
  ].map((note) => `prismora.theme.ts: ${note}`);
  const written = (text: string) => text.split('\n').filter((line) => line.startsWith('! prismora.theme.ts')).map((line) => line.slice(2));

  test('is named with what was meant by the command that builds the theme, and by doctor', () => {
    const dir = project('unused', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '', 'prismora.theme.ts': config(fields) });
    const about = () => doctor(dir).filter((c) => c.message.startsWith('prismora.theme.ts: ') && !c.message.includes('contrast checks'));
    expect(written(cli(dir, ['init', '--yes', '--no-install']).err)).toEqual(notes);
    const built = cli(dir, ['theme', 'build']);
    expect(built.code).toBe(0);
    expect(written(built.err)).toEqual(notes);
    expect(written(cli(dir, ['theme', 'export', '--format', 'scss']).err)).toEqual(notes);
    expect(about()).toEqual(notes.map((message) => ({ level: 'warn', message })));
    write(dir, 'prismora.theme.ts', config({ seed: '#0ea5e9', radius: '12', components: { button: { variant: 'soft' } } }));
    expect(written(cli(dir, ['theme', 'build']).err)).toEqual([]);
    expect(about()).toEqual([]);
  });
});

describe('a field with a wrong value', () => {
  test('stops the build with the file and the field, and is a failed check of doctor', () => {
    const dir = project('wrong', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '', 'prismora.theme.ts': config({ seed: '#0ea5e9' }) });
    init(dir);
    const css = read(dir, 'src/prismora.theme.css');
    write(dir, 'prismora.theme.ts', config({ seed: '#0ea5e9', surface: 'shiny' }));
    const built = cli(dir, ['theme', 'build']);
    expect(built.code).toBe(1);
    expect(built.err).toContain('prismora.theme.ts: Invalid theme field: theme.surface');
    expect(doctor(dir).find((c) => c.message.includes('theme.surface'))?.level).toBe('fail');
    // init keeps the config and the CSS, as with a config that does not load.
    const again = cli(dir, ['init', '--yes', '--no-install']);
    expect(again.code, again.err).toBe(0);
    expect(again.err).toContain('theme.surface');
    expect(read(dir, 'src/prismora.theme.css')).toBe(css);
  });

  test('a JSON config that is not JSON is named', () => {
    const dir = project('bad-json', { 'theme.json': '{ "seed": "#0ea5e9", }' });
    const r = cli(dir, ['theme', 'build', 'theme.json']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('theme.json');
  });
});
