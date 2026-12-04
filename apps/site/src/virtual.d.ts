/** Written by vite.config.ts from the elements manifest: for each Prismora tag, the import of the module that registers it. */
declare module 'virtual:element-loaders' {
  const loaders: Record<string, (() => Promise<unknown>) | undefined>;
  export default loaders;
}
