/**
 * The form page of tests/wrappers.test.ts in Angular, compiled in the browser: `record` is a reactive form whose controls
 * go back to the record, `state` a template-driven one with `[(ngModel)]`.
 */
import '@angular/compiler';
import { Component, CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import '../../src/define';
import { PRISMORA_FORMS } from '../../src/angular';
import { BOOLEANS } from '../forms/booleans';
import { type Control, CONTROLS, saved, type Values } from '../forms/controls';
import { offer } from '../forms/page';

/** The accessors speak of `value` and `checked`: a list is the text of its values there. */
const FIELDS = CONTROLS.filter((c) => c.prop !== 'files' && c.prop !== 'strokes');
const model = (values: Values): Values => Object.fromEntries(FIELDS.map((c) => [c.name, Array.isArray(values[c.name]) ? String(values[c.name]) : values[c.name] ?? null]));
const lists = (state: Values): Values => Object.fromEntries(Object.entries(state).map(([name, v]) => [name, typeof v === 'string' && FIELDS.some((c) => c.name === name && c.prop === 'values') ? v.split(',') : v]));
const field = ({ name, tag, props = {}, choices }: Control, bind: string) =>
  `<${tag} label="${name}" name="${name}" ${Object.keys(props).map((p) => `[${p}]="props.${name}.${p}"`).join(' ')} ${bind}>${choices?.values.map((v) => `<${choices.tag} value="${v}">${v}</${choices.tag}>`).join('') ?? ''}</${tag}>`;

@Component({
  selector: 'app-forms',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [FormsModule, ReactiveFormsModule, ...PRISMORA_FORMS],
  template: `
    <form id="record" [formGroup]="record">${FIELDS.map((c) => field(c, `formControlName="${c.name}"`)).join('')}<button type="reset">Undo</button></form>
    <form id="state">${FIELDS.map((c) => field(c, `[ngModel]="state().${c.name}" (ngModelChange)="set('${c.name}', $event)"`)).join('')}<input name="native" aria-label="native" [ngModel]="state().native" (ngModelChange)="set('native', $event)"><button type="reset">Undo</button></form>
    @if (on() !== undefined) {${BOOLEANS.filter((b) => b.prop !== 'once').map((b) => `<${b.tag} id="${b.id}" [${b.prop}]="on()"></${b.tag}>`).join('')}}`,
})
class Forms {
  readonly props = Object.fromEntries(FIELDS.map((c) => [c.name, c.props]));
  readonly on = signal<boolean | undefined>(undefined);
  readonly state = signal<Values>({ ...model(saved()), native: 'Ada' });
  readonly record = new FormGroup(Object.fromEntries(FIELDS.map((c) => [c.name, new FormControl(model(saved())[c.name], { nonNullable: true })])));
  constructor() {
    offer({
      booleans: (v) => this.on.set(v),
      give: (r) => this.record.reset(model(r)),
      lock: () => {},
      state: () => lists(this.state()),
      change: (values) => this.state.update((all) => ({ ...all, ...values, ...model({ ...all, ...values }) })),
    });
    Object.assign(window, { record: () => this.record.getRawValue() });
  }
  set(name: string, value: unknown) { this.state.update((all) => ({ ...all, [name]: value })); }
}

await bootstrapApplication(Forms, { providers: [provideZonelessChangeDetection()] });
