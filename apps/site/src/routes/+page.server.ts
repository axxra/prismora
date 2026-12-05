/**
 * What the home page shows of the catalogue, the templates, the icons and the code converter, worked out when the
 * site is built. Importing them itself, the page loaded all four to show a few names, 32 icons and one example.
 */
import { CATALOG, FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import { icon } from '@prismora/icons';
import { ICON_NAMES, iconByName } from '@prismora/icons/all';
import { CATEGORIES } from '#lib/api.ts';

// One example, shown in each framework exactly as the converter writes it.
const SAMPLE = `<pm-card heading="Invite a teammate">
  <pm-input label="Email" type="email" name="email" required></pm-input>
  <pm-select label="Role" name="role" value="editor">
    <option value="viewer">Viewer</option>
    <option value="editor">Editor</option>
  </pm-select>
  <pm-button slot="footer" icon-start="mail">Send invite</pm-button>
</pm-card>`;
const FEATURED = ['dashboard', 'orders', 'analytics', 'inbox', 'board', 'chat', 'checkout', 'landing'];
const SHOWCASE_ICONS = ['home', 'search', 'bell', 'user', 'settings', 'calendar', 'mail', 'message-circle', 'heart', 'star', 'bookmark', 'share',
  'upload', 'download', 'file-text', 'folder', 'image', 'camera', 'credit-card', 'shopping-cart', 'bar-chart', 'trending-up', 'zap', 'code',
  'terminal', 'database', 'cloud', 'lock', 'shield-check', 'globe', 'map-pin', 'sparkles'];

const top = CATALOG.filter((e) => !e.childOf);

export const load = () => ({
  frameworks: [...FRAMEWORKS],
  /** The example as each framework writes it (`html`: as it is, which is also what the page shows live). */
  code: Object.fromEntries(FRAMEWORKS.map((fw) => [fw, fw === 'html' ? SAMPLE : snippet(SAMPLE, fw, 'Invite')])) as Record<Framework, string>,
  templates: PATTERNS.length,
  featured: FEATURED.map((id) => PATTERNS.find((p) => p.id === id)).filter((p) => !!p).map((p) => ({ id: p.id, title: p.title })),
  components: top.length,
  byCategory: CATEGORIES.map((c) => ({ c: c as string, items: top.filter((e) => e.category === c).map((e) => e.tag) })),
  icons: ICON_NAMES.length,
  showcase: SHOWCASE_ICONS.map((name) => ({ name, svg: icon(iconByName(name), { label: name, size: 22 }) })),
});
