/** "90 123 45 67", "998901234567" or "+7 912 …" → "+998901234567"; null when it is not a phone number. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("998") && digits.length === 12) return `+${digits}`;
  if (input.trim().startsWith("+")) {
    return !digits.startsWith("998") && digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  return digits.length === 9 ? `+998${digits}` : null;
}

/** "+998901234567" → "+998 90 123 45 67"; other countries stay as they are. */
export function formatPhone(phone: string): string {
  const uz = phone.match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return uz ? `+998 ${uz.slice(1).join(" ")}` : phone;
}
