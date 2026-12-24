/** The hash of an inline script as a Content-Security-Policy names it: `sha256-…`. */
export const scriptHash = (text: string): string => `sha256-${new Bun.CryptoHasher('sha256').update(text).digest('base64')}`;
