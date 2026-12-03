export const ENV = {
  get cookieSecret() { return process.env.SESSION_SECRET ?? ""; },
  get databasePath() { return process.env.DATABASE_PATH ?? "./data/lostfound.db"; },
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
};
