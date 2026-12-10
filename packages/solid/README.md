# @prismora/solid

SolidJS typings and helpers for Prismora web components.

```sh
npm install @prismora/solid @prismora/elements @prismora/css
```

```tsx
import '@prismora/elements/button';
import '@prismora/elements/input';
import '@prismora/solid'; // JSX types for <pm-*>

<pm-input label="Name" prop:value={name()} onPm-input={(e) => setName(e.target.value)} />
```

Documentation: [www.prismora.design/docs/frameworks](https://www.prismora.design/docs/frameworks) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
