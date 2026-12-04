// "Sec - urgent order / PATIENT ORDER" format.
// Fields are labeled lines. Delivery address is a freeform block.

const COUNTRY_CODES = {
  'united states': 'US', usa: 'US', germany: 'DE', 'united kingdom': 'GB',
  uk: 'GB', france: 'FR', spain: 'ES', italy: 'IT', netherlands: 'NL',
  austria: 'AT', switzerland: 'CH', sweden: 'SE', ireland: 'IE',
  australia: 'AU', canada: 'CA', malta: 'MT',
};

function countryCode(raw) {
  const s = String(raw || '').trim();
  if (/^[A-Z]{2}$/.test(s)) return s;
  return COUNTRY_CODES[s.toLowerCase()] || s.toUpperCase().slice(0, 2) || 'US';
}

export function detect(text) {
  return /PATIENT\s+ORDER/i.test(text) && /Delivery\s+Address/i.test(text);
}

export function parse(text) {
  function field(label) {
    const m = text.match(new RegExp(`${label}\\s*:?[ \\t]*([^\\n]+)`, 'i'));
    return m ? m[1].trim() : '';
  }

  const productName = field('Product');
  const strength = field('Strength');
  const qtyStr = field('Quantity to Dispatch');
  const qty = parseInt(qtyStr) || 1;
  const productText = [productName, strength].filter(Boolean).join(' ');

  const name = field('Patient Name');
  const phone = field('Telephone').replace(/[^0-9+]/g, '');

  // Extract delivery address block
  const addrMatch = text.match(/Delivery\s+Address\s*:?\s*\n([\s\S]+?)(?:URGENT|SAME.DAY|$)/i);
  let line1 = '', city = '', state = '', postcode = '', countryRaw = '';

  if (addrMatch) {
    const addrLines = addrMatch[1].split(/\n/).map((l) => l.trim()).filter(Boolean);
    // Skip first line if it's just the patient name repeated
    let start = 0;
    if (addrLines[0] && addrLines[0].toLowerCase() === name.toLowerCase()) start = 1;
    const parts = addrLines.slice(start);

    if (parts.length >= 3) {
      line1 = parts[0];
      // "City, State ZIP" pattern
      const csm = (parts[parts.length - 2] || '').match(/^(.+),\s+([A-Za-z\s]+?)\s+(\d{4,10}(?:-\d{4})?)\s*$/);
      if (csm) { city = csm[1].trim(); state = csm[2].trim(); postcode = csm[3]; }
      else { city = parts[parts.length - 2] || ''; }
      countryRaw = parts[parts.length - 1];
    } else if (parts.length === 2) {
      line1 = parts[0]; countryRaw = parts[1];
    } else if (parts.length === 1) {
      line1 = parts[0];
    }
  }

  // Auto-generate a reference from patient name + product
  const orderId = `URG-${name.replace(/\s+/g, '').slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

  return {
    source: 'urgent',
    orderId,
    recipient: {
      name, line1, line2: '', city, state, postcode,
      country: countryCode(countryRaw), phone, email: '',
    },
    productText,
    productLines: [`${qty} x ${productText}`],
    rawText: text,
  };
}
