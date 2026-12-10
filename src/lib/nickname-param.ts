/** Nickname rule shared by registration and profile routes: 3–24 letters (Latin/Cyrillic), digits, _ or -. */
export const NICKNAME_RE = /^[a-zA-Zа-яА-ЯёЁ0-9_-]{3,24}$/;

/**
 * A nickname from a dynamic route segment (`/u/[nickname]`). Cyrillic nicknames may arrive
 * percent-encoded depending on how the link was made; anything that isn't a valid nickname
 * after decoding is rejected before it reaches a query.
 */
export function nicknameParam(raw: string): string | null {
  let s = raw;
  try {
    if (s.includes("%")) s = decodeURIComponent(s);
  } catch {
    return null;
  }
  return NICKNAME_RE.test(s) ? s : null;
}
