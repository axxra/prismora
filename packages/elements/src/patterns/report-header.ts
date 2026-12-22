/** Shared period filter and export action for reporting templates. */
export function reportHeader(title: string, compare = false) {
  return `<header class="pm-page-header">
  <div>
    <h1 class="pm-page-title">${title}</h1>
    <p class="pm-text-sm pm-muted" data-ref="summary">{{summary}}</p>
  </div>
  <div class="pm-page-actions">
    ${compare ? '<pm-switch label="Compare" size="sm" data-ref="compare"></pm-switch>\n    ' : ''}<pm-segmented label="Period" value="{{period}}" size="sm" data-ref="period">
      <template each="periodOptions" as="option">
        <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
      </template>
    </pm-segmented>
    <pm-button variant="outline" tone="neutral" size="sm" icon-start="download" data-action="export">Export</pm-button>
  </div>
</header>`;
}
