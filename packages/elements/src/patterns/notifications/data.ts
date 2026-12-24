/**
 * Sample notifications. Replace `notifications` with what your server returns: the groups by day and the counts
 * are worked out from it, and the page and `behavior.ts` read nothing else.
 */

export type Kind = 'mention' | 'billing' | 'security' | 'team' | 'system';
export type Notification = { id: string; kind: Kind; title: string; text: string; time: string; day: string; unread: boolean; icon: string; tone: string };

const ICON: Record<Kind, [icon: string, tone: string]> = {
  mention: ['at-sign', 'accent'],
  billing: ['credit-card', 'success'],
  security: ['shield', 'warning'],
  team: ['user-plus', 'info'],
  system: ['download', 'neutral'],
};

/** kind, day, time, unread (1/0), title, text */
const rows: [Kind, string, string, 0 | 1, string, string][] = [
  ['mention', 'Today', '10:42', 1, 'Grace mentioned you in Roadmap', 'Can you confirm the launch date for the mobile app?'],
  ['billing', 'Today', '10:15', 1, 'Payment received', 'Invoice INV-4862 for $240.00 was paid by card.'],
  ['system', 'Today', '08:55', 1, 'Export finished', 'orders-november.csv is ready to download.'],
  ['mention', 'Today', '08:31', 1, 'Alan replied to your comment', 'Agreed. I will move the counts onto the icon on phones.'],
  ['security', 'Today', '07:12', 0, 'New sign-in from Chrome on Windows', 'Lisbon, Portugal. If this was not you, change your password.'],
  ['billing', 'Yesterday', '17:49', 0, 'One seat is left', '19 of 20 seats are in use. Add seats in Billing.'],
  ['team', 'Yesterday', '17:48', 0, 'Barbara joined the team', 'Added as Editor by Ada Lovelace.'],
  ['mention', 'Yesterday', '16:20', 1, 'Katherine mentioned you in Q1 planning', 'We need your estimate for the search work before Friday.'],
  ['system', 'Yesterday', '14:05', 0, 'Import finished with 3 warnings', '1,204 customers imported. 3 rows had no email.'],
  ['billing', 'Yesterday', '11:30', 0, 'Your card expires this month', 'Update the card ending in 4242 to avoid an interruption.'],
  ['team', 'Yesterday', '10:02', 0, 'Dorothy asked for access', 'Dorothy Vaughan would like to see the project Q1 planning.'],
  ['security', 'Yesterday', '09:15', 0, 'Two-step verification turned on', 'Codes come from your authenticator app.'],
  ['mention', 'Earlier', '28 Nov', 0, 'Tim mentioned you in Website relaunch', 'The hero copy is ready for review.'],
  ['system', 'Earlier', '27 Nov', 0, 'Scheduled maintenance', 'Reports will be read-only on 6 December from 02:00 to 03:00 UTC.'],
  ['team', 'Earlier', '25 Nov', 0, 'Hedy accepted your invitation', 'Hedy Lamarr joined as Editor.'],
  ['mention', 'Earlier', '24 Nov', 0, 'Linus replied in Release notes', 'Shipped. Thanks for catching the typo.'],
  ['security', 'Earlier', '22 Nov', 0, 'API key created', 'Key "CI deploys" was created by Ada Lovelace.'],
  ['system', 'Earlier', '21 Nov', 0, 'Weekly report is ready', 'Revenue is up 8% on last week.'],
];

export const notifications: Notification[] = rows.map(([kind, day, time, unread, title, text], i) => ({
  id: `n${i + 1}`, kind, day, time, unread: unread === 1, title, text, icon: ICON[kind][0], tone: ICON[kind][1],
}));

export const topics = [
  { value: 'mention', label: 'Mentions and replies' },
  { value: 'billing', label: 'Billing' },
  { value: 'security', label: 'Security' },
  { value: 'team', label: 'Team' },
  { value: 'system', label: 'Exports and system' },
];

const days = ['Today', 'Yesterday', 'Earlier'];
const unread = notifications.filter((n) => n.unread).length;

export const data = {
  groups: days.map((day) => ({ day, items: notifications.filter((n) => n.day === day) })),
  topics,
  /** Topics shown at the start: all of them. */
  shown: topics.map((t) => t.value).join(','),
  unreadText: `${unread} unread`,
};
export type NotificationsData = typeof data;
