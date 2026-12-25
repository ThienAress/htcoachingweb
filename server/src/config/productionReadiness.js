import { resolveGeminiMealScanDataUseMode } from "./geminiMealScanDataUse.js";
import { isAuthCutoverMaintenanceEnabled } from "./authCutover.js";
import { isAppBrowserLoginEnabled, isBrowserLoginRequested } from "./appBrowserLogin.js";
import { readAppCheckinConfig } from "./appCheckin.js";
import { readAppCoachMealFeedConfig } from "./appCoachMealFeed.js";
import { resolveMealScanProvider } from "./mealScanProvider.js";
import { parseSePayCutoverAt } from "./sepay.js";
import { getMorningHealthReminderMode } from "./backgroundJobs.js";
import { isTodayPlatformEnabled } from "./todayPlatform.js";
import { evaluateCloudinaryBackupPolicy } from "./cloudinaryBackupPolicy.js";
import { validateDeepseekProfile } from "./deepseekProfile.js";
import { readProviderConfig } from "./providerAuth.js";

const PLACEHOLDER_PATTERN =
  /(change[-_ ]?me|replace[-_ ]?me|placeholder|example|your[-_ ]|test[-_ ]secret|local[-_ ]secret)/i;
const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

const splitList = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const addFinding = (findings, severity, code, message) => {
  findings[severity].push({ code, message });
};

const validateSecret = (
  env,
  findings,
  name,
  { minimum = 32, strictOnly = false } = {},
) => {
  const value = String(env[name] || "");
  const severity = strictOnly ? "warnings" : "errors";
  if (!value) {
    addFinding(
      findings,
      severity,
      name + "_MISSING",
      name + " is required for the production profile.",
    );
    return "";
  }
  if (value.length < minimum) {
    addFinding(
      findings,
      severity,
      name + "_WEAK",
      name + " must contain at least " + minimum + " characters.",
    );
  }
  if (PLACEHOLDER_PATTERN.test(value)) {
    addFinding(
      findings,
      severity,
      name + "_PLACEHOLDER",
      name + " still contains a placeholder value.",
    );
  }
  return value;
};

const validateHttpsUrl = (
  env,
  findings,
  name,
  { required = true, originOnly = false, strictOnly = false } = {},
) => {
  const value = String(env[name] || "").trim();
  const severity = strictOnly ? "warnings" : "errors";
  if (!value) {
    if (required) {
      addFinding(
        findings,
        severity,
        name + "_MISSING",
        name + " is required for the production profile.",
      );
    }
    return null;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") {
      addFinding(
        findings,
        severity,
        name + "_HTTPS_REQUIRED",
        name + " must use HTTPS in production.",
      );
    }
    if (parsed.username || parsed.password) {
      addFinding(
        findings,
        severity,
        name + "_CREDENTIALS_FORBIDDEN",
        name + " must not contain embedded credentials.",
      );
    }
    if (
      originOnly &&
      (parsed.pathname !== "/" || parsed.search || parsed.hash)
    ) {
      addFinding(
        findings,
        severity,
        name + "_ORIGIN_REQUIRED",
        name + " must be an origin without a path, query, or fragment.",
      );
    }
    return parsed;
  } catch {
    addFinding(
      findings,
      severity,
      name + "_INVALID_URL",
      name + " must be a valid absolute URL.",
    );
    return null;
  }
};

const validateOriginList = (env, findings, name, { required = false } = {}) => {
  const values = splitList(env[name]);
  if (required && values.length === 0) {
    addFinding(
      findings,
      "errors",
      name + "_MISSING",
      name + " must contain at least one explicit HTTPS origin.",
    );
  }
  const origins = [];
  for (const value of values) {
    if (value.includes("*")) {
      addFinding(
        findings,
        "errors",
        name + "_WILDCARD_FORBIDDEN",
        name + " must not contain wildcard origins.",
      );
      continue;
    }
    try {
      const parsed = new URL(value);
      if (
        parsed.protocol !== "https:" ||
        parsed.pathname !== "/" ||
        parsed.search ||
        parsed.hash ||
        parsed.username ||
        parsed.password
      ) {
        throw new Error("invalid origin");
      }
      origins.push(parsed.origin);
    } catch {
      addFinding(
        findings,
        "errors",
        name + "_INVALID_ORIGIN",
        name + " entries must be explicit HTTPS origins.",
      );
    }
  }
  return [...new Set(origins)];
};

const validateMongoUri = (env, findings) => {
  const value = String(env.MONGO_URI || "").trim();
  if (!value) {
    addFinding(
      findings,
      "errors",
      "MONGO_URI_MISSING",
      "MONGO_URI is required.",
    );
    return;
  }
  try {
    const parsed = new URL(value);
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
      throw new Error("invalid MongoDB scheme");
    }
    const hostname = parsed.hostname.toLowerCase();
    if (["localhost", "127.0.0.1", "::1"].includes(hostname)) {
      addFinding(
        findings,
        "errors",
        "MONGO_URI_LOCALHOST",
        "Production must not use a localhost MongoDB target.",
      );
    }
    if (
      parsed.protocol === "mongodb:" &&
      !["true", "1"].includes(
        String(parsed.searchParams.get("tls") || parsed.searchParams.get("ssl")),
      )
    ) {
      addFinding(
        findings,
        "errors",
        "MONGO_URI_TLS_REQUIRED",
        "A mongodb:// production URI must explicitly enable TLS.",
      );
    }
    const query = new Map(
      [...parsed.searchParams.entries()].map(([key, setting]) => [
        key.toLowerCase(),
        String(setting).trim().toLowerCase(),
      ]),
    );
    const rejectDowngrade = (keys, accepted, code, message) => {
      const key = keys.find((candidate) => query.has(candidate));
      if (key && !accepted.has(query.get(key))) {
        addFinding(findings, "errors", code, message);
      }
    };
    rejectDowngrade(
      ["w"],
      new Set(["majority"]),
      "MONGO_DURABILITY_WRITE_CONCERN_DOWNGRADE",
      "MongoDB write concern must not be explicitly weaker than majority.",
    );
    rejectDowngrade(
      ["journal", "j"],
      new Set(["true", "1"]),
      "MONGO_DURABILITY_JOURNAL_DOWNGRADE",
      "MongoDB journal acknowledgement must not be explicitly disabled.",
    );
    rejectDowngrade(
      ["readpreference"],
      new Set(["primary"]),
      "MONGO_DURABILITY_READ_PREFERENCE_DOWNGRADE",
      "MongoDB read preference must not be explicitly weaker than primary.",
    );
    rejectDowngrade(
      ["readconcernlevel"],
      new Set(["majority"]),
      "MONGO_DURABILITY_READ_CONCERN_DOWNGRADE",
      "MongoDB read concern must not be explicitly weaker than majority.",
    );
    rejectDowngrade(
      ["retrywrites"],
      new Set(["true", "1"]),
      "MONGO_DURABILITY_RETRY_WRITES_DOWNGRADE",
      "MongoDB retryable writes must not be explicitly disabled.",
    );
    rejectDowngrade(
      ["retryreads"],
      new Set(["true", "1"]),
      "MONGO_DURABILITY_RETRY_READS_DOWNGRADE",
      "MongoDB retryable reads must not be explicitly disabled.",
    );
  } catch {
    addFinding(
      findings,
      "errors",
      "MONGO_URI_INVALID",
      "MONGO_URI must be a valid MongoDB connection URI.",
    );
  }
};

const validateIntegerSetting = (
  env,
  findings,
  name,
  { minimum, maximum, strictOnly = false },
) => {
  const raw = String(env[name] || "").trim();
  if (!raw) {
    if (strictOnly) {
      addFinding(
        findings,
        "warnings",
        name + "_NOT_EXPLICIT",
        name + " should be explicitly configured for production.",
      );
    }
    return;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    addFinding(
      findings,
      "errors",
      name + "_INVALID",
      name + " must be an integer between " + minimum + " and " + maximum + ".",
    );
  }
};

const validateBooleanSetting = (
  env,
  findings,
  name,
  { required = false, strictOnly = false } = {},
) => {
  const raw = String(env[name] || "").trim().toLowerCase();
  if (!raw) {
    if (required) {
      addFinding(
        findings,
        "errors",
        name + "_REQUIRED",
        name + " must be explicitly configured as true or false.",
      );
    } else if (strictOnly) {
      addFinding(
        findings,
        "warnings",
        name + "_NOT_EXPLICIT",
        name + " should be explicitly configured as true or false.",
      );
    }
    return;
  }
  if (!["true", "false"].includes(raw)) {
    addFinding(
      findings,
      "errors",
      name + "_INVALID",
      name + " must be true or false.",
    );
  }
};

const validateRequiredText = (
  env,
  findings,
  name,
  { strictOnly = false, minimum = 1 } = {},
) => {
  const value = String(env[name] || "").trim();
  const severity = strictOnly ? "warnings" : "errors";
  if (!value) {
    addFinding(
      findings,
      severity,
      name + "_MISSING",
      name + " is required for the production profile.",
    );
    return;
  }
  if (value.length < minimum || PLACEHOLDER_PATTERN.test(value)) {
    addFinding(
      findings,
      severity,
      name + "_INVALID",
      name + " must contain an explicit non-placeholder value.",
    );
  }
};

export const validateProductionEnvironment = (
  env = process.env,
  { strict = false } = {},
) => {
  const findings = { errors: [], warnings: [] };
  if (env.NODE_ENV !== "production") {
    addFinding(
      findings,
      "errors",
      "NODE_ENV_NOT_PRODUCTION",
      "NODE_ENV must equal production.",
    );
  }

  validateMongoUri(env, findings);
  const jwtSecret = validateSecret(env, findings, "JWT_SECRET");
  const refreshSecret = validateSecret(env, findings, "REFRESH_SECRET");
  if (jwtSecret && refreshSecret && jwtSecret === refreshSecret) {
    addFinding(
      findings,
      "errors",
      "AUTH_SECRETS_NOT_DISTINCT",
      "JWT_SECRET and REFRESH_SECRET must be different values.",
    );
  }

  const clientUrl = validateHttpsUrl(env, findings, "CLIENT_URL", {
    originOnly: true,
  });
  const allowedOrigins = validateOriginList(
    env,
    findings,
    "ALLOWED_ORIGINS",
    { required: true },
  );
  validateOriginList(env, findings, "PREVIEW_ORIGINS");
  if (clientUrl && !allowedOrigins.includes(clientUrl.origin)) {
    addFinding(
      findings,
      "errors",
      "CLIENT_ORIGIN_NOT_ALLOWED",
      "CLIENT_URL must be present in ALLOWED_ORIGINS.",
    );
  }

  validateHttpsUrl(env, findings, "GOOGLE_CALLBACK_URL");
  validateSecret(env, findings, "GOOGLE_CLIENT_ID", { minimum: 12 });
  validateSecret(env, findings, "GOOGLE_CLIENT_SECRET", { minimum: 24 });
  for (const name of readProviderConfig(env).invalid) {
    const code = name + (env[name] ? "_INVALID" : "_MISSING");
    addFinding(findings, "errors", code, name + " must be configured correctly for native sign-in.");
  }

  if (String(env.F1_MEDIA_STORAGE_PROVIDER || "").toLowerCase() !== "cloudinary") {
    addFinding(
      findings,
      "errors",
      "F1_PRIVATE_STORAGE_REQUIRED",
      "F1_MEDIA_STORAGE_PROVIDER must equal cloudinary in production.",
    );
  }
  validateSecret(env, findings, "CLOUDINARY_CLOUD_NAME", { minimum: 2 });
  validateSecret(env, findings, "CLOUDINARY_API_KEY", { minimum: 6 });
  validateSecret(env, findings, "CLOUDINARY_API_SECRET", { minimum: 16 });
  const cloudinaryBackup = evaluateCloudinaryBackupPolicy(env);
  for (const code of cloudinaryBackup.blockers) {
    addFinding(
      findings,
      "errors",
      code,
      "Cloudinary backup versions require an approved public-only privacy lifecycle and verified synthetic canaries.",
    );
  }

  const strictSecret = (name, minimum) =>
    validateSecret(env, findings, name, {
      minimum,
      strictOnly: !strict,
    });
  strictSecret("LOG_HASH_SECRET", 32);
  strictSecret("OPS_METRICS_TOKEN", 24);
  strictSecret("RESEND_API_KEY", 20);
  validateHttpsUrl(env, findings, "PUBLIC_API_ORIGIN", {
    originOnly: true,
    strictOnly: !strict,
  });

  const deepseekProfile = validateDeepseekProfile(env);
  findings.errors.push(...deepseekProfile.errors);
  if (!deepseekProfile.active && String(env.AI_PROVIDER || "").toLowerCase() !== "gemini") {
    addFinding(
      findings,
      "errors",
      "AI_PROVIDER_NOT_PRODUCTION",
      "AI_PROVIDER requires Gemini or the explicit validated Vibi profile.",
    );
  }
  if (deepseekProfile.active) validateSecret(env, findings, "DEEPSEEK_API_KEY", { minimum: 20 });
  if (deepseekProfile.active && deepseekProfile.profile === "production") {
    validateSecret(env, findings, "BRAVE_SEARCH_API_KEY", { minimum: 20 });
  }
  validateSecret(env, findings, "GEMINI_API_KEY", { minimum: 20 });
  const geminiSearchModel = String(
    env.GEMINI_SEARCH_MODEL || "gemini-2.5-flash",
  ).trim();
  const geminiSearchModelValid =
    geminiSearchModel.length <= 100 &&
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i.test(geminiSearchModel);
  if (!geminiSearchModelValid) {
    addFinding(
      findings,
      "errors",
      "GEMINI_SEARCH_MODEL_INVALID",
      "GEMINI_SEARCH_MODEL must be a plain Gemini model identifier.",
    );
  }
  validateBooleanSetting(env, findings, "GEMINI_PAID_SERVICE_CONFIRMED", {
    required: true,
  });
  const mealScanProvider = resolveMealScanProvider(env);
  validateBooleanSetting(
    env,
    findings,
    "GEMINI_UNPAID_MEAL_SCAN_DATA_USE_ACCEPTED",
    { required: mealScanProvider === "gemini" },
  );
  const geminiMealScanDataUseMode = resolveGeminiMealScanDataUseMode(env);
  if (mealScanProvider === "gemini" && !geminiMealScanDataUseMode) {
    addFinding(
      findings,
      "errors",
      "GEMINI_MEAL_SCAN_DATA_USE_NOT_APPROVED",
      "Customer Meal Scan images require explicit paid-service confirmation or unpaid-data-use acceptance.",
    );
  }
  if (
    mealScanProvider === "gemini" &&
    geminiMealScanDataUseMode === "ambiguous"
  ) {
    addFinding(
      findings,
      "errors",
      "GEMINI_MEAL_SCAN_DATA_USE_MODE_AMBIGUOUS",
      "Paid-service confirmation and unpaid-data-use acceptance cannot both be true.",
    );
  }
  validateBooleanSetting(env, findings, "FOOD_REFERENCE_LOOKUP_ENABLED", {
    required: true,
  });
  validateBooleanSetting(env, findings, "OPEN_FOOD_FACTS_ENABLED", {
    required: true,
  });
  validateIntegerSetting(env, findings, "FOOD_REFERENCE_TIMEOUT_MS", {
    minimum: 500,
    maximum: 15000,
  });
  validateIntegerSetting(env, findings, "FOOD_REFERENCE_RATE_LIMIT_MAX", {
    minimum: 1,
    maximum: 100,
  });
  validateIntegerSetting(env, findings, "FOOD_REFERENCE_MAX_RESPONSE_BYTES", {
    minimum: 1024,
    maximum: 5 * 1024 * 1024,
  });
  const foodReferenceLookupEnabled =
    String(env.FOOD_REFERENCE_LOOKUP_ENABLED || "").toLowerCase() === "true";
  const openFoodFactsEnabled =
    String(env.OPEN_FOOD_FACTS_ENABLED || "").toLowerCase() === "true";
  const hasFdcApiKey = Boolean(String(env.FDC_API_KEY || "").trim());
  if (foodReferenceLookupEnabled && hasFdcApiKey) {
    validateSecret(env, findings, "FDC_API_KEY", { minimum: 8 });
  }
  if (foodReferenceLookupEnabled && !hasFdcApiKey && !openFoodFactsEnabled) {
    addFinding(
      findings,
      "errors",
      "FOOD_REFERENCE_PROVIDER_NOT_CONFIGURED",
      "Food reference lookup requires FDC_API_KEY or OPEN_FOOD_FACTS_ENABLED=true.",
    );
  }
  if (
    String(env.OPEN_FOOD_FACTS_ENABLED || "").toLowerCase() === "true" &&
    String(env.FOOD_REFERENCE_LOOKUP_ENABLED || "").toLowerCase() !== "true"
  ) {
    addFinding(
      findings,
      "errors",
      "OPEN_FOOD_FACTS_REQUIRES_LOOKUP",
      "OPEN_FOOD_FACTS_ENABLED requires FOOD_REFERENCE_LOOKUP_ENABLED=true.",
    );
  }

  const imageProvider = String(env.AI_IMAGE_PROVIDER || "").toLowerCase();
  if (!["openai", "gemini"].includes(imageProvider)) {
    addFinding(
      findings,
      "errors",
      "AI_IMAGE_PROVIDER_NOT_PRODUCTION",
      "AI_IMAGE_PROVIDER must equal openai or gemini for the production profile.",
    );
  }
  if (imageProvider !== "gemini") {
    validateSecret(env, findings, "OPENAI_API_KEY", { minimum: 20 });
  }

  validateRequiredText(env, findings, "F1_CONSENT_VERSION", {
    minimum: 2,
  });
  validateRequiredText(env, findings, "ADMIN_EMAIL", {
    minimum: 3,
  });
  validateBooleanSetting(env, findings, "APP_CHECKIN_ENABLED");
  validateBooleanSetting(env, findings, "APP_MEAL_SCAN_ENABLED");
  validateBooleanSetting(env, findings, "APP_BROWSER_LOGIN_ENABLED");
  if (isBrowserLoginRequested(env) && !isAppBrowserLoginEnabled(env)) {
    addFinding(
      findings,
      "errors",
      "APP_BROWSER_LOGIN_STAGING_ONLY",
      "APP_BROWSER_LOGIN_ENABLED is only allowed when APP_ENV is staging.",
    );
  }
  validateBooleanSetting(env, findings, "APP_COACH_MEAL_FEED_ENABLED");
  if (!readAppCoachMealFeedConfig(env).validIds) {
    addFinding(
      findings,
      "errors",
      "APP_COACH_MEAL_FEED_TRAINER_IDS_INVALID",
      "APP_COACH_MEAL_FEED_TRAINER_IDS must be empty, * or a comma-separated list of ObjectIds.",
    );
  }
  if (!readAppCheckinConfig(env).validIds) {
    addFinding(
      findings,
      "errors",
      "APP_CHECKIN_TRAINER_IDS_INVALID",
      "APP_CHECKIN_TRAINER_IDS must be empty, * or a comma-separated list of ObjectIds.",
    );
  }
  const defaultAdminTrainerId = String(
    env.DEFAULT_ADMIN_TRAINER_ID || "",
  ).trim();
  if (defaultAdminTrainerId && !OBJECT_ID_PATTERN.test(defaultAdminTrainerId)) {
    addFinding(
      findings,
      "errors",
      "DEFAULT_ADMIN_TRAINER_ID_INVALID",
      "DEFAULT_ADMIN_TRAINER_ID must be a valid explicit ObjectId when configured.",
    );
  }

  for (const name of [
    "BANK_NAME",
    "BANK_CODE",
    "BANK_ACCOUNT",
    "BANK_HOLDER",
  ]) {
    validateRequiredText(env, findings, name, {
      strictOnly: !strict,
      minimum: 2,
    });
  }

  validateIntegerSetting(env, findings, "TRUST_PROXY_HOPS", {
    minimum: 0,
    maximum: 5,
    strictOnly: true,
  });
  validateIntegerSetting(env, findings, "SERVER_HEADERS_TIMEOUT_MS", {
    minimum: 5000,
    maximum: 120000,
  });
  validateIntegerSetting(env, findings, "SERVER_REQUEST_TIMEOUT_MS", {
    minimum: 15000,
    maximum: 600000,
  });
  validateIntegerSetting(env, findings, "SERVER_KEEP_ALIVE_TIMEOUT_MS", {
    minimum: 1000,
    maximum: 120000,
  });
  validateIntegerSetting(env, findings, "SERVER_SHUTDOWN_TIMEOUT_MS", {
    minimum: 5000,
    maximum: 60000,
  });
  validateBooleanSetting(env, findings, "AUTH_CUTOVER_MAINTENANCE", {
    required: true,
  });
  validateBooleanSetting(env, findings, "BACKGROUND_JOBS_ENABLED", {
    required: true,
  });
  validateBooleanSetting(env, findings, "MORNING_HEALTH_REMINDER_ENABLED");
  const morningHealthReminderRequested =
    String(env.MORNING_HEALTH_REMINDER_ENABLED || "").toLowerCase() === "true";
  const morningHealthReminderMode = getMorningHealthReminderMode(env);
  if (morningHealthReminderRequested) {
    if (!isTodayPlatformEnabled(env)) {
      addFinding(
        findings,
        "errors",
        "MORNING_HEALTH_REMINDER_TODAY_PLATFORM_REQUIRED",
        "Morning health reminders require the approved Today platform.",
      );
    }
    if (
      String(env.TODAY_JOURNAL_WRITES_ENABLED || "").toLowerCase() !== "true"
    ) {
      addFinding(
        findings,
        "errors",
        "MORNING_HEALTH_REMINDER_JOURNAL_WRITES_REQUIRED",
        "Morning health reminders require Today journal writes.",
      );
    }
    if (String(env.EMAIL_DELIVERY_MODE || "").toLowerCase() !== "live") {
      addFinding(
        findings,
        "errors",
        "MORNING_HEALTH_REMINDER_LIVE_EMAIL_REQUIRED",
        "Morning health reminders require EMAIL_DELIVERY_MODE=live.",
      );
    }
    validateSecret(env, findings, "RESEND_API_KEY", { minimum: 20 });
  }
  validateBooleanSetting(env, findings, "SKILL_RADAR_WORKER_ENABLED");
  if (!String(env.SKILL_RADAR_GITHUB_TOKEN || "").trim()) {
    addFinding(
      findings,
      "errors",
      "SKILL_RADAR_GITHUB_TOKEN_MISSING",
      "Radar Admin API and worker require a dedicated read-only GitHub token.",
    );
  }
  if (
    String(env.SKILL_RADAR_WORKER_ENABLED || "").toLowerCase() === "true"
  ) {
    if (String(env.BACKGROUND_JOBS_ENABLED || "").toLowerCase() !== "false") {
      addFinding(
        findings,
        "errors",
        "SKILL_RADAR_WORKER_NOT_ISOLATED",
        "Skill Radar worker requires BACKGROUND_JOBS_ENABLED=false.",
      );
    }
  }

  validateBooleanSetting(env, findings, "SEPAY_ENABLED");
  validateBooleanSetting(env, findings, "SEPAY_RECONCILIATION_ENABLED");
  const sePayEnabled =
    String(env.SEPAY_ENABLED || "").trim().toLowerCase() === "true";
  const sePayReconciliationEnabled =
    String(env.SEPAY_RECONCILIATION_ENABLED || "").trim().toLowerCase() ===
    "true";
  const isStagingEnvironment =
    String(env.APP_ENV || "").trim().toLowerCase() === "staging";
  if (sePayEnabled) {
    if (
      !isStagingEnvironment &&
      String(env.SEPAY_MODE || "").trim().toLowerCase() !== "live"
    ) {
      addFinding(
        findings,
        "errors",
        "SEPAY_MODE_LIVE_REQUIRED",
        "Production SePay automation must use live mode.",
      );
    }
    validateSecret(env, findings, "SEPAY_WEBHOOK_SECRET", { minimum: 32 });
    validateSecret(env, findings, "SEPAY_DATA_HASH_SECRET", { minimum: 32 });
    const cutoverAt = parseSePayCutoverAt(
      env.SEPAY_AUTOMATION_CUTOVER_AT,
    );
    if (Number.isNaN(cutoverAt.getTime())) {
      addFinding(
        findings,
        "errors",
        "SEPAY_AUTOMATION_CUTOVER_AT_INVALID",
        "SEPAY_AUTOMATION_CUTOVER_AT must be an explicit ISO timestamp.",
      );
    }
    if (sePayReconciliationEnabled) {
      validateSecret(env, findings, "SEPAY_API_TOKEN", { minimum: 16 });
    }
  } else if (sePayReconciliationEnabled) {
    addFinding(
      findings,
      "errors",
      "SEPAY_RECONCILIATION_REQUIRES_SEPAY",
      "SEPAY_RECONCILIATION_ENABLED requires SEPAY_ENABLED=true.",
    );
  }
  validateBooleanSetting(env, findings, "CSP_ENFORCE");
  validateBooleanSetting(env, findings, "F1_RETENTION_ENFORCE");

  if (
    String(env.F1_RETENTION_ENFORCE || "").toLowerCase() === "true" &&
    !OBJECT_ID_PATTERN.test(String(env.F1_RETENTION_ACTOR_ID || ""))
  ) {
    addFinding(
      findings,
      "errors",
      "F1_RETENTION_ACTOR_INVALID",
      "F1_RETENTION_ACTOR_ID must be a valid explicit ObjectId before enforcement.",
    );
  }

  if (String(env.CSP_ENFORCE || "").toLowerCase() !== "true") {
    addFinding(
      findings,
      "warnings",
      "CSP_REPORT_ONLY",
      "CSP is still in report-only mode.",
    );
  }

  return {
    valid: findings.errors.length === 0,
    fullyReady:
      findings.errors.length === 0 && findings.warnings.length === 0,
    strict,
    errors: findings.errors,
    warnings: findings.warnings,
    summary: {
      assistantProvider: deepseekProfile.active ? "deepseek" : String(env.AI_PROVIDER || "").toLowerCase(),
      deepseekStagingTrial: deepseekProfile.active && deepseekProfile.profile === "staging",
      deepseekProductionProfile: deepseekProfile.active && deepseekProfile.profile === "production",
      allowedOriginCount: allowedOrigins.length,
      hasExplicitTrustProxy: Boolean(String(env.TRUST_PROXY_HOPS || "").trim()),
      authCutoverMaintenanceEnabled: isAuthCutoverMaintenanceEnabled(env),
      backgroundJobsExplicit: ["true", "false"].includes(
        String(env.BACKGROUND_JOBS_ENABLED || "").toLowerCase(),
      ),
      morningHealthReminderEnabled: morningHealthReminderMode.enabled,
      sePayEnabled,
      sePayReconciliationEnabled,
      cspEnforced: String(env.CSP_ENFORCE || "").toLowerCase() === "true",
      retentionEnforced:
        String(env.F1_RETENTION_ENFORCE || "").toLowerCase() === "true",
      cloudinaryBackupEnabled: cloudinaryBackup.backupEnabled,
      geminiPaidServiceConfirmed:
        String(env.GEMINI_PAID_SERVICE_CONFIRMED || "").toLowerCase() ===
        "true",
      geminiSearchModel: geminiSearchModelValid
        ? geminiSearchModel
        : "invalid",
      geminiMealScanDataUseMode,
      mealScanProvider,
      foodReferenceLookupEnabled,
      defaultAdminTrainerMode: defaultAdminTrainerId ? "id" : "admin_email",
    },
  };
};

export const assertProductionEnvironment = (
  env = process.env,
  options = {},
) => {
  const result = validateProductionEnvironment(env, options);
  if (result.errors.length > 0) {
    const error = new Error(
      "Production configuration rejected: " +
        result.errors.map((finding) => finding.code).join(", "),
    );
    error.code = "PRODUCTION_CONFIG_INVALID";
    error.findings = result.errors.map(({ code, message }) => ({
      code,
      message,
    }));
    throw error;
  }
  return result;
};
