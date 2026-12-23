import { describe, expect, it } from "vitest";
import {
  assertProductionEnvironment,
  validateProductionEnvironment,
} from "../productionReadiness.js";
import { generateStageImagesWithAI } from "../../services/aiImageGenerator.service.js";

const validEnvironment = () => ({
  NODE_ENV: "production",
  MONGO_URI:
    "mongodb+srv://" +
    "app:password@cluster.example/htcoaching?retryWrites=true&retryReads=true" +
    "&w=majority&journal=true&readPreference=primary&readConcernLevel=majority",
  JWT_SECRET: "jwt-" + "a".repeat(64),
  REFRESH_SECRET: "refresh-" + "b".repeat(64),
  LOG_HASH_SECRET: "log-" + "c".repeat(64),
  CLIENT_URL: "https://app.example.com",
  ALLOWED_ORIGINS: "https://app.example.com",
  PREVIEW_ORIGINS: "https://preview.example.com",
  PUBLIC_API_ORIGIN: "https://api.example.com",
  GOOGLE_CALLBACK_URL: "https://api.example.com/api/auth/google/callback",
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-secret-" + "d".repeat(32),
  F1_MEDIA_STORAGE_PROVIDER: "cloudinary",
  CLOUDINARY_CLOUD_NAME: "htcoaching",
  CLOUDINARY_API_KEY: "1234567890",
  CLOUDINARY_API_SECRET: "cloudinary-" + "e".repeat(32),
  OPS_METRICS_TOKEN: "ops-" + "f".repeat(32),
  RESEND_API_KEY: "resend-" + "g".repeat(32),
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: "gemini-" + "h".repeat(32),
  GEMINI_SEARCH_MODEL: "gemini-2.5-flash",
  GEMINI_PAID_SERVICE_CONFIRMED: "true",
  GEMINI_UNPAID_MEAL_SCAN_DATA_USE_ACCEPTED: "false",
  FOOD_REFERENCE_LOOKUP_ENABLED: "false",
  OPEN_FOOD_FACTS_ENABLED: "false",
  FOOD_REFERENCE_TIMEOUT_MS: "5000",
  FOOD_REFERENCE_RATE_LIMIT_MAX: "30",
  FOOD_REFERENCE_MAX_RESPONSE_BYTES: "2097152",
  AI_IMAGE_PROVIDER: "openai",
  OPENAI_API_KEY: "openai-" + "i".repeat(32),
  BANK_NAME: "Production Bank",
  BANK_CODE: "BANK",
  BANK_ACCOUNT: "123456789",
  BANK_HOLDER: "HT COACHING",
  F1_CONSENT_VERSION: "2026-07",
  ADMIN_EMAIL: "admin@htcoachingweb.io.vn",
  TRUST_PROXY_HOPS: "1",
  AUTH_CUTOVER_MAINTENANCE: "false",
  BACKGROUND_JOBS_ENABLED: "true",
  SKILL_RADAR_GITHUB_TOKEN: "github-radar-" + "j".repeat(32),
  CSP_ENFORCE: "true",
  F1_RETENTION_ENFORCE: "false",
  SERVER_HEADERS_TIMEOUT_MS: "15000",
  SERVER_REQUEST_TIMEOUT_MS: "120000",
  SERVER_KEEP_ALIVE_TIMEOUT_MS: "65000",
  SERVER_SHUTDOWN_TIMEOUT_MS: "15000",
});

describe("production readiness configuration", () => {
  it("validates the optional app meal scan switch", () => {
    const inspect = values => validateProductionEnvironment({ ...validEnvironment(), ...values })
      .errors.map(item => item.code).filter(code => code.startsWith("APP_MEAL_SCAN_"));
    expect(inspect({})).toEqual([]);
    for (const flag of ["true", "false"]) expect(inspect({ APP_MEAL_SCAN_ENABLED: flag })).toEqual([]);
    expect(inspect({ APP_MEAL_SCAN_ENABLED: "yes" })).toEqual(["APP_MEAL_SCAN_ENABLED_INVALID"]);
  });

  it("allows browser login for the app only on staging", () => {
    const inspect = values => validateProductionEnvironment({ ...validEnvironment(), ...values })
      .errors.map(item => item.code).filter(code => code.startsWith("APP_BROWSER_LOGIN_"));
    expect(inspect({})).toEqual([]);
    expect(inspect({ APP_ENV: "production", APP_BROWSER_LOGIN_ENABLED: "false" })).toEqual([]);
    expect(inspect({ APP_ENV: "staging", APP_BROWSER_LOGIN_ENABLED: "true" })).toEqual([]);
    expect(inspect({ APP_BROWSER_LOGIN_ENABLED: "yes" })).toEqual(["APP_BROWSER_LOGIN_ENABLED_INVALID"]);
    for (const APP_ENV of ["production", "", undefined]) {
      expect(inspect({ APP_ENV, APP_BROWSER_LOGIN_ENABLED: "true" })).toEqual(["APP_BROWSER_LOGIN_STAGING_ONLY"]);
    }
  });

  it("validates the coach meal feed switch and its independent trainer list", () => {
    const inspect = values => validateProductionEnvironment({ ...validEnvironment(), ...values })
      .errors.map(item => item.code).filter(code => code.startsWith("APP_COACH_MEAL_FEED_"));
    expect(inspect({})).toEqual([]);
    expect(inspect({ APP_COACH_MEAL_FEED_ENABLED: "yes" })).toEqual(["APP_COACH_MEAL_FEED_ENABLED_INVALID"]);
    for (const list of ["*", "abcdefabcdefabcdefabcdef", ""]) {
      expect(inspect({ APP_COACH_MEAL_FEED_ENABLED: "true", APP_COACH_MEAL_FEED_TRAINER_IDS: list })).toEqual([]);
    }
    for (const list of ["*,abc", "abc", "abcdefabcdefabcdefabcdef,"]) {
      expect(inspect({ APP_COACH_MEAL_FEED_TRAINER_IDS: list })).toEqual(["APP_COACH_MEAL_FEED_TRAINER_IDS_INVALID"]);
    }
  });

  it("accepts the default off switch and explicit check-in rollouts, rejects malformed lists", () => {
    const inspect = values => validateProductionEnvironment({ ...validEnvironment(), ...values })
      .errors.map(item => item.code).filter(code => code.startsWith("APP_CHECKIN_"));
    expect(inspect({})).toEqual([]);
    expect(inspect({ APP_CHECKIN_ENABLED: "yes" })).toEqual(["APP_CHECKIN_ENABLED_INVALID"]);
    for (const list of ["*", "abcdefabcdefabcdefabcdef", ""]) {
      expect(inspect({ APP_CHECKIN_ENABLED: "true", APP_CHECKIN_TRAINER_IDS: list })).toEqual([]);
    }
    for (const list of ["*,abc", "abc", "abcdefabcdefabcdefabcdef,"]) {
      expect(inspect({ APP_CHECKIN_TRAINER_IDS: list })).toEqual(["APP_CHECKIN_TRAINER_IDS_INVALID"]);
    }
  });

  it("accepts the complete explicit production Vibi + Brave profile", () => {
    const env = {
      ...validEnvironment(), APP_ENV: "production", AI_PROVIDER: "deepseek",
      AI_PRODUCTION_PROVIDER_PROFILE: "vibi", AI_KB_RETRIEVAL_MODE: "llm_selection",
      DEEPSEEK_ENDPOINT_PROFILE: "vibi", DEEPSEEK_MODEL: "deepseek-v4.1-flash",
      DEEPSEEK_API_KEY: "synthetic-" + "d".repeat(32),
      AI_WEB_SEARCH_PROVIDER: "brave", BRAVE_SEARCH_API_KEY: "synthetic-" + "b".repeat(32),
      MONGO_URI: "mongodb+srv://cluster.example/gym-app?retryWrites=true",
    };
    expect(validateProductionEnvironment(env, { strict: true }).errors).toEqual([]);
    expect(validateProductionEnvironment(env).summary).toMatchObject({
      deepseekStagingTrial: false, deepseekProductionProfile: true,
    });
    expect(validateProductionEnvironment({ ...env, AI_STAGING_PROVIDER_TRIAL: "deepseek" }).valid).toBe(false);
  });
  it("allows DeepSeek only for the explicit isolated staging trial", () => {
    const env = { ...validEnvironment(), APP_ENV: "staging", AI_PROVIDER: "deepseek",
      AI_STAGING_PROVIDER_TRIAL: "deepseek", AI_KB_RETRIEVAL_MODE: "llm_selection",
      DEEPSEEK_MODEL: "deepseek-flash", DEEPSEEK_API_KEY: "synthetic-" + "d".repeat(32),
      MONGO_URI: "mongodb+srv://cluster.example/htcoaching_staging?retryWrites=true",
      CLIENT_URL: "https://staging--htcoachingweb.netlify.app",
      PUBLIC_API_ORIGIN: "https://htcoachingweb-staging.onrender.com",
      ALLOWED_ORIGINS: "https://staging--htcoachingweb.netlify.app",
      BACKGROUND_JOBS_ENABLED: "false", EMAIL_DELIVERY_MODE: "disabled" };
    expect(validateProductionEnvironment(env, { strict: true }).errors).toEqual([]);
  });
  it("rejects trial flags in a production Gemini profile", () => {
    const env = { ...validEnvironment(), APP_ENV: "production", AI_STAGING_PROVIDER_TRIAL: "deepseek" };
    expect(validateProductionEnvironment(env).errors.map(item => item.code)).toContain("DEEPSEEK_TRIAL_STAGING_REQUIRED");
  });
  it("accepts a complete explicit production profile", () => {
    const result = validateProductionEnvironment(validEnvironment(), {
      strict: true,
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.summary).toEqual(
      expect.objectContaining({
        allowedOriginCount: 1,
        hasExplicitTrustProxy: true,
        authCutoverMaintenanceEnabled: false,
        backgroundJobsExplicit: true,
        cspEnforced: true,
        defaultAdminTrainerMode: "admin_email",
        cloudinaryBackupEnabled: false,
        geminiSearchModel: "gemini-2.5-flash",
      }),
    );
  });

  it("rejects a path-like Gemini Search model identifier", () => {
    const env = validEnvironment();
    env.GEMINI_SEARCH_MODEL = "models/gemini-2.5-flash?key=secret";

    const result = validateProductionEnvironment(env, { strict: true });

    expect({
      codes: result.errors.map((finding) => finding.code),
      summaryModel: result.summary.geminiSearchModel,
      leaksInvalidValue: JSON.stringify(result).includes(
        "models/gemini-2.5-flash?key=secret",
      ),
    }).toEqual({
      codes: expect.arrayContaining(["GEMINI_SEARCH_MODEL_INVALID"]),
      summaryModel: "invalid",
      leaksInvalidValue: false,
    });
  });

  it("rejects an invalid explicit default admin trainer ID", () => {
    const env = validEnvironment();
    env.DEFAULT_ADMIN_TRAINER_ID = "not-an-object-id";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "DEFAULT_ADMIN_TRAINER_ID_INVALID",
    );
  });

  it("rejects weak secrets, insecure origins, local MongoDB and mock providers", () => {
    const env = validEnvironment();
    env.MONGO_URI = "mongodb://localhost:27017/production";
    env.JWT_SECRET = "replace-me";
    env.REFRESH_SECRET = "replace-me";
    env.CLIENT_URL = "http://app.example.com/path";
    env.ALLOWED_ORIGINS = "*";
    env.AI_PROVIDER = "mock";
    env.AI_IMAGE_PROVIDER = "mock";

    const result = validateProductionEnvironment(env, { strict: true });
    const codes = result.errors.map((finding) => finding.code);

    expect(result.valid).toBe(false);
    expect(codes).toEqual(
      expect.arrayContaining([
        "MONGO_URI_LOCALHOST",
        "MONGO_URI_TLS_REQUIRED",
        "JWT_SECRET_WEAK",
        "JWT_SECRET_PLACEHOLDER",
        "AUTH_SECRETS_NOT_DISTINCT",
        "CLIENT_URL_HTTPS_REQUIRED",
        "CLIENT_URL_ORIGIN_REQUIRED",
        "ALLOWED_ORIGINS_WILDCARD_FORBIDDEN",
        "AI_PROVIDER_NOT_PRODUCTION",
        "AI_IMAGE_PROVIDER_NOT_PRODUCTION",
      ]),
    );
  });

  it("accepts Gemini as the image provider without an OpenAI key", () => {
    const env = validEnvironment();
    env.AI_IMAGE_PROVIDER = "gemini";
    delete env.OPENAI_API_KEY;

    const result = validateProductionEnvironment(env, { strict: true });
    const codes = result.errors.map((finding) => finding.code);

    expect(codes).not.toContain("AI_IMAGE_PROVIDER_NOT_PRODUCTION");
    expect(JSON.stringify(result.errors)).not.toContain("OPENAI_API_KEY");
  });

  it("keeps optional operational integrations as startup warnings", () => {
    const env = validEnvironment();
    delete env.LOG_HASH_SECRET;
    delete env.OPS_METRICS_TOKEN;
    delete env.RESEND_API_KEY;
    delete env.PUBLIC_API_ORIGIN;
    delete env.TRUST_PROXY_HOPS;
    env.CSP_ENFORCE = "false";

    const result = validateProductionEnvironment(env, { strict: false });

    expect(result.errors).toEqual([]);
    expect(result.warnings.map((finding) => finding.code)).toEqual(
      expect.arrayContaining([
        "LOG_HASH_SECRET_MISSING",
        "OPS_METRICS_TOKEN_MISSING",
        "TRUST_PROXY_HOPS_NOT_EXPLICIT",
        "CSP_REPORT_ONLY",
      ]),
    );
  });

  it("rejects production when background jobs mode is not explicit", () => {
    const env = validEnvironment();
    delete env.BACKGROUND_JOBS_ENABLED;

    const result = validateProductionEnvironment(env, { strict: false });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "BACKGROUND_JOBS_ENABLED_REQUIRED",
    );
  });

  it.each([
    ["w=1", "MONGO_DURABILITY_WRITE_CONCERN_DOWNGRADE"],
    ["journal=false", "MONGO_DURABILITY_JOURNAL_DOWNGRADE"],
    ["readPreference=secondaryPreferred", "MONGO_DURABILITY_READ_PREFERENCE_DOWNGRADE"],
    ["readConcernLevel=local", "MONGO_DURABILITY_READ_CONCERN_DOWNGRADE"],
    ["retryWrites=false", "MONGO_DURABILITY_RETRY_WRITES_DOWNGRADE"],
  ])("rejects an explicit MongoDB durability downgrade: %s", (setting, code) => {
    const env = validEnvironment();
    const uri = new URL(env.MONGO_URI);
    const [key, value] = setting.split("=");
    uri.searchParams.set(key, value);
    env.MONGO_URI = uri.toString();

    expect(
      validateProductionEnvironment(env, { strict: true }).errors.map(
        (finding) => finding.code,
      ),
    ).toContain(code);
  });

  it("rejects a missing or invalid Auth cutover mode", () => {
    const missing = validEnvironment();
    delete missing.AUTH_CUTOVER_MAINTENANCE;
    const invalid = validEnvironment();
    invalid.AUTH_CUTOVER_MAINTENANCE = "enabled";

    expect([
      validateProductionEnvironment(missing, { strict: false }).errors.map(
        ({ code }) => code,
      ),
      validateProductionEnvironment(invalid, { strict: false }).errors.map(
        ({ code }) => code,
      ),
    ]).toEqual([
      expect.arrayContaining(["AUTH_CUTOVER_MAINTENANCE_REQUIRED"]),
      expect.arrayContaining(["AUTH_CUTOVER_MAINTENANCE_INVALID"]),
    ]);
  });

  it("uses the cutover resolver for the normalized readiness summary", () => {
    const env = validEnvironment();
    env.AUTH_CUTOVER_MAINTENANCE = " TRUE ";

    const result = validateProductionEnvironment(env, { strict: true });

    expect({
      valid: result.valid,
      authCutoverMaintenanceEnabled:
        result.summary.authCutoverMaintenanceEnabled,
    }).toEqual({
      valid: true,
      authCutoverMaintenanceEnabled: true,
    });
  });

  it("blocks Cloudinary backup versions for sensitive media classes", () => {
    const env = validEnvironment();
    Object.assign(env, {
      CLOUDINARY_BACKUP_ENABLED: "true",
      CLOUDINARY_BACKUP_MEDIA_CLASSES: "f1_private_image",
      CLOUDINARY_BACKUP_POLICY_VERSION: "cloudinary-backup-v1",
      CLOUDINARY_BACKUP_APPROVAL_ID: "owner-approved-20260906",
      CLOUDINARY_BACKUP_CANARY_VERIFIED: "true",
      CLOUDINARY_BACKUP_RESTORE_CANARY_VERIFIED: "true",
      CLOUDINARY_BACKUP_PURGE_CANARY_VERIFIED: "true",
    });

    const result = validateProductionEnvironment(env, { strict: true });
    expect(result.errors.map(({ code }) => code)).toContain(
      "CLOUDINARY_BACKUP_SENSITIVE_MEDIA_BLOCKED",
    );
  });

  it("blocks global Cloudinary backup even for public scope until inventory is complete", () => {
    const env = validEnvironment();
    Object.assign(env, {
      CLOUDINARY_BACKUP_ENABLED: "true",
      CLOUDINARY_BACKUP_MEDIA_CLASSES: "public_marketing",
      CLOUDINARY_BACKUP_POLICY_VERSION: "cloudinary-backup-v1",
      CLOUDINARY_BACKUP_APPROVAL_ID: "owner-approved-20260906",
      CLOUDINARY_BACKUP_CANARY_VERIFIED: "true",
      CLOUDINARY_BACKUP_RESTORE_CANARY_VERIFIED: "true",
      CLOUDINARY_BACKUP_PURGE_CANARY_VERIFIED: "true",
    });

    const result = validateProductionEnvironment(env, { strict: true });
    expect(result.errors.map(({ code }) => code)).toContain(
      "CLOUDINARY_BACKUP_GLOBAL_SCOPE_UNVERIFIED",
    );
  });

  it("allows the morning health reminder with global jobs disabled", () => {
    const env = validEnvironment();
    env.BACKGROUND_JOBS_ENABLED = "false";
    env.MORNING_HEALTH_REMINDER_ENABLED = "true";
    env.TODAY_DASHBOARD_ENABLED = "true";
    env.TODAY_PLATFORM_PRODUCTION_APPROVED = "true";
    env.TODAY_JOURNAL_WRITES_ENABLED = "true";
    env.EMAIL_DELIVERY_MODE = "live";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors).toEqual([]);
    expect(result.summary.morningHealthReminderEnabled).toBe(true);
  });

  it("rejects an enabled morning reminder without safe prerequisites", () => {
    const env = validEnvironment();
    env.BACKGROUND_JOBS_ENABLED = "false";
    env.MORNING_HEALTH_REMINDER_ENABLED = "true";
    env.TODAY_DASHBOARD_ENABLED = "false";
    env.TODAY_PLATFORM_PRODUCTION_APPROVED = "false";
    env.TODAY_JOURNAL_WRITES_ENABLED = "false";
    env.EMAIL_DELIVERY_MODE = "disabled";

    const result = validateProductionEnvironment(env, { strict: false });

    expect(result.errors.map((finding) => finding.code)).toEqual(
      expect.arrayContaining([
        "MORNING_HEALTH_REMINDER_TODAY_PLATFORM_REQUIRED",
        "MORNING_HEALTH_REMINDER_JOURNAL_WRITES_REQUIRED",
        "MORNING_HEALTH_REMINDER_LIVE_EMAIL_REQUIRED",
      ]),
    );
  });

  it("keeps SePay optional but requires complete live config when enabled", () => {
    const disabled = validateProductionEnvironment(validEnvironment(), {
      strict: true,
    });
    const enabledEnv = validEnvironment();
    enabledEnv.APP_ENV = "production";
    enabledEnv.SEPAY_ENABLED = "true";
    enabledEnv.SEPAY_MODE = "sandbox";
    enabledEnv.SEPAY_RECONCILIATION_ENABLED = "true";

    const enabled = validateProductionEnvironment(enabledEnv, { strict: true });
    const codes = enabled.errors.map((finding) => finding.code);

    expect(disabled.errors).toEqual([]);
    expect(codes).toEqual(
      expect.arrayContaining([
        "SEPAY_MODE_LIVE_REQUIRED",
        "SEPAY_WEBHOOK_SECRET_MISSING",
        "SEPAY_DATA_HASH_SECRET_MISSING",
        "SEPAY_API_TOKEN_MISSING",
        "SEPAY_AUTOMATION_CUTOVER_AT_INVALID",
      ]),
    );
  });

  it("allows SePay sandbox mode for a production-runtime staging profile", () => {
    const env = validEnvironment();
    env.APP_ENV = "staging";
    env.MONGO_URI =
      "mongodb+srv://cluster.example/htcoaching_staging?retryWrites=true";
    env.CLIENT_URL = "https://staging--htcoachingweb.netlify.app";
    env.ALLOWED_ORIGINS = "https://staging--htcoachingweb.netlify.app";
    env.PUBLIC_API_ORIGIN = "https://htcoachingweb-staging.onrender.com";
    env.BACKGROUND_JOBS_ENABLED = "false";
    env.SEPAY_ENABLED = "true";
    env.SEPAY_MODE = "sandbox";
    env.SEPAY_RECONCILIATION_ENABLED = "false";
    env.SEPAY_WEBHOOK_SECRET = "webhook-" + "k".repeat(32);
    env.SEPAY_DATA_HASH_SECRET = "data-hash-" + "l".repeat(32);
    env.SEPAY_AUTOMATION_CUTOVER_AT = "2026-08-15T00:00:00.000Z";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors).toEqual([]);
  });

  it("rejects a Radar worker that is not isolated or lacks its token", () => {
    const env = validEnvironment();
    env.SKILL_RADAR_WORKER_ENABLED = "true";
    delete env.SKILL_RADAR_GITHUB_TOKEN;

    const result = validateProductionEnvironment(env, { strict: false });

    expect(result.errors.map((finding) => finding.code)).toEqual(
      expect.arrayContaining([
        "SKILL_RADAR_WORKER_NOT_ISOLATED",
        "SKILL_RADAR_GITHUB_TOKEN_MISSING",
      ]),
    );
  });

  it("requires the Radar GitHub token for the production Admin API", () => {
    const env = validEnvironment();
    env.SKILL_RADAR_WORKER_ENABLED = "false";
    delete env.SKILL_RADAR_GITHUB_TOKEN;

    const result = validateProductionEnvironment(env, { strict: false });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "SKILL_RADAR_GITHUB_TOKEN_MISSING",
    );
  });

  it("blocks production Meal Scan until Gemini data use is approved", () => {
    const env = validEnvironment();
    env.GEMINI_PAID_SERVICE_CONFIRMED = "false";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "GEMINI_MEAL_SCAN_DATA_USE_NOT_APPROVED",
    );
  });

  it("allows an explicit staging Meal Scan mock without Paid Service", () => {
    const env = validEnvironment();
    env.APP_ENV = "staging";
    env.MEAL_SCAN_PROVIDER = "mock";
    env.GEMINI_PAID_SERVICE_CONFIRMED = "false";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors).toEqual([]);
    expect(result.summary.mealScanProvider).toBe("mock");
  });

  it("does not allow the staging Meal Scan override in production", () => {
    const env = validEnvironment();
    env.APP_ENV = "production";
    env.MEAL_SCAN_PROVIDER = "mock";
    env.GEMINI_PAID_SERVICE_CONFIRMED = "false";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "GEMINI_MEAL_SCAN_DATA_USE_NOT_APPROVED",
    );
  });

  it("allows explicitly accepted unpaid Gemini data use for Meal Scan", () => {
    const env = validEnvironment();
    env.GEMINI_PAID_SERVICE_CONFIRMED = "false";
    env.GEMINI_UNPAID_MEAL_SCAN_DATA_USE_ACCEPTED = "true";

    const result = validateProductionEnvironment(env, { strict: true });

    expect({
      errors: result.errors,
      mode: result.summary.geminiMealScanDataUseMode,
    }).toEqual({ errors: [], mode: "unpaid" });
  });

  it("rejects an ambiguous Gemini Meal Scan data-use mode", () => {
    const env = validEnvironment();
    env.GEMINI_UNPAID_MEAL_SCAN_DATA_USE_ACCEPTED = "true";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "GEMINI_MEAL_SCAN_DATA_USE_MODE_AMBIGUOUS",
    );
  });

  it("allows production to disable Meal Scan without confirming Paid Service", () => {
    const env = validEnvironment();
    env.APP_ENV = "production";
    env.MEAL_SCAN_PROVIDER = "disabled";
    env.GEMINI_PAID_SERVICE_CONFIRMED = "false";

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors).toEqual([]);
    expect(result.summary.mealScanProvider).toBe("disabled");
    expect(result.summary.geminiPaidServiceConfirmed).toBe(false);
  });

  it("allows Open Food Facts as the only enabled food-reference provider", () => {
    const env = validEnvironment();
    env.FOOD_REFERENCE_LOOKUP_ENABLED = "true";
    env.OPEN_FOOD_FACTS_ENABLED = "true";
    delete env.FDC_API_KEY;

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors).toEqual([]);
  });

  it("rejects food-reference lookup when no provider is configured", () => {
    const env = validEnvironment();
    env.FOOD_REFERENCE_LOOKUP_ENABLED = "true";
    env.OPEN_FOOD_FACTS_ENABLED = "false";
    delete env.FDC_API_KEY;

    const result = validateProductionEnvironment(env, { strict: true });

    expect(result.errors.map((finding) => finding.code)).toContain(
      "FOOD_REFERENCE_PROVIDER_NOT_CONFIGURED",
    );
  });

  it("throws only safe finding codes and never includes secret values", () => {
    const env = validEnvironment();
    const leakedValue = "replace-me-private-value";
    env.JWT_SECRET = leakedValue;

    expect(() =>
      assertProductionEnvironment(env, { strict: true }),
    ).toThrowError(/JWT_SECRET_/);

    try {
      assertProductionEnvironment(env, { strict: true });
    } catch (error) {
      expect(error.message).not.toContain(leakedValue);
      expect(JSON.stringify(error.findings)).not.toContain(leakedValue);
    }
  });

  it("forbids the deterministic image mock in production", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalProvider = process.env.AI_IMAGE_PROVIDER;
    process.env.NODE_ENV = "production";
    process.env.AI_IMAGE_PROVIDER = "mock";
    try {
      await expect(
        generateStageImagesWithAI({
          beforeImages: {},
          prompts: {},
          context: {},
          phaseKey: "phase1",
        }),
      ).rejects.toMatchObject({
        code: "AI_IMAGE_PROVIDER_NOT_CONFIGURED",
        status: 503,
      });
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
      process.env.AI_IMAGE_PROVIDER = originalProvider;
    }
  });
});
