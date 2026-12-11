// Files the build imports as text (`with { type: 'text' }`, Bun): their default export is the file's contents.
declare module '@prismora/elements/css/theme.css' {
  const text: string;
  export default text;
}
