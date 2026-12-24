import { describe, expect, test } from 'bun:test';
import { DIAL, abroad, countryOf, fits, national, withoutExtension } from '../src/phone-number';

/** The number a text means in the field, as it is submitted. */
const read = (country: string, text: string) => {
  const number = abroad(text, country);
  const iso = number === undefined ? country : countryOf(number) ?? country;
  return `+${number === undefined ? national(text, iso) : national(number.slice(DIAL[iso]!.length), iso, true)}`;
};

describe('a phone number as people write it', () => {
  test('in the form of its own country: without the trunk prefix, in the countries that have one', () => {
    for (const [country, text, number] of [
      ['GB', '07911 123456', '+447911123456'], ['GB', '020 7946 0958', '+442079460958'], ['GB', '7911 123456', '+447911123456'],
      ['DE', '0170 / 123 45 67', '+491701234567'], ['DE', '030 901820', '+4930901820'], ['FR', '06 98 76 54 32', '+33698765432'],
      ['US', '(212) 555-0188', '+12125550188'], ['US', '1 (212) 555-0188', '+12125550188'], ['CA', '416.555.0123', '+14165550123'],
      // The area code of a Caribbean country is a part of its calling code. Ten digits have it, seven do not.
      ['JM', '876 555 0123', '+18765550123'], ['JM', '555 0123', '+18765550123'], ['JM', '1 876 555 0123', '+18765550123'],
      ['HU', '06 30 987 6543', '+36309876543'], ['HU', '30 987 6543', '+36309876543'], ['HU', '06 1 234 5678', '+3612345678'],
      ['RU', '8 903 111-22-33', '+79031112233'], ['RU', '903 111-22-33', '+79031112233'], ['RU', '812 345 67 89', '+78123456789'],
      ['KZ', '8 (701) 234 56 78', '+77012345678'], ['BY', '8 029 123-45-67', '+375291234567'], ['BY', '(029) 123-45-67', '+375291234567'],
      ['LT', '8 612 34567', '+37061234567'], ['LT', '0 612 34567', '+37061234567'], ['TM', '8 65 123456', '+99365123456'],
      ['MX', '55 1234 5678', '+525512345678'], ['MX', '01 55 1234 5678', '+525512345678'], ['MX', '044 55 1234 5678', '+525512345678'],
      ['JP', '090-1234-5678', '+819012345678'], ['BR', '(055) 99123-4567', '+5555991234567'], ['IN', '098765 43210', '+919876543210'],
      ['ES', '612 34 56 78', '+34612345678'], ['PL', '48 123 45 67', '+48481234567'], ['NG', '0803 123 4567', '+2348031234567'],
    ] as const) expect({ country, text, number: read(country, text) }).toEqual({ country, text, number });
  });

  test('with the zero, where it is a part of the number', () => {
    for (const [country, text, number] of [
      ['IT', '06 698 12345', '+390669812345'], ['IT', '+39 06 698 12345', '+390669812345'], ['IT', '345 678 9012', '+393456789012'], ['VA', '06 698 12345', '+390669812345'],
      ['SM', '0549 88 23 90', '+3780549882390'], ['CI', '07 08 12 34 56', '+2250708123456'], ['BJ', '01 97 12 34 56', '+2290197123456'],
      ['BF', '07 12 34 56', '+22607123456'], ['CG', '06 123 4567', '+242061234567'],
      // 00 begins numbers in Tajikistan, so it is no exit code there.
      ['TJ', '00 496 4012', '+992004964012'], ['TJ', '08 095 5497', '+992080955497'],
      // With and without a zero in the same country: the length tells.
      ['GA', '011 14 44 88', '+24111144488'], ['GA', '06 28 43 09', '+24106284309'], ['RW', '0788 123 456', '+250788123456'],
    ] as const) expect({ country, text, number: read(country, text) }).toEqual({ country, text, number });
  });

  test('in the international form, whatever country the field shows', () => {
    for (const [country, text, number] of [
      ['US', '+44 7911 123456', '+447911123456'], ['US', '+44 (0)20 7946 0958', '+442079460958'], ['GB', '+44 07700 900123', '+447700900123'],
      ['GB', '+49 (0)170 1234567', '+491701234567'], ['US', '+49 0170 1234567', '+491701234567'], ['GB', '(+33) 6 12 34 56 78', '+33612345678'],
      ['GB', 'tel:+1-415-555-0123', '+14155550123'], ['US', '\u202a+44 7911 123456\u202c', '+447911123456'], ['GB', '\uff0b81 90 1234 5678', '+819012345678'],
      ['US', '+36 06 30 987 6543', '+36309876543'], ['US', '+7 8 903 111-22-33', '+79031112233'], ['US', '+52 1 55 1234 5678', '+525512345678'], ['GB', '+1 684 733 1234', '+16847331234'],
      // The exit codes, for the plus.
      ['GB', '0033 6 12 34 56 78', '+33612345678'], ['DE', '0049 170 1234567', '+491701234567'], ['GB', '00 1 415 555 0123', '+14155550123'],
      ['US', '011 44 7911 123456', '+447911123456'], ['US', '0044 7911 123456', '+447911123456'], ['AU', '0011 44 7911 123456', '+447911123456'],
      // A number behind a written calling code can begin with the same digits.
      ['GB', '+49 4921 12345678', '+49492112345678'],
      // 011 is an area code elsewhere.
      ['JP', '011-231-1234', '+81112311234'], ['ZA', '011 234 5678', '+27112345678'],
    ] as const) expect({ country, text, number: read(country, text) }).toEqual({ country, text, number });
  });

  test('with the calling code of the country and no plus, where no number of the country begins that way', () => {
    for (const [country, text, number] of [
      ['GB', '44 7911 123456', '+447911123456'], ['GB', '44 (0)7911 123456', '+447911123456'], ['US', '1 415 555 0123', '+14155550123'],
      ['RU', '7 912 345-67-89', '+79123456789'], ['KZ', '7 701 234 56 78', '+77012345678'], ['IT', '39 06 698 12345', '+390669812345'],
      ['DE', '49 170 1234567', '+491701234567'], ['BR', '55 11 91234-5678', '+5511912345678'], ['IN', '91 98765 43210', '+919876543210'],
      ['AD', '376 312 345', '+376312345'], ['FO', '298 311 234', '+298311234'], ['XK', '383 49 966 338', '+38349966338'],
      // The area codes 55 of Brazil and 91 of India, the towns with 49 in Germany.
      ['BR', '55 99123-4567', '+5555991234567'], ['IN', '91234 56789', '+919123456789'], ['DE', '4921 12345', '+49492112345'],
    ] as const) expect({ country, text, number: read(country, text) }).toEqual({ country, text, number });
  });

  test('without the extension behind it', () => {
    for (const [text, number] of [
      ['(415) 555-0123 ext. 45', '(415) 555-0123'], ['415-555-0123 x45', '415-555-0123'], ['+1 415 555 0123,,45#', '+1 415 555 0123'], ['tel:+1-415-555-0123;ext=45', 'tel:+1-415-555-0123'],
      ['020 7946 0958 (mobile: 07911 123456)', '020 7946 0958'], ['Tel. 030/90 18 20', 'Tel. 030/90 18 20'], ['Phone: +44 (0)20 7946 0958 ', 'Phone: +44 (0)20 7946 0958 '], ['', ''],
    ] as const) expect(withoutExtension(text)).toBe(number);
  });

  test('nothing typed is no number, and a lone trunk prefix is an unfinished one', () => {
    for (const text of ['', ' ', '()', 'abc']) expect(national(text, 'GB')).toBe('');
    expect([national('0', 'GB'), fits(national('0', 'GB'))]).toEqual(['44', false]);
  });

  test('a number that cannot be one does not fit', () => {
    for (const number of ['447911123456', '4930901820', '14155550123', '16847331234', '79123456789', '390669812345', '2250708123456', '992004964012', '29022158', '6834002', '3545812345']) {
      expect({ number, fits: fits(number) }).toEqual({ number, fits: true });
    }
    for (const number of ['', '4479', '4407911123456', '107911123456', '1415555012', '141555501234', '11234567890', '7912345678', '791234567890', '70123456789', '4479111234567890', '9991234567', '2100123456']) {
      expect({ number, fits: fits(number) }).toEqual({ number, fits: false });
    }
  });

  test('the country of a number is the one with the longest calling code', () => {
    expect(['+16847331234', '+14155550123', '+447911123456', '+9991', ''].map(countryOf)).toEqual(['AS', 'US', 'GB', undefined, undefined]);
  });
});
