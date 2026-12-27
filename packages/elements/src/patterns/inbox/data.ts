/**
 * Sample mail of the inbox page. Replace `messages` with your own and `loadNew` with a request to your server: the page
 * and `behavior.ts` read nothing else.
 */

export type Folder = 'inbox' | 'sent' | 'archive' | 'trash';

export interface Message {
  id: string;
  /** The other person: the sender, or the recipient of a sent message. */
  from: string;
  email: string;
  subject: string;
  /** Paragraphs of the message. */
  body: string[];
  /** When it arrived, as shown in the list. */
  time: string;
  folder: Folder;
  read: boolean;
  starred: boolean;
  label: string;
  files: string[];
}

type Row = [from: string, subject: string, body: string, time: string, label: string, flags?: string, files?: string[]];
/** A customer writes from its own domain, a colleague and what Lumen itself sends from ours. */
const address = (name: string, label: string) => {
  const word = name.replace('Lumen ', '').replace(/ .*/, '').toLowerCase();
  return label === 'Customer' ? `office@${word}.example` : `${word}@lumen.example`;
};

/** Flags: u = unread, s = starred, a = archived, o = sent by you. */
const rows: Row[] = [
  ['Grace Hopper', 'Compiler review moved to Thursday 3 pm', 'Hi all, the compiler review is now on Thursday at 3 pm in the main room. Please read the draft notes before then; the open questions are at the end.\nBring anything that blocked you this sprint. We will keep it to 45 minutes.', '9:41', 'Team', 'us', ['review-notes.pdf']],
  ['Alan Turing', 'Re: the test results look promising', 'I ran the suite again on the new build. All but two cases pass, and both failures are in the importer.\nI can pair on them tomorrow morning if that helps.', '8:12', 'Team', 'u'],
  ['Northwind Traders', 'Question about our renewal', 'We would like to move from Pro to Business before the renewal in January. Can you tell us what changes for our 40 seats?\nA short call this week would be ideal.', '7:55', 'Customer', 'u'],
  ['Katherine Johnson', 'Trajectory figures attached', 'The figures for the Q1 forecast are attached, with the assumptions on the first sheet.\nTell me if you want the pessimistic case as well.', 'Mon', 'Team', '', ['forecast-q1.xlsx', 'assumptions.pdf', 'chart.png']],
  ['Billing', 'Your invoice for December is ready', 'Invoice INV-2061 for $120.00 is ready. It will be charged to the card ending in 4242 on December 15.\nYou can download it from Billing at any time.', 'Mon', 'Billing', 'u', ['INV-2061.pdf']],
  ['Margaret Hamilton', 'Launch checklist, final version', 'This is the final checklist for the launch on the 12th. Every item has an owner now.\nThe only open risk is the data migration; I added a rollback step for it.', 'Sun', 'Team', 's', ['launch-checklist.pdf']],
  ['Emmy Noether', 'Notes from the roadmap session', 'Thanks for joining. The three themes we agreed on are speed, sharing and reporting.\nI will turn them into goals by Friday.', 'Sun', 'Team'],
  ['Globex', 'Single sign-on is not working for two people', 'Two of our people get sent back to the sign-in page after they authenticate. Everyone else is fine.\nTheir addresses are in the attached file.', 'Sat', 'Customer', 's', ['affected-users.csv']],
  ['Lumen updates', 'New: metrics beside your roadmap', 'You can now pin a metric to any roadmap item and see whether the work moved the number.\nIt is available on every paid plan from today.', 'Sat', 'Updates'],
  ['Tim Berners-Lee', 'Link to the design review', 'The recording and the slides are in the shared folder. The main change is the new navigation.\nComments are open until Wednesday.', 'Fri', 'Team'],
  ['Initech', 'Can we get a quote for 120 seats?', 'We are comparing tools for next year and need a quote for 120 seats on a yearly plan.\nA reply by the end of the week would help us a lot.', 'Fri', 'Customer'],
  ['Hedy Lamarr', 'Wi-Fi in the new office', 'The access points on the second floor are being replaced on Tuesday night.\nExpect a short outage between 10 and 11 pm.', 'Thu', 'Team'],
  ['Billing', 'Payment received, thank you', 'We received your payment of $120.00 for invoice INV-2059.\nNothing more is needed from you.', 'Thu', 'Billing'],
  ['Linus Torvalds', 'Patch for the importer', 'I sent a patch that fixes the two failing cases. It also removes a copy that slowed large files down.\nPlease have a look when you can.', 'Wed', 'Team', 's'],
  ['Umbrella Health', 'Security questionnaire', 'Our security team needs the attached questionnaire filled in before we can sign.\nMost answers should be in your trust page.', 'Wed', 'Customer', '', ['questionnaire.docx']],
  ['Lumen updates', 'Your weekly summary', '34 tasks shipped, 5 more than the week before. Cycle time went down to 2.1 days.\nOpen the dashboard to see the details.', 'Tue', 'Updates'],
  ['Radia Perlman', 'Network change on Friday', 'We are moving the staging environment to the new network on Friday afternoon.\nDeploys to staging are paused from 2 to 4 pm.', 'Tue', 'Team'],
  ['Barbara Liskov', 'Review of the permissions model', 'I read the proposal. The roles are clear; the part about inherited permissions needs one more example.\nHappy to talk it through.', 'Nov 28', 'Team', 'a'],
  ['Stark Industries', 'Contract signed', 'The signed contract is attached. We start with 60 seats on January 2.\nLooking forward to working together.', 'Nov 27', 'Customer', 'a', ['contract.pdf']],
  ['Billing', 'Card ending in 4242 expires soon', 'The card on your account expires at the end of December.\nUpdate it in Billing to avoid an interruption.', 'Nov 26', 'Billing', 'a'],
  ['Northwind Traders', 'Re: Question about our renewal', 'Business adds single sign-on, roles and the audit log. For 40 seats the yearly price is $14,880.\nI can set up a call on Thursday.', 'Yesterday', 'Customer', 'o'],
  ['Grace Hopper', 'Draft agenda for the review', 'Here is a draft agenda: results, open questions, next steps.\nTell me what to add.', 'Mon', 'Team', 'o'],
  ['Initech', 'Quote for 120 seats', 'Thank you for your interest. The quote for 120 seats on the yearly Business plan is attached.\nIt is valid for 30 days.', 'Fri', 'Customer', 'o', ['quote-initech.pdf']],
];

export const messages: Message[] = rows.map(([from, subject, body, time, label, flags = '', files = []], i) => ({
  id: `m${i + 1}`,
  from,
  email: address(from, label),
  subject,
  body: body.split('\n'),
  time,
  folder: flags.includes('o') ? 'sent' : flags.includes('a') ? 'archive' : 'inbox',
  read: !flags.includes('u'),
  starred: flags.includes('s'),
  label,
  files,
}));

/** The message that arrives when the list is refreshed. */
const incoming: Message = {
  id: 'm-new', from: 'Dorothy Vaughan', email: address('Dorothy Vaughan', 'Team'), subject: 'Capacity plan for January',
  body: ['The capacity plan for January is ready for review. We need two more people on the platform team to keep the dates.', 'Can we talk about it on Monday?'],
  time: 'Now', folder: 'inbox', read: false, starred: false, label: 'Team', files: ['capacity-january.pdf'],
};

/** The newest messages, after a moment; the page leaves out those it has. In your app ask your server, and throw when no answer comes: the page says so. */
export function loadNew(): Promise<Message[]> {
  return new Promise((resolve) => setTimeout(() => resolve([incoming]), 700));
}

export const folders: { id: Folder | 'starred'; label: string }[] = [
  { id: 'inbox', label: 'Inbox' },
  { id: 'starred', label: 'Starred' },
  { id: 'sent', label: 'Sent' },
  { id: 'archive', label: 'Archive' },
  { id: 'trash', label: 'Trash' },
];

/** The message open at the start. */
const [open = incoming] = messages;

export const data = {
  /** Who is signed in: the sender of replies and new messages. */
  me: { name: 'Ada Lovelace', email: 'ada@lumen.example' },
  folders,
  messages,
  open,
  unread: `${messages.filter((m) => m.folder === 'inbox' && !m.read).length} unread`,
};
export type InboxData = typeof data;
