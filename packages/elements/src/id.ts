let uid = 0;
/** Stable-per-instance unique id for ARIA wiring inside a shadow root. */
export const nextId = (prefix = 'pm') => `${prefix}-${++uid}`;
