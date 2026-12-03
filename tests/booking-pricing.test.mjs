import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateBookingPrice, getPriceForPlayers } from '../app/lib/bookingPricing.mjs';

const prices = [
  {cantidad:'2 Personas',precio:49000}, {cantidad:'3 Personas',precio:39000},
  {cantidad:'4 Personas',precio:35000}, {cantidad:'5 Personas',precio:34000},
  {cantidad:'6 o mas personas',precio:33000},
];
const discount = {code:'SOLO_EFECTIVO',perPerson:4000};

test('the simulator and checkout share price tiers and exact cash totals', () => {
  for (const [players,unitPrice] of [[2,49000],[3,39000],[4,35000],[5,34000],[6,33000],[7,33000],[8,33000]]) {
    assert.equal(getPriceForPlayers(prices,players),unitPrice);
    assert.deepEqual(estimateBookingPrice(prices,players,discount),{
      unitPrice,total:unitPrice*players,cashUnitPrice:unitPrice-4000,cashTotal:(unitPrice-4000)*players,
    });
  }
});

test('missing prices or cash configuration never become fictional estimates', () => {
  assert.equal(estimateBookingPrice([],4,discount),null);
  assert.equal(getPriceForPlayers([],4,32000),32000);
  for (const config of [null,{code:'PRIVATE',perPerson:3000},{code:'SOLO_EFECTIVO',perPerson:-1},{code:'SOLO_EFECTIVO',perPerson:NaN}]) {
    const estimate=estimateBookingPrice(prices,4,config);
    assert.equal(estimate.total,140000);
    assert.equal(estimate.cashUnitPrice,null);
    assert.equal(estimate.cashTotal,null);
  }
  assert.equal(estimateBookingPrice(prices,4,{...discount,perPerson:999999}).cashTotal,0);
});
