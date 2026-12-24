/** A page in use: see ../in-use.ts. */
import type { PmInput } from '@prismora/elements/input';
import { type ComponentType, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as wrappers from '../../src/react';
import { BlockEditor, Button, Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, Editor, Input, Menu, NumberInput, Tab, TabPanel, Tabs, Tree, TreeItem } from '../../src/react';
import { componentName } from '../../src/utils/names';
import { closed, COLUMNS, type Empty, FILES, heard, nothing, offer, ROWS, store } from '../in-use';

function Nothing({ tag, id, props }: Empty) {
  const Any: ComponentType<Record<string, unknown>> = Reflect.get(wrappers, componentName(tag));
  return <Any id={id} {...props} />;
}

function App() {
  const [turn, set] = useState('one');
  const [empty, show] = useState<Empty[]>([]);
  const [tab, setTab] = useState(1);
  const [files, setFiles] = useState(FILES);
  const [file, setFile] = useState(2);
  const field = useRef<PmInput>(null);
  offer({ __turn: set, __nothing: (value) => show(nothing(value)), __reach: () => field.current?.focus() });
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
      <Tabs id="tabs" label="Settings" selected={tab} onPmChange={(e) => { heard.push(`tabs ${e.detail.index}`); setTab(e.detail.index); }}>
        <Tab>Profile</Tab><Tab>Billing</Tab>
        <TabPanel>Ada</TabPanel><TabPanel><Input id="inside" label="VAT number" ref={field} /></TabPanel>
      </Tabs>
      <Tabs id="files" label="Files" selected={file} onPmChange={(e) => setFile(e.detail.index)} onPmClose={(e) => { e.preventDefault(); const name = e.detail.tab.textContent; setFiles((all) => all.filter((f) => f !== name)); }}>
        {files.map((f) => <Tab key={f} closable>{f}</Tab>)}
        {files.map((f) => <TabPanel key={f}>{f}</TabPanel>)}
      </Tabs>
      <Menu id="menu" onPmSelect={(e) => heard.push(`menu ${e.detail.item.textContent}`)}>
        <button type="button" role="menuitem" popoverTarget="more">Move to</button>
        <Menu id="more"><button type="button" role="menuitem">Archive</button></Menu>
      </Menu>
      <Tree id="tree" label="Files" onPmLoad={(e) => heard.push(`tree ${e.detail.value}`)}><TreeItem label="src" value="src" lazy /></Tree>
      <Button id="closed" {...closed(turn)}>Close</Button>
      <Editor id="note" title={turn} label="Note"><p key={turn}>{turn}</p></Editor>
      <Editor id="line" title={turn} label="Line">{turn}</Editor>
      <BlockEditor id="article" title={turn} label="Article" upload={store}><p key={turn}>{turn}</p></BlockEditor>
      <output id="turn">{turn}</output>
      {empty.map((e) => <Nothing key={e.id} {...e} />)}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
