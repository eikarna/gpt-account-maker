/**
 * lib/register.js
 * Full ChatGPT account registration via direct HTTP fetch.
 * No browser required - pure API calls based on HAR analysis.
 *
 * Flow:
 *  1. GET  chatgpt.com/api/auth/csrf            → csrfToken
 *  2. POST chatgpt.com/api/auth/signin/openai    → OAuth authorize URL
 *  3. GET  authorize URL → 302 chain             → capture auth cookies + trigger OTP
 *  4. (OTP sent automatically via redirect)
 *  5. Poll inbox for OTP code(s)
 *  6. POST auth.openai.com/.../email-otp/validate → validate OTP
 *  7. POST auth.openai.com/.../create_account     → finalize + callback URL
 *  8. GET  chatgpt.com/api/auth/callback          → session cookies
 *  9. GET  chatgpt.com/api/auth/session           → access token
 */

import { randomUUID } from "crypto";
import { CookieJar, fetchCookie, fetchRedirect } from "./http-client.js";

export const TOTAL_STEPS = 7;

/**
 * Register a ChatGPT account via fetch (no browser).
 * @param {{ email: string, password: string, fullName: string }} account
 * @param {{ askOtpFn: (email:string, opts?:{after?:number})=>Promise<string[]>, onProgress?: (step:number,msg:string)=>void }} opts
 * @returns {Promise<Object>} account data with session info
 */
export async function registerAccount(account, opts = {}) {
  const { email, password, fullName } = account;
  const { askOtpFn, onProgress } = opts;
  const progress = (step, msg) => onProgress?.(step, msg);

  const jar = new CookieJar();
  const deviceId = randomUUID();
  const sessionLogId = randomUUID();

  const authHeaders = {
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    Referer: "https://chatgpt.com/",
  };

  const apiHeaders = (referer) => ({
    "Content-Type": "application/json",
    Accept: "application/json",
    Origin: "https://auth.openai.com",
    Referer: referer,
  });

  // ── Step 1: CSRF token ──────────────────────────────────────────────────
  progress(1, "Fetching CSRF token...");

  const csrfRes = await fetchCookie(jar, "https://chatgpt.com/api/auth/csrf", {
    headers: { Accept: "*/*", Referer: "https://chatgpt.com/" },
  });
  const { csrfToken } = await csrfRes.json();
  if (!csrfToken) throw new Error("Failed to obtain CSRF token");
  progress(1, "CSRF token acquired ✓");

  // ── Step 2: OAuth signin → authorize URL ────────────────────────────────
  progress(2, "Initiating OAuth signin...");

  const signinParams = new URLSearchParams({
    prompt: "login",
    "ext-oai-did": deviceId,
    auth_session_logging_id: sessionLogId,
    "ext-passkey-client-capabilities": "0101",
    screen_hint: "login_or_signup",
    login_hint: email,
  });

  const signinRes = await fetchCookie(
    jar,
    `https://chatgpt.com/api/auth/signin/openai?${signinParams}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "*/*",
        Origin: "https://chatgpt.com",
        Referer: "https://chatgpt.com/",
      },
      body: new URLSearchParams({
        callbackUrl: "https://chatgpt.com/",
        csrfToken,
        json: "true",
      }).toString(),
    },
  );

  const { url: authorizeUrl } = await signinRes.json();
  if (!authorizeUrl) throw new Error("Failed to obtain OAuth URL");
  progress(2, "OAuth URL obtained ✓");

  // ── Step 3 & 4: Trigger OTP (by following authorize URL) ────────────────
  progress(3, "Opening registration & triggering OTP...");

  // Record timestamp BEFORE triggering OTP so the filter includes the email.
  // Subtract 5s buffer for clock skew between client and email server.
  let otpSentAt = Date.now() - 5_000;

  const { response: otpPage } = await fetchRedirect(jar, authorizeUrl, {
    headers: authHeaders,
  });
  await otpPage.text();
  progress(4, "Registration page loaded (OTP sent) ✓");

  // ── Step 5: Wait for OTP (with resend) ──────────────────────────────────
  // Poll OTP with resend: try 30s → resend → 30s → resend → 30s → give up
  const OTP_POLL_MS = 30_000;
  const MAX_RESENDS = 2;
  let otpCodes = null;

  for (let attempt = 0; attempt <= MAX_RESENDS; attempt++) {
    if (attempt > 0) {
      // Record timestamp BEFORE resend, with clock-skew buffer
      otpSentAt = Date.now() - 5_000;
      progress(5, `Resending OTP (${attempt}/${MAX_RESENDS})...`);
      await fetchCookie(
        jar,
        "https://auth.openai.com/api/accounts/email-otp/resend",
        {
          method: "POST",
          headers: {
            Accept: "*/*",
            Origin: "https://auth.openai.com",
            Referer: "https://auth.openai.com/email-verification",
          },
        },
      );
      // Small delay to let the new OTP email arrive
      await new Promise((r) => setTimeout(r, 2000));
    }

    progress(
      5,
      attempt > 0
        ? `Waiting for OTP (resend ${attempt})...`
        : "Waiting for OTP code...",
    );

    try {
      const result = await Promise.race([
        askOtpFn(email, { after: otpSentAt }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), OTP_POLL_MS),
        ),
      ]);
      // Normalize: askOtpFn may return string or array of strings
      otpCodes = Array.isArray(result) ? result : [result];
      if (otpCodes.length > 0) break;
    } catch {
      if (attempt === MAX_RESENDS) {
        throw new Error("OTP not received after 2 resends");
      }
    }
  }

  progress(
    5,
    `OTP received ✓ (${otpCodes.length} code${otpCodes.length > 1 ? "s" : ""}: ${otpCodes.join(", ")})`,
  );

  // ── Step 6: Validate OTP (try each code, newest first) ──────────────────
  let valData = null;
  for (const code of otpCodes) {
    progress(6, `Validating OTP code (${code})...`);

    const valRes = await fetchCookie(
      jar,
      "https://auth.openai.com/api/accounts/email-otp/validate",
      {
        method: "POST",
        headers: apiHeaders("https://auth.openai.com/email-verification"),
        body: JSON.stringify({ code: code.trim() }),
      },
    );

    valData = await valRes.json();
    if (valData.continue_url) {
      progress(6, `OTP validated ✓ (code: ${code})`);
      break;
    }
    progress(6, `Code ${code} failed, trying next...`);
  }

  if (!valData?.continue_url) {
    throw new Error(`OTP validation failed: ${JSON.stringify(valData)}`);
  }

  // Visit about-you page (capture cookies for next step)
  const { response: aboutPage } = await fetchRedirect(
    jar,
    valData.continue_url,
    {
      headers: {
        ...authHeaders,
        Referer: "https://auth.openai.com/email-verification",
      },
    },
  );
  await aboutPage.text();

  // ── Step 7: Create account (name + birthdate) ───────────────────────────
  progress(7, "Creating account...");

  const year = 2000 + Math.floor(Math.random() * 6);
  const month = Math.floor(Math.random() * 12) + 1;
  const day = Math.floor(Math.random() * 28) + 1;
  const birthdate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const createRes = await fetchCookie(
    jar,
    "https://auth.openai.com/api/accounts/create_account",
    {
      method: "POST",
      headers: apiHeaders("https://auth.openai.com/about-you"),
      body: JSON.stringify({ name: fullName, birthdate }),
    },
  );

  const createData = await createRes.json();
  if (!createData.continue_url) {
    throw new Error(`Account creation failed: ${JSON.stringify(createData)}`);
  }

  // ── Callback: Complete OAuth → session ──────────────────────────────────
  const callbackUrl = createData.page?.payload?.url || createData.continue_url;

  const { response: cbRes } = await fetchRedirect(jar, callbackUrl, {
    headers: { ...authHeaders, Referer: "https://auth.openai.com/" },
  });
  await cbRes.text();

  // Get session (access token)
  let sessionData = {};
  try {
    const sessRes = await fetchCookie(
      jar,
      "https://chatgpt.com/api/auth/session",
      {
        headers: {
          Accept: "application/json",
          Referer: "https://chatgpt.com/",
        },
      },
    );
    const session = await sessRes.json();
    if (session?.accessToken) {
      sessionData = {
        userId: session.user?.id,
        accessToken: session.accessToken,
        expires: session.expires,
      };
    }
  } catch {
    // Session retrieval optional
  }

  const birthdateDisplay = `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}/${year}`;
  progress(7, `Account created ✓ (DOB: ${birthdateDisplay})`);

  return { ...account, birthdate, status: "verified", ...sessionData };
}
