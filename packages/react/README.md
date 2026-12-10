# @prismora/react

React components for Prismora (React 18.2 and later): typed props and camelCase events (onPmChange) for every element.

```sh
npm install @prismora/react @prismora/css
```

```tsx
import '@prismora/css/foundation.css';
import { Button, Dialog } from '@prismora/react';

export function Save() {
  return <Button variant="solid" onClick={() => save()}>Save</Button>;
}
```

Each component registers its element on import, so unused ones are tree-shaken. Server rendering (Next.js) is supported.

Documentation: [www.prismora.design/docs/frameworks](https://www.prismora.design/docs/frameworks) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
