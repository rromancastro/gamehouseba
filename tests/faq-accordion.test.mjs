import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createContext, SourceTextModule, SyntheticModule} from 'node:vm';
import * as jsxRuntime from 'react/jsx-runtime';

const require = createRequire(import.meta.url);
const {transformSync} = require('next/dist/build/swc');

async function load(name, mocks) {
  const source = await readFile(new URL(`../app/[locale]/components/${name}.jsx`, import.meta.url), 'utf8');
  const code = transformSync(source, {
    filename: `${name}.jsx`,
    jsc: {parser: {syntax: 'ecmascript', jsx: true}, transform: {react: {runtime: 'automatic'}}},
    module: {type: 'es6'},
  }).code;
  const context = createContext({});
  const target = new SourceTextModule(code, {context});
  await target.link(async name => {
    const values = name === 'react/jsx-runtime' ? jsxRuntime : mocks[name];
    assert.ok(values, name);
    const dependency = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, {context});
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await target.evaluate(); return target.namespace;
}

function descendants(node) {
  if (!node || typeof node !== 'object') return [];
  const children = [node.props?.children].flat(Infinity);
  return [node, ...children.flatMap(descendants)];
}

async function accordion() {
  let selected = null, currentId, nextId, shared;
  const react = {
    createContext: value => (shared = {Provider: 'faq-provider', current: value}),
    useContext: context => context.current,
    useState: () => [selected, value => {selected = typeof value === 'function' ? value(selected) : value;}],
    useId: () => `${currentId}-${nextId++}`,
  };
  const provider = await load('FaqAccordionProvider', {react});
  const legacy = await load('FaqItem', {react, './FaqAccordionProvider': provider, 'react-icons/io': {IoIosArrowDown: () => null}});
  const modern = await load('AnimatedSiteFaqItem', {react, './FaqAccordionProvider': provider, './siteFaq.module.scss': {default: {}}});
  const components = [legacy.FaqItem, modern.default, modern.default];
  const render = () => {
    shared.current = provider.FaqAccordionProvider({children: null}).props.value;
    return components.map((Component, index) => {
      currentId = `question-${index}`; nextId = 0;
      const article = Component({question: `Question ${index}`, children: `Answer ${index}`});
      const nodes = descendants(article);
      return {
        article,
        trigger: nodes.find(node => node.type === 'button' || node.props?.role === 'button'),
        answer: nodes.find(node => node.props?.inert !== undefined),
      };
    });
  };
  return {render};
}

test('hover opens only one question across legacy cards and FAQ categories, keeping answers inert while closed', async () => {
  const app = await accordion();
  let items = app.render();
  assert.ok(items.every(item => item.trigger.props['aria-expanded'] === false && item.answer.props.inert === true));
  for (const index of [0, 1, 2, 0]) {
    items[index].article.props.onPointerEnter({pointerType: 'mouse'});
    items = app.render();
    assert.deepEqual(items.map(item => item.trigger.props['aria-expanded']), items.map((_, i) => i === index));
    assert.deepEqual(items.map(item => item.answer.props.inert), items.map((_, i) => i !== index));
  }
});

test('touch uses click, a second click closes, and Escape does not close a different active question', async () => {
  const app = await accordion();
  let items = app.render();
  items[1].article.props.onPointerEnter({pointerType: 'touch'});
  assert.ok(app.render().every(item => item.trigger.props['aria-expanded'] === false));
  items[1].trigger.props.onClick();
  items = app.render(); assert.equal(items[1].trigger.props['aria-expanded'], true);
  items[1].trigger.props.onClick();
  assert.ok(app.render().every(item => item.trigger.props['aria-expanded'] === false));
  items = app.render();
  const previous = items[0].trigger;
  items[2].trigger.props.onClick();
  previous.props.onKeyDown({key: 'Escape'});
  items = app.render(); assert.equal(items[2].trigger.props['aria-expanded'], true);
  items[2].trigger.props.onKeyDown({key: 'Escape'});
  assert.ok(app.render().every(item => item.trigger.props['aria-expanded'] === false));
});

test('legacy keyboard activation supports Enter and Space and shares the active question with the other FAQs', async () => {
  const app = await accordion();
  let items = app.render();
  let prevented = 0;
  items[1].trigger.props.onClick();
  items = app.render();
  items[0].trigger.props.onKeyDown({key: 'Enter', preventDefault: () => prevented++});
  items = app.render();
  assert.deepEqual(items.map(item => item.trigger.props['aria-expanded']), [true, false, false]);
  items[0].trigger.props.onKeyDown({key: ' ', preventDefault: () => prevented++});
  assert.ok(app.render().every(item => item.trigger.props['aria-expanded'] === false));
  assert.equal(prevented, 2);
});
