import test from 'node:test';
import assert from 'node:assert/strict';
import { orderFigures } from '../lib/invoiceParts.js';

test('worth of an order', () => {
    const f = orderFigures({ items: [{ id: 'l1', quantity: 10, pricePerUnit: 100, taxPercent: 14 }, { id: 'l2', quantity: 10, pricePerUnit: 100, taxPercent: 0 }] });
    assert.deepEqual([f.currency, f.net, f.vat, f.gross, f.wht], ['L.E.', 2000, 140, 2140, 20]);
});
