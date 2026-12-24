/**
 * Sample post of the article page. Replace `post`, `sections` and `related` with what your CMS returns: the table
 * of contents is built from `sections`. Replace `subscribe` with a request to your server. The page and `behavior.ts`
 * read nothing else.
 */

export const post = {
  category: 'Engineering',
  title: 'How we made the order list ten times faster',
  lead: 'The list took 480 ms to open in our largest workspaces. It now takes 35. Here is what we measured, what we changed, and what we would do differently.',
  author: 'Ada Lovelace',
  role: 'Lead engineer',
  date: '2 December 2026',
  minutes: '6 min read',
  likes: 248,
};

const text = (...paragraphs: string[]) => paragraphs.map((p) => ({ text: p }));

export const sections = [
  { id: 'measure', title: 'Measure before you change anything', paragraphs: text(
    'Our first guess was the network. It was wrong. A trace of one slow request showed 430 of the 480 ms inside a single database query: the one that counts orders for each status tab.',
    'We added timing to every step of the request and left it on in production for a week. The picture did not change: the count was the problem, and it grew with the size of the workspace.',
  ) },
  { id: 'index', title: 'One index did most of the work', paragraphs: text(
    'The count scanned every order of the workspace because the status was not part of any index. A combined index on workspace, status and date let the database answer from the index alone.',
    'That one change took the query from 430 ms to 22. It cost 3% more disk space and made writes about 1% slower, which we could not measure in practice.',
  ) },
  { id: 'paging', title: 'Stop counting what nobody reads', paragraphs: text(
    'The list showed “1–25 of 184,302”. Nobody needs the exact total of a list that long, and computing it was the second most expensive step.',
    'We now count up to 10,000 and show “10,000+” beyond that. The pager offers next and previous instead of a jump to the last page, which nobody used: we checked.',
  ) },
  { id: 'cache', title: 'Cache the parts that do not change', paragraphs: text(
    'Status counts change only when an order changes. We keep them per workspace for 30 seconds and drop them on any write to that workspace.',
    'The cache is small, easy to reason about and safe to lose. When in doubt we would rather serve a slow answer than a wrong one.',
  ) },
  { id: 'lessons', title: 'What we would do differently', paragraphs: text(
    'We would have added the timing first, a year ago. Every guess we made without it was wrong, and each one cost a day.',
    'We would also set a budget: a page that takes longer than 100 ms on the server now fails a test. The list has room to grow before anyone notices.',
  ) },
];

export const related = [
  { title: 'A budget for every page', text: 'How a failing test keeps our pages fast.', category: 'Engineering', minutes: '4 min read', icon: 'gauge', tone: 'accent' },
  { title: 'Roadmaps that show their numbers', text: 'Every goal now carries the metric it moves.', category: 'Product', minutes: '4 min read', icon: 'target', tone: 'info' },
  { title: 'Zero-downtime database migrations', text: 'Four billion rows, and no maintenance window.', category: 'Engineering', minutes: '9 min read', icon: 'database', tone: 'success' },
];

/** Adds the address to your list, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function subscribe(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  post,
  likesText: `${post.likes}`,
  sections,
  related,
};
export type ArticleData = typeof data;
