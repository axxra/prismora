<script lang="ts">
  /** The playground's prop controls: a component's docs page and its full-screen preview share them. */
  import type { ApiAttribute } from '#lib/api.ts';
  import { controlOptions } from '#lib/preview.ts';

  let { controls, entry, values = $bindable(), idPrefix = 'pg' }: {
    controls: ApiAttribute[];
    entry: { playground?: readonly string[]; choices?: Record<string, readonly string[]> };
    values: Record<string, string | boolean>;
    idPrefix?: string;
  } = $props();
  const set = (name: string, v: string | boolean) => (values = { ...values, [name]: v });
</script>

{#each controls as a}
  {#if a.type === 'enum' || entry.choices?.[a.name]}
    <div class="pm-field">
      <label for="{idPrefix}-{a.name}">{a.name}</label>
      <select id="{idPrefix}-{a.name}" class="pm-select" data-size="sm" value={(values[a.name] as string) ?? ''} onchange={(e) => set(a.name, e.currentTarget.value)}>
        <option value="">{a.type === 'enum' ? 'default' : 'none'}</option>
        {#each controlOptions(entry, a) as v}<option value={v}>{v}</option>{/each}
      </select>
    </div>
  {:else if a.type === 'number'}
    <div class="pm-field">
      <label for="{idPrefix}-{a.name}">{a.name}</label>
      <input id="{idPrefix}-{a.name}" class="pm-input" data-size="sm" type="number" min="0" placeholder={a.default ?? 'default'} value={(values[a.name] as string) ?? ''} oninput={(e) => set(a.name, e.currentTarget.value)} />
    </div>
  {:else}
    <label class="pm-check-label">
      <input id="{idPrefix}-{a.name}" type="checkbox" class="pm-checkbox" checked={!!values[a.name]} onchange={(e) => set(a.name, e.currentTarget.checked)} />
      {a.name}
    </label>
  {/if}
{/each}
