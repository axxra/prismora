// Entry for tests/workflows.test.ts: the theme runtime on window, as an app's bundle would have it.
import { ThemeController, createTheme, noFlashScript } from '../../packages/elements/src/theme';

const api = { ThemeController, createTheme, noFlashScript };
(window as unknown as { pmTheme: typeof api }).pmTheme = api;
