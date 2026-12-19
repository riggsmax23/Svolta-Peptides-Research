// US phone numbers are shown and saved as (703)-966-1422. A leading +1 or 1
// is dropped. Anything that is not 10 digits (such as an international
// number) is kept as the customer typed it.
export function formatPhone(value) {
  const text = String(value ?? '').trim();
  let digits = text.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits.length === 10 ? `(${digits.slice(0, 3)})-${digits.slice(3, 6)}-${digits.slice(6)}` : text;
}
// For a phone box while typing: reformat once a full US number is entered.
export function formatPhoneWhileTyping(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length === 10 || (digits.length === 11 && digits.startsWith('1')) ? formatPhone(value) : value;
}
