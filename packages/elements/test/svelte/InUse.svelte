<!-- A page in use: see ../in-use.ts. -->
<script lang="ts">
  import type { PmInput } from '@prismora/elements/input';
  import * as wrappers from '../../src/svelte';
  import { BlockEditor, Button, Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, Editor, Input, Menu, NumberInput, Tab, TabPanel, Tabs, Tree, TreeItem } from '../../src/svelte';
  import { componentName } from '../../src/utils/names';
  import { closed, COLUMNS, type Empty, FILES, heard, nothing, offer, ROWS, store } from '../in-use';

  let turn = $state('one');
  let empty = $state.raw<Empty[]>([]);
  let tab = $state(1);
  let files = $state(FILES);
  let file = $state(2);
  let field = $state<PmInput>();
  offer({ __turn: (to) => { turn = to; }, __nothing: (value) => { empty = nothing(value); }, __reach: () => field?.focus() });
</script>

<Collapsible id="open" title={turn} label="More" open={false}>Text</Collapsible>
<Checkbox id="ticked" title={turn} checked={false}>News</Checkbox>
<Checkbox id="unticked" title={turn} checked>Tips</Checkbox>
<CheckboxGroup id="chosen" title={turn} label="Topics" values={['news']}><Choice value="news">News</Choice><Choice value="tips">Tips</Choice></CheckboxGroup>
<NumberInput id="typed" title={turn} label="Seats" valueAsNumber={2} />
<DataTable id="picked" title={turn} label="People" columns={COLUMNS} rows={ROWS} selectable selected={new Set()} />
<Tabs id="tabs" label="Settings" selected={tab} onPmChange={(e) => { heard.push(`tabs ${e.detail.index}`); tab = e.detail.index; }}>
  <Tab>Profile</Tab><Tab>Billing</Tab>
  <TabPanel>Ada</TabPanel><TabPanel><Input id="inside" label="VAT number" bind:ref={field} /></TabPanel>
</Tabs>
<Tabs id="files" label="Files" selected={file} onPmChange={(e) => { file = e.detail.index; }} onPmClose={(e) => { e.preventDefault(); const name = e.detail.tab.textContent; files = files.filter((f) => f !== name); }}>
  {#each files as f (f)}<Tab closable>{f}</Tab>{/each}
  {#each files as f (f)}<TabPanel>{f}</TabPanel>{/each}
</Tabs>
<Menu id="menu" onPmSelect={(e) => { heard.push(`menu ${e.detail.item.textContent}`); }}>
  <button type="button" role="menuitem" popovertarget="more">Move to</button>
  <Menu id="more"><button type="button" role="menuitem">Archive</button></Menu>
</Menu>
<Tree id="tree" label="Files" onPmLoad={(e) => { heard.push(`tree ${e.detail.value}`); }}><TreeItem label="src" value="src" lazy /></Tree>
<Button id="closed" {...closed(turn)}>Close</Button>
<Editor id="note" title={turn} label="Note">{#key turn}<p>{turn}</p>{/key}</Editor>
<Editor id="line" title={turn} label="Line">{turn}</Editor>
<BlockEditor id="article" title={turn} label="Article" upload={store}>{#key turn}<p>{turn}</p>{/key}</BlockEditor>
<output id="turn">{turn}</output>
{#each empty as e (e.id)}
  {@const Any = Reflect.get(wrappers, componentName(e.tag))}
  <Any id={e.id} {...e.props} />
{/each}
