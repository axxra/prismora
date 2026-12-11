/**
 * Second page for tests/react-wrapper.test.ts: an app that keeps one wrapper while what is inside it, or what it is
 * handed, changes with the record on screen.
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Form } from '../../src/react';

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

createRoot(document.getElementById('root')!).render(<Records />);
