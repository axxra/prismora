/**
 * What a page needs to write its search and social tags: the shape of its metadata and the tags worked out from it.
 * Only the project's addresses are imported: every page loads this, so the manifest, the catalogue and the templates stay out of it. `seo.ts` holds
 * the metadata itself and passes each page its own from the server.
 */
import { REPO_URL, SITE_URL } from '@prismora/elements/version';

export const SITE = {
  name: 'Prismora',
  url: SITE_URL,
  repo: REPO_URL,
  tagline: 'One seed, every theme',
  description:
    'Open-source design system: accessible themes from one colour, web components, glass, gradient and neumorphic surfaces, for every framework.',
  locale: 'en_GB',
} as const;

export type PageKind = 'home' | 'docs' | 'components' | 'component' | 'examples' | 'example' | 'generator' | 'brand';

export interface PageMeta {
  path: string;
  /** Document title without the site suffix. */
  title: string;
  description: string;
  kind: PageKind;
  /** Short label above the title in the preview image ("Docs · Foundations", "Component · Forms"). */
  section: string;
  /** Large text in the preview image (defaults to the title). */
  heading?: string;
  /** A code-ish line in the preview image (a tag name, a package). */
  code?: string | undefined;
  /** Shorter text for the preview image when the description is too long to fit. */
  cardText?: string;
  /** Trail from the home page, excluding the page itself. */
  crumbs: { name: string; path: string }[];
  noindex?: boolean;
  /** Canonical path when it differs from `path` (template previews point at their template page). */
  canonical?: string;
}

/** Preview image file for a page: /og/home.png, /og/docs-theming.png, /og/components-button.png. */
export const ogSlug = (path: string) => (path === '/' ? 'home' : path.slice(1).replace(/\/preview$/, '').replaceAll('/', '-'));
export const ogImage = (path: string) => `${SITE.url}/og/${ogSlug(path)}.png`;
export const absolute = (path: string) => `${SITE.url}${path === '/' ? '/' : path}`;
export const fullTitle = (m: PageMeta) => (m.kind === 'home' ? m.title : `${m.title} | ${SITE.name}`);

/** schema.org JSON-LD for a page. */
export function structuredData(m: PageMeta): object[] {
  const url = absolute(m.path);
  const publisher = { '@type': 'Organization', name: SITE.name, url: SITE.url, logo: `${SITE.url}/app-icon-512.png` };
  const crumbs = m.crumbs.length || m.kind !== 'home'
    ? [{
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [{ name: 'Home', path: '/' }, ...m.crumbs, { name: m.heading ?? m.title, path: m.path }]
          .map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absolute(c.path) })),
      }]
    : [];
  const page = (() => {
    switch (m.kind) {
      case 'home':
        return [
          { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: SITE.url, description: m.description, inLanguage: 'en', publisher },
          {
            '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: SITE.name, description: m.description, url: SITE.url,
            codeRepository: SITE.repo, programmingLanguage: ['TypeScript', 'CSS'], runtimePlatform: 'Web browsers', publisher,
          },
        ];
      case 'generator':
        return [{
          '@context': 'https://schema.org', '@type': 'WebApplication', name: `${SITE.name} theme generator`, url, description: m.description,
          applicationCategory: 'DesignApplication', operatingSystem: 'Any (web browser)', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher,
        }];
      case 'components':
      case 'examples':
        return [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: m.title, url, description: m.description, publisher }];
      default:
        return [{
          '@context': 'https://schema.org', '@type': 'TechArticle', headline: m.heading ?? m.title, description: m.description, url,
          image: ogImage(m.path), inLanguage: 'en', author: publisher, publisher, isPartOf: { '@type': 'WebSite', name: SITE.name, url: SITE.url },
        }];
    }
  })();
  return [...page, ...crumbs];
}
