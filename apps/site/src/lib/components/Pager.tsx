import './Pager.css'

interface Link { href: string; label: string }

export function Pager(props: { prev?: Link | undefined; next?: Link | undefined; label: string; prevText?: string; nextText?: string }) {
  /**
     * Previous and next page: Prismora's pager (class="pm-pager"), two small interactive cards side by side, stacked
     * where the column is narrow. Docs pages, templates and changelog releases.
     */
  return (
    <>{(props.prev || props.next) ? (<><nav class="pm-pager pager s-pager" aria-label={props.label}>{(props.prev) ? (<><a class="pm-card" data-size="sm" data-interactive href={props.prev.href} rel="prev"><span class="pm-caption">{(props.prevText ?? 'Previous')}</span><span class="pm-card-title">{props.prev.label}</span></a></>) : null}
{(props.next) ? (<><a class="pm-card" data-size="sm" data-interactive href={props.next.href} rel="next"><span class="pm-caption">{(props.nextText ?? 'Next')}</span><span class="pm-card-title">{props.next.label}</span></a></>) : null}</nav></>) : null}</>
  )
}
