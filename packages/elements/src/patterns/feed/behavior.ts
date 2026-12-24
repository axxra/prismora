/**
 * Behaviour of the neighbourhood feed: For you / Following and a person's posts narrow the feed; likes count; comments
 * open in a sheet and take replies; a new post is written in a sheet; pulling down (or Refresh) brings newer posts and
 * "Load more" the next page; the empty and error states have their way back.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real app, posting, liking, replying and loading are requests to your server.
 */
import type { PmTextarea } from '../../components/textarea';
import type { PmSegmented } from '../../components/segmented';
import type { PmPullRefresh } from '../../components/pull-refresh';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { type Comment, type FeedData, type Post, commentText, loadNewer, loadOlder, loadPosts } from './data';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

type Toggle = HTMLElement & { pressed: boolean };

export function setup(root: HTMLElement, data: FeedData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  const list = ref('posts');
  const view = ref<PmSegmented>('view');
  const posts = new Map<string, Post>();
  let person = '';
  let serial = 0;
  let open = '';

  const make = (tag: string, props: Record<string, unknown> = {}, className = '', children: (Node | string)[] = []) => {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };
  /** Keep a copy of each post, whose likes and comments change here. */
  const keep = (list: Post[]) => list.map((p) => { const own = structuredClone(p); posts.set(own.id, own); return own; });
  keep(data.posts);
  /** The same card the page draws for a post, for posts that arrive later. */
  const card = (p: Post) => {
    const like = make('pm-toggle', { size: 'sm', variant: 'ghost', pressed: p.liked }, '', [
      make('pm-icon', { name: 'heart' }), make('span', { textContent: String(p.likes) }), make('span', { textContent: ' likes' }, 'pm-visually-hidden'),
    ]);
    like.setAttribute('data-like', '');
    const comments = make('pm-button', { variant: 'ghost', tone: 'neutral', size: 'sm', textContent: commentText(p.comments.length) });
    comments.setAttribute('icon-start', 'message-circle');
    comments.dataset['action'] = 'comments';
    comments.dataset['comments'] = '';
    const share = make('pm-share-button');
    for (const [k, v] of Object.entries({ variant: 'ghost', size: 'sm', 'icon-only': '', label: `Share the post by ${p.author}`, 'share-title': `Post by ${p.author}`, text: p.text })) share.setAttribute(k, v);
    const body: Node[] = [
      make('div', {}, 'pm-cluster pm-gap-3', [
        make('pm-avatar', { name: p.author, size: 'sm' }),
        make('span', {}, 'pm-stack pm-gap-0 pm-grow', [make('strong', { textContent: p.author }), make('span', { textContent: `${p.place} · ${p.time}` }, 'pm-text-xs pm-muted')]),
      ]),
      make('p', { textContent: p.text }),
    ];
    if (p.photo) {
      const art = make('div', {}, 'pm-art', [make('pm-icon', { name: p.photo.icon })]);
      Object.assign(art.dataset, { size: 'cover', tone: p.photo.tone });
      art.setAttribute('role', 'img');
      art.setAttribute('aria-label', p.photo.label);
      body.push(art);
    }
    body.push(make('div', {}, 'pm-cluster pm-gap-2', [like, comments, make('span', {}, 'pm-spacer'), share]));
    const article = make('article', {}, 'pm-stack pm-gap-3', body);
    article.setAttribute('aria-label', `Post by ${p.author}`);
    const el = make('pm-card', {}, '', [article]);
    Object.assign(el.dataset, { post: p.id, author: p.author, group: p.group });
    return el;
  };

  /* ---- Which posts show: the view, then one person ---- */
  const paint = () => {
    let shown = 0;
    for (const el of list.querySelectorAll<HTMLElement>('[data-post]')) {
      el.hidden = (view.value === 'following' && el.dataset['group'] !== 'following') || (!!person && el.dataset['author'] !== person);
      if (!el.hidden) shown++;
    }
    for (const t of root.querySelectorAll<Toggle & { dataset: DOMStringMap }>('[data-person]')) t.pressed = t.dataset['person'] === person;
    ref('person-filter').hidden = !person;
    ref('person-name').textContent = person;
    if (region.dataset['state'] === 'ready' || region.dataset['state'] === 'empty') region.dataset['state'] = shown ? 'ready' : 'empty';
  };
  view.addEventListener('pm-change', paint, on);
  root.addEventListener('pm-change', (e) => {
    const t = closestTarget<Toggle>(e, '[data-person]');
    if (t) { person = t.pressed ? t.dataset['person'] ?? '' : ''; paint(); return; }
    const like = closestTarget<Toggle>(e, '[data-like]');
    if (!like) return;
    const p = posts.get(like.closest<HTMLElement>('[data-post]')?.dataset['post'] ?? '');
    if (!p) return;
    p.liked = like.pressed;
    p.likes += like.pressed ? 1 : -1;
    part(like, 'span').textContent = String(p.likes);
  }, on);

  /* ---- Comments: a sheet with the post's comments and a reply field ---- */
  const sheet = ref<PmDialog>('comments');
  const thread = ref<PmList>('thread');
  const reply = ref<PmInput>('reply');
  const commentRow = ({ author, text, time }: Comment) => make('pm-list-item', { heading: author, description: text }, '', [
    make('pm-avatar', { name: author, size: 'sm', slot: 'start' }),
    make('span', { textContent: time, slot: 'end' }, 'pm-text-xs pm-muted'),
  ]);
  const showComments = (id: string) => {
    const p = posts.get(id);
    if (!p) return;
    if (open !== id) Object.assign(reply, { value: '', error: '' });
    open = id;
    sheet.setAttribute('heading', `Comments on ${p.author}’s post`);
    thread.replaceChildren(...p.comments.map(commentRow));
    thread.hidden = !p.comments.length;
    ref('no-comments').hidden = !!p.comments.length;
    void sheet.show();
  };
  const sendReply = () => {
    const text = reply.value.trim();
    reply.error = text ? '' : 'Write a comment first.';
    if (!text) { reply.focus(); return; }
    const p = posts.get(open);
    if (!p) return;
    const comment = { author: data.me, text, time: 'Just now' };
    p.comments.push(comment);
    thread.append(commentRow(comment));
    thread.hidden = false;
    ref('no-comments').hidden = true;
    reply.value = '';
    part<HTMLElement>(list, `[data-post="${open}"] [data-comments]`).textContent = commentText(p.comments.length);
  };
  ref<HTMLFormElement>('reply-form').addEventListener('submit', (e) => { e.preventDefault(); sendReply(); }, on);

  /* ---- A new post ---- */
  const compose = ref<PmDialog>('compose');
  const draft = ref<PmTextarea>('draft');
  const publish = () => {
    const text = draft.value.trim();
    draft.error = text.length >= 3 ? '' : 'Write a few words first.';
    if (draft.error) { draft.focus(); return; }
    const p: Post = { id: `new-${++serial}`, author: data.me, place: 'Your street', time: 'Just now', group: 'following', text, likes: 0, liked: false, comments: [] };
    posts.set(p.id, p);
    list.prepend(card(p));
    draft.value = '';
    void compose.close();
    person = '';
    if (region.dataset['state'] !== 'ready') region.dataset['state'] = 'ready';
    paint();
    toast({ title: 'Posted to your neighbourhood', tone: 'success' });
  };
  ref<HTMLFormElement>('compose-form').addEventListener('submit', (e) => { e.preventDefault(); publish(); }, on);

  /* ---- Newer posts (pull down or Refresh) and older ones (Load more) ---- */
  const retry = async () => {
    const answer = await request(loadPosts, { region, signal: off.signal });
    if (!answer.ok) return;
    posts.clear();
    list.replaceChildren(...keep(answer.value).map(card));
    paint();
  };
  /** Say that a request failed. One without an error was not sent, as the same one is on its way (the button, then a pull), or the page is gone. */
  const missed = (answer: { error?: unknown }, title: string) => { if ('error' in answer) toast({ title, description: 'Check your connection and try again.', tone: 'danger', id: 'missed' }); };
  const refresh = async () => {
    const answer = await request(loadNewer, { button: ref<PmButton>('refresh'), signal: off.signal });
    if (!answer.ok) { missed(answer, 'New posts could not be loaded'); return; }
    const found = keep(answer.value.filter((p) => !posts.has(p.id)));
    if (!found.length) { toast({ title: 'You are up to date', tone: 'neutral' }); return; }
    list.prepend(...found.map(card));
    paint();
    toast({ title: `${found.length} new ${found.length === 1 ? 'post' : 'posts'}`, tone: 'info' });
  };
  ref<PmPullRefresh>('pull').addEventListener('pm-refresh', (e) => e.detail.waitUntil(refresh()), on);
  const more = async () => {
    const button = ref<PmButton>('more');
    const last = [...list.querySelectorAll<HTMLElement>('[data-post]')].at(-1)?.dataset['post'] ?? '';
    const answer = await request(() => loadOlder(last), { button, signal: off.signal });
    if (!answer.ok) { missed(answer, 'Older posts could not be loaded'); return; }
    const cards = keep(answer.value.posts).map(card);
    list.append(...cards);
    // The button goes with the last page: the first of the new posts is what the person asked for.
    keepFocus(() => { button.hidden = !answer.value.more; ref('end').hidden = answer.value.more; paint(); }, () => cards.find((c) => !c.hidden) ?? ref('end'));
  };

  const actions: Record<string, (el: HTMLElement) => void> = {
    comments: (el) => showComments(el.closest<HTMLElement>('[data-post]')?.dataset['post'] ?? ''),
    'close-comments': () => void sheet.close(),
    reply: sendReply,
    compose: () => void compose.show(),
    'cancel-compose': () => void compose.close(),
    publish,
    refresh: () => void refresh(),
    more: () => void more(),
    everyone: () => { person = ''; paint(); },
    'for-you': () => { view.value = 'all'; person = ''; region.dataset['state'] = 'ready'; paint(); },
    retry: () => void retry(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  return () => off.abort();
}
