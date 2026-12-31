import test from 'node:test';
import assert from 'node:assert/strict';
import { allInvoiced, lineState, orderFigures, quote, shareOut } from '../lib/invoiceParts.js';

const order = items => ({ items });
const issue = (o, inv, ask) => {
    const q = quote(o, inv, ask);
    assert.equal(q.ok, true, JSON.stringify(q));
    inv.push({ parts: q.parts });
    return q;
};

test('shareOut uses largest remainder and stable ties', () => {
    assert.deepEqual(shareOut(2, [1, 1, 1]), [1, 1, 0]);
    assert.deepEqual(shareOut(7, [0, 0]), [0, 0]);
    assert.deepEqual(shareOut(0, [3, 2]), [0, 0]);
});

test('mixed tax order invoiced line by line matches order figures', () => {
    const o = order([{ id: 'a', quantity: 10, pricePerUnit: 100, taxPercent: 14 }, { id: 'b', quantity: 10, pricePerUnit: 100, taxPercent: 0 }]);
    const inv = [];
    const a = issue(o, inv, [{ lineId: 'a', qty: 10 }]);
    issue(o, inv, [{ lineId: 'b', qty: 10 }]);
    assert.deepEqual([a.net, a.vat, a.wht], [1000, 140, 10]);
    const f = orderFigures(o);
    const sum = k => inv.reduce((n, x) => n + x.parts.reduce((m, p) => m + Math.round(p[k] * 100), 0), 0);
    assert.deepEqual([sum('net'), sum('vat'), sum('wht')], [f.net * 100, f.vat * 100, f.wht * 100]);
    assert.equal(allInvoiced(o, inv), true);
});

test('odd cents are reconciled when invoiced unit by unit', () => {
    const o = order([{ id: 'x', quantity: 3, pricePerUnit: 33.333, taxPercent: 14 }]);
    const inv = [];
    for (let i = 0; i < 3; i++) issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    const f = orderFigures(o), sum = k => inv.reduce((n, x) => n + Math.round(x.parts[0][k] * 100), 0);
    assert.deepEqual([sum('net'), sum('vat'), sum('wht')], [f.net * 100, f.vat * 100, f.wht * 100]);
});

test('cancelled middle invoice can be replaced and finishing units take the remainder', () => {
    const o = order([{ id: 'x', quantity: 3, pricePerUnit: 0.335, taxPercent: 14 }]);
    const inv = [];
    issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    const cancelled = issue(o, inv, [{ lineId: 'x', qty: 1 }]); inv.pop();
    const replacement = issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    assert.equal(replacement.parts[0].qty, cancelled.parts[0].qty);
    issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    const f = orderFigures(o);
    assert.equal(Math.round(inv.reduce((s, x) => s + x.parts[0].net, 0) * 100), f.net * 100);
});

test('changed price is invoiced at its current amount', () => {
    const o = order([{ id: 'x', quantity: 2, pricePerUnit: 10, taxPercent: 10 }]);
    const inv = [];
    issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    o.items[0].pricePerUnit = 12;
    const q = issue(o, inv, [{ lineId: 'x', qty: 1 }]);
    assert.deepEqual([q.parts[0].net, q.parts[0].vat], [12, 1.2]);
});

test('adding a third line redistributes finished line tax cents to open lines', () => {
    const o = order([{ id: 'a', quantity: 1, pricePerUnit: 0.1, taxPercent: 14 }, { id: 'b', quantity: 1, pricePerUnit: 0.1, taxPercent: 14 }]);
    const inv = [];
    issue(o, inv, [{ lineId: 'a', qty: 1 }]);
    o.items.push({ id: 'c', quantity: 1, pricePerUnit: 0.1, taxPercent: 14 });
    issue(o, inv, []);
    assert.deepEqual(inv.flatMap(x => x.parts).map(p => p.vat), [0.02, 0.01, 0.01]);
});

test('errors have the specified precedence and zero value returns nothing', () => {
    const o = order([{ id: 'x', quantity: 1, pricePerUnit: 1 }]);
    assert.equal(quote(o, [], {}).code, 'not-a-list');
    assert.equal(quote(o, [], [{ lineId: 'missing', qty: -1 }]).code, 'unknown-line');
    assert.equal(quote(o, [], [{ lineId: 'x', qty: '1e3' }]).code, 'not-a-quantity');
    assert.equal(quote(o, [], [{ lineId: 'x', qty: 2 }]).code, 'too-many');
    assert.equal(quote(o, [], [{ lineId: 'x', qty: 0.5 }]).code, 'not-whole');
    assert.equal(quote(order([{ id: 'z', quantity: 1, pricePerUnit: 0 }]), []).code, 'nothing');
});

test('deterministic random cuts reconcile all four figures', () => {
    let seed = 918273;
    const rand = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let trial = 0; trial < 25; trial++) {
        const items = Array.from({ length: 3 + rand(4) }, (_, i) => ({ id: `l${i}`, quantity: 1 + rand(5), pricePerUnit: (1 + rand(8000)) / 100, taxPercent: [0, 5, 14, 20][rand(4)] }));
        const o = order(items), inv = [];
        let guard = 0;
        while (!allInvoiced(o, inv) && guard++ < 40) {
            const state = lineState(o, inv).filter(l => l.open > 0);
            const chosen = state[rand(state.length)];
            issue(o, inv, [{ lineId: chosen.lineId, qty: 1 + rand(chosen.open) }]);
        }
        assert.equal(allInvoiced(o, inv), true);
        const f = orderFigures(o);
        for (const [key, field] of [['net', 'net'], ['vat', 'vat'], ['wht', 'wht']]) {
            const total = inv.reduce((a, x) => a + x.parts.reduce((b, p) => b + Math.round(p[field] * 100), 0), 0);
            assert.equal(total, Math.round(f[key] * 100));
        }
    }
});
