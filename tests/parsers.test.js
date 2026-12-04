import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dispatch } from '../src/parsers/index.js';
import { detectProduct } from '../src/data/midCodes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

describe('PDF parsers', () => {
  it('parses a D.H. single-order PDF text', () => {
    const orders = dispatch(fixture('dh.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('dh');
    expect(o.orderId).toBe('3092300');
    expect(o.recipient.name).toBe('Paula Cunningham');
    expect(o.recipient.line1).toBe('62 RIDGEWOOD DR');
    expect(o.recipient.city).toBe('TAUNTON');
    expect(o.recipient.state).toBe('MA');
    expect(o.recipient.postcode).toBe('02780');
    expect(o.recipient.phone).toBe('7742184083');
    expect(o.recipient.email).toBe('taraatgww@yahoo.com');
    expect(o.productText).toMatch(/Ozempic/i);
    expect(detectProduct(o.productText).key).toBe('ozempic');
  });

  it('captures line2 (unit/apt) for a D.H. order with a 3-line address', () => {
    const orders = dispatch(fixture('dh-unit.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.recipient.name).toBe('Edward Pike');
    expect(o.recipient.line1).toBe('1045 GULF OF MEXICO DRIVE');
    expect(o.recipient.line2).toBe('UNIT 405');
    expect(o.recipient.city).toBe('LONGBOAT KEY');
    expect(o.recipient.state).toBe('FL');
    expect(o.recipient.postcode).toBe('34228');
  });

  it('parses an Activa order PDF text', () => {
    const orders = dispatch(fixture('activa.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('activa');
    expect(o.orderId).toBe('1'); // "ORDER 1" in the PDF
    expect(o.orderDate).toEqual(new Date(2026, 4, 13)); // 13.05.2026
    expect(o.recipient.name).toBe('Desire Layfield');
    expect(o.recipient.line1).toBe('5422 Cumming Hwy NE');
    expect(o.recipient.line2).toBe('Ste 104');
    expect(o.recipient.city).toBe('Sugar Hill');
    expect(o.recipient.state).toBe('GA');
    expect(o.recipient.postcode).toBe('30518');
    expect(o.recipient.phone).toBe('6787658162');
    expect(o.productText).toMatch(/BOT 50IU/);
    expect(detectProduct(o.productText).key).toBe('botox');
  });

  it('captures every product line for a multi-product Activa order', () => {
    const orders = dispatch(fixture('activa-multi.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('activa');
    expect(o.productLines).toEqual([
      '2 x XEO 100IU (ENG)',
      '1 x BOT 50IU (ENG) *this is the 50IU*',
    ]);
    // Each line resolves to a product (XEO -> Xeomin, BOT -> Botox).
    expect(detectProduct(o.productLines[0]).key).toBe('xeomin');
    expect(detectProduct(o.productLines[1]).key).toBe('botox');
  });

  it('parses a K2 multi-order PDF text', () => {
    const orders = dispatch(fixture('k2.txt'));
    expect(orders.length).toBeGreaterThanOrEqual(2);
    const kevin = orders.find((o) => o.recipient.name === 'Kevin Reilly');
    expect(kevin).toBeDefined();
    expect(kevin.orderId).toBe('10101294'); // "ORDER #10101294"
    expect(kevin.recipient.line1).toBe('42 HUNTTING AVE');
    expect(kevin.recipient.city).toBe('EAST HAMPTON');
    expect(kevin.recipient.state).toBe('NY');
    expect(kevin.recipient.postcode).toBe('11937-2205');
    expect(kevin.recipient.phone).toBe('6317939695');
    expect(kevin.recipient.country).toBe('US');
    expect(kevin.productText).toMatch(/RESTYLANE/i);
    expect(detectProduct(kevin.productText).key).toBe('restylane');

    const george = orders.find((o) => o.recipient.name === 'George Hererra');
    expect(george).toBeDefined();
    expect(george.recipient.state).toBe('FL');
    expect(detectProduct(george.productText).key).toBe('dysport');
  });

  it('captures every product line in a multi-product K2 order', () => {
    const text = [
      'ORDER #10101988',
      'Order date: May 05, 2026',
      'Krypton 2.0',
      'Product Name Product Quantity',
      '1. 1',
      'BOTOX® 100u 100u 1 x 100u Vial*',
      '□',
      '2. 1',
      'BOTOX® 50u 50u 1 x 50u Vial*',
      '□',
      'Shipping Address',
      'Name: Ellen Radeker',
      'Address: 4622 SERENITY WOODS CT',
      'Country: UNITED STATES',
      'City: CHARLOTTE',
      'State: NC',
      'Zip: 28216-8700',
      'Phone: +14237629025',
      'Email:',
      'Marketing Notes:',
    ].join('\n');
    const orders = dispatch(text);
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.orderId).toBe('10101988');
    expect(o.productLines).toHaveLength(2);
    expect(o.productLines.every((l) => detectProduct(l).key === 'botox')).toBe(true);
  });

  it('parses a PDMS prescription PDF text', () => {
    const orders = dispatch(fixture('pdms.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('pdms');
    expect(o.recipient.name).toBe('Monica Reilly');
    expect(o.recipient.line1).toBe('4197 VERMONT AVE');
    expect(o.recipient.city).toBe('GRAND ISLAND');
    expect(o.recipient.state).toBe('NE');
    expect(o.recipient.postcode).toBe('68803-1061');
    expect(o.productText).toMatch(/Orencia/i);
    expect(detectProduct(o.productText).key).toBe('orencia');
  });

  it('parses a PDMS address with single-spaced labels (live renderer output)', () => {
    // The real pdfReader collapses runs of spaces to one, so "Address value"
    // arrives single-spaced — this is the case that was dropping the city/state.
    const text = [
      'PRESCRIPTION',
      'Patient Details: Date: 3/30/2026',
      'Name',
      'Monica Reilly',
      'DOB 5/4/1968',
      'Address 4197 VERMONT AVE, GRAND ISLAND, NE 68803-1061',
      'Drug Name: Brand (Generic)',
      'Orencia (Abatacept)',
    ].join('\n');
    const orders = dispatch(text);
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.recipient.name).toBe('Monica Reilly');
    expect(o.recipient.city).toBe('GRAND ISLAND');
    expect(o.recipient.state).toBe('NE');
    expect(o.recipient.postcode).toBe('68803-1061');
    expect(detectProduct(o.productText).key).toBe('orencia');
  });

  it('parses a multi-slip D.H. PDF (5 orders, one per page)', () => {
    const orders = dispatch(fixture('dh-packing-multi.txt'));
    expect(orders).toHaveLength(5);
    const keith = orders.find((o) => o.orderId === 'EODGCW');
    expect(keith.recipient.name).toBe('Keith Williams');
    expect(keith.recipient.city).toBe('GILLETTE');
    expect(keith.recipient.state).toBe('WY');
    const kaleigh = orders.find((o) => o.orderId === 'NYKRJJ');
    expect(kaleigh.recipient.name).toBe('Kaleigh N Sullivan');
    expect(kaleigh.recipient.line1).toBe('1050 WATER ST');
    expect(kaleigh.recipient.line2).toBe('UNIT 1903');
    expect(kaleigh.recipient.city).toBe('TAMPA');
    expect(detectProduct(kaleigh.productText).key).toBe('ozempic');
    const alva = orders.find((o) => o.orderId === 'VJTSJL');
    expect(alva.recipient.line1).toBe('RR 1 BOX 74');
    expect(alva.recipient.line2).toBe('4270 R ROAD');
    expect(alva.recipient.city).toBe('HOOKER');
  });

  it('parses a D.H. packing-slip format (new layout with alphanumeric order ID)', () => {
    const orders = dispatch(fixture('dh-packing.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('dh');
    expect(o.orderId).toBe('CKRCXV');
    expect(o.recipient.name).toBe('Robert Clausen');
    expect(o.recipient.line1).toBe('4416 Norrisville rd');
    expect(o.recipient.city).toBe('White hall');
    expect(o.recipient.state).toBe('MD');
    expect(o.recipient.postcode).toBe('21161-9607');
    expect(o.recipient.phone).toBe('4102361545');
    expect(o.recipient.email).toBe('boblala1@gmail.com');
    expect(o.productText).toBe('Jardiance 25 mg');
  });

  it('parses an OCC packing-slip PDF text', () => {
    const orders = dispatch(fixture('occ.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('occ');
    expect(o.orderId).toBe('313310');
    expect(o.recipient.name).toBe('JACKIE HORST');
    expect(o.recipient.line1).toBe('260 ROSEGLEN RD');
    expect(o.recipient.city).toBe('DUNCANNON');
    expect(o.recipient.state).toBe('PA');
    expect(o.recipient.postcode).toBe('17020-9737');
    expect(o.productText).toMatch(/Mounjaro/i);
    expect(detectProduct(o.productText).key).toBe('mounjaro');
  });

  it('parses a K2 packing-slip (OCR format) with multiple slips', () => {
    const orders = dispatch(fixture('k2packing.txt'));
    expect(orders.length).toBeGreaterThanOrEqual(3);
    const linette = orders.find((o) => o.recipient.name === 'Linette Nawrocki');
    expect(linette).toBeDefined();
    expect(linette.source).toBe('k2packing');
    expect(linette.orderId).toBe('10120646'); // order number for display
    expect(linette.slipId).toBe('353767');   // slip number for dedup
    expect(linette.recipient.city).toBe('Old Bridge');
    expect(linette.recipient.state).toBe('NJ');
    expect(linette.recipient.postcode).toBe('08857');
    expect(linette.recipient.phone).toBe('9082208689');
    expect(linette.productLines).toHaveLength(1);
    expect(linette.productLines[0]).toMatch(/^2 x/);
    expect(detectProduct(linette.productText).key).toBe('nabota');
    const brandi = orders.find((o) => o.recipient.name === 'Brandi Faudree');
    expect(brandi).toBeDefined();
    expect(brandi.productLines).toHaveLength(2);
    expect(brandi.productLines[0]).toMatch(/^1 x.*BOTOX/i);
    expect(brandi.productLines[1]).toMatch(/^1 x.*NABOTA/i);
    const ian = orders.find((o) => o.recipient.name === 'Ian M Kahane');
    expect(ian).toBeDefined();
    expect(ian.productLines[0]).toMatch(/^6 x/);
    expect(detectProduct(ian.productText).key).toBe('jubbonti');
  });

  it('parses a K2 packing-slip (text-based format) with 6 slips including 3 same-order', () => {
    const orders = dispatch(fixture('k2packing-text.txt'));
    expect(orders).toHaveLength(6);
    // Each slip gets a unique orderId (the slip number), so same-order Ian slips are NOT deduped
    const ianOrders = orders.filter((o) => o.recipient.name === 'Ian M Kahane');
    expect(ianOrders).toHaveLength(3);
    expect(ianOrders.every((o) => o.orderId === '10120591')).toBe(true); // shared order number
    expect(ianOrders.map((o) => o.slipId).sort()).toEqual(['353752', '353755', '353756']); // unique slip IDs
    // qty should be distinct: 6, 6, 8
    const ianQtys = ianOrders.map((o) => o.productLines[0]).sort();
    expect(ianQtys).toContain('6 x Jubbonti® 60mg 60 / mg/ml 1 / pre-filled syringe(s)');
    expect(ianOrders.map((o) => o.productLines[0]).filter((l) => /^8 x/.test(l))).toHaveLength(1);
    // Brandi has two products
    const brandi = orders.find((o) => o.recipient.name === 'Brandi Faudree');
    expect(brandi.productLines).toHaveLength(2);
    expect(brandi.productLines[0]).toMatch(/^1 x.*BOTOX/i);
    expect(brandi.productLines[1]).toMatch(/^1 x.*NABOTA/i);
    // Linette: Nabota x2
    const linette = orders.find((o) => o.recipient.name === 'Linette Nawrocki');
    expect(linette.orderId).toBe('10120646');  // order number for display
    expect(linette.slipId).toBe('353767');      // slip number for dedup
    expect(linette.productLines[0]).toBe('2 x NABOTA® (JEUVEAU®) 200u 200u 1 x 200 Units Vial');
    // Gardasil: qty 3, no batch number in product text
    const robert = orders.find((o) => o.recipient.name === 'Robert Bjork');
    expect(robert.productLines[0]).toMatch(/^3 x/);
    expect(robert.productLines[0]).toMatch(/GARDASIL/i);
  });

  it('parses a Secil short-order PDF text', () => {
    const orders = dispatch(fixture('secil.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('secil');
    expect(o.orderId).toBe('236'); // "Order-236" in the PDF
    expect(o.recipient.name).toBe('Elizabeth VanderPloeg');
    expect(o.recipient.line1).toBe('2783 Creekview Trl');
    expect(o.recipient.city).toBe('Palo');
    expect(o.recipient.state).toBe('IA');
    expect(o.recipient.postcode).toBe('52324');
    expect(o.recipient.phone).toBe('+13192135424');
    expect(o.recipient.email).toBe('evploeg26@gmail.com');
    expect(o.productText).toMatch(/Meriofert/i);
  });

  it('parses a Purita Peptides fulfillment pick list', () => {
    const orders = dispatch(fixture('purita.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('purita');
    expect(o.orderId).toBe('A6489-4665');
    expect(o.recipient.name).toBe('Karina Christensen');
    expect(o.recipient.line1).toBe('Grønnevej 32');
    expect(o.recipient.city).toBe('Tørring');
    expect(o.recipient.country).toBe('DK');
    expect(o.recipient.postcode).toBe('7160');
    expect(o.recipient.phone).toBe('+4550564694');
    expect(o.recipient.email).toBe('karinachr@live.dk');
    expect(o.productLines).toHaveLength(2);
    expect(o.productLines[0]).toMatch(/^1 x/);
    expect(o.productLines[0]).toMatch(/Retatrutide/i);
    expect(o.productLines[1]).toMatch(/^3 x/);
    expect(o.productLines[1]).toMatch(/Retatrutide/i);
  });

  it('parses an urgent PATIENT ORDER PDF text', () => {
    const orders = dispatch(fixture('urgent.txt'));
    expect(orders).toHaveLength(1);
    const o = orders[0];
    expect(o.source).toBe('urgent');
    expect(o.recipient.name).toBe('Elaine Sandoval');
    expect(o.recipient.line1).toBe('10328 Kristen Park Dr');
    expect(o.recipient.city).toBe('Orlando');
    expect(o.recipient.state).toBe('Florida');
    expect(o.recipient.postcode).toBe('32832');
    expect(o.recipient.country).toBe('US');
    expect(o.recipient.phone).toBe('+19548173809');
    expect(o.productText).toMatch(/Pomalidomide/i);
  });
});
