/**
 * Sample API keys of the API keys page. Replace `keys` with the keys your API returns: a key's secret is never in
 * this list, only its first characters (`prefix`), because a server shows the whole key once, when it is made.
 * Replace `createKey` with the request that makes one. The page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatDate, localDay } from '../../utils/format';

export type Scope = 'read' | 'write' | 'admin';
export type KeyStatus = 'Active' | 'Expires soon' | 'Expired';

/** One key. A type alias, not an interface: table rows must be assignable to a plain record. */
export type ApiKey = {
  id: string;
  name: string;
  /** The first characters of the secret, to tell keys apart. */
  prefix: string;
  /** Scopes as text, for the table and the CSV ("Read, Write"). */
  scopes: string;
  /** ISO dates. */
  created: string;
  lastUsed: string;
  /** "Mar 14, 2027", or "Never". */
  expires: string;
  status: KeyStatus;
};

/** The day the sample data is written for: statuses are worked out against it, never against today. */
export const ASOF = '2026-12-09';

/** What a scope allows, for the create form. */
export const SCOPES: { value: Scope; label: string; description: string }[] = [
  { value: 'read', label: 'Read', description: 'Orders, customers and reports' },
  { value: 'write', label: 'Write', description: 'Create and change orders and customers' },
  { value: 'admin', label: 'Admin', description: 'Members, billing and settings' },
];

/** How long a new key works, in days (0: until it is revoked). */
export const EXPIRIES = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: '0', label: 'Never' },
];

export const day = (iso: string) => formatDate(iso, 'medium', 'en-US', false, { timeZone: 'UTC' });
const DAY = 86_400_000;

/** Active, expiring within 30 days of `asof`, or expired. */
export function keyStatus(expires: string | undefined, asof: string): KeyStatus {
  if (!expires) return 'Active';
  const left = (Date.parse(expires) - Date.parse(asof)) / DAY;
  return left < 0 ? 'Expired' : left <= 30 ? 'Expires soon' : 'Active';
}

/** A key row from its parts: dates as ISO, `expires` empty for a key that does not expire. */
export function keyRow(k: { id: string; name: string; prefix: string; scopes: Scope[]; created: string; lastUsed: string; expires?: string }, asof = ASOF): ApiKey {
  return {
    id: k.id, name: k.name, prefix: k.prefix, created: k.created, lastUsed: k.lastUsed,
    scopes: k.scopes.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(', '),
    expires: k.expires ? day(k.expires) : 'Never',
    status: keyStatus(k.expires, asof),
  };
}

export const keys: ApiKey[] = [
  keyRow({ id: 'k1', name: 'Production server', prefix: 'lm_live_8f3a', scopes: ['read', 'write'], created: '2026-03-14', lastUsed: '2026-12-09', expires: '2027-03-14' }),
  keyRow({ id: 'k2', name: 'CI deploys', prefix: 'lm_live_2c91', scopes: ['read', 'write'], created: '2026-11-22', lastUsed: '2026-12-08', expires: '2026-12-22' }),
  keyRow({ id: 'k3', name: 'Analytics export', prefix: 'lm_live_d47e', scopes: ['read'], created: '2025-11-20', lastUsed: '2026-10-01' }),
  keyRow({ id: 'k4', name: 'Zapier (old)', prefix: 'lm_test_51b0', scopes: ['read'], created: '2026-01-11', lastUsed: '2026-06-30', expires: '2026-07-11' }),
  keyRow({ id: 'k5', name: 'Admin scripts', prefix: 'lm_live_a06c', scopes: ['read', 'write', 'admin'], created: '2026-09-18', lastUsed: '2026-11-27', expires: '2027-09-18' }),
];

/**
 * The demo's new key, after a moment. In your app your server makes the key and answers with its row and with the whole
 * secret, this once. Throw when it made none: the dialog says so and keeps what was entered. `days` is 0 for a key
 * without an end.
 */
export async function createKey(wanted: { name: string; scopes: Scope[]; days: number }): Promise<{ key: ApiKey; secret: string }> {
  await new Promise((resolve) => setTimeout(resolve, 600));
  const secret = `lm_live_${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  const today = localDay(new Date());
  const end = new Date();
  end.setDate(end.getDate() + wanted.days);
  const expires = wanted.days ? { expires: localDay(end) } : {};
  return { key: keyRow({ id: `k${Date.now()}`, name: wanted.name, prefix: secret.slice(0, 12), scopes: wanted.scopes, created: today, lastUsed: today, ...expires }, today), secret };
}

const columns: DataTableColumn<ApiKey>[] = [
  { key: 'name', label: 'Name', sortable: true, stack: 'title' },
  { key: 'prefix', label: 'Key', suffix: '…' },
  { key: 'scopes', label: 'Permissions' },
  { key: 'created', label: 'Created', type: 'date', sortable: true, stack: 'hide', wrap: true },
  { key: 'lastUsed', label: 'Last used', type: 'date', sortable: true, wrap: true },
  { key: 'expires', label: 'Expires' },
  { key: 'status', label: 'Status', type: 'badge', sortable: true, tones: { Active: 'success', 'Expires soon': 'warning', Expired: 'danger' } },
];

export const data = {
  keys,
  columns,
  scopes: SCOPES,
  expiries: EXPIRIES,
  /** Line above the table; the page updates it as keys are made and revoked. */
  summary: `${keys.length} keys, ${keys.filter((k) => k.status !== 'Expired').length} working`,
  docs: '/help',
};

export type ApiKeysData = typeof data;
