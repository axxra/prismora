<!-- A page in use: see ../in-use.ts. -->
<script lang="ts">
  import * as wrappers from '../../src/svelte';
  import { Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, NumberInput } from '../../src/svelte';
  import { componentName } from '../../src/utils/names';
  import { COLUMNS, type Empty, nothing, offer, ROWS } from '../in-use';

  let turn = $state('one');
  let empty = $state.raw<Empty[]>([]);
  offer({ __turn: (to) => { turn = to; }, __nothing: (value) => { empty = nothing(value); } });
</script>

<Collapsible id="open" title={turn} label="More" open={false}>Text</Collapsible>
<Checkbox id="ticked" title={turn} checked={false}>News</Checkbox>
<Checkbox id="unticked" title={turn} checked>Tips</Checkbox>
<CheckboxGroup id="chosen" title={turn} label="Topics" values={['news']}><Choice value="news">News</Choice><Choice value="tips">Tips</Choice></CheckboxGroup>
<NumberInput id="typed" title={turn} label="Seats" valueAsNumber={2} />
<DataTable id="picked" title={turn} label="People" columns={COLUMNS} rows={ROWS} selectable selected={new Set()} />
<output id="turn">{turn}</output>
{#each empty as e (e.id)}
  {@const Any = Reflect.get(wrappers, componentName(e.tag))}
  <Any id={e.id} {...e.props} />
{/each}
