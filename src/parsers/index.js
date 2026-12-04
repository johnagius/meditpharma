import * as activa from './activa.js';
import * as dh from './dh.js';
import * as k2 from './k2.js';
import * as k2packing from './k2packing.js';
import * as occ from './occ.js';
import * as pdms from './pdms.js';
import * as purita from './purita.js';
import * as secil from './secil.js';
import * as urgent from './urgent.js';

const PARSERS = [
  { name: 'pdms', mod: pdms },
  { name: 'dh', mod: dh },
  { name: 'occ', mod: occ },      // before k2 — OCC has "PACKING SLIP FOR ORDER #"
  { name: 'k2packing', mod: k2packing }, // before k2 — pick list has "PACKING SLIP: N"
  { name: 'k2', mod: k2 },
  { name: 'activa', mod: activa },
  { name: 'secil', mod: secil },
  { name: 'purita', mod: purita },
  { name: 'urgent', mod: urgent },
];

export function dispatch(text) {
  for (const p of PARSERS) {
    if (p.mod.detect(text)) {
      const result = p.mod.parse(text);
      if (!result) continue;
      if (result.multi) {
        return result.orders.map((o) => ({ ...o, source: o.source || p.name }));
      }
      return [result];
    }
  }
  return [];
}

export { activa, dh, k2, k2packing, occ, pdms, purita, secil, urgent };
