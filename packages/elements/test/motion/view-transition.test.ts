/** withViewTransition: the update runs once whatever happens to the animation, and its own errors reach the caller. */
import { afterEach, expect, test } from 'bun:test';
import { withViewTransition } from '../../src/motion/index';

const g = globalThis as unknown as Record<string, unknown>;
const unhandled: unknown[] = [];
const onUnhandled = (reason: unknown) => unhandled.push(reason);
process.on('unhandledRejection', onUnhandled);

/** A browser whose transitions run the update, then end as `outcome` says. */
function browser(outcome: 'played' | 'skipped' | 'no-types') {
  g.matchMedia = () => ({ matches: false });
  g.document = {
    documentElement: { getAttribute: () => null },
    startViewTransition(arg: unknown) {
      if (outcome === 'no-types' && typeof arg === 'object') throw new TypeError('not a function');
      const update = (typeof arg === 'function' ? arg : (arg as { update: () => unknown }).update) as () => unknown;
      const updateCallbackDone = Promise.resolve().then(update).then(() => undefined);
      // Skipped: the update still runs; the animation promises reject (with no reason, as browsers may report it).
      if (outcome !== 'skipped') return { updateCallbackDone, ready: updateCallbackDone, finished: updateCallbackDone };
      const lost = updateCallbackDone.then(() => Promise.reject(undefined));
      return { updateCallbackDone, ready: lost, finished: lost };
    },
  };
}
afterEach(() => { delete g.document; delete g.matchMedia; unhandled.length = 0; });

for (const outcome of ['played', 'skipped', 'no-types'] as const) {
  test(`${outcome}: the update runs exactly once and nothing is left unhandled`, async () => {
    browser(outcome);
    let runs = 0;
    await withViewTransition(() => { runs++; }, { types: ['push'] });
    await new Promise((r) => setTimeout(r, 10));
    expect(runs).toBe(1);
    expect(unhandled).toEqual([]);
  });
}

test('an error thrown by the update reaches the caller', async () => {
  browser('played');
  await expect(withViewTransition(() => { throw new Error('broken update'); })).rejects.toThrow('broken update');
});
