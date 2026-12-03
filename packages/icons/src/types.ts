export interface IconData {
  /** Kebab-case name, e.g. `chevron-down`. */
  readonly name: string;
  /** SVG children for a 24×24 viewBox, stroke = currentColor. */
  readonly body: string;
}
