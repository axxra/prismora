/**
 * Sample account of the settings page. Replace `profile`, `events`, `sessions` and `passkeys` with what your API
 * returns, and `save` with a request to your server: the page and `behavior.ts` read nothing else.
 */

export const profile = {
  name: 'Ada Lovelace',
  username: 'ada',
  email: 'ada@lumen.example',
  bio: 'I work on the data layer and the search service. Ask me about indexing, slow queries and good coffee near King’s Cross.',
  language: 'en-GB',
  zone: 'Europe/London',
  hour: '24',
};

export const languages = [
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'en-US', label: 'English (United States)' },
  { value: 'fr-FR', label: 'Français' },
  { value: 'de-DE', label: 'Deutsch' },
  { value: 'es-ES', label: 'Español' },
  { value: 'hi-IN', label: 'हिन्दी' },
  { value: 'ja-JP', label: '日本語' },
  { value: 'ar-EG', label: 'العربية' },
];
export const zones = [
  { value: 'America/Los_Angeles', label: 'Los Angeles' },
  { value: 'America/New_York', label: 'New York' },
  { value: 'America/Sao_Paulo', label: 'São Paulo' },
  { value: 'Europe/London', label: 'London' },
  { value: 'Europe/Berlin', label: 'Berlin' },
  { value: 'Asia/Dubai', label: 'Dubai' },
  { value: 'Asia/Kolkata', label: 'India' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
  { value: 'Australia/Sydney', label: 'Sydney' },
];

/** Usernames that are taken, to show the check. Your server answers this in a real app. */
export const taken = ['admin', 'grace', 'alan', 'lumen'];

/** How a moment is written with the chosen language, time zone and clock. */
export function preview(language: string, zone: string, hour: string, when = new Date()): string {
  try {
    return new Intl.DateTimeFormat(language, { dateStyle: 'full', timeStyle: 'short', timeZone: zone, hour12: hour === '12' }).format(when);
  } catch {
    return when.toISOString();
  }
}

/** What people can be told about, and where: by email and on the phone. */
export const events = [
  { id: 'mention', label: 'Mentions and replies', hint: 'Someone mentions you or answers you', email: true, push: true },
  { id: 'assign', label: 'Assigned to you', hint: 'A task or a review becomes yours', email: true, push: true },
  { id: 'due', label: 'Due dates', hint: 'A day before something of yours is due', email: false, push: true },
  { id: 'status', label: 'Status changes', hint: 'Work you follow moves to another stage', email: false, push: false },
  { id: 'digest', label: 'Weekly summary', hint: 'What shipped, every Monday morning', email: true, push: false },
  { id: 'news', label: 'Product news', hint: 'New features, about once a month', email: false, push: false },
];

export const sessions = [
  { id: 's1', device: 'MacBook Pro · Chrome', place: 'London, United Kingdom', seen: 'Active now', icon: 'laptop', current: true },
  { id: 's2', device: 'iPhone 16 · Lumen app', place: 'London, United Kingdom', seen: '2 hours ago', icon: 'smartphone', current: false },
  { id: 's3', device: 'Windows · Edge', place: 'Manchester, United Kingdom', seen: 'Yesterday', icon: 'monitor', current: false },
  { id: 's4', device: 'iPad · Safari', place: 'Lisbon, Portugal', seen: '12 November', icon: 'tablet', current: false },
];

export const passkeys = [
  { id: 'k1', name: 'MacBook Pro', added: 'Added 19 November' },
  { id: 'k2', name: 'iPhone 16', added: 'Added 3 December' },
];

/**
 * The demo's save: it waits a moment and succeeds. It gets the values of one part of the page (the profile, the
 * preferences, the notifications, the new password), all of that part each time. Send them to your server instead, and
 * throw when it does not take them: a form then says that it was not saved, and a switch goes back to what it was.
 */
export function save<T>(values: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(values), 500));
}

export const data = {
  workspace: 'Lumen',
  profile,
  languages,
  zones,
  hours: [{ value: '24', label: '24-hour clock' }, { value: '12', label: '12-hour clock' }],
  /** Written when the page is made, so the first paint matches; the page rewrites it with the current time. */
  preview: 'Friday 4 December 2026 at 14:30',
  events,
  sessions,
  passkeys,
};
export type SettingsData = typeof data;
