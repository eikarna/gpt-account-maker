/**
 * lib/email-gen.js
 * Email account generator using GoMail API.
 *
 * Flow:
 *  1. GET  /api/v1/domains       → list available domains
 *  2. Generate random username + pick random domain
 *  3. POST /api/v1/auth/signup   → create email account
 *  4. Return ready-to-use email address
 */

import { faker } from "@faker-js/faker";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function apiHeaders(apiKey) {
  return {
    "X-API-Key": apiKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function generateSafeNamePart(generator) {
  let name = "";
  do {
    name = generator().replace(/\s+/g, " ").trim();
  } while (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(name));
  return name;
}

function toEmailPart(name) {
  return name.replace(/[^A-Za-z\s]/g, " ").replace(/\s+/g, "").toLowerCase();
}

// ─── API Calls ────────────────────────────────────────────────────────────────

/**
 * Fetch available domains from email service.
 * @param {string} apiUrl  - Base URL, e.g. "https://mail.gopretstudio.com"
 * @param {string} apiKey  - X-API-Key
 * @returns {Promise<string[]>} array of domain strings
 */
export async function fetchDomains(apiUrl, apiKey) {
  const res = await fetch(`${apiUrl}/api/v1/domains`, {
    headers: apiHeaders(apiKey),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to fetch domains");
  const domains = (data.domains || data.data || [])
    .filter((d) => d.is_active !== false)
    .map((d) => d.domain);
  if (domains.length === 0) throw new Error("No active domains available");
  return domains;
}

/**
 * Create an email account via the email service API.
 * @param {string} apiUrl
 * @param {string} apiKey
 * @param {string} emailAlias  - e.g. "john@domain.com"
 * @param {string} password
 * @param {string} [displayName]
 * @returns {Promise<object>} user data from API
 */
export async function createEmailAccount(apiUrl, apiKey, emailAlias, password, displayName) {
  const res = await fetch(`${apiUrl}/api/v1/auth/signup`, {
    method: "POST",
    headers: apiHeaders(apiKey),
    body: JSON.stringify({
      email_alias: emailAlias,
      password,
      display_name: displayName,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to create email account");
  return data;
}

// ─── Generator ────────────────────────────────────────────────────────────────

/**
 * Create a configured account generator.
 * @param {{ apiUrl: string, apiKey: string, password: string }} config
 */
export function createAccountGenerator(config) {
  const { apiUrl, apiKey, password } = config;

  /**
   * Generate a random account and create it on the email service.
   * @returns {Promise<{ email, password, firstName, lastName, fullName }>}
   */
  return async function generateAccount() {
    // 1. Fetch available domains
    const domains = await fetchDomains(apiUrl, apiKey);
    const domain = faker.helpers.arrayElement(domains);

    // 2. Generate name + username
    const firstName = generateSafeNamePart(() => faker.person.firstName());
    const lastName = generateSafeNamePart(() => faker.person.lastName());
    const fullName = `${firstName} ${lastName}`;
    const username = `${toEmailPart(firstName)}${toEmailPart(lastName)}`;
    const email = `${username}@${domain}`;

    // 3. Create email account on the service
    await createEmailAccount(apiUrl, apiKey, email, password, fullName);

    return { email, password, firstName, lastName, fullName };
  };
}
