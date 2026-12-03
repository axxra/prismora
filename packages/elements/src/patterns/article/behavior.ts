/**
 * Behaviour of the article page: the table of contents marks the section being read, a bar shows how much has been
 * read, the post can be liked and its link copied, and the subscribe form is checked.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`.
 * In a real site liking and subscribing are requests to your server.
 */
import { toast } from '../../toast';
import type { ArticleData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: ArticleData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;

  /* ---- Table of contents and reading progress follow the scroll position ---- */
  const body = ref('body');
  const links = [...ref('toc').querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const headings = data.sections.map((section) => body.querySelector<HTMLElement>(`#${section.id}`));
  const progress = ref<HTMLElement & { value: number }>('progress');
  const follow = () => {
    const box = body.getBoundingClientRect();
    const read = Math.max(0, Math.min(1, (innerHeight * 0.5 - box.top) / Math.max(1, box.height)));
    progress.value = Math.round(read * 100);
    // The section being read is the last heading above the upper third of the screen.
    let current = 0;
    headings.forEach((heading, i) => { if (heading && heading.getBoundingClientRect().top < innerHeight / 3) current = i; });
    links.forEach((link, i) => { if (i === current) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current'); });
  };
  // Capture, so it also follows a scrolling container the page may sit in.
  document.addEventListener('scroll', follow, { passive: true, capture: true, signal: off.signal });
  addEventListener('resize', follow, on);
  follow();

  /* ---- Like and share ---- */
  const like = ref<HTMLElement & { pressed: boolean }>('like');
  like.addEventListener('pm-change', () => { ref('likes').textContent = `${data.post.likes + (like.pressed ? 1 : 0)}`; }, on);
  const share = ref<HTMLElement & { value: string }>('share');
  share.value = location.href;
  share.addEventListener('pm-copy', () => toast({ title: 'Link copied', id: 'copied' }), on);

  /* ---- Subscribe ---- */
  const email = ref<Field>('email');
  const form = ref<HTMLFormElement>('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    (ref('done') as HTMLElement & { description?: string }).description = `The next post goes to ${address}.`;
    form.hidden = true;
    ref('done').hidden = false;
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  return () => off.abort();
}
