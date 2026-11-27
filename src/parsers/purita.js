// Purita Peptides "FULFILLMENT PICK LIST" format.
// Supports multi-page PDFs (one order per page).
// Two field layouts exist:
//   Format A: "Name Karina Christensen"  (label + value on same line)
//   Format B: "Andira Stöwesand\nName"   (value on line before standalone label)

const COUNTRY_CODES = {
  denmark: 'DK', 'united states': 'US', usa: 'US', 'united kingdom': 'GB',
  germany: 'DE', france: 'FR', spain: 'ES', italy: 'IT', netherlands: 'NL',
  austria: 'AT', switzerland: 'CH', sweden: 'SE', norway: 'NO', finland: 'FI',
  poland: 'PL', portugal: 'PT', belgium: 'BE', ireland: 'IE', australia: 'AU',
  canada: 'CA', 'new zealand': 'NZ', japan: 'JP', 'south korea': 'KR',
  malta: 'MT', zimbabwe: 'ZW', 'south africa': 'ZA', brazil: 'BR', mexico: 'MX',
};

function countryCode(name) {
  return COUNTRY_CODES[String(name || '').trim().toLowerCase()]
    || String(name || '').trim().toUpperCase().slice(0, 2);
}

// Collapse spaced-out uppercase WORDS: "F U L F I L L M E N T" → "FULFILLMENT"
// Uses a word-boundary approach so spaces BETWEEN spaced words are preserved.
function _collapseWord(m) { return m.replace(/ /g, ''); }
function _collapse(text) {
  // Match sequences of single uppercase letters each followed by a space (2+ times), then one more
  // Split the spaced heading into individual words by detecting the gap between words
  // (a spaced word ends when the inter-letter gap is not a single space, i.e. consecutive pattern breaks)
  // Simpler: replace any run of "X " where X is a single uppercase letter and what follows is also "X "
  return text.replace(/\b([A-Z] )+[A-Z]\b/g, _collapseWord);
}

export function detect(text) {
  // Match the spaced heading "F U L F I L L M E N T..." or already-collapsed form
  return /F[\s]?U[\s]?L[\s]?F[\s]?I[\s]?L[\s]?L[\s]?M[\s]?E[\s]?N[\s]?T/i.test(text)
    && /PURITA\s+PEPTIDES/i.test(text);
}

function parseSection(raw) {
  const text = _collapse(raw);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const idMatch = text.match(/ORDER\s+#([A-Z0-9]+-[A-Z0-9]+)/i);
  if (!idMatch) return null;
  const orderId = idMatch[1];

  // Extract a labeled field — handles both formats:
  //   A: "Label value..."  — label and value on same line, separated by spaces/tabs only (not newline)
  //   B: "<value>\nLabel"  — value is the previous non-empty line before standalone label
  function field(key) {
    // Format A: label followed by value on same line ([ \t]+ ensures we don't cross line boundaries)
    const mA = text.match(new RegExp(`^${key}[ \\t]+(.+)$`, 'im'));
    if (mA) return mA[1].trim();
    // Format B: standalone label, value is the previous non-empty line
    for (let i = 1; i < lines.length; i++) {
      if (lines[i] === key) return lines[i - 1];
    }
    return '';
  }

  const name = field('Name');
  const addressRaw = field('Address');
  const city = field('City');
  const countryRaw = field('Country');
  const phone = field('Phone').replace(/[^0-9+]/g, '');
  const email = field('Email');

  const addrParts = addressRaw.split(',').map((s) => s.trim());
  const line1 = addrParts[0] || '';
  const postcodeMatch = addressRaw.match(/\b(\d{4,6})\b/);
  const postcode = postcodeMatch ? postcodeMatch[1] : '';

  // Products between CHECK PRODUCT header and PURITA PEPTIDES footer
  const checkIdx = lines.findIndex((l) => /^CHECK\s+PRODUCT/i.test(l));
  const footerIdx = lines.findIndex((l) => /PURITA\s+PEPTIDES\s+INTERNAL/i.test(l));
  const prodLines = lines.slice(
    checkIdx >= 0 ? checkIdx + 1 : 0,
    footerIdx > checkIdx ? footerIdx : undefined,
  );

  const productLines = [];
  let i = 0;
  while (i < prodLines.length) {
    const cur = prodLines[i];
    if (/^SKU:/i.test(cur)) { i += 1; continue; }
    if (/^[A-Za-z(]/.test(cur)) {
      const productName = cur;
      let j = i + 1;
      if (j < prodLines.length && /^SKU:/i.test(prodLines[j])) j += 1;
      let qty = 1;
      if (j < prodLines.length && /^\d+$/.test(prodLines[j])) {
        qty = parseInt(prodLines[j], 10) || 1;
        i = j + 1;
      } else {
        i += 1;
      }
      productLines.push(`${qty} x ${productName}`);
    } else { i += 1; }
  }

  const productText = productLines[0]
    ? productLines[0].replace(/^\d+\s*x\s*/i, '')
    : '';

  return {
    source: 'purita',
    orderId,
    recipient: { name, line1, line2: '', city, state: '', postcode,
      country: countryCode(countryRaw), phone, email },
    productText,
    productLines,
    rawText: raw,
  };
}

export function parse(rawInput) {
  // Split on the spaced heading in the original raw text so each page becomes its own section
  const sections = rawInput.split(/(?=F\s+U\s+L\s+F\s+I\s+L\s+L\s+M\s+E\s+N\s+T)/i)
    .filter((s) => /ORDER\s+#/i.test(s));

  if (sections.length <= 1) {
    const order = parseSection(rawInput);
    return order || null;
  }

  const orders = sections.map((sec) => parseSection(sec)).filter(Boolean);
  return { multi: true, orders };
}
