/** Standalone browser build: registers every element and exposes helpers on window.Prismora. */
import { registerIconLoader, registerIcons } from './components/icon';
import { define } from './registry';
import { toast } from './toast';
import { setMobile } from './sheet';
import { alert, confirm } from './confirm';
import { autoNative, haptic, isStandalone, onBack, syncThemeColor, trackKeyboard } from './native';
import { viewTransition } from './app-transition';
import { provideMessages } from './utils/locale';
import { VERSION } from './version';

define();
(globalThis as unknown as { Prismora: unknown }).Prismora = { VERSION, provideMessages, toast, confirm, alert, define, registerIcons, registerIconLoader, setMobile, autoNative, isStandalone, haptic, syncThemeColor, trackKeyboard, onBack, viewTransition };
