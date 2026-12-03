import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey, type JWTVerifyOptions } from "jose";

const ISSUER = "https://cloud.google.com/iap";
const IAP_KEYS = createRemoteJWKSet(new URL("https://www.gstatic.com/iap/verify/public_key-jwk"));
const MAX_TOKEN_LIFE_SECONDS = 660;

type NpsTotals = Awaited<ReturnType<typeof import("./privateNpsSource")["checkPrivateNpsSource"]>>;
type VerifyAssertion = (jwt: string, audience: string) => Promise<boolean>;

export function verifyIapAssertion(getKey: JWTVerifyGetKey = IAP_KEYS) {
  return async (jwt: string, audience: string): Promise<boolean> => {
    if (!jwt || jwt.length > 8192) return false;
    try {
      const options: JWTVerifyOptions = {
        algorithms: ["ES256"], issuer: ISSUER, audience,
        requiredClaims: ["exp", "iat", "sub"],
        maxTokenAge: "11m", clockTolerance: 30,
      };
      const {payload} = await jwtVerify(jwt, getKey, options);
      return typeof payload.iat === "number" && typeof payload.exp === "number"
        && payload.exp > payload.iat && payload.exp - payload.iat <= MAX_TOKEN_LIFE_SECONDS;
    } catch { return false; }
  };
}

const json = (body: unknown, status=200) =>
  new Response(JSON.stringify(body), { status, headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"private, no-store",
    "x-content-type-options":"nosniff",
    "x-robots-tag":"noindex, nofollow",
  }});

const audienceSyntax = /^\/projects\/[0-9]+\/locations\/[a-z0-9-]+\/services\/[a-z0-9-]+$/;

/** Dedicated private service; never register on the public customer survey. */
export function buildPrivateNpsHandler(config: {
  audience: string;
  totals: () => Promise<NpsTotals>;
  verify?: VerifyAssertion;
}) {
  if (!audienceSyntax.test(config.audience)) throw new Error("Private NPS IAP audience missing");
  const authenticate = config.verify ?? verifyIapAssertion();
  return async (req: Request): Promise<Response> => {
    const path = new URL(req.url).pathname;
    if (req.method !== "GET" || path !== "/api/nps/monthly") return json({error:"not-found"},404);
    const assertion = req.headers.get("x-goog-iap-jwt-assertion") ?? "";
    if (!assertion || !(await authenticate(assertion, config.audience))) return json({error:"unauthenticated"},401);
    try {
      const result = await config.totals();
      return json({ historyCount:result.historyCount, blockers:result.blockers,
        history:result.history, combined:result.combined });
    } catch {
      return json({error:"source-unavailable"},503);
    }
  };
}
