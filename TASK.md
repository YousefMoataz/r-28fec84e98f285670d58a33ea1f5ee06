# Task

Write `lib/invoiceParts.js`. An order is invoiced in several invoices, each for some units of some lines. Every invoice must show its own right net, tax and 1%
withholding, and when the whole order is invoiced, all invoices together must give exactly the figures of the order, to the cent. `CONTRACT.md` has the data and the calls.

## 1. `shareOut(total, weights)`
Each weight gets `total x weight / sum of the weights`, rounded down; the units still left go one by one to the largest remainders (equal remainders: the earlier one
first). A weight of 0 gets 0. All weights 0, or none: all 0.

## 2. The order and its lines: `orderFigures`
- Order: `net` = the sum of quantity x price of all lines, rounded once at the end; `gross` = the sum of quantity x price x (1 + tax / 100), rounded once at the end;
  `vat = gross - net`. `wht` = 1% of the sum of the line nets, each line rounded to cents first; the 1% is rounded to cents.
- Lines: `net` of the lines = `shareOut` of the order's net by quantity x price; `vat` of the lines = `shareOut` of the order's tax by quantity x price x tax; `wht` =
  `shareOut` of the order's `wht` by quantity x price. So the lines always add up to the order, and a line without tax gets no tax.

## 3. What is open: `lineState`
`invoiced` = the units of the line in all invoices, `open` = its quantity less that.

## 4. The figures of an invoice: `quote`
- For `q` units of a line: `net = q x price`, `vat = q x price x tax / 100`, `wht = q x price / 100`, each rounded to cents, but never more than what the other invoices leave of the
  line's own figure of rule 2.
- **The units that finish a line** (nothing of it is open afterwards) take the rest: the line's figure less what the other invoices have of it. So the invoices of a
  finished line add up to the line, in whatever order they came and also when one in between was cancelled.
- When another invoice has units of this line at **another price or tax rate** than the line has now, both points above do not hold for this line: its units are simply
  `q x price` and so on. (The order was corrected later; the old invoices are corrected one after the other, and with the last one everything adds up again.)
- **The order changed after a line was finished.** A line added, or units raised, can move a cent of the shares of rule 2 also for lines that are already invoiced in full. A finished line stays as it is invoiced. For each of
  net, tax and wht: `off` = the sum over the finished lines of (invoiced less the line's figure of now). The open line with the largest `quantity x price` (tax: `x tax`; equal: the earlier one; 0: never) then aims at its own figure
  less `off`, but not below what is invoiced of it; what it cannot take goes to the next largest. With these aims both points above work as before, so the invoices of the full order again give exactly the order. Left out of `off`:
  finished lines invoiced at another price or rate than now, and those that differ by more than (number of lines + 1) cents (old invoices with figures of their own: these stay). `orderFigures` and `lineState` do not change by this.
- `amount = net + vat`. The figures of the invoice are the sums of its parts.
- Quantities: whole numbers from 0 to what is open; also a fraction when it is exactly all that is open (old orders). A plain numeric text (`'3'`) is fine. 0 units: no part.
- Refused, first problem in the order of `ask`: `'not-a-list'` (`ask` is something else); `'unknown-line'` (also an entry that is no object) and `'twice'`; `'not-a-quantity'` (negative, no number,
  `'1e3'`, `true`...); `'too-many'` with `asked` and `open`; `'not-whole'`. All with `lineId` as it was asked (except the first one). `'nothing'`: the invoice would be worth 0.

## 5. `allInvoiced`
There is at least one invoiced part, and of every line with a price above 0 nothing is open. (Lines that cost nothing do not keep an order open.)

## 6. Exact
Work in whole cents; 0.1 + 0.2 is 0.3 in every figure, and no quantity reads 0.30000000000000004. No negative figure. 300 lines with 40 invoices each: `quote` in under 200 ms.

## Example
Lines: 10 x 100.00 at 14% and 10 x 100.00 at 0%. Order: net 2,000.00, tax 140.00, gross 2,140.00, wht 20.00. An invoice for the first line only: net 1,000.00, tax 140.00, amount 1,140.00, wht 10.00.

## Done when
`npm test` passes with your own tests in `test/` for every point above, at least these situations each in its own test: a mixed-tax order invoiced line by line; a line of odd cents (3 x 33.333 at 14%)
invoiced unit by unit; an invoice in the middle cancelled and issued again; a changed price; a third line added after the first one is
invoiced in full (0.10 at 14%, three times: tax 0.02 + 0.01 + 0.01 = 0.04); random orders cut at random until all is invoiced, with all four sums compared. `test/current.test.js` stays as it is
and passes. Change only `lib/invoiceParts.js` and `test/`.
