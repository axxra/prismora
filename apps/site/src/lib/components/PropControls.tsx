import { bindable, each } from '#lib/reactive.ts'
import type { ApiAttribute } from '#lib/api.ts'
import { controlOptions, type PlaygroundEntry } from '#lib/preview.ts'

export function PropControls(props: {
    controls: ApiAttribute[];
    entry: PlaygroundEntry;
    values: Record<string, string | boolean>;
    idPrefix?: string;
  }) {
  'use island';
  /** The playground's prop controls: a component's docs page and its full-screen preview share them. */
    
    

    const values = bindable(() => props.values);
    /** What a list or a field shows: a switch has no text. */
    const textOf = (name: string) => { const v = values.value[name]; return typeof v === 'string' ? v : ''; };
    const set = (name: string, v: string | boolean) => (values.value = { ...values.value, [name]: v });
  return (
    <>{each(props.controls, (a) => (<>{(a.type === 'enum' || props.entry.choices?.[a.name]) ? (<><div class="pm-field"><label for={`${(props.idPrefix ?? 'pg')}-${a.name}`}>{a.name}</label>
<select class="pm-select" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} data-size="sm" value={textOf(a.name)} onChange={(e) => set(a.name, e.currentTarget.value)}><option value="">{a.type === 'enum' ? 'default' : 'none'}</option>
{each(controlOptions(props.entry, a), (v) => (<><option value={v}>{v}</option></>))}</select></div></>) : (a.type === 'number') ? (<><div class="pm-field"><label for={`${(props.idPrefix ?? 'pg')}-${a.name}`}>{a.name}</label>{' '}
<input class="pm-input" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} data-size="sm" type="number" min="0" placeholder={a.default ?? 'default'} value={textOf(a.name)} onInput={(e) => set(a.name, e.currentTarget.value)} /></div></>) : (<><label class="pm-check-label"><input class="pm-checkbox" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} type="checkbox" checked={!!values.value[a.name]} onChange={(e) => set(a.name, e.currentTarget.checked)} />{' '}
{a.name}</label></>)}</>))}</>
  )
}

/** The playground's Reset: puts every prop back as the demo has it (off while nothing is changed). */
export function ResetProps(props: { changed: boolean; onReset: () => void; id?: string }) {
  return (
    <><button class="pm-button" type="button" id={props.id} data-variant="ghost" data-size="sm" disabled={!props.changed} onClick={() => props.onReset()}>Reset</button></>
  )
}
