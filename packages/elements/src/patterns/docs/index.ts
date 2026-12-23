import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

/** The navigation, drawn in the sidebar and again in the phone's menu (`prefix` keeps their refs apart). */
const navigation = (prefix: string, label: string) => `<pm-input type="search" label="Filter the docs" hide-label placeholder="Filter pages" icon-start="search" size="sm" clearable data-ref="${prefix}filter"></pm-input>
    <pm-nav label="${label}" mobile-variant="sidebar" data-ref="${prefix}nav">
      <template each="nav" as="group">
        <pm-nav-group label="{{group.label}}">
          <template each="group.items" as="item">
            <pm-nav-item href="{{item.href}}" label="{{item.label}}" icon="{{item.icon}}" current="{{item.current}}"></pm-nav-item>
          </template>
        </pm-nav-group>
      </template>
    </pm-nav>
    <p class="pm-text-sm pm-muted" data-ref="${prefix}none" hidden>No page matches.</p>`;

const page = `<div class="pm-shell">
${siteHeader()}
<main class="pm-site-section" data-space="sm">
  <div class="pm-split" style="--pm-side: 15rem; --pm-sticky-top: 5rem">
    <aside class="pm-site-wide pm-sticky-side" aria-label="Documentation">
      <div class="pm-stack pm-gap-3">
        ${navigation('', 'Documentation')}
      </div>
    </aside>
    <div class="pm-split" data-side="end" style="--pm-side: 13rem">
      <article class="pm-stack pm-gap-6">
        <header class="pm-stack pm-gap-3">
          <div class="pm-cluster">
            <pm-breadcrumb label="Breadcrumb" class="pm-grow">
              <pm-breadcrumb-item href="/docs">Docs</pm-breadcrumb-item>
              <pm-breadcrumb-item href="/docs">{{doc.section}}</pm-breadcrumb-item>
              <pm-breadcrumb-item current>{{doc.title}}</pm-breadcrumb-item>
            </pm-breadcrumb>
            <pm-button class="pm-site-menu" variant="outline" tone="neutral" size="sm" icon-start="menu" commandfor="docs-menu" command="--open">Contents</pm-button>
          </div>
          <h1 class="pm-text-4xl pm-heading">{{doc.title}}</h1>
          <p class="pm-lead">{{doc.lead}}</p>
          <div class="pm-cluster">
            <pm-select label="Version" hide-label size="sm" value="{{version}}" options="{{versions}}" data-ref="version"></pm-select>
            <span class="pm-text-sm pm-muted pm-grow">Updated {{doc.updated}} · {{doc.minutes}}</span>
            <pm-button variant="ghost" tone="neutral" size="sm" icon-start="edit" href="{{doc.edit}}">Edit this page</pm-button>
          </div>
          <pm-alert live tone="warning" heading="An older version" data-ref="old-version" hidden>
            <span data-ref="old-version-text"></span>
            <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="old-latest">Go to the latest</pm-button>
          </pm-alert>
        </header>
        <div class="pm-prose" data-ref="body">
          <template each="sections" as="section">
            <section aria-labelledby="{{section.id}}">
              <h2 id="{{section.id}}">{{section.title}}</h2>
              <template each="section.paragraphs" as="paragraph">
                <p>{{paragraph.text}}</p>
              </template>
              <template if="section.rows">
                <table>
                  <caption class="pm-visually-hidden">{{section.title}}</caption>
                  <thead><tr><th scope="col">Token</th><th scope="col">What it colours</th><th scope="col">For example</th></tr></thead>
                  <tbody>
                    <template each="section.rows" as="row">
                      <tr><td><code>{{row.token}}</code></td><td>{{row.role}}</td><td>{{row.example}}</td></tr>
                    </template>
                  </tbody>
                </table>
              </template>
              <template if="section.code">
                <pm-code-block label="{{section.code.label}}" language="{{section.code.language}}" code="{{section.code.code}}"></pm-code-block>
              </template>
              <template if="section.note">
                <pm-alert tone="{{section.note.tone}}" heading="{{section.note.heading}}">{{section.note.text}}</pm-alert>
              </template>
            </section>
          </template>
        </div>
        <pm-card size="sm">
          <div class="pm-stack pm-gap-3">
            <div class="pm-cluster" data-ref="ask">
              <strong class="pm-grow">Was this page helpful?</strong>
              <pm-button size="sm" variant="outline" tone="neutral" icon-start="thumbs-up" data-action="yes">Yes</pm-button>
              <pm-button size="sm" variant="outline" tone="neutral" icon-start="thumbs-down" data-action="no">No</pm-button>
            </div>
            <form class="pm-stack pm-gap-3" method="post" novalidate data-ref="why" hidden>
              <pm-textarea name="reason" label="What was missing?" rows="3" maxlength="500" show-count data-ref="reason"></pm-textarea>
              <div><pm-button type="submit" size="sm">Send</pm-button></div>
            </form>
            <p class="pm-text-sm pm-muted" role="status" data-ref="thanks" hidden></p>
          </div>
        </pm-card>
        <nav class="pm-cluster pm-justify-between" aria-label="Previous and next page">
          <pm-button variant="outline" tone="neutral" icon-start="arrow-left" href="{{doc.previous.href}}">{{doc.previous.label}}</pm-button>
          <pm-button variant="outline" tone="neutral" icon-end="arrow-right" href="{{doc.next.href}}">{{doc.next.label}}</pm-button>
        </nav>
      </article>
      <aside class="pm-site-wide pm-sticky-side" aria-label="On this page">
        <div class="pm-stack pm-gap-3">
          <span class="pm-eyebrow">On this page</span>
          <nav class="pm-toc" aria-label="Sections of this page" data-ref="toc">
            <template each="sections" as="section">
              <a href="#{{section.id}}">{{section.title}}</a>
            </template>
          </nav>
        </div>
      </aside>
    </div>
  </div>
</main>
${siteFooter}
</div>
<pm-drawer id="docs-menu" heading="Documentation" side="start" data-ref="menu">
  <div class="pm-stack pm-gap-3">
    ${navigation('menu-', 'Documentation menu')}
  </div>
</pm-drawer>`;

export const docs = definePattern({
  id: 'docs',
  title: 'Docs page',
  category: 'Marketing',
  tags: ['docs', 'documentation', 'prose', 'navigation', 'table of contents', 'code'],
  description: 'A documentation page: sidebar navigation with a filter (a menu on phones), prose with code, callouts and a table, contents that follow the reader, feedback.',
  source: page,
  data,
  behavior: setup,
});
