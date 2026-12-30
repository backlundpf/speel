import { StringDecoder } from "node:string_decoder";
import { Transform } from "node:stream";
import type { LiveConfig } from "./env.ts";

export interface Secret {
  value: string;
  label: string;
}

/** Everything about the site and the account that must not be printed, longest first. */
export function secretsOf({ siteUrl, user }: LiveConfig): Secret[] {
  const { host, pathname } = new URL(siteUrl);
  const plain: Secret[] = [
    { value: host, label: "<host>" },
    { value: user.username, label: "<user>" },
    // How the account appears in a personal site's address.
    { value: user.username.replace(/[^a-z0-9]/gi, "_"), label: "<user>" },
    { value: user.password, label: "<password>" },
    { value: user.totpSeed, label: "<seed>" },
    { value: user.totpSeed.replace(/\s+/g, ""), label: "<seed>" },
    // Other hosts carry the tenant's name too, such as contoso-my.sharepoint.com.
    { value: host.split(".")[0]!, label: "<tenant>" },
  ];
  if (pathname !== "/") plain.push({ value: pathname, label: "<site>" });
  return plain
    .flatMap(({ value, label }) => [
      { value, label },
      { value: encodeURIComponent(value), label },
    ])
    .sort((a, b) => b.value.length - a.value.length);
}

const literal = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Anybody's address: SharePoint's errors and the site's users bring in other people's. */
const EMAIL = /[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi;

/** Headers that are as good as the password while the session lasts, as Playwright logs them. */
const SESSION_HEADER =
  /^([\s-]*(?:cookie|set-cookie|x-requestdigest|authorization): ).*$/gim;

export function redact(text: string, secrets: readonly Secret[]): string {
  return secrets
    .reduce(
      (out, { value, label }) =>
        out.replace(new RegExp(literal(value), "gi"), () => label),
      text,
    )
    .replace(EMAIL, "<email>")
    .replace(SESSION_HEADER, "$1<removed>");
}

/** Colour codes. A test failure's diff puts them in the middle of the text it compares. */
const COLOURS = /\u001b\[[\d;]*m/g;

/**
 * Redacts whole lines without their colours, so a secret split by a code, or between two chunks of
 * output, is still caught.
 */
export function redactLines(secrets: readonly Secret[]): Transform {
  const decoder = new StringDecoder("utf8");
  const clean = (text: string) => redact(text.replace(COLOURS, ""), secrets);
  let rest = "";
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      const text = rest + decoder.write(chunk);
      const end = text.lastIndexOf("\n") + 1;
      rest = text.slice(end);
      done(null, clean(text.slice(0, end)));
    },
    flush(done) {
      done(null, clean(rest + decoder.end()));
    },
  });
}
