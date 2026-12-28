/** The fields of tests/wrappers.test.ts with a model in Vue, each with a second one inside. */
import { type Component, createApp, h, onMounted } from 'vue';
import { componentName } from '../../src/utils/names';
import * as wrappers from '../../src/vue';
import { idOf, type Model, MODELS, ready, take } from '../forms/models';

const field = (model: Model, place: 'outer' | 'inner', inside?: () => unknown) => {
  const wrapper: Component = Reflect.get(wrappers, componentName(model.tag));
  const id = idOf(model, place);
  return h(wrapper, { id, 'onUpdate:modelValue': (value: unknown) => take(id, value) }, inside);
};
createApp({
  setup() {
    onMounted(ready);
    return () => MODELS.map((model) => field(model, 'outer', () => field(model, 'inner')));
  },
}).mount('#root');
