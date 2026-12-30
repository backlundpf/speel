/** One Microsoft 365 account the checks sign in as. */
export interface Account {
  username: string;
  password: string;
  totpSeed: string;
}

export interface LiveConfig {
  /** The test site, without a trailing slash. */
  siteUrl: string;
  user: Account;
}

/** Accounts by what they may do on the site. Add a role here when there is an account for it. */
export type Role = "owner";

const ACCOUNT_VARS: Record<Role, Record<keyof Account, string>> = {
  owner: {
    username: "SP_TEST_USER",
    password: "SP_TEST_PASSWORD",
    totpSeed: "SP_TEST_TOTP_SEED",
  },
};

type Source = Readonly<Record<string, string | undefined>>;

/** The site and one account. Its error names every variable that is missing, never a value. */
export function loadConfig(
  source: Source = process.env,
  role: Role = "owner",
): LiveConfig {
  const missing: string[] = [];
  const read = (name: string): string => {
    const value = source[name]?.trim() ?? "";
    if (value === "") missing.push(name);
    return value;
  };
  const vars = ACCOUNT_VARS[role];
  const config: LiveConfig = {
    siteUrl: read("SP_BASE_URL").replace(/\/+$/, ""),
    user: {
      username: read(vars.username),
      password: read(vars.password),
      totpSeed: read(vars.totpSeed),
    },
  };
  if (missing.length > 0) {
    throw new Error(
      `Missing: ${missing.join(", ")}. Copy test/live/.env.example to test/live/.env and fill it in, ` +
        "or point DOTENV_CONFIG_PATH at another file.",
    );
  }
  if (!/^https:\/\/[^/]/.test(config.siteUrl)) {
    throw new Error("SP_BASE_URL must be an https URL.");
  }
  return config;
}
