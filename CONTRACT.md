# Data and calls (`lib/invoiceParts.js`, ES module, pure: no store, no clock, no packages)

## Order (only the fields used here; there are many others)
```
{ currency: 'L.E.' | 'USD' | ... (missing = 'L.E.'),
  items: [{ id: 'l1', description: 'Pump', unit: 'pcs', quantity: 10, alteredQty?: 8, pricePerUnit: 100, taxPercent: 14 }] }
```
Quantity of a line: `alteredQty` when it is set (0 counts as 0), else `quantity`; a missing or 0 `quantity` counts as 1. A missing or unreadable price or tax counts as 0.
Prices are 0 or more and may have more than two decimals. Entries of `items` that are not objects are left out. `description` and `unit` that are not text read as `''`.

`lineId` of a line: its `id` as text; when it has none, or an earlier line has the same: `'#' + position` in `items`, counted from 1 (left-out entries count too).

## Invoice (only the fields used here)
`{ parts: [{ lineId, qty, pricePerUnit, taxPercent, net, vat, wht }] }`: how many units of which line, at what price and tax rate, with which figures. A list may be
missing or hold entries that are not objects: these are left out. `invoices` below are always the invoices that count (cancelled ones are not in it).

## Calls
| call | answers |
|---|---|
| `shareOut(total, weights)` | whole numbers, one per weight, that add up to `total` (whole number, 0 or more); weights are 0 or more |
| `orderFigures(order)` | `{ currency, net, vat, gross, wht, lines: [{ at, lineId, description, unit, qty, pricePerUnit, taxPercent, net, vat, wht }] }`; `at` = index in `items` |
| `lineState(order, invoices)` | the same `lines`, each also with `invoiced` and `open` (quantities; `open` never below 0) |
| `quote(order, invoices, ask)` | `ask` = `[{ lineId, qty }]`; missing, null or `[]` = everything open. `{ ok: true, parts, net, vat, amount, wht }` or `{ ok: false, code, lineId?, asked?, open? }` |
| `allInvoiced(order, invoices)` | true / false |

Money is in the order's currency with two decimals; `gross` and `amount` = net + vat. `wht` is 1% of the net, always worked out; the caller decides whether it applies.
A part in the answer of `quote`: `{ lineId, description, unit, qty, pricePerUnit, taxPercent, net, vat, wht }`, in the order of the lines.
Inputs are never changed and no call throws, whatever is in them (a missing order or list too).
