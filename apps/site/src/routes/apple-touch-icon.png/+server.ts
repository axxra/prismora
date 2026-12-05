import { renderIcon } from '#lib/server/og.ts';

export const prerender = true;

/** iOS home-screen icon (Safari ignores SVG touch icons). */
export const GET = () => new Response(renderIcon('@prismora/brand/app-icon.svg', 180) as BodyInit, { headers: { 'content-type': 'image/png' } });
