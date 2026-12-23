/**
 * Sample posts of the neighbourhood feed. Replace `people` and `posts` (the first page) with what your API returns, and
 * `loadPosts`, `loadNewer` and `loadOlder` with requests to it. The page and `behavior.ts` read nothing else. Times are text as your API would send them ("2 h"); replace the `.pm-art` placeholders with photos.
 */

/** "following": by someone the reader follows; "nearby": suggested from the neighbourhood. */
export type PostGroup = 'following' | 'nearby';

export interface Comment { author: string; text: string; time: string }
export interface Photo { label: string; icon: string; tone: 'accent' | 'secondary' | 'success' | 'warning' | 'info' }
export interface Post {
  id: string;
  author: string;
  place: string;
  time: string;
  text: string;
  group: PostGroup;
  photo?: Photo;
  likes: number;
  liked: boolean;
  comments: Comment[];
}

export interface Person { name: string; place: string; fresh: boolean }

export const people: Person[] = [
  { name: 'Grace Hopper', place: 'Elm Street', fresh: true },
  { name: 'Alan Turing', place: 'Market Square', fresh: true },
  { name: 'Katherine Johnson', place: 'Riverside', fresh: true },
  { name: 'Linus Torvalds', place: 'Hill Road', fresh: false },
  { name: 'Margaret Hamilton', place: 'Old Mill', fresh: false },
  { name: 'Hedy Lamarr', place: 'Station Lane', fresh: false },
  { name: 'Tim Berners-Lee', place: 'Park View', fresh: false },
];

export const posts: Post[] = [
  {
    id: 'p1', author: 'Grace Hopper', place: 'Elm Street', time: '12 min', group: 'following',
    text: 'The community garden has more courgettes than we can eat. Bring a bag on Saturday morning, they are free.',
    photo: { label: 'Courgettes and tomatoes in crates at the community garden', icon: 'salad', tone: 'success' },
    likes: 24, liked: false,
    comments: [
      { author: 'Alan Turing', text: 'I will come by at ten. Do you need help with the watering?', time: '8 min' },
      { author: 'Hedy Lamarr', text: 'Thank you! Last week’s were delicious.', time: '5 min' },
    ],
  },
  {
    id: 'p2', author: 'Alan Turing', place: 'Market Square', time: '1 h', group: 'following',
    text: 'Lost: a grey cat with a red collar, answers to Enigma. Last seen near the bakery. Please send a message if you see her.',
    likes: 41, liked: true,
    comments: [{ author: 'Katherine Johnson', text: 'Shared it with the Riverside group.', time: '40 min' }],
  },
  {
    id: 'p3', author: 'Katherine Johnson', place: 'Riverside', time: '3 h', group: 'nearby',
    text: 'Morning run club starts again on Monday, 7:00 at the bridge. All paces welcome, we wait for everyone.',
    photo: { label: 'Runners crossing the river bridge at sunrise', icon: 'activity', tone: 'info' },
    likes: 18, liked: false, comments: [],
  },
  {
    id: 'p4', author: 'Margaret Hamilton', place: 'Old Mill', time: 'Yesterday', group: 'nearby',
    text: 'The library repair café fixed my lamp and my toaster in one afternoon. Next one is on the 19th.',
    likes: 9, liked: false,
    comments: [{ author: 'Linus Torvalds', text: 'Do they do bicycles too?', time: 'Yesterday' }],
  },
];

/** What a refresh finds: newer posts, shown on top. */
export const incoming: Post[] = [
  {
    id: 'p0', author: 'Linus Torvalds', place: 'Hill Road', time: 'Just now', group: 'following',
    text: 'Street party on Hill Road is on for Sunday. Tables from 12, music from 3. Bring a dish to share.',
    photo: { label: 'Bunting across Hill Road', icon: 'music', tone: 'secondary' },
    likes: 0, liked: false, comments: [],
  },
];

/** The next page, shown under the first one by "Load more". */
export const older: Post[] = [
  {
    id: 'p5', author: 'Hedy Lamarr', place: 'Station Lane', time: '2 days', group: 'following',
    text: 'Does anyone have a ladder I could borrow this weekend? Happy to swap for a cake.',
    likes: 6, liked: false,
    comments: [{ author: 'Grace Hopper', text: 'Mine is in the shed, come and get it.', time: '2 days' }],
  },
  {
    id: 'p6', author: 'Tim Berners-Lee', place: 'Park View', time: '3 days', group: 'nearby',
    text: 'The new bench in the park is up. Thank you to everyone who chipped in for it.',
    photo: { label: 'A wooden bench under a tree in the park', icon: 'trees', tone: 'warning' },
    likes: 57, liked: false, comments: [],
  },
];

/** The first page again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadPosts(): Promise<Post[]> {
  return new Promise((resolve) => setTimeout(() => resolve(posts), 600));
}
/** The newest posts. The page leaves out those it has. */
export function loadNewer(): Promise<Post[]> {
  return new Promise((resolve) => setTimeout(() => resolve(incoming), 600));
}
/** The posts after the last one on the page (its id), and whether there are more. */
export function loadOlder(_last: string): Promise<{ posts: Post[]; more: boolean }> {
  return new Promise((resolve) => setTimeout(() => resolve({ posts: older, more: false }), 500));
}

/** The words under a post's comment button. */
export const commentText = (n: number) => `${n} ${n === 1 ? 'comment' : 'comments'}`;

/** A post as the page shows it: its counts as text. */
export const view = (p: Post) => ({ ...p, commentCount: commentText(p.comments.length) });

export const data = {
  me: 'Ada Lovelace',
  people,
  posts: posts.map(view),
};
export type FeedData = typeof data;
