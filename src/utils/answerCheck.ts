/**
 * Flexible numeric answer checker for Grade 5 Math fill-in problems.
 * Supports:
 * - Optional units (e.g. "18", "18 số", "25%", "336 m2", "336 m²", "42cm2")
 * - Comma or dot decimal separators (e.g. "12,5" == "12.5")
 * - Thousands separators with dot or space (e.g. "12 400" == "12.400" == "12400")
 * - Fractions compared numerically (e.g. "3/5" == "6/10" == "0.6" == "0,6")
 * - Multi-number single parts (e.g. "12 giờ 54 phút", "12h54", "12 54")
 */

const EPS = 1e-6;

function parseNumericValue(raw: string): number | null {
  const s = raw.replace(/\u00a0/g, ' ').replace(/\s+/g, '').trim();
  if (!s) return null;

  // Fraction a/b
  const fracMatch = s.match(/^(-?\d+)\/(-?\d+)$/);
  if (fracMatch) {
    const num = Number.parseFloat(fracMatch[1]);
    const den = Number.parseFloat(fracMatch[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }

  // Vietnamese thousands separator: 12.000 or 1.234.567
  if (/^-?\d{1,3}(?:\.\d{3})+$/.test(s)) {
    const val = Number.parseFloat(s.replace(/\./g, ''));
    return Number.isFinite(val) ? val : null;
  }

  // Decimal with comma or dot
  if (/^-?\d+(?:[.,]\d+)?$/.test(s)) {
    const val = Number.parseFloat(s.replace(',', '.'));
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

function stripUnitsAndNoise(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    // Strip metric area/volume exponents (e.g. 336m2, 42 cm2, 5 dm3, 12m², 8cm³)
    .replace(/(?:km|hm|dam|dm|cm|mm|m)\s*\^?\s*[23²³](?!\d)/gi, ' ')
    .replace(/[²³]/g, '')
    // Separate glued time markers like 12h54 -> 12 54
    .replace(/(\d)\s*[hHgG]\s*(\d)/g, '$1 $2')
    // Avoid capturing target digit in "301 chữ số 8"
    .replace(/(?<=\d)\s+chữ\s+số\s+\d\b/gi, ' chữ số ')
    .trim();
}

export function extractNumericValues(input: string): number[] {
  const cleaned = stripUnitsAndNoise(input);
  if (!cleaned) return [];

  // Match fractions, dot-thousands, space-thousands, or decimals/integers
  const tokenRegex =
    /-?\d+\s*\/\s*-?\d+|-?\d{1,3}(?:\.\d{3})+(?![.,]\d)|-?\d{1,3}(?:\s\d{3})+(?![.,]\d)|-?\d+(?:[.,]\d+)?/g;
  const matches = cleaned.match(tokenRegex);
  if (!matches) return [];

  const values: number[] = [];
  for (const m of matches) {
    const v = parseNumericValue(m);
    if (v !== null) values.push(v);
  }
  return values;
}

export function checkSinglePartAnswer(userInput: string, expectedNumbers: string[]): boolean {
  if (!userInput || !userInput.trim() || !expectedNumbers || expectedNumbers.length === 0) {
    return false;
  }

  const expectedVals = expectedNumbers
    .map((tok) => parseNumericValue(tok))
    .filter((v): v is number => v !== null);
  if (expectedVals.length === 0) return false;

  const userVals = extractNumericValues(userInput);
  if (userVals.length !== expectedVals.length) return false;

  return expectedVals.every((exp, idx) => Math.abs(userVals[idx] - exp) < EPS);
}
