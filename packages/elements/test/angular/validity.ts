/**
 * What a form of Angular knows of its fields, for tests/wrappers.test.ts: `all` has every control that can be `required`,
 * with nothing in it, and next to them what native fields say. Below it, fields whose value the form takes when they are
 * left, and two fields of Signal Forms.
 */
import '@angular/compiler';
import { Component, CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection, signal, ViewChild } from '@angular/core';
import { FormsModule, type NgForm } from '@angular/forms';
import { form, FormField } from '@angular/forms/signals';
import { bootstrapApplication } from '@angular/platform-browser';
import manifest from '../../components.json';
import '../../src/define';
import { PRISMORA_FORMS } from '../../src/angular';
import { type Control, CONTROLS, forms } from '../forms/controls';

const requirable = new Set(manifest.components.filter((c) => c.attributes.some((a) => a.name === 'required')).map((c) => c.tag));
/** The accessors speak of `value` and `checked`. A box that a person leaves empty is another test's. */
const REQUIRED = CONTROLS.filter((c) => requirable.has(c.tag) && c.entered && (c.prop === 'value' || c.prop === 'checked'));
const field = ({ name, tag, props = {}, choices }: Control) =>
  `<${tag} label="${name}" name="${name}" ${Object.keys(props).map((p) => `[${p}]="props.${name}.${p}"`).join(' ')} required ngModel>${choices?.values.map((v) => `<${choices.tag} value="${v}">${v}</${choices.tag}>`).join('') ?? ''}</${tag}>`;

@Component({
  selector: 'app-forms',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [FormsModule, FormField, ...PRISMORA_FORMS],
  template: `
    <form id="all" #all="ngForm">${REQUIRED.map(field).join('')}
      <input type="checkbox" name="native-agree" aria-label="native" required ngModel>
      <input type="number" name="native-seats" aria-label="native" [max]="most()" [ngModel]="99">
      <pm-number-input name="seats" label="Seats" [max]="most()" [ngModel]="99"></pm-number-input>
      <pm-input name="mail" label="Mail" type="email" ngModel="ada"></pm-input>
      <pm-input name="told" label="Told" required ngModel #told="ngModel" [error]="told.invalid ? 'Tell us your name' : ''"></pm-input>
    </form>
    <output id="valid">{{ all.valid }}</output>
    <form #late="ngForm">
      <pm-number-input id="late" name="late" label="Late" [max]="5" [ngModel]="99" [ngModelOptions]="{ updateOn: 'blur' }"></pm-number-input>
      <input id="native-late" type="number" name="native-late" aria-label="native" [max]="5" [ngModel]="99" [ngModelOptions]="{ updateOn: 'blur' }">
    </form>
    <pm-input id="signal-name" label="Name" required [formField]="fields.name"></pm-input>
    <pm-checkbox id="signal-news" required [formField]="fields.news">News</pm-checkbox>`,
})
class Validity {
  readonly props = Object.fromEntries(REQUIRED.map((c) => [c.name, c.props]));
  readonly most = signal(5);
  readonly model = signal({ name: 'Ada', news: false });
  readonly fields = form(this.model);
  @ViewChild('all') all: NgForm | undefined;
  @ViewChild('late') late: NgForm | undefined;
}

const page: Validity | undefined = (await bootstrapApplication(Validity, { providers: [provideZonelessChangeDetection()] })).components[0]?.instance;
const kinds = (errors: { kind: string }[] = []) => errors.map(({ kind }) => kind);
const checks = {
  required: REQUIRED.map((c) => c.name),
  errors: () => Object.fromEntries(Object.entries(page?.all?.controls ?? {}).filter(([, control]) => control.errors).map(([name, control]) => [name, control.errors])),
  late: () => Object.values(page?.late?.controls ?? {}).map(({ value, valid }): [number, boolean] => [Number(value), valid]),
  most: (value: number): void => { page?.most.set(value); },
  signals: () => ({ ...page?.model(), wrong: [kinds(page?.fields.name().errors()), kinds(page?.fields.news().errors())] }),
};
declare global { interface Window { checks: typeof checks } }
Object.assign(window, { checks, forms });
