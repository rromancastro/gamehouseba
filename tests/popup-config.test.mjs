import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POPUP_CONFIG, createDefaultPopupSettings, validatePopupConfig, selectActivePopup, isPopupActive, popupDateTimeInput, popupDateTimeValue } from '../app/lib/popupConfig.js';

test('legacy configuration preserves the promotion and 12-second delay with a disabled second variant', () => {
    const { delaySeconds, startsAt, endsAt, ...legacy } = DEFAULT_POPUP_CONFIG;
    const settings = validatePopupConfig({ ...legacy, enabled: true });
    assert.equal(settings.variants.length, 2);
    assert.equal(settings.variants[0].title, legacy.title);
    assert.equal(settings.variants[0].enabled, true);
    assert.equal(settings.variants[0].delaySeconds, 12);
    assert.equal(settings.variants[1].enabled, false);
    assert.equal(settings.variants[0].startsAt, null);
});

test('activation is inclusive, expiration is exclusive, and overlap favors variant 1', () => {
    const first = { ...DEFAULT_POPUP_CONFIG, enabled: true, startsAt: '2026-12-03T15:00:00Z', endsAt: '2026-12-04T15:00:00Z' };
    const second = { ...DEFAULT_POPUP_CONFIG, enabled: true, code: 'SECOND' };
    const settings = { variants: [first, second] };
    assert.equal(selectActivePopup(settings, Date.parse(first.startsAt) - 1), second);
    assert.equal(selectActivePopup(settings, Date.parse(first.startsAt)), first);
    assert.equal(selectActivePopup(settings, Date.parse(first.endsAt)), second);
    assert.equal(isPopupActive({ ...first, enabled: false }, Date.parse(first.startsAt)), false);
    assert.equal(selectActivePopup(createDefaultPopupSettings()), null);
});

test('Buenos Aires date inputs round trip independently of the host timezone', () => {
    const value = popupDateTimeValue('2026-12-03T12:30');
    const settings = validatePopupConfig({ ...DEFAULT_POPUP_CONFIG, startsAt: value, delaySeconds: 0 });
    assert.equal(settings.variants[0].startsAt, '2026-12-03T15:30:00.000Z');
    assert.equal(popupDateTimeInput(settings.variants[0].startsAt), '2026-12-03T12:30');
    assert.equal(popupDateTimeInput(null), '');
    assert.equal(popupDateTimeValue(''), null);
    assert.equal(settings.variants[0].delaySeconds, 0);
});

test('rejects invalid dates, date ordering, variant counts and delays on either variant', () => {
    for (const date of ['bad', '2026-02-30T12:00:00-03:00', '2026-12-03T12:00:00']) {
        assert.throws(() => validatePopupConfig({ ...DEFAULT_POPUP_CONFIG, startsAt: date }), /fecha/);
    }
    assert.throws(() => validatePopupConfig({ ...DEFAULT_POPUP_CONFIG, startsAt: '2026-12-03T15:00:00Z', endsAt: '2026-12-03T15:00:00Z' }), /posterior/);
    for (const delay of [-1, 1.5, 3601, null, '', '12']) {
        const settings = createDefaultPopupSettings();
        settings.variants[1].delaySeconds = delay;
        assert.throws(() => validatePopupConfig(settings), /demora/);
    }
    assert.throws(() => validatePopupConfig({ variants: [DEFAULT_POPUP_CONFIG] }), /dos variantes/);
});
