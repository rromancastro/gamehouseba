import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { createRequire } from 'node:module';
import { createElement, isValidElement } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTranslator } from 'next-intl';
import * as cardModel from '../app/lib/bookingCard.mjs';
import * as routes from '../app/lib/routes.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('next/dist/build/swc');
const source = await readFile(new URL('../app/[locale]/components/BookingRoomCard.jsx', import.meta.url), 'utf8');
const code = transformSync(source, {
    filename: 'BookingRoomCard.jsx',
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
    module: { type: 'es6' },
}).code;

async function component(locale = 'es') {
    const messages = JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'));
    const context = createContext({ console });
    const mocks = {
        'react/jsx-runtime': jsxRuntime,
        'next/image': { default: ({ src, alt, width, height }) => createElement('img', { src, alt, width, height }) },
        'next/link': { default: ({ href, children, ...props }) => createElement('a', { href, ...props }, children) },
        'next-intl': { useLocale: () => locale, useTranslations: namespace => createTranslator({ locale, messages, namespace }) },
        'react-icons/pi': { PiMapPinFill: () => createElement('svg'), PiMoonStarsFill: () => createElement('svg', { 'data-night': true }) },
        './Textura': { Textura: ({ select }) => createElement('div', { 'data-texture': select }) },
        '@/app/lib/bookingCard.mjs': cardModel,
        '@/app/lib/routes': routes,
    };
    const cardModule = new SourceTextModule(code, { context });
    await cardModule.link(async name => {
        assert.ok(mocks[name], `Unexpected import: ${name}`);
        const dependency = new SyntheticModule(Object.keys(mocks[name]), function () {
            for (const [key, value] of Object.entries(mocks[name])) this.setExport(key, value);
        }, { context });
        await dependency.link(() => {});
        await dependency.evaluate();
        return dependency;
    });
    await cardModule.evaluate();
    return cardModule.namespace.BookingRoomCard;
}

function elements(node) {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!isValidElement(node)) return [];
    return [node, ...elements(node.props.children)];
}

const date = new Date(2026, 11, 6, 12);
const slots = [
    { eventId: 'free', productId: 'room', startTime: '2026-12-06T16:45:00', numSeatsAvailable: 6 },
    { eventId: 'occupied', productId: 'room', startTime: '2026-12-06T18:00:00', numSeatsAvailable: 0 },
    { eventId: 'unknown-seats', productId: 'room', startTime: '2026-12-06T19:00:00' },
    { eventId: 'night', productId: 'room', startTime: '2026-12-07T01:00:00', numSeatsAvailable: 6 },
];
const props = {
    product: { productId: 'room', localSala: { key: 'elOtroLado', tiempo: '60 min', textura: 'gotas-rosas-aqua', link: '/recoleta/el-otro-lado' } },
    roomName: 'El Otro Lado', siteLabel: 'Sede Recoleta', capacity: { min: 2, max: 6 },
    image: '/reservas/salas/el-otro-lado/1.avif', imageCount: 3, slots, date,
    selectedSlot: slots[0], loading: false, availabilityError: false, canGoNextDay: true,
    onPreviousImage() {}, onNextImage() {}, onSelectSlot() {}, onNextDay() {},
    formatTime: time => time.slice(11, 16), isNightSlot: time => time.includes('T01:'),
};

test('cards render real availability, disabled occupied times, selected state, capacity and late-night icon', async () => {
    const Card = await component();
    const tree = Card(props);
    const html = renderToStaticMarkup(tree);
    assert.match(html, /3 turnos libres · Dom 6/);
    assert.match(html, /2 a 6 jugadores/);
    assert.match(html, /data-room="elOtroLado"/);
    assert.doesNotMatch(html, /bookingRoomCard__referenceTexture|data-texture/);
    assert.match(html, /data-night="true"/);
    const buttons = elements(tree).filter(node => node.type === 'button' && node.props.className?.includes('bookingRoomCard__slot'));
    assert.equal(buttons.length, slots.length);
    assert.equal(buttons[1].props.disabled, true);
    assert.equal(buttons[0].props['aria-pressed'], true);
    assert.match(buttons.at(-1).props['aria-label'], /Trasnoche 01:00/);
    assert.equal(elements(tree).some(node => node.type === 'a'), false);
});

test('time selection and carousel controls invoke their own callbacks', async () => {
    const Card = await component();
    const chosen = [], images = [];
    const tree = Card({ ...props, onSelectSlot: slot => chosen.push(slot.eventId), onPreviousImage: () => images.push(-1), onNextImage: () => images.push(1) });
    const buttons = elements(tree).filter(node => node.type === 'button');
    buttons.find(node => node.props.className === 'bookingRoomCard__previous').props.onClick();
    buttons.find(node => node.props.className === 'bookingRoomCard__next').props.onClick();
    buttons.find(node => node.props.className?.includes('bookingRoomCard__slot') && !node.props.disabled).props.onClick();
    assert.deepEqual(images, [-1, 1]);
    assert.deepEqual(chosen, ['free']);
});

test('photo links to the room page in the current language without enclosing carousel controls', async () => {
    for (const [locale, href] of [['es', '/es/recoleta/el-otro-lado'], ['en', '/en/recoleta/the-other-side']]) {
        const Card = await component(locale);
        const tree = Card(props);
        const photoLink = elements(tree).find(node => node.props.className === 'bookingRoomCard__photoLink');
        assert.equal(photoLink.props.href, href);
        assert.equal(elements(photoLink).some(node => node.type === 'button'), false);
        assert.match(renderToStaticMarkup(tree), new RegExp(`href="${href}"`));
    }
});

test('empty and sold-out dates offer the following calendar day and respect the booking window', async () => {
    const Card = await component();
    let nextDayCalls = 0;
    for (const emptySlots of [[], [slots[1]]]) {
        const tree = Card({ ...props, slots: emptySlots, onNextDay: () => nextDayCalls++ });
        const html = renderToStaticMarkup(tree);
        assert.match(html, /Sin turnos Dom 6/);
        assert.match(html, /Ver Lun 7/);
        elements(tree).find(node => node.props.className === 'bookingRoomCard__empty').props.children.props.onClick();
    }
    assert.equal(nextDayCalls, 2);
    const tree = Card({ ...props, slots: [], canGoNextDay: false });
    assert.equal(elements(tree).find(node => node.props.className === 'bookingRoomCard__empty').props.children.props.disabled, true);
});

test('loading and API failures do not falsely claim that a date is sold out', async () => {
    const Card = await component();
    for (const state of [{ loading: true }, { availabilityError: true }]) {
        const html = renderToStaticMarkup(Card({ ...props, slots: [], ...state }));
        assert.doesNotMatch(html, /Sin turnos|Ver Lun/);
    }
});

test('short day labels handle month/year boundaries without mutating the current date', () => {
    const lastDay = new Date(2026, 11, 31, 12);
    const next = cardModel.getNextBookingCardDate(lastDay);
    assert.equal(lastDay.getFullYear(), 2026);
    assert.equal(cardModel.formatBookingCardDay(next), 'Vie 1');
    assert.equal(cardModel.formatBookingCardDay(next, 'en'), 'Fri 1');
});

test('English cards localize availability and next-day actions', async () => {
    const Card = await component('en');
    assert.match(renderToStaticMarkup(Card(props)), /3 slots available · Sun 6/);
    assert.match(renderToStaticMarkup(Card({ ...props, slots: [] })), /View Mon 7/);
});
