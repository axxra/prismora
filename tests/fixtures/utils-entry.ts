// Entry for tests/utils.test.ts: the helpers on window, as an app's bundle would have them.
import * as utils from '../../packages/elements/src/utils';

(window as unknown as { u: typeof utils }).u = utils;
