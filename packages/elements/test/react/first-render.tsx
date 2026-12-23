/**
 * Page for tests/react-wrapper.test.ts. The wrappers import their element on the client only, so this first render
 * happens before any pm-* element is defined: the case that used to lose multi-word and object props.
 */
import { useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, DataTable, Input, Switch, Rating, Tag } from '../../src/react';

const columns = [{ key: 'id', label: 'Order' }, { key: 'total', label: 'Total', type: 'currency' }];
const rowsA = [{ id: '#1', total: 10 }, { id: '#2', total: 20 }];
const rowsB = [{ id: '#3', total: 30 }];

function managedTag(tag: HTMLElement | null) {
  if (!tag) throw new Error('a callback with cleanup should never receive null');
  return () => { document.body.dataset['released'] = 'true'; };
}
function App() {
  const [visible, show] = useState(true);
  const [step, setStep] = useState(0);
  const [, draw] = useState(0);
  // What is in the DOM after the first commit, before any element is defined (the wrappers load them in an effect).
  useLayoutEffect(() => {
    const defined = ['pm-input', 'pm-button', 'pm-switch', 'pm-data-table'].filter((t) => customElements.get(t));
    (window as unknown as { __early: unknown }).__early = { defined, html: document.getElementById('root')!.innerHTML };
    // What the script of a page template does at its start: it hides a part that the first render shows. Drawn again, it stays so.
    document.getElementById('taken')?.setAttribute('hidden', '');
    draw(1);
  }, []);
  return (
    <>
      {visible && <Tag id="managed" removable className="chip" ref={managedTag} onPmRemove={() => show(false)}>Blue</Tag>}
      <Rating id="rating" label="Rating" {...(visible ? { max: 9 } : {})} />
      <Input id="input"  label="Search" hideLabel={step < 2} iconStart="search" showCount={step === 1} minlength={2} placeholder="Find" />
      <Button id="button" iconStart="plus" variant="soft" disabled={false} onClick={() => setStep((s) => s + 1)}>Next</Button>
      <Switch id="switch" label="Email" checked={step === 1} />
      <Button id="taken" hidden={false}>New</Button>
      <DataTable id="table" label="Orders" pageSize={5} rows={step === 0 ? rowsA : rowsB} columns={step < 2 ? columns : undefined} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
