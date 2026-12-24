/** Phone numbers as people write them, read as one international number (E.164). It needs no page. */
import { localDigits } from './local-date';

/**
 * Country calling codes by ISO 3166 code. Where countries share a code, the one a bare number most often
 * belongs to comes first (US before CA, GB before JE), so a pasted "+44…" picks it.
 */
const CODES = 'US1 CA1 GB44 AU61 DE49 FR33 IN91 CN86 JP81 BR55 MX52 ES34 IT39 NL31 RU7 KZ7 '
  + 'AF93 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 '
  + 'BZ501 BJ229 BM1441 BT975 BO591 BA387 BW267 IO246 VG1284 BN673 BG359 BF226 BI257 KH855 CM237 CV238 KY1345 CF236 '
  + 'TD235 CL56 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 BQ599 CY357 CZ420 DK45 DJ253 DM1767 DO1809 '
  + 'EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 AX358 GF594 PF689 GA241 GM220 GE995 GH233 '
  + 'GI350 GR30 GL299 GD1473 GP590 BL590 MF590 GU1671 GT502 GG44 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 ID62 '
  + 'IR98 IQ964 IE353 IM44 IL972 JM1876 JE44 JO962 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 '
  + 'LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 RE262 YT262 FM691 MD373 MC377 '
  + 'MN976 ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NC687 NZ64 NI505 NE227 NG234 NU683 NF672 KP850 MK389 MP1670 '
  + 'NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1787 QA974 RO40 RW250 SH290 KN1869 LC1758 '
  + 'PM508 VC1784 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 '
  + 'LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1868 TN216 TR90 TM993 TC1649 '
  + 'TV688 UG256 UA380 AE971 UY598 UZ998 VU678 VA39 VE58 VN84 VI1340 WF681 YE967 ZM260 ZW263';
export const DIAL: Record<string, string> = Object.fromEntries(CODES.split(' ').map((c) => [c.slice(0, 2), c.slice(2)]));
/** Here a zero can be the first digit of a number, in the international form as well. */
const ZERO = 'IT VA SM CI BJ BF CG TJ GA RW';
/** The trunk prefix, dialled before a number inside the country only, where it is not simply a 0. */
const TRUNK: Record<string, RegExp> = {
  RU: /^8(?=\d{10}$)/, KZ: /^8(?=\d{10}$)/, BY: /^(?:80?|0)(?=\d{9}$)/, TM: /^8(?=\d{8}$)/, LT: /^[08](?=\d{8}$)/, MH: /^1(?=\d{7}$)/,
  HU: /^06(?=\d{8,9}$)|^0/, MX: /^(?:0?1|04[45])(?=\d{10}$)|^0/, GA: /^0(?=\d{8}$)/, RW: /^0(?=\d{9}$)/,
};
/** Small countries with numbers of four to six digits. */
const SHORT = 'AD CK FK FO GL KI NC NF NU PM SB SH SR TK TO TV VU WF WS';
/** The longest number that begins with the country's own calling code, where that is more than nine digits. */
const LONG: Record<string, number> = { IN: 10, IT: 10, VA: 10, PK: 10, KZ: 10, RU: 10, ID: 10, BR: 11, DE: 11, AT: 11 };

export const digits = (text: string) => localDigits(text).replace(/\D/g, '');
/** What the field keeps of a text: the digits, of any script as 0 to 9, and the signs between them. */
export const written = (text: string) => text.replace(/\p{Nd}+/gu, (run) => localDigits(run)).replace(/[^\d\s().+-]/g, '');

/** Country of an international number: the longest calling code that starts it. */
export function countryOf(e164: string): string | undefined {
  const d = digits(e164);
  for (let len = 4; len > 0; len--) {
    const code = d.slice(0, len);
    const iso = Object.keys(DIAL).find((k) => DIAL[k] === code);
    if (iso) return iso;
  }
  return undefined;
}

/**
 * The digits of a number written in the international form, calling code first: behind a plus, or behind the code that is
 * dialled for it (00, in North America 011, in Australia 0011). Nothing for a number in the form of its own country.
 */
export function abroad(text: string, iso: string): string | undefined {
  const d = digits(text);
  if (/^\P{Nd}*[+\uff0b]/u.test(text)) return d;
  // Numbers begin with 00 in Tajikistan, and with 011 in many countries outside North America.
  const exit = DIAL[iso]?.startsWith('1') ? /^0?011(?=\d)|^00(?=[2-9]|1[02-9])/ : /^0011(?=\d)|^00(?=[2-9]|1[02-9])/;
  return iso !== 'TJ' && exit.test(d) ? d.replace(exit, '') : undefined;
}

/**
 * A number in the form of a country as the international digits: the calling code once, and no trunk prefix. `behind`:
 * the text stood behind a calling code, so it does not have one of its own.
 */
export function national(text: string, iso: string, behind = false): string {
  const code = DIAL[iso] ?? '';
  let d = digits(text);
  if (!d) return '';
  // Ten digits have the area code, which is a part of the calling code in the Caribbean (1 876).
  if (code.startsWith('1')) {
    d = d.replace(/^1(?=\d{10}$)/, '');
    return (d.length === 10 ? '1' : code) + d;
  }
  // 44 7911 123456: longer than any number of the country that begins with these digits.
  if (!behind && d.startsWith(code) && d.length > (SHORT.includes(iso) ? 6 : LONG[iso] ?? 9)) d = d.slice(code.length);
  const trunk = TRUNK[iso] ?? (ZERO.includes(iso) ? '' : /^0/);
  return code + d.replace(trunk, '');
}

/** A pasted number without its extension ("ext. 45", "#45", ";ext=45"), which the international form does not have. */
export const withoutExtension = (text: string) => text.replace(/(\p{Nd})[^\p{Nd}\p{L}#,;]*[\p{L}#,;].*$/su, '$1');

/**
 * Whether international digits can be a number: 8 to 15 of them (7 in a few small countries, 11 for +1 and +7), and no
 * trunk zero behind the calling code. The plans of the countries change too often to check more here.
 */
export function fits(number: string): boolean {
  const iso = countryOf(number);
  if (!iso) return false;
  const code = DIAL[iso] ?? '';
  if (code.startsWith('1')) return /^1[2-9]\d{9}$/.test(number);
  if (number[code.length] === '0' && !ZERO.includes(iso)) return false;
  return code === '7' ? number.length === 11 : number.length >= (SHORT.includes(iso) ? 7 : 8) && number.length <= 15;
}
