export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Local username/password login: send the user to the login page.
export const startLogin = () => {
  if (["/login", "/register"].includes(window.location.pathname)) return;
  window.location.href = "/login";
};
