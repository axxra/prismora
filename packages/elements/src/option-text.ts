/** Text metadata kept alongside an option. Never translated as part of the submitted value. */
export interface OptionText {
  lang?: string | undefined;
  dir?: string | undefined;
  /** Additional search terms, for example aliases for a language. */
  keywords?: string | undefined;
}

export const optionText = (el: HTMLElement): OptionText => ({
  lang: el.lang || undefined,
  dir: el.dir || undefined,
  keywords: el.dataset['keywords'] ?? el.title,
});

/** Text as a search compares it: without accents and case. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
