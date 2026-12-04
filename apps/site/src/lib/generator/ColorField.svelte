<script lang="ts">
  import { isValidColor, toHexSafe } from './model';
  let { label, value, onchange, clearable = false, placeholder = 'auto' }:
    { label: string; value: string | undefined; onchange: (v: string | undefined) => void; clearable?: boolean; placeholder?: string } = $props();
  const id = `cf-${Math.random().toString(36).slice(2, 8)}`;
  let text = $state('');
  $effect(() => { text = value ?? ''; });
  const invalid = $derived(text !== '' && !isValidColor(text));
</script>

<div class="cf">
  <label for={id} class="pm-text-sm">{label}</label>
  <div class="row">
    <input type="color" aria-label="{label} picker" value={toHexSafe(value, '#888888')}
      oninput={(e) => onchange(e.currentTarget.value)} />
    <input {id} class="pm-input" data-size="sm" {placeholder} value={text} aria-invalid={invalid || undefined}
      oninput={(e) => { text = e.currentTarget.value; if (isValidColor(text)) onchange(text); }}
      onchange={(e) => { if (!e.currentTarget.value && clearable) onchange(undefined); }} spellcheck="false" />
    {#if clearable && value}
      <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label="Reset {label}" onclick={() => onchange(undefined)}>✕</button>
    {/if}
  </div>
</div>

<style>
  .cf { display: grid; gap: .3rem; }
  .row { display: flex; gap: .4rem; align-items: center; }
  input[type='color'] { inline-size: 2.25rem; block-size: 2rem; padding: 0; border: var(--pm-border-width, 1px) solid var(--pm-sf-control-border); border-radius: var(--pm-radius-sm); background: none; cursor: pointer; flex: none; }
  input[type='color']::-webkit-color-swatch-wrapper { padding: 2px; }
  input[type='color']::-webkit-color-swatch { border: 0; border-radius: calc(var(--pm-radius-sm) - 2px); }
  .pm-input { font-family: var(--pm-font-mono); }
</style>
