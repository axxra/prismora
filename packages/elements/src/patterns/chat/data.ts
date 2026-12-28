/**
 * Sample conversations of the chat page. Replace `conversations` with what your server returns, and the scripted
 * `replies` with messages that arrive over your connection: the page and `behavior.ts` read nothing else.
 */

type Presence = 'online' | 'busy' | 'away' | 'offline';
export type Message = { from: 'me' | 'them'; name: string; time: string; text: string; status: string };
export type Conversation = {
  id: string; name: string; about: string; status: Presence; unread: number; time: string; last: string;
  messages: Message[];
  /** What the other side answers, in order, each time you send a message (the demo's "incoming messages"). */
  replies: string[];
};

/** me (1) or them (0), sender, time, text */
type Row = [0 | 1, string, string, string];
const thread = (rows: Row[]): Message[] => rows.map(([me, name, time, text]) => ({ from: me ? 'me' : 'them', name, time, text, status: me ? 'Read' : '' }));
const make = (id: string, name: string, about: string, status: Presence, unread: number, time: string, rows: Row[], replies: string[]): Conversation => {
  const messages = thread(rows);
  const last = messages.at(-1);
  return { id, name, about, status, unread, time, last: last?.from === 'me' ? `You: ${last.text}` : last?.text ?? '', messages, replies };
};

export const conversations: [Conversation, ...Conversation[]] = [
  make('grace', 'Grace Hopper', 'Design lead · online', 'online', 0, '09:44', [
    [0, 'Grace Hopper', '09:41', 'Morning! Is the November invoice ready to send?'],
    [1, 'You', '09:42', 'Almost. I am adding the last two line items now.'],
    [0, 'Grace Hopper', '09:43', 'Great, thank you. Could you copy finance as well?'],
    [1, 'You', '09:44', 'Will do. Sending in ten minutes.'],
  ], ['Perfect. I will let Katherine know it is coming.', 'Thanks, that is everything from me.', 'Talk later!']),
  make('design', 'Design team', '5 people · Alan, Grace, Hedy and 2 more', 'online', 3, '09:30', [
    [0, 'Alan Turing', '09:12', 'The new icon set is in the library. About 450 of them.'],
    [0, 'Hedy Lamarr', '09:20', 'Lovely. Are the brand marks in there too?'],
    [0, 'Alan Turing', '09:24', 'They are in a separate entry so they do not bloat the main set.'],
    [0, 'Grace Hopper', '09:30', 'Can someone review the empty states before lunch?'],
  ], ['Thank you! I will merge after your pass.', 'Noted.']),
  make('katherine', 'Katherine Johnson', 'Data analyst · in a meeting', 'busy', 1, 'Mon', [
    [1, 'You', 'Mon 14:02', 'Do you have the cohort numbers for November?'],
    [0, 'Katherine Johnson', 'Mon 15:40', 'Numbers attached. Retention is up two points on October.'],
  ], ['Yes, I can walk you through it tomorrow at 10.', 'Sent the invite.']),
  make('alan', 'Alan Turing', 'Frontend engineer · away', 'away', 0, 'Mon', [
    [0, 'Alan Turing', 'Mon 11:05', 'Tab bar counts are on the icon now. Want to take a look?'],
    [1, 'You', 'Mon 11:20', 'Looks right on my phone. Ship it.'],
  ], ['Shipping it now.']),
  make('support', 'Support rota', '8 people · this week: Tim', 'online', 0, 'Fri', [
    [0, 'Tim Berners-Lee', 'Fri 16:10', 'Quiet week. Two tickets left open, both waiting on the customer.'],
    [1, 'You', 'Fri 16:32', 'Thanks Tim. I am on next week.'],
  ], ['Good luck. The runbook is pinned.']),
  make('margaret', 'Margaret Hamilton', 'Engineering manager · offline', 'offline', 0, '28 Nov', [
    [0, 'Margaret Hamilton', '28 Nov 10:00', 'Planning is moved to Thursday. Same room.'],
    [1, 'You', '28 Nov 10:04', 'Works for me.'],
  ], []),
];

const [first] = conversations;

export const data = {
  conversations,
  /** The conversation that is open at the start. */
  open: first.id,
  name: first.name,
  about: first.about,
  status: first.status,
  thread: first.messages,
};
export type ChatData = typeof data;
