import { bindable, each } from '#lib/reactive.ts'
import type { ApiAttribute } from '#lib/api.ts'
import { controlOptions } from '#lib/preview.ts'

export function PropControls(props: {
    controls: ApiAttribute[];
    entry: { playground?: readonly string[]; choices?: Record<string, readonly string[]> };
    values: Record<string, string | boolean>;
    idPrefix?: string;
  }) {
  'use island';
  /** The playground's prop controls: a component's docs page and its full-screen preview share them. */
    
    

    const values = bindable(() => props.values);
    const set = (name: string, v: string | boolean) => (values.value = { ...values.value, [name]: v });
  return (
    <>{each(props.controls, (a) => (<>{(a.type === 'enum' || props.entry.choices?.[a.name]) ? (<><div class="pm-field"><label for={`${(props.idPrefix ?? 'pg')}-${a.name}`}>{a.name}</label>
<select class="pm-select" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} data-size="sm" value={(values.value[a.name] as string) ?? ''} onChange={(e) => set(a.name, (e.currentTarget as HTMLInputElement).value)}><option value="">{a.type === 'enum' ? 'default' : 'none'}</option>
{each(controlOptions(props.entry, a), (v) => (<><option value={v}>{v}</option></>))}</select></div></>) : (a.type === 'number') ? (<><div class="pm-field"><label for={`${(props.idPrefix ?? 'pg')}-${a.name}`}>{a.name}</label>{' '}
<input class="pm-input" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} data-size="sm" type="number" min="0" placeholder={a.default ?? 'default'} value={(values.value[a.name] as string) ?? ''} onInput={(e) => set(a.name, (e.currentTarget as HTMLInputElement).value)} /></div></>) : (<><label class="pm-check-label"><input class="pm-checkbox" id={`${(props.idPrefix ?? 'pg')}-${a.name}`} type="checkbox" checked={!!values.value[a.name]} onChange={(e) => set(a.name, (e.currentTarget as HTMLInputElement).checked)} />{' '}
{a.name}</label></>)}</>))}</>
  )
}

/** The playground's Reset: puts every prop back as the demo has it (off while nothing is changed). */
export function ResetProps(props: { changed: boolean; onReset: () => void; id?: string }) {
  return (
    <><button class="pm-button" type="button" id={props.id} data-variant="ghost" data-size="sm" disabled={!props.changed} onClick={() => props.onReset()}>Reset</button></>
  )
}
