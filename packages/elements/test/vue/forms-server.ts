import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { Booleans, Forms } from './forms-app';

export const html = (): Promise<string> => renderToString(createSSRApp(Forms));
export const booleansHtml = (): Promise<string> => renderToString(createSSRApp({ render: () => h(Booleans, { on: false }) }));
