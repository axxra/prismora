import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<main class="pm-centered-page" style="--pm-container: 36rem">
  <a href="/" class="pm-brand pm-justify-center"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <div class="pm-stack pm-items-center pm-text-center">
    <pm-badge tone="neutral" size="lg">Error 404</pm-badge>
    <h1 class="pm-text-4xl pm-heading">This page does not exist</h1>
    <p class="pm-lead">The link may be old, or the page may have moved. <span data-ref="path-row" hidden>We looked for <code data-ref="path"></code>.</span></p>
    <div class="pm-cluster pm-justify-center">
      <pm-button icon-start="home" href="/">Go to the home page</pm-button>
      <pm-button variant="outline" tone="neutral" icon-start="arrow-left" data-action="back">Go back</pm-button>
    </div>
  </div>
  <pm-card heading="Find what you were looking for">
    <div class="pm-stack">
      <form role="search" novalidate data-ref="form">
        <pm-input type="search" name="q" label="Search the site" hide-label placeholder="Search the site" icon-start="search" clearable data-ref="search"></pm-input>
      </form>
      <pm-list divided label="Pages" data-ref="pages">
        <template each="pages" as="page">
          <pm-list-item icon-start="{{page.icon}}" icon-end="chevron-right" heading="{{page.title}}" href="{{page.href}}" hidden="{{page.extra}}"><span class="pm-text-sm pm-muted">{{page.text}}</span></pm-list-item>
        </template>
      </pm-list>
      <p class="pm-text-sm pm-muted" data-ref="none" hidden>Nothing matches. Try another word, or <a href="/contact">ask us</a>.</p>
    </div>
  </pm-card>
  <p class="pm-text-sm pm-muted pm-text-center">Did a link on our site bring you here? <pm-button variant="link" size="sm" data-action="report" data-ref="report">Report the broken link</pm-button><span data-ref="reported" hidden>We know about it now. Thank you.</span></p>
</main>
${displayCorner}`;

export const notFound = definePattern({
  id: 'not-found',
  title: 'Not found (404)',
  category: 'Marketing',
  tags: ['error', '404', 'search'],
  description: 'A 404 page that helps: the address that was not found, a search across the site as you type, the main pages, go back, and a way to report the link.',
  source: page,
  data,
  behavior: setup,
});
