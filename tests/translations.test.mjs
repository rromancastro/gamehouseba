import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const {parse} = require('next/dist/compiled/babel/parser');
const {traverse} = require('next/dist/compiled/babel/core');

async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (/\.(jsx?|mjs)$/.test(entry.name)) files.push(path);
  }
  return files;
}

function guarded(call, translator, key) {
  const has = node => node?.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
    node.callee.object.name === translator && node.callee.property.name === 'has' && node.arguments[0]?.value === key;
  for (let branch = call, parent = call.parentPath; parent; branch = parent, parent = parent.parentPath) {
    if (parent.isConditionalExpression() && branch.key === 'consequent' && has(parent.node.test)) return true;
    if (parent.isLogicalExpression({operator: '&&'}) && branch.key === 'right' && has(parent.node.left)) return true;
  }
  return false;
}

test('literal translation keys exist in both languages, while explicitly guarded optional messages may be absent', async () => {
  const messages = Object.fromEntries(await Promise.all(['es', 'en'].map(async locale => [locale,
    JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8')),
  ])));
  const failures = [];
  let checked = 0;
  for (const file of await sourceFiles(fileURLToPath(new URL('../app', import.meta.url)))) {
    const ast = parse(await readFile(file, 'utf8'), {sourceType: 'module', plugins: ['jsx']});
    traverse(ast, {CallExpression(call) {
      let callee = call.node.callee;
      if (callee.type === 'MemberExpression') {
        if (!['raw', 'rich', 'markup'].includes(callee.property.name)) return;
        callee = callee.object;
      }
      const key = call.node.arguments[0];
      if (callee.type !== 'Identifier' || key?.type !== 'StringLiteral') return;
      let init = call.scope.getBinding(callee.name)?.path.node.init;
      if (init?.type === 'AwaitExpression') init = init.argument;
      if (init?.type !== 'CallExpression' || !['useTranslations', 'getTranslations'].includes(init.callee.name)) return;
      let namespace = init.arguments[0];
      if (namespace?.type === 'ObjectExpression') namespace = namespace.properties.find(property => property.key?.name === 'namespace')?.value;
      if (namespace && namespace.type !== 'StringLiteral') return;
      if (guarded(call, callee.name, key.value)) return;
      checked++;
      const fullKey = [namespace?.value, key.value].filter(Boolean).join('.');
      for (const [locale, content] of Object.entries(messages)) {
        if (fullKey.split('.').reduce((value, segment) => value?.[segment], content) === undefined) {
          failures.push(`${file}:${call.node.loc.start.line} ${locale}: ${fullKey}`);
        }
      }
    }});
  }
  assert.ok(checked > 0);
  assert.deepEqual(failures, []);
});
