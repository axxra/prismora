/** Every boolean prop on its element: tests/wrappers.test.ts writes this module from the manifest. */
declare module 'virtual:booleans' {
  export const Booleans: (props: { on: boolean | undefined }) => import('solid-js').JSX.Element;
}
