/**
 * The form page of tests/react-wrapper.test.ts: rendered to HTML by the test, as a server sends it, and hydrated in the
 * browser from the same module. Every form control stands in two forms with an action: one shows a record and listens
 * to nothing (`value={user.name}`), one holds the values in the app's state. React resets a form after its action.
 */
import { type ComponentType, createElement, Suspense, use, useActionState, useEffect, useState, useTransition } from 'react';
import * as wrappers from '../../src/react';
import { componentName } from '../../src/utils/names';
import { BOOLEANS } from '../forms/booleans';
import { CONTROLS, entered, saved, type Values } from '../forms/controls';

declare global {
  interface Window { saves: string[][]; answer: () => void; booleans: (on: boolean) => void }
}

const { Checkbox, Input, NumberInput, Textarea } = wrappers;
const SAVED = saved();
const wrapper = (tag: string) => Reflect.get(wrappers, componentName(tag)) as ComponentType<Record<string, unknown>>;
/** The request and its answer. */
async function send(data: FormData): Promise<void> {
  window.saves.push(window.forms.entries(data));
  await new Promise((answer) => setTimeout(answer, 20));
}

function Fields({ values, change }: { values: Values; change?: (name: string, value: unknown) => void }) {
  return CONTROLS.map(({ name, tag, prop, props, choices }) => {
    const Field = wrapper(tag);
    const listen = change ? { onPmChange: (e: Event) => change(name, Reflect.get(e.target as Element, prop)) } : {};
    return (
      <Field key={name} name={name} label={name} {...props} {...{ [prop]: values[name] }} {...listen}>
        {choices?.values.map((value) => createElement(wrapper(choices.tag), { key: value, value }, value))}
      </Field>
    );
  });
}

/** The page of a server: it is given the record, and after a save the record that was saved. */
function RecordForm() {
  const [record, save] = useActionState(async (_: Values, data: FormData) => { await send(data); return entered(); }, SAVED);
  return (
    <form id="record" action={save}>
      <Fields values={record} />
      <input name="native" aria-label="native" defaultValue={String(record['input'])} />
      <button type="submit">Save</button>
      <button type="reset">Undo</button>
    </form>
  );
}

/** The app's own state: every control reports to it and shows it. */
function StateForm() {
  const [state, setState] = useState(saved);
  return (
    <form id="state" action={send}>
      <Fields values={state} change={(name, value) => setState((all) => ({ ...all, [name]: value }))} />
      <input name="native" aria-label="native" value={String(state['input'])} onChange={(e) => setState((all) => ({ ...all, input: e.target.value }))} />
      <button type="submit">Save</button>
      <button type="reset">Undo</button>
      <output>{String(state['input'])}</output>
    </form>
  );
}

/** A form in steps: the fields of the second step come with the answer to the first, when React resets the form. */
function Steps() {
  const [step, next] = useActionState(async (n: number) => n + 1, 1);
  return (
    <form id="steps" action={next}>
      {step === 1 ? <Input key="first" name="first" label="Name" /> : (
        <>
          <Input key="second" name="second" label="Address" value="1 Main Street" />
          <Checkbox key="news" name="news" checked>News</Checkbox>
        </>
      )}
      <button type="submit">Next</button>
    </form>
  );
}

/** A field that stays while the record changes, from one that has a note to one that has none. */
function Note() {
  const [record, setRecord] = useState<{ value?: string }>({ value: 'one' });
  return (
    <form id="note">
      <Input name="note" label="Note" {...record} />
      <Input name="nothing" label="No value given" />
      <button type="button" onClick={() => setRecord({})}>Next record</button>
    </form>
  );
}

const STARTS = { value: 'defaultValue', checked: 'defaultChecked' } as const;
/** Fields that are given a start and hold their value themselves. */
function StartForm() {
  const [title, setTitle] = useState('one');
  return (
    <form id="start">
      {CONTROLS.map(({ name, tag, prop, props, choices }) => {
        if (prop !== 'value' && prop !== 'checked') return null;
        return createElement(wrapper(tag), { key: name, name, label: name, title, ...props, [STARTS[prop]]: SAVED[name] },
          choices?.values.map((value) => createElement(wrapper(choices.tag), { key: value, value }, value)));
      })}
      <input name="native" aria-label="native" defaultValue="Ada" />
      <button type="button" onClick={() => setTitle('two')}>Change</button>
      <button type="reset">Undo</button>
      <output>{title}</output>
    </form>
  );
}

/** An app that does not take everything a person enters. React's own fields stand beside ours. */
function Refusing() {
  const [digits, setDigits] = useState('123');
  const [short, setShort] = useState('');
  const [price, setPrice] = useState(1);
  return (
    <form id="refusing">
      <Input name="digits" label="Digits" value={digits} onPmInput={(e) => setDigits(e.detail.value.replace(/\D/g, ''))} />
      <input name="digits-native" aria-label="Digits" value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, ''))} />
      <Textarea name="short" label="Up to five" value={short} onPmInput={(e) => setShort(e.detail.value.slice(0, 5))} />
      <NumberInput name="price" label="Price" value={`${price}`} onPmInput={(e) => setPrice(Number(e.detail.value))} />
      <Checkbox name="agree" checked={false} onPmChange={() => {}}>Agree</Checkbox>
      <input type="checkbox" name="agree-native" aria-label="Agree" checked={false} onChange={() => {}} />
      <output>{JSON.stringify({ digits, short, price })}</output>
    </form>
  );
}

const { promise: orders, resolve: answer } = Promise.withResolvers<string>();
Object.assign(globalThis, { answer: () => answer('two orders') });
const Orders = ({ of }: { of: string }) => <p>{of === 'Bob' ? use(orders) : 'one order'}</p>;

/** Opening the next customer waits for their orders in a transition: the first one stays on the screen, and in use. */
function Customers() {
  const [customer, setCustomer] = useState('Ada');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [waiting, startTransition] = useTransition();
  return (
    <form id="customers" data-waiting={waiting}>
      <Input name="customer" label="Note" value={notes[customer] ?? customer} onPmInput={(e) => setNotes((all) => ({ ...all, [customer]: e.detail.value }))} />
      <button type="button" onClick={() => startTransition(() => setCustomer('Bob'))}>Next customer</button>
      <Suspense><Orders of={customer} /></Suspense>
      <output>{JSON.stringify(notes)}</output>
    </form>
  );
}

export const Booleans = ({ on }: { on: boolean }) => BOOLEANS.map((b) => createElement(wrapper(b.tag), { key: b.id, id: b.id, [b.prop]: on }));

export function Forms() {
  const [visit, setVisit] = useState(0);
  const [on, setOn] = useState<boolean>();
  useEffect(() => { window.booleans = setOn; }, []);
  return (
    <>
      <button id="again" type="button" onClick={() => setVisit((n) => n + 1)}>Open again</button>
      <div key={visit}><RecordForm /><StateForm /><StartForm /><Refusing /><Steps /><Note /></div>
      <Customers />
      {on !== undefined && <Booleans on={on} />}
    </>
  );
}
