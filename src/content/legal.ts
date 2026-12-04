import "server-only";
import { createHash } from "node:crypto";
import { PD_CONSENT_TEXT, PD_POLICY_VERSION } from "./legal-text";

export { PD_CONSENT_TEXT, PD_POLICY_VERSION };
export const PD_CONSENT_SHA256 = createHash("sha256").update(PD_CONSENT_TEXT).digest("hex");
