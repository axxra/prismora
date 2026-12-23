/** A page in use: see ../in-use.ts. */
import { type ComponentType, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as wrappers from '../../src/react';
import { Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, NumberInput } from '../../src/react';
import { componentName } from '../../src/utils/names';
import { COLUMNS, type Empty, nothing, offer, ROWS } from '../in-use';

function Nothing({ tag, id, props }: Empty) {
  const Any: ComponentType<Record<string, unknown>> = Reflect.get(wrappers, componentName(tag));
  return <Any id={id} {...props} />;
}

function App() {
  const [turn, set] = useState('one');
  const [empty, show] = useState<Empty[]>([]);
  offer({ __turn: set, __nothing: (value) => show(nothing(value)) });
  return (
    <>
      <Collapsible id="open" title={turn} label="More" open={false}>Text</Collapsible>
      <Checkbox id="ticked" title={turn} checked={false}>News</Checkbox>
      <Checkbox id="unticked" title={turn} checked>Tips</Checkbox>
      <Checkbox id="held" title={turn} checked={false} onPmChange={() => {}}>Held</Checkbox>
      <CheckboxGroup id="chosen" title={turn} label="Topics" values={['news']}>
        <Choice value="news">News</Choice>
        <Choice value="tips">Tips</Choice>
      </CheckboxGroup>
      <NumberInput id="typed" title={turn} label="Seats" valueAsNumber={2} />
      <DataTable id="picked" title={turn} label="People" columns={COLUMNS} rows={ROWS} selectable selected={new Set<string>()} />
      <output id="turn">{turn}</output>
      {empty.map((e) => <Nothing key={e.id} {...e} />)}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
