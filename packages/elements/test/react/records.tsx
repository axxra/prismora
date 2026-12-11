/**
 * Second page for tests/react-wrapper.test.ts: an app that keeps one wrapper while what is inside it, or what it is
 * handed, changes with the record on screen.
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Form } from '../../src/react';
// The import an app writes: the package's own entry.
import { Button, DataTable } from '@prismora/elements/react';

/** One `<Form>`, and a native form keyed by record: React replaces the form element when the record changes. */
function Records() {
  const [customer, setCustomer] = useState('Ada');
  const [saved, setSaved] = useState<string[]>([]);
  return (
    <>
      <button id="to-bea" type="button" onClick={() => setCustomer('Bea')}>Bea</button>
      <Form id="records" onPmSubmit={(e) => setSaved((list) => [...list, String(e.detail.values.customer)])}>
        <form key={customer} id={`form-${customer}`}>
          <input name="customer" defaultValue={customer} aria-label="Customer" />
          <button type="submit">Save</button>
        </form>
      </Form>
      <output id="saved">{saved.join(',')}</output>
    </>
  );
}

const customers = { Bea: [{ id: 'bea', name: 'Bea' }], Cara: [{ id: 'cara', name: 'Cara' }] };
const columns = [{ key: 'name', label: 'Customer' }];

/**
 * A table that is handed a selection for one record and none for the next: the prop is there, then it is not.
 * The same for a boolean that was `false` and a list that is no longer passed.
 */
function Customers() {
  const [step, setStep] = useState(0);
  const who = step === 0 ? 'Bea' : 'Cara';
  return (
    <>
      <button id="to-cara" type="button" onClick={() => setStep((n) => n + 1)}>Next</button>
      <DataTable id="customers" label="Customers" selectable columns={columns} {...(step < 2 ? { rows: customers[who] } : {})} {...(step === 0 ? { selected: new Set(['bea']), columnMenu: false } : {})} />
      <Button id="released" {...(step === 0 ? { disabled: false, loading: false } : {})}>Save</Button>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<><Records /><Customers /></>);
