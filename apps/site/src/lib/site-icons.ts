/**
 * The icons of the site's own header, footer and menus, copied from @prismora/icons. A bundler keeps a module whole,
 * and the icons page needs every icon: importing these few from the package made each page download all of them.
 * `#lib/server/icon-copies.ts` stops the build when a copy no longer matches the package, so copy it again then.
 */
import type { IconData } from '@prismora/icons';

/*
 * Brand marks from Simple Icons (https://simpleicons.org), CC0. The marks are trademarks of their owners: use them
 * only to refer to the brand, and follow each brand's guidelines.
 */
/** GitHub */
export const github: IconData = { name: 'github', body: '<path fill="currentColor" stroke="none" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>' };

/* Stroke icons: drawings by Lucide (https://lucide.dev), ISC licence; see LICENSE in @prismora/icons. */
export const check: IconData = { name: 'check', body: '<path d="M20 6 9 17l-5-5"/>' };
export const chevronDown: IconData = { name: 'chevron-down', body: '<path d="m6 9 6 6 6-6"/>' };
export const chevronRight: IconData = { name: 'chevron-right', body: '<path d="m9 18 6-6-6-6"/>' };
export const download: IconData = { name: 'download', body: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>' };
export const fileText: IconData = { name: 'file-text', body: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>' };
export const globe: IconData = { name: 'globe', body: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>' };
export const grid: IconData = { name: 'grid', body: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>' };
export const layout: IconData = { name: 'layout', body: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>' };
export const menu: IconData = { name: 'menu', body: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>' };
export const monitor: IconData = { name: 'monitor', body: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21L16 21"/><path d="M12 17L12 21"/>' };
export const moon: IconData = { name: 'moon', body: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>' };
export const palette: IconData = { name: 'palette', body: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>' };
export const phone: IconData = { name: 'phone', body: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>' };
export const rotateCcw: IconData = { name: 'rotate-ccw', body: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>' };
export const search: IconData = { name: 'search', body: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>' };
export const settings: IconData = { name: 'settings', body: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>' };
export const sun: IconData = { name: 'sun', body: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>' };
export const x: IconData = { name: 'x', body: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>' };
export const share2: IconData = { name: 'share-2', body: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51L15.42 17.49"/><path d="M15.41 6.51L8.59 10.49"/>' };
export const shuffle: IconData = { name: 'shuffle', body: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/>' };
export const history: IconData = { name: 'history', body: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>' };
export const bookmarkPlus: IconData = { name: 'bookmark-plus', body: '<path d="M12 7v6"/><path d="M15 10H9"/><path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/>' };
export const undo2: IconData = { name: 'undo-2', body: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>' };
export const sliders: IconData = { name: 'sliders', body: '<path d="M10 8h4"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M17 16h4"/><path d="M19 12V3"/><path d="M19 21v-5"/><path d="M3 14h4"/><path d="M5 10V3"/><path d="M5 21v-7"/>' };
export const listFilter: IconData = { name: 'list-filter', body: '<path d="M2 5h20"/><path d="M6 12h12"/><path d="M9 19h6"/>' };
export const maximize2: IconData = { name: 'maximize-2', body: '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>' };
export const externalLink: IconData = { name: 'external-link', body: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' };
export const tableOfContents: IconData = { name: 'table-of-contents', body: '<path d="M16 5H3"/><path d="M16 12H3"/><path d="M16 19H3"/><path d="M21 5h.01"/><path d="M21 12h.01"/><path d="M21 19h.01"/>' };
export const arrowLeft: IconData = { name: 'arrow-left', body: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>' };
export const arrowRight: IconData = { name: 'arrow-right', body: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>' };
export const link: IconData = { name: 'link', body: '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13"/><path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11"/><path d="m9 15 6-6"/>' };
export const sparkles: IconData = { name: 'sparkles', body: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>' };
export const upload: IconData = { name: 'upload', body: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>' };
export const smartphone: IconData = { name: 'smartphone', body: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>' };
export const tablet: IconData = { name: 'tablet', body: '<rect x="4" y="2" width="16" height="20" rx="2" ry="2"/><path d="M12 18L12.01 18"/>' };
