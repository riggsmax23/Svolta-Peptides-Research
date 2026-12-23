// The only accounts that can open the owner dashboard (/manage). An account
// needs BOTH an email on this list AND the owner role in Supabase
// (supabase/make-owner.sql), then the password and the emailed code, which is
// sent to that same account's email. Add or remove an address here and publish.
export const ownerEmails = [
  'maxwell@svoltapeptideresearch.com',
  'riggsmax23@gmail.com',
  'herbert@svoltapeptideresearch.com',
];
