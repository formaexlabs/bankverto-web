// Source-confirmation choices from the reviewed ISO 4217 snapshot; no default currency.
import iso4217 from '../processing/native/statement_parser/native/iso4217_minor_units.json';
export const STATEMENT_CURRENCIES:readonly string[]=Object.keys(iso4217.minor_units)
  .filter(code=>typeof iso4217.minor_units[code as keyof typeof iso4217.minor_units]==='number').sort();
