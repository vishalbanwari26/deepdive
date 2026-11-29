import { readFileSync } from 'node:fs';
import { plan, explain } from '../docs/plan.js';
const { prices } = JSON.parse(readFileSync(new URL('../docs/prices.json', import.meta.url)));
const from = prices[0].t, last = prices.at(-1).t + 900;
const check = (label, args) => { const r = plan(prices, args); console.log(`${label.padEnd(22)} ${r.ok ? 'plan ok' : 'REFUSED'}`); if (!r.ok) console.log('  ' + explain(r)[0]); };
check('zero power', { mw: 0, hours: 3, from, to: last, contiguous: true });
check('past published data', { mw: 4, hours: 3, from, to: last + 6 * 3600, contiguous: true });
check('window too short', { mw: 4, hours: 3, from, to: from + 7200, contiguous: true });
check('inside the data', { mw: 4, hours: 3, from, to: last, contiguous: true });
