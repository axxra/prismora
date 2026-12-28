/** The fields of tests/wrappers.test.ts with a model in Angular, each with a second one inside. */
import '@angular/compiler';
import { Component, CUSTOM_ELEMENTS_SCHEMA, provideZonelessChangeDetection } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { PRISMORA_FORMS } from '../../src/angular';
import '../../src/define';
import { idOf, type Model, MODELS, ready, take } from '../forms/models';

const field = (model: Model, place: 'outer' | 'inner', inside = ''): string => {
  const id = idOf(model, place);
  return `<${model.tag} id="${id}" ngModel (ngModelChange)="take('${id}', $event)" [ngModelOptions]="{ standalone: true }">${inside}</${model.tag}>`;
};

@Component({
  selector: 'app-forms',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [FormsModule, ...PRISMORA_FORMS],
  template: MODELS.map((model) => field(model, 'outer', field(model, 'inner'))).join(''),
})
class Models { take = take; }

// A template-driven form gives its fields their first value a step after the page is drawn.
void bootstrapApplication(Models, { providers: [provideZonelessChangeDetection()] }).then((app) => app.whenStable()).then(ready);
