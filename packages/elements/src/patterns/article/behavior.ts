/**
 * Behaviour of the article page: the table of contents marks the section being read, a bar shows how much has been
 * read, the post can be liked and its link copied, and the subscribe form is checked.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`.
 * In a real site liking and subscribing are requests to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmToggle } from '../../components/toggle-group';
import type { PmResult } from '../../components/result';
import type { PmProgress } from '../../components/progress';
import type { PmInput } from '../../components/input';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import { followHeadings, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';
import { type ArticleData, subscribe } from './data';

export function setup(root: HTMLElement, data: ArticleData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);

  /* ---- Table of contents and reading progress follow the scroll position ---- */
  // The section being read: the last heading scrolled up to where its link lands.
  const stopFollowing = followHeadings(ref('toc'));
  const body = ref('body');
  const progress = ref<PmProgress>('progress');
  const follow = () => {
    const box = body.getBoundingClientRect();
    const read = Math.max(0, Math.min(1, (innerHeight * 0.5 - box.top) / Math.max(1, box.height)));
    progress.value = Math.round(read * 100);
  };
  // Capture, so it also follows a scrolling container the page may sit in.
  document.addEventListener('scroll', follow, { passive: true, capture: true, signal: off.signal });
  addEventListener('resize', follow, on);
  follow();

  /* ---- Like and share ---- */
  const like = ref<PmToggle>('like');
  like.addEventListener('pm-change', () => { ref('likes').textContent = `${data.post.likes + (like.pressed ? 1 : 0)}`; }, on);
  const share = ref<PmCopyButton>('share');
  share.value = location.href;
  share.addEventListener('pm-copy', () => toast({ title: 'Link copied', id: 'copied' }), on);

  /* ---- Subscribe ---- */
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  const done = ref<PmResult>('done');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    const sent = await request(() => subscribe(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    done.description = `The next post goes to ${address}.`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  return () => { stopFollowing(); off.abort(); };
}
