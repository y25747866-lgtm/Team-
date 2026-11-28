export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/** Compatibility entry point for older screens; authentication is Supabase email-link based. */
export const startLogin = () => {
  window.location.assign("/login");
};
