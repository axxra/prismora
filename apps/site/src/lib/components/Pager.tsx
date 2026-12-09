import './Pager.css'

interface Link { href: string; label: string }

export function Pager(props: { prev?: Link; next?: Link; label: string; prevText?: string; nextText?: string }) {
  /**
     * Previous and next page: two of Prismora's interactive cards (class="pm-card" data-interactive) side by side in
     * its grid, one under the other where the column is narrow. Docs pages, templates and changelog releases.
     */
  return (
    <>{(props.prev || props.next) ? (<><nav class="pm-grid pager s-pager" data-fit data-min="sm" aria-label={props.label}>{(props.prev) ? (<><a class="pm-card pager-link" data-interactive href={props.prev.href} rel="prev"><span class="pm-caption">{(props.prevText ?? 'Previous')}</span><span class="pm-card-title">{props.prev.label}</span></a></>) : (<><span></span></>)}
{(props.next) ? (<><a class="pm-card pager-link next" data-interactive href={props.next.href} rel="next"><span class="pm-caption">{(props.nextText ?? 'Next')}</span><span class="pm-card-title">{props.next.label}</span></a></>) : null}</nav></>) : null}</>
  )
}
