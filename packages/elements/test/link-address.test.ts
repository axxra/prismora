import { expect, test } from 'bun:test';
import { linkAddress } from '../src/link-address';

test.each([
  // A name: https:// in front.
  ['example.com', 'https://example.com'],
  ['www.example.com/page.html', 'https://www.example.com/page.html'],
  ['example.com?x=1', 'https://example.com?x=1'],
  ['example.com:8080/x', 'https://example.com:8080/x'],
  ['münchen.de', 'https://münchen.de'],
  ['localhost.example.com', 'https://localhost.example.com'],
  // A server on one's own computer has no certificate.
  ['localhost:3000/a', 'http://localhost:3000/a'],
  // A person.
  ['ada@example.com', 'mailto:ada@example.com'],
  // With a scheme, or a page of the same site: as it is.
  [' https://example.com/new ', 'https://example.com/new'],
  ['http://example.com', 'http://example.com'],
  ['mailto:ada@example.com', 'mailto:ada@example.com'],
  ['tel:+4930123', 'tel:+4930123'],
  ['/docs', '/docs'],
  ['../docs', '../docs'],
  ['docs/start?x=1', 'docs/start?x=1'],
  ['about.html#team', 'about.html#team'],
  ['?page=2', '?page=2'],
  ['#part', '#part'],
])('%s is the address %s', (typed, address) => { expect(linkAddress(typed)).toBe(address); });

test.each(['', 'word', 'two words', 'e.g. this', 'and/or that', 'example..com', 'https://', 'http://[bad', 'htps://example.com/new', 'ftp://example.com', 'user:secret@example.com', '//example.com', '/\\example.com', 'javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x'])(
  '%j is no address', (typed) => { expect(linkAddress(typed)).toBeUndefined(); });
