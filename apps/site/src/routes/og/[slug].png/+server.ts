import { error } from '@sveltejs/kit';
import { indexablePages, ogSlug } from '#lib/seo.ts';
import { renderOg } from '#lib/server/og.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

const bySlug = () => new Map(indexablePages().map((m) => [ogSlug(m.path), m]));

export const entries: EntryGenerator = () => [...bySlug().keys()].map((slug) => ({ slug }));

export const GET: RequestHandler = async ({ params }) => {
  const m = bySlug().get(params.slug);
  if (!m) error(404, 'No preview image for this page');
  const png = await renderOg({ section: m.section, heading: m.heading ?? m.title, description: m.cardText ?? m.description, code: m.code, path: m.path });
  return new Response(png as BodyInit, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
};
