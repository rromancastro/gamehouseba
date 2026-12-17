import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createContext, SourceTextModule, SyntheticModule} from 'node:vm';
import {createElement} from 'react';
import * as react from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import {createTranslator} from 'next-intl';
import {estimateBookingPrice} from '../app/lib/bookingPricing.mjs';

const require = createRequire(import.meta.url);
const {transformSync} = require('next/dist/build/swc');
const source = await readFile(new URL('../app/[locale]/components/PricingSimulator.jsx', import.meta.url), 'utf8');
const code = transformSync(source, {
  filename: 'PricingSimulator.jsx',
  jsc: {parser: {syntax: 'ecmascript', jsx: true}, transform: {react: {runtime: 'automatic'}}},
  module: {type: 'es6'},
}).code;

for (const locale of ['es', 'en']) {
  test(`pricing simulator renders ${locale} messages without missing keys and shows the daily deposit`, async () => {
    const errors = [];
    const messages = JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'));
    const context = createContext({console});
    const mocks = {
      react,
      'react/jsx-runtime': jsxRuntime,
      'next-intl': {useLocale: () => locale, useTranslations: namespace => createTranslator({locale, messages, namespace, onError: error => errors.push(error)})},
      'react-icons/fa': {FaCheck: () => createElement('svg')},
      '@/app/lib/bookingPricing.mjs': {estimateBookingPrice},
      '@/app/lib/publicPricesClient': {fetchPublicPricing: () => {throw Error('No browser fetch during server render');}},
      './LinkComponent': {LinkComponent: ({href, children, ...props}) => createElement('a', {href, ...props}, children)},
    };
    const target = new SourceTextModule(code, {context});
    await target.link(async name => {
      assert.ok(mocks[name], name);
      const values = mocks[name];
      const dependency = new SyntheticModule(Object.keys(values), function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      }, {context});
      await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await target.evaluate();
    const html = renderToStaticMarkup(createElement(target.namespace.PricingSimulator));
    assert.deepEqual(errors, []);
    assert.match(html, locale === 'es' ? /20\.000.*todos los días/ : /20,000.*every day/);
    assert.ok(!html.includes('30.000') && !html.includes('30,000'));
  });
}
