// The figures of part invoices. See TASK.md; CONTRACT.md has the data and the calls.
// Today: one invoice for everything, plain sums. Replace all of it.
export const orderFigures = (order) => {
    let net = 0, gross = 0;
    order.items.forEach(it => { const l = it.quantity * it.pricePerUnit; net += l; gross += l * (1 + it.taxPercent / 100); });
    const two = (x) => Math.round(x * 100) / 100;
    return { currency: order.currency || 'L.E.', net: two(net), vat: two(two(gross) - two(net)), gross: two(gross), wht: two(net / 100), lines: [] };
};
export const shareOut = () => { throw new Error('to do'); };
export const lineState = () => { throw new Error('to do'); };
export const quote = () => { throw new Error('to do'); };
export const allInvoiced = () => { throw new Error('to do'); };
