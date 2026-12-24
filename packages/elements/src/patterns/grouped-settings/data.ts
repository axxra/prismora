/**
 * Sample settings of the grouped settings screen. Replace `groups` and `choices` with your app's settings and the
 * values your server stores for the person: the page and `behavior.ts` read nothing else. A row is a switch
 * (`toggle`), a choice that opens a sheet of options (`choice`, its options in `choices`) or a link (`link`); a group
 * shows its switches, then its choices, then its links.
 */

export interface Row {
  id: string;
  heading: string;
  description: string;
  icon: string;
  toggle: boolean;
  choice: boolean;
  link: boolean;
  /** A switch's state. */
  on: boolean;
  /** The current option of a choice, or the text after a link. */
  value: string;
  href: string;
}
export interface Group { id: string; title: string; note: string; toggles: Row[]; choices: Row[]; links: Row[] }

/** A group with its rows sorted by kind, as the page draws them. */
const group = (id: string, title: string, note: string, rows: Row[]): Group =>
  ({ id, title, note, toggles: rows.filter((r) => r.toggle), choices: rows.filter((r) => r.choice), links: rows.filter((r) => r.link) });

const toggle = (id: string, heading: string, icon: string, on: boolean, description = ''): Row =>
  ({ id, heading, description, icon, toggle: true, choice: false, link: false, on, value: '', href: '' });
const choice = (id: string, heading: string, icon: string, value: string, description = ''): Row =>
  ({ id, heading, description, icon, toggle: false, choice: true, link: false, on: false, value, href: '' });
const link = (id: string, heading: string, icon: string, href: string, value = ''): Row =>
  ({ id, heading, description: '', icon, toggle: false, choice: false, link: true, on: false, value, href });

export const groups: Group[] = [
  group('notifications', 'Notifications', 'Quiet hours keep notifications silent from 22:00 to 07:00.', [
    toggle('push', 'Push notifications', 'bell', true),
    toggle('sound', 'Sounds', 'volume-2', true),
    toggle('digest', 'Weekly email', 'mail', false, 'A summary every Monday'),
    toggle('quiet', 'Quiet hours', 'moon', true),
  ]),
  group('general', 'General', '', [
    choice('language', 'Language', 'languages', 'English'),
    choice('text', 'Text size', 'type', 'Default'),
    choice('location', 'Location', 'map-pin', 'While using', 'For delivery addresses and nearby posts'),
  ]),
  group('privacy', 'Privacy and security', 'Juno never sells your data. Analytics are counted without your name.', [
    toggle('lock', 'Lock with Face ID', 'lock', true),
    toggle('analytics', 'Share usage analytics', 'bar-chart', false),
    link('devices', 'Signed-in devices', 'smartphone', '/devices', '3'),
  ]),
  group('data', 'Data and storage', '', [
    toggle('saver', 'Data saver', 'wifi', false, 'Lower-quality photos on mobile data'),
    choice('storage', 'Storage', 'database', '1.2 GB'),
  ]),
  group('about', 'About', 'Juno 4.2.0 (build 812)', [
    link('help', 'Help and feedback', 'help-circle', '/help'),
    link('terms', 'Terms and privacy', 'file-text', '/terms'),
  ]),
];

/** The options each choice row opens, and the option chosen at the start. */
export const choices: Record<string, { title: string; options: string[] }> = {
  language: { title: 'Language', options: ['English', 'Español', 'Français', 'Deutsch', 'Nederlands'] },
  text: { title: 'Text size', options: ['Small', 'Default', 'Large', 'Largest'] },
  location: { title: 'Location', options: ['Never', 'While using', 'Always'] },
};

/** What the storage row shows, in megabytes: the cache can be cleared, downloads cannot. */
export const storage = { cache: 860, downloads: 340, limit: 4096 };
export const storageText = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

/** Every row of every group. */
export const allRows = (list: Group[]) => list.flatMap((g) => [...g.toggles, ...g.choices, ...g.links]);

export const data = {
  person: { name: 'Ada Lovelace', email: 'ada@juno.example' },
  groups,
  choices,
  storage,
};
export type GroupedSettingsData = typeof data;
