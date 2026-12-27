/**
 * The fields of tests/wrappers.test.ts with a model in Solid, each with a second one inside. Solid uses the elements
 * themselves: the app reads the field in its own listener, and leaves out the event of a field inside.
 */
import { For, onMount } from 'solid-js';
import { Dynamic, render } from 'solid-js/web';
import '../../src/define';
import { idOf, MODELS, ready, take } from '../forms/models';

const listener = (id: string, prop: string) => (e: Event & { currentTarget: Element }) => { if (e.target === e.currentTarget) take(id, Reflect.get(e.currentTarget, prop)); };

const root = document.getElementById('root');
if (root) render(() => {
  onMount(ready);
  return (
    <For each={MODELS}>{(model) => {
      const [outer, inner] = [idOf(model, 'outer'), idOf(model, 'inner')];
      const on = (id: string) => ({ [`on:${model.event}`]: listener(id, model.prop) });
      return <Dynamic component={model.tag} id={outer} {...on(outer)}><Dynamic component={model.tag} id={inner} {...on(inner)} /></Dynamic>;
    }}</For>
  );
}, root);
