// Dev helper: print a compact shape outline of a JSON file.
// Usage: node scripts/_inspect.mjs <file> [maxDepth]
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const maxDepth = Number(process.argv[3] ?? 4);
let raw = readFileSync(file, 'utf8');
if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1); // strip PowerShell UTF-8 BOM
const data = JSON.parse(raw);

function shape(v, depth, prefix) {
  if (depth > maxDepth) return '…';
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return `[${v.length}]\n` + lines(v[0], depth + 1, prefix + '  ', true);
  }
  if (v && typeof v === 'object') {
    return '\n' + Object.entries(v).map(([k, val]) =>
      `${prefix}  ${k}: ${scalarOr(val, depth, prefix + '  ')}`).join('\n');
  }
  return scalar(v);
}
function lines(v, depth, prefix, isArrayItem) {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return Object.entries(v).map(([k, val]) =>
      `${prefix}${k}: ${scalarOr(val, depth, prefix)}`).join('\n');
  }
  return prefix + scalar(v);
}
function scalarOr(val, depth, prefix) {
  if (val === null) return 'null';
  if (Array.isArray(val)) {
    if (val.length === 0) return '[]';
    if (typeof val[0] !== 'object') return `[${typeof val[0]}] e.g. ${JSON.stringify(val[0])}`;
    return `[${val.length}]` + (depth < maxDepth ? '\n' + lines(val[0], depth + 1, prefix + '  ') : ' …');
  }
  if (typeof val === 'object') return depth < maxDepth ? shape(val, depth + 1, prefix) : '{…}';
  return scalar(val);
}
function scalar(v) {
  if (typeof v === 'string') return `"${v.length > 30 ? v.slice(0, 30) + '…' : v}"`;
  return String(v);
}

console.log(shape(data, 0, ''));
