// Entry for tests/utils.test.ts: the helpers on window, as an app's bundle would have them.
import * as utils from '../../packages/elements/src/utils';
import * as motion from '../../packages/elements/src/motion';

Object.assign(window, { u: utils, m: motion });
