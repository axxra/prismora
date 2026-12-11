/**
 * Page templates: canonical HTML for whole screens (convert to any framework with `snippet()` from `../catalog`).
 * Used by the docs site (/examples), the CLI (`prismora add <id>`) and the MCP server (`scaffold_page`).
 */
import { cart } from './cart';
import { checkout } from './checkout';
import { product } from './product';
import { pricing } from './pricing';
import { landing } from './landing';
import { notFound } from './not-found';
import { comingSoon } from './coming-soon';
import { serverError } from './server-error';
import { article } from './article';
import { help } from './help';
import { contact } from './contact';
import { changelog } from './changelog';
import { onboarding } from './onboarding';
import { booking } from './booking';
import { profile } from './profile';
import { chat } from './chat';
import { assistant } from './assistant';
import { notifications } from './notifications';
import { settings } from './settings';
import { inbox } from './inbox';
import { board } from './board';
import { dashboard } from './dashboard';
import { orders } from './orders';
import { forgotPassword } from './forgot-password';
import { resetPassword } from './reset-password';
import { signUp } from './sign-up';
import { verify } from './verify';
import { signIn } from './sign-in';
import { analytics } from './analytics';
import { customer } from './customer';
import { billing } from './billing';
import { survey } from './survey';
import { team } from './team';
import { storefront } from './storefront';
import { catalogue } from './catalogue';
import { tracking } from './tracking';
import { features } from './features';
import { about } from './about';
import { careers } from './careers';
import { blog } from './blog';
import { docs } from './docs';
import { status } from './status';
import { feed } from './feed';
import { wallet } from './wallet';
import { food } from './food';
import { groupedSettings } from './grouped-settings';
import { usage } from './usage';
import { orderDetail } from './order-detail';
import { calendar } from './calendar';
import { files } from './files';
import { auditLog } from './audit-log';
import { apiKeys } from './api-keys';
import { integrations } from './integrations';
import { tickets } from './tickets';
import { reports } from './reports';
import { invoice } from './invoice';
import { twoFactor } from './two-factor';
import { invitation } from './invitation';
import type { Pattern } from './types';

export { shellLayout } from './shell';
export { PATTERN_CATEGORIES, definePattern, type Pattern, type PatternCategory, type PatternSetup, type PatternState } from './types';

export const PATTERNS: Pattern[] = [
  dashboard, analytics, orders, customer, inbox, chat, assistant, notifications, board, team, billing, profile, settings,
  signIn, signUp, verify, forgotPassword, resetPassword,
  pricing, product, cart, checkout,
  landing, article, changelog, help, contact, comingSoon, notFound, serverError,
  onboarding, booking, survey,
  storefront, catalogue, tracking, features, about, careers, blog, docs, status, usage, feed, wallet, food, groupedSettings,
  orderDetail, calendar, files, auditLog, apiKeys, integrations, tickets, reports, invoice, twoFactor, invitation,
];

export const patternById = (id: string): Pattern | undefined => PATTERNS.find((p) => p.id === id);

/**
 * App paths the templates link to, and the template that shows each one. Lets a gallery turn template links into a
 * clickable prototype; anything else is a placeholder for your own route.
 */
export const PATTERN_ROUTES: Record<string, string> = {
  '/': 'landing', '/dashboard': 'dashboard', '/orders': 'orders', '/inbox': 'inbox', '/projects': 'board',
  '/profile': 'profile', '/settings': 'settings', '/sign-in': 'sign-in', '/sign-up': 'sign-up', '/verify': 'verify', '/forgot-password': 'forgot-password', '/reset-password': 'reset-password',
  '/pricing': 'pricing', '/checkout': 'checkout', '/cart': 'cart', '/analytics': 'analytics', '/customer': 'customer', '/chat': 'chat', '/assistant': 'assistant',
  '/notifications': 'notifications', '/team': 'team', '/billing': 'billing', '/help': 'help', '/contact': 'contact', '/changelog': 'changelog', '/survey': 'survey', '/blog': 'blog', '/onboarding': 'onboarding', '/bookings': 'booking',
  '/shop': 'storefront', '/bags': 'catalogue', '/track': 'tracking', '/features': 'features', '/about': 'about', '/careers': 'careers', '/blog/faster-order-list': 'article', '/docs': 'docs', '/status': 'status', '/usage': 'usage', '/feed': 'feed', '/wallet': 'wallet', '/food': 'food', '/account': 'grouped-settings',
  '/notifications': 'notifications', '/team': 'team', '/billing': 'billing', '/help': 'help', '/contact': 'contact', '/changelog': 'changelog', '/survey': 'survey', '/blog': 'article', '/onboarding': 'onboarding', '/bookings': 'booking',
  '/orders/4821': 'order-detail', '/calendar': 'calendar', '/files': 'files', '/audit-log': 'audit-log', '/settings/api-keys': 'api-keys', '/integrations': 'integrations',
  '/tickets': 'tickets', '/reports': 'reports', '/invoices/INV-2061': 'invoice', '/security/two-factor': 'two-factor', '/invite': 'invitation',
};
