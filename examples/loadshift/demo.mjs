import { readFileSync } from 'node:fs';
import { plan, explain } from '../docs/plan.js';
const { prices } = JSON.parse(readFileSync(new URL('../docs/prices.json', import.meta.url)));
const first = prices[0].t, last = prices.at(-1).t + 900;
const show = (name, args) => {
  console.log(`\n== ${name}`);
  const r = plan(prices, args);
  console.log(r.ok ? 'PLAN' : 'REFUSED');
  explain(r, args.mw).forEach((l) => console.log('  ' + l));
};
show('Cold store 1.5 MW, 6 h, can pause', { mw: 1.5, hours: 6, from: first, to: last, contiguous: false });
show('Batch furnace 4 MW, 3 h, one block', { mw: 4, hours: 3, from: first, to: last, contiguous: true });
show('Window runs past published prices', { mw: 4, hours: 3, from: first, to: last + 6 * 3600, contiguous: true });
show('Window shorter than run time', { mw: 4, hours: 3, from: first, to: first + 2 * 3600, contiguous: true });
