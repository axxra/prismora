/**
 * Settings of the contact page. Replace `topics` and `channels` with your own, and `send` with a request to your
 * server: the page and `behavior.ts` read nothing else.
 */

const support = { value: 'support', label: 'Help with the product', answer: 'Support answers within one working day, on the Business plan within four hours.', order: false };
export const topics = [
  { value: 'sales', label: 'Talk to sales', answer: 'Sales answers within one working day.', order: false },
  support,
  { value: 'billing', label: 'A question about an invoice', answer: 'Billing answers within one working day. Add the invoice number so we can find it.', order: true },
  { value: 'security', label: 'Report a security problem', answer: 'Security answers within two hours, every day.', order: false },
  { value: 'other', label: 'Something else', answer: 'We answer within two working days.', order: false },
];

export const channels = [
  { icon: 'mail', title: 'Email', text: 'help@lumen.example', note: 'Answered within one working day' },
  { icon: 'message-circle', title: 'Chat', text: 'In the app, bottom right', note: 'Monday to Friday, 08:00 to 18:00 UTC' },
  { icon: 'phone', title: 'Phone', text: '+44 20 7946 0100', note: 'On the Business plan' },
  { icon: 'map-pin', title: 'Office', text: '12 Analytical Row, London N1 9GU', note: 'By appointment' },
];

/**
 * The demo's "send the message": it waits a moment and returns a reference. It gets every field of the form. Throw
 * when your server does not take it: the page then says that it was not sent.
 */
export function send(_message: FormData): Promise<{ reference: string }> {
  return new Promise((resolve) => setTimeout(() => resolve({ reference: 'LM-30418' }), 700));
}

export const data = {
  topics,
  topic: support.value,
  answer: support.answer,
  channels,
};
export type ContactData = typeof data;
