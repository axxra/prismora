import type { NextConfig } from 'next';

const config: NextConfig = {
  // Static HTML export (works on any static host). Remove for a Node server with SSR on every request.
  output: 'export',
  // Only needed inside this monorepo, where the Prismora packages are TypeScript sources. Published packages ship
  // compiled JavaScript, so a normal app does not need this.
  transpilePackages: ['@prismora/elements/react', '@prismora/elements', '@prismora/elements/theme', '@prismora/icons', '@prismora/elements/color', '@prismora/elements/tokens', '@prismora/elements/motion'],
};

export default config;
