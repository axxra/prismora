import { llmsFull } from '#lib/llms.ts';
export const GET = () => new Response(llmsFull(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
