import './BrandPage.css'
import { icon } from '@prismora/icons'
import { download } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

/** The logo files: each drawn on the background it is made for. */
const LOGOS = [
  { file: 'prismora-wordmark.svg', label: 'Wordmark', ground: 'paper', wide: true },
  { file: 'prismora-mark.svg', label: 'Mark', ground: 'paper' },
  { file: 'prismora-mark.svg', label: 'Mark on dark', ground: 'ink' },
  { file: 'prismora-wordmark-dark.svg', label: 'Wordmark, dark', ground: 'ink', wide: true },
  { file: 'prismora-app-icon.svg', label: 'App icon', ground: 'paper' },
  { file: 'prismora-favicon.svg', label: 'Favicon', ground: 'paper' },
] as const;

/** The colours of the prism in the mark, light to dark. */
const COLORS = [
  { name: 'Blush', hex: '#ffe0f1' },
  { name: 'Prism pink', hex: '#f08bd0' },
  { name: 'Lilac', hex: '#b07cff' },
  { name: 'Violet', hex: '#7c5cff' },
  { name: 'Indigo', hex: '#4a2bd9' },
  { name: 'Azure', hex: '#3f8dff' },
  { name: 'Cyan', hex: '#2fd6e8' },
  { name: 'Spark', hex: '#ffd34d' },
] as const;

export default function BrandPage() {
  return (
    <div class="pm-container pm-stack s-brand-page" data-gap="8">
      <header class="pm-page-header">
        <div>
          <p class="pm-eyebrow">Brand</p>
          <h1>The Prismora brand</h1>
          <p class="pm-lead">The mark, wordmark and colours, with the files to download and how to use them.</p>
        </div>
      </header>

      <section class="pm-stack" aria-labelledby="brand-logos">
        <h2 id="brand-logos">Logos</h2>
        <div class="logos">
          {LOGOS.map((l) => (
            <figure class="pm-card logo" data-wide={'wide' in l ? '' : undefined}>
              <div class="logo-ground" data-ground={l.ground}><img src={`/brand/${l.file}`} alt={`Prismora ${l.label.toLowerCase()}`} /></div>
              <figcaption>
                <span>{l.label}</span>
                <a class="pm-button" data-variant="soft" data-size="sm" href={`/brand/${l.file}`} download><Raw html={icon(download)} /> SVG</a>
              </figcaption>
            </figure>
          ))}
        </div>
        <p class="pm-muted pm-text-sm">
          App icon as PNG: <a href="/brand/prismora-512.png" download>512 px</a> · <a href="/brand/prismora-192.png" download>192 px</a> · <a href="/brand/prismora-180.png" download>180 px</a>
        </p>
      </section>

      <section class="pm-stack" aria-labelledby="brand-colors">
        <h2 id="brand-colors">Colours</h2>
        <p class="pm-muted">The light through the prism. Themes are made from any seed colour in the theme generator; these are the brand's own.</p>
        <ul class="swatches" role="list">
          {COLORS.map((c) => (
            <li class="pm-card swatch"><span class="chip" style={`background: ${c.hex}`} /><strong>{c.name}</strong><span class="hex">{c.hex}</span></li>
          ))}
        </ul>
      </section>

      <section class="pm-stack" aria-labelledby="brand-usage">
        <h2 id="brand-usage">Usage</h2>
        <div class="usage">
          <div class="pm-card" data-tone="success">
            <h3>Do</h3>
            <ul>
              <li>Use the files as they are, with clear space around the mark of at least a quarter of its width.</li>
              <li>Use the dark wordmark on dark backgrounds.</li>
              <li>Write the name as “Prismora”: one word, capital P.</li>
            </ul>
          </div>
          <div class="pm-card" data-tone="danger">
            <h3>Don't</h3>
            <ul>
              <li>Recolour, stretch, rotate or redraw the mark.</li>
              <li>Combine it with another logo into a new mark.</li>
              <li>Use it in a way that suggests endorsement by the project.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}
