/**
 * Questions of the survey. Replace the option lists with your own and `send` with a request to your server: the
 * page and `behavior.ts` read nothing else.
 */

export const scores = Array.from({ length: 11 }, (_, i) => ({ value: `${i}` }));
export const frequencies = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'A few times a week' },
  { value: 'monthly', label: 'A few times a month' },
  { value: 'rarely', label: 'Hardly ever' },
];
export const parts = [
  { value: 'roadmap', label: 'Roadmaps' },
  { value: 'tasks', label: 'Tasks and boards' },
  { value: 'reports', label: 'Reports' },
  { value: 'integrations', label: 'Integrations' },
  { value: 'mobile', label: 'The mobile app' },
];
export const aspects = [
  { id: 'speed', label: 'Speed' },
  { id: 'ease', label: 'Ease of use' },
  { id: 'support', label: 'Support' },
];

/** The follow-up question depends on the score: what went wrong, what is missing, or what works. */
export function followUp(score: number): { label: string; required: boolean } {
  if (score <= 6) return { label: 'What disappointed you?', required: true };
  if (score <= 8) return { label: 'What would make it a 10?', required: false };
  return { label: 'What do you like most?', required: false };
}

/** The demo's "send the answers". It gets every field of the form. Throw when the request fails: the page then says so. */
export function send(_answers: FormData): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  scores,
  frequencies,
  parts,
  aspects,
  /** Questions that must be answered: the score, how often, which parts, and the three ratings. */
  required: 4,
  progressText: '0 of 4 answered',
};
export type SurveyData = typeof data;
