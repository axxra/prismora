import { describe, expect, test } from 'bun:test';
import { insertMention, matchMentions, mentionQuery, mentionedIds } from '../src/mentions';

const people = [
  { id: 'u1', label: 'Ada Lovelace', description: 'Engineering' },
  { id: 'u2', label: 'Grace Hopper', description: 'Navy' },
  { id: 'u3', label: 'Alan Turing' },
  { id: 'u4', label: 'Zoë Adams' },
];

describe('mentions', () => {
  test('the name being typed after @', () => {
    expect(mentionQuery('Hi @ad', 6)).toEqual({ start: 3, query: 'ad' });
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQuery('(@gr', 4)).toEqual({ start: 1, query: 'gr' });
    // An email address, a space after the name, or the caret before the @ is not a mention.
    expect(mentionQuery('mail ada@example', 16)).toBeNull();
    expect(mentionQuery('Hi @ada lovelace', 16)).toBeNull();
    expect(mentionQuery('Hi @ada', 2)).toBeNull();
    expect(mentionQuery(`@${'x'.repeat(41)}`, 42)).toBeNull();
  });

  test('matches: start of the name first, then a word, then anywhere (accents and case ignored)', () => {
    expect(matchMentions(people, 'a').map((p) => p.id)).toEqual(['u1', 'u3', 'u4', 'u2']);
    expect(matchMentions(people, 'ada').map((p) => p.id)).toEqual(['u1', 'u4']);
    expect(matchMentions(people, 'zoe').map((p) => p.id)).toEqual(['u4']);
    expect(matchMentions(people, 'navy').map((p) => p.id)).toEqual(['u2']);
    expect(matchMentions(people, '').length).toBe(4);
    expect(matchMentions(people, '', 2).length).toBe(2);
    expect(matchMentions(people, 'qq')).toEqual([]);
  });

  test('inserts the name with one space after it', () => {
    expect(insertMention('Hi @ad', 3, 6, 'Ada Lovelace')).toEqual({ text: 'Hi @Ada Lovelace ', caret: 17 });
    expect(insertMention('Hi @ad thanks', 3, 6, 'Ada Lovelace')).toEqual({ text: 'Hi @Ada Lovelace thanks', caret: 17 });
  });

  test('ids of the people still mentioned, once each, whole names only', () => {
    const chosen = [people[0]!, people[2]!, people[0]!];
    expect(mentionedIds('Thanks @Ada Lovelace and @Alan Turing!', chosen)).toEqual(['u1', 'u3']);
    expect(mentionedIds('Thanks @Ada Lovelaces', chosen)).toEqual([]);
    expect(mentionedIds('Thanks @Ada Lovelaces, @Ada Lovelace', chosen)).toEqual(['u1']);
    expect(mentionedIds('nobody', chosen)).toEqual([]);
  });
});
