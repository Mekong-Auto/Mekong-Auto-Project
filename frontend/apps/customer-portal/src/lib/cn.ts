/** Ghép class có điều kiện, tránh phụ thuộc thêm thư viện ngoài. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
