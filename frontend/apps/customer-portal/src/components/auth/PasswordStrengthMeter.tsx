import { evaluatePasswordStrength } from '@mekong/auth';
import { Check, X } from 'lucide-react';

export function PasswordStrengthMeter({ password }: { password: string }) {
  const result = evaluatePasswordStrength(password);
  const colors = ['bg-line', 'bg-red-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];

  return (
    <div className="mt-2 space-y-2 rounded-xl bg-mist p-3">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="font-semibold text-muted">Độ mạnh mật khẩu</span>
        <span className="font-bold text-ink">{result.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= step ? colors[result.score] : 'bg-line'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-1 text-[11px] text-muted">
        <Rule ok={result.checks.minLength} label="Tối thiểu 12 ký tự" />
        <Rule ok={result.checks.hasUpper} label="Chữ in hoa (A-Z)" />
        <Rule ok={result.checks.hasLower} label="Chữ thường (a-z)" />
        <Rule ok={result.checks.hasDigit || result.checks.hasSpecial} label="Số hoặc ký tự đặc biệt" />
      </ul>
    </div>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-1 ${ok ? 'font-semibold text-emerald-700' : 'text-muted'}`}>
      {ok ? <Check size={12} /> : <X size={12} />}
      <span>{label}</span>
    </li>
  );
}
