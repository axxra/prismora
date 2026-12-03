declare global {
  namespace App {}
}

declare module 'svelte/elements' {
  interface HTMLInputAttributes {
    /** Native switch control (Safari 17.4+; progressive enhancement). */
    switch?: boolean | undefined | null;
  }
}

export {};
