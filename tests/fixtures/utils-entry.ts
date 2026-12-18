// Entry for tests/utils.test.ts: the helpers on window, as an app's bundle would have them.
import * as utils from '../../packages/elements/src/utils';
import * as motion from '../../packages/elements/src/motion';
import { adoptDocumentStyles } from '../../packages/elements/src/register';
import layers from '../../packages/elements/src/styles/layers';

Object.assign(window, { u: utils, m: motion, adoptDocumentStyles, layers });
