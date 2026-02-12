import { readFileSync } from 'fs';

const data = JSON.parse(readFileSync('test_raw.json', 'utf8'));
const raw = data[0].raw_response;

console.log('Raw length:', raw.length);
console.log('Starts with {:', raw.trim().startsWith('{'));

// Replicate the parser logic
function repairTruncatedJSON(str) {
  let result = str.trim();
  // Remove trailing comma
  result = result.replace(/,\s*$/, '');

  let openBraces = 0, openBrackets = 0, inString = false, escape = false;
  for (let i = 0; i < result.length; i++) {
    const ch = result[i];
    if (escape) { escape = false; continue; }
    if (ch === '\\') { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') openBraces++;
    else if (ch === '}') openBraces--;
    else if (ch === '[') openBrackets++;
    else if (ch === ']') openBrackets--;
  }

  console.log('After counting: openBraces=', openBraces, 'openBrackets=', openBrackets, 'inString=', inString);

  if (inString) result += '"';
  while (openBrackets > 0) { result += ']'; openBrackets--; }
  while (openBraces > 0) { result += '}'; openBraces--; }

  return result;
}

// Test strategy 1: direct parse
try {
  JSON.parse(raw.trim());
  console.log('Strategy 1: WORKS');
} catch(e) {
  console.log('Strategy 1 failed:', e.message.substring(0, 100));
}

// Strategy 3: brace match
const firstBrace = raw.trim().indexOf('{');
const lastBrace = raw.trim().lastIndexOf('}');
console.log('First { at:', firstBrace, 'Last } at:', lastBrace);
const extracted = raw.trim().substring(firstBrace, lastBrace + 1);

try {
  JSON.parse(extracted);
  console.log('Strategy 3 direct: WORKS');
} catch(e) {
  console.log('Strategy 3 direct failed:', e.message.substring(0, 100));

  // Try repair
  const repaired = repairTruncatedJSON(extracted);
  try {
    const parsed = JSON.parse(repaired);
    console.log('Strategy 3 repaired: WORKS! Keys:', Object.keys(parsed));
  } catch(e2) {
    console.log('Strategy 3 repaired failed:', e2.message.substring(0, 200));
    // Show around the error position
    const pos = e2.message.match(/position (\d+)/);
    if (pos) {
      const p = parseInt(pos[1]);
      console.log('Error context:', JSON.stringify(repaired.substring(Math.max(0,p-50), p+50)));
    }
  }
}

// Strategy 5: from first brace to end + repair
const fromBrace = raw.trim().substring(firstBrace);
const repaired5 = repairTruncatedJSON(fromBrace);
try {
  const parsed = JSON.parse(repaired5);
  console.log('Strategy 5 repaired: WORKS! Keys:', Object.keys(parsed));
} catch(e) {
  console.log('Strategy 5 repaired failed:', e.message.substring(0, 200));
  const pos = e.message.match(/position (\d+)/);
  if (pos) {
    const p = parseInt(pos[1]);
    console.log('Error context:', JSON.stringify(repaired5.substring(Math.max(0,p-50), p+50)));
  }
}
