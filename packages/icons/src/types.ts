export interface IconData {
  /** Kebab-case name, e.g. `chevron-down`. */
  readonly name: string;
  /** SVG children for a 24×24 viewBox. Stroke icons take the stroke from the `<svg>`; brand marks fill their own path. */
  readonly body: string;
}
