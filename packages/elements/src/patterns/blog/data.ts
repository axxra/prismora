/**
 * Sample posts of the blog index. Replace `featured`, `categories` and `posts` with what your CMS returns: the
 * category counts, the pages and the search all work from `posts`. Replace `subscribe` with a request to your server.
 * The page and `behavior.ts` read nothing else.
 */

export interface Post {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  author: string;
  date: string;
  minutes: string;
  icon: string;
  tone: 'accent' | 'secondary' | 'success' | 'warning' | 'info';
}

/** The post at the top of the page: the article template's post. */
export const featured = {
  slug: 'faster-order-list',
  title: 'How we made the order list ten times faster',
  excerpt: 'The list took 480 ms to open in our largest workspaces. It now takes 35. Here is what we measured, what we changed, and what we would do differently.',
  category: 'Engineering',
  author: 'Ada Lovelace',
  role: 'Lead engineer',
  date: '2 December 2026',
  minutes: '6 min read',
};

export const posts: Post[] = [
  { slug: 'roadmaps-with-metrics', title: 'Roadmaps that show their numbers', excerpt: 'Every goal on the roadmap now carries the metric it moves, updated every hour.', category: 'Product', author: 'Grace Hopper', date: '28 November 2026', minutes: '4 min read', icon: 'target', tone: 'secondary' },
  { slug: 'a-budget-for-every-page', title: 'A budget for every page', excerpt: 'How a failing test keeps our pages fast, and why the budget is per page.', category: 'Engineering', author: 'Linus Torvalds', date: '24 November 2026', minutes: '4 min read', icon: 'gauge', tone: 'accent' },
  { slug: 'designing-the-tab-bar', title: 'Designing the tab bar we kept', excerpt: 'Eleven prototypes, three rounds of testing and the one rule that decided it.', category: 'Design', author: 'Katherine Johnson', date: '19 November 2026', minutes: '7 min read', icon: 'pen-tool', tone: 'warning' },
  { slug: 'we-are-hiring-in-lisbon', title: 'We are opening an office in Lisbon', excerpt: 'Room for twelve people from engineering and support, and a desk by the river.', category: 'Company', author: 'Alan Turing', date: '14 November 2026', minutes: '3 min read', icon: 'users', tone: 'success' },
  { slug: 'sprint-reviews-in-ten-minutes', title: 'Sprint reviews in ten minutes', excerpt: 'A template, a timer and the questions that keep a review short.', category: 'Product', author: 'Grace Hopper', date: '7 November 2026', minutes: '5 min read', icon: 'clock', tone: 'secondary' },
  { slug: 'zero-downtime-migrations', title: 'Zero-downtime database migrations', excerpt: 'Moving four billion rows to a new schema without a maintenance window.', category: 'Engineering', author: 'Ada Lovelace', date: '31 October 2026', minutes: '9 min read', icon: 'database', tone: 'accent' },
  { slug: 'colour-in-dark-mode', title: 'Colour that holds up in dark mode', excerpt: 'Why we stopped inverting the palette and started from one seed colour.', category: 'Design', author: 'Katherine Johnson', date: '24 October 2026', minutes: '6 min read', icon: 'palette', tone: 'warning' },
  { slug: 'what-customers-asked-for', title: 'What 400 customers asked for this year', excerpt: 'The requests we heard most, the ones we built and the ones we said no to.', category: 'Product', author: 'Margaret Hamilton', date: '17 October 2026', minutes: '8 min read', icon: 'megaphone', tone: 'secondary' },
  { slug: 'our-first-offsite', title: 'Notes from our first offsite', excerpt: 'Forty people, one barn and a plan for the next two years.', category: 'Company', author: 'Alan Turing', date: '9 October 2026', minutes: '4 min read', icon: 'rocket', tone: 'success' },
  { slug: 'testing-with-real-browsers', title: 'Testing in three real browsers', excerpt: 'What moving our suite from a fake DOM to Chrome, Firefox and Safari found.', category: 'Engineering', author: 'Linus Torvalds', date: '2 October 2026', minutes: '6 min read', icon: 'code', tone: 'accent' },
  { slug: 'an-icon-set-in-a-week', title: 'An icon set in a week', excerpt: 'Drawing 300 icons on one grid, and the checks that keep them consistent.', category: 'Design', author: 'Hedy Lamarr', date: '25 September 2026', minutes: '5 min read', icon: 'layout', tone: 'warning' },
  { slug: 'branching-without-tears', title: 'Branching without tears', excerpt: 'Short branches, feature flags and the review rule that made merges boring.', category: 'Engineering', author: 'Ada Lovelace', date: '18 September 2026', minutes: '5 min read', icon: 'git-branch', tone: 'accent' },
  { slug: 'pricing-for-small-teams', title: 'Free for teams of five', excerpt: 'Why the smallest teams pay nothing, and what that did to sign-ups.', category: 'Company', author: 'Margaret Hamilton', date: '11 September 2026', minutes: '3 min read', icon: 'users', tone: 'success' },
];

/**
 * What "Try again" waits for, after a moment. In your app load the data of this page again (your framework has a way),
 * and throw when no answer comes: the page says so and offers another try.
 */
export function reload(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}

/** The filter choices, with the number of posts in each. */
export const categories = [
  { value: 'all', label: 'All', count: posts.length },
  ...['Engineering', 'Product', 'Design', 'Company'].map((c) => ({ value: c, label: c, count: posts.filter((p) => p.category === c).length })),
];

/** Posts per page. */
export const PAGE_SIZE = 6;

/** Adds the address to your list, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function subscribe(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  featured,
  categories,
  /** `later`: not on the first page, hidden until the reader turns to it. */
  posts: posts.map((p, i) => ({ ...p, later: i >= PAGE_SIZE })),
  pageSize: PAGE_SIZE,
  pages: Math.ceil(posts.length / PAGE_SIZE),
  summary: `${posts.length} posts`,
};
export type BlogData = typeof data;
