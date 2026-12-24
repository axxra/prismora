/** Title, period switch and export of the reporting templates, for the start of their region: the summary shows with the numbers. */
export function reportHeader(title: string, compare = false) {
  return `  <header class="pm-page-header">
    <div>
      <h1 class="pm-page-title">${title}</h1>
      <p class="pm-text-sm pm-muted" data-show="ready" data-ref="summary">{{summary}}</p>
      <pm-skeleton data-show="loading" shape="text" width="18rem"></pm-skeleton>
    </div>
    <div class="pm-page-actions">
      ${compare ? '<pm-switch label="Compare" size="sm" data-ref="compare"></pm-switch>\n      ' : ''}<pm-segmented label="Period" value="{{period}}" size="sm" data-ref="period">
        <template each="periodOptions" as="option">
          <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
        </template>
      </pm-segmented>
      <pm-button data-show="ready loading" variant="outline" tone="neutral" size="sm" icon-start="download" data-action="export">Export</pm-button>
    </div>
  </header>`;
}
