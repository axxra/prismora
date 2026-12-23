/** The form page in the browser: the server's HTML is there, the elements load after React has hydrated it. */
import { hydrateRoot } from 'react-dom/client';
import { wrongBooleans } from '../forms/booleans';
import { forms } from '../forms/controls';
import { Forms } from './forms-app';

const errors: string[] = [];
Object.assign(window, { forms, wrongBooleans, saves: [], recoverable: errors });
hydrateRoot(document.getElementById('root')!, <Forms />, { onRecoverableError: (e) => errors.push(String(e)) });
