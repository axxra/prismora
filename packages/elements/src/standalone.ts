/** Standalone browser build: registers every element and exposes helpers on window.Prismora. */
import { registerIcons } from './components/icon';
import { define } from './registry';
import { toast } from './toast';
import { setMobile } from './sheet';

define();
(globalThis as unknown as { Prismora: unknown }).Prismora = { toast, define, registerIcons, setMobile };
