export interface PasswordStrengthResult {
  score: number; // 0..4
  label: string;
  valid: boolean;
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasDigit: boolean;
    hasSpecial: boolean;
  };
}

const COMMON_WEAK = new Set([
  '123456789012',
  'password1234',
  'password123456',
  'qwertyuiop12',
  'qwerty123456',
  'admin1234567',
]);

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 12,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasDigit: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const categories = [checks.hasUpper, checks.hasLower, checks.hasDigit, checks.hasSpecial].filter(Boolean).length;
  const isCommon = COMMON_WEAK.has(password.toLowerCase());
  const valid = checks.minLength && categories >= 3 && !isCommon;

  let score = 0;
  if (password.length >= 8) score++;
  if (checks.minLength) score++;
  if (categories >= 3) score++;
  if (categories === 4 && password.length >= 14 && !isCommon) score++;

  const labels = ['Rất yếu', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
  return {
    score,
    label: password.length === 0 ? 'Chưa nhập' : labels[score],
    valid,
    checks,
  };
}
