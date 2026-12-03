import type { NextConfig } from 'next';

const config: NextConfig = {
  // Static HTML export (works on any static host). Remove for a Node server with SSR on every request.
  output: 'export',
  // Only needed inside this monorepo, where the Prismora packages are TypeScript sources. Published packages ship
  // compiled JavaScript, so a normal app does not need this.
  transpilePackages: ['@prismora/react', '@prismora/elements', '@prismora/theme', '@prismora/icons', '@prismora/color', '@prismora/tokens', '@prismora/motion'],
};

export default config;
