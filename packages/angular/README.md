# @prismora/angular

Angular forms integration for Prismora web components: ngModel, formControl and the custom-elements schema.

```sh
npm install @prismora/angular @prismora/elements @prismora/css
```

```ts
import '@prismora/elements/input';
import { FormsModule } from '@angular/forms';
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { PRISMORA_FORMS } from '@prismora/angular';

@Component({
  imports: [FormsModule, ...PRISMORA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA], // allows <pm-*> tags
  template: `<pm-input label="Name" [(ngModel)]="name"></pm-input>`,
})
export class Profile { name = ''; }
```

Published in Angular's partial-compilation format; supports Angular 17 and later.

Documentation: [www.prismora.design/docs/frameworks](https://www.prismora.design/docs/frameworks) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
