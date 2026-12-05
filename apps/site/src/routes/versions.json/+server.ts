import { VERSION } from '@prismora/elements/version';
import { versionList } from '#lib/versions.ts';

export const prerender = true;

/** The versions that exist, for the frozen copies of earlier versions (they read this from the latest site). */
export const GET = () => new Response(`${JSON.stringify(versionList(VERSION), null, 2)}\n`, { headers: { 'content-type': 'application/json' } });
