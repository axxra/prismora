/**
 * The form page of tests/wrappers.test.ts in Solid, which uses the elements themselves. Solid does nothing on a form
 * reset, for its own fields either: the app cancels it and sets its signals, as the guide says.
 */
import { createSignal, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { Dynamic, render } from 'solid-js/web';
import '../../src/define';
import { type Control, CONTROLS, saved, type Values } from '../forms/controls';
import { offer } from '../forms/page';
// `<pm-input id="pm-input.readonly" readonly={props.on} />` and so on: the test writes this module from the manifest.
import { Booleans } from 'virtual:booleans';

const [on, setOn] = createSignal<boolean>();
const [state, change] = createStore<Values>(saved());
offer({ booleans: setOn, give: () => {}, lock: () => {}, state: () => state, change });

const Field = ({ name, tag, prop, props, choices }: Control) => (
  <Dynamic component={tag} name={name} label={name} {...props} {...{ get [prop]() { return state[name]; } }} onPm-change={(e: Event) => change(name, Reflect.get(e.target as Element, prop))}>
    <For each={choices?.values}>{(value) => <Dynamic component={choices!.tag} value={value}>{value}</Dynamic>}</For>
  </Dynamic>
);

render(() => (
  <>
    <form id="state" onReset={(e) => { e.preventDefault(); change(saved()); }}>
      <For each={CONTROLS}>{Field}</For>
      <button type="reset">Undo</button>
    </form>
    <Show when={on() !== undefined}><Booleans on={on()} /></Show>
  </>
), document.getElementById('root')!);
