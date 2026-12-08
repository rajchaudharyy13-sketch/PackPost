export interface IntegrationEnv {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
}

export interface RuntimeIntegrationConfig {
  firebaseEnabled: boolean;
  razorpayEnabled: boolean;
  bypassAuth: boolean;
  bypassPayments: boolean;
  isPreviewMode: boolean;
}

const PLACEHOLDER_ENV_VALUES = new Set([
  'test',
  'your_firebase_project_id',
  'rzp_live_or_test_key_id',
  'your_razorpay_key_secret',
  'rzp_test_mockkey',
  'rzp_test_placeholder',
  'mock_secret',
]);

/**
 * Returns true when an environment variable is missing, blank, set to "test",
 * or left as an unconfigured template placeholder.
 */
export function isMissingOrTestEnv(value?: string | null): boolean {
  if (typeof value !== 'string') return true;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  return PLACEHOLDER_ENV_VALUES.has(normalized);
}

/**
 * Resolves whether Firebase Auth/Firestore and Razorpay are active or bypassed
 * in preview mode. If FIREBASE_PROJECT_ID or RAZORPAY_KEY_ID are missing or
 * set to "test", the corresponding integration is bypassed cleanly.
 */
export function resolveIntegrationConfig(env: IntegrationEnv): RuntimeIntegrationConfig {
  const firebaseEnabled =
    !isMissingOrTestEnv(env.FIREBASE_PROJECT_ID) &&
    !isMissingOrTestEnv(env.FIREBASE_CLIENT_EMAIL) &&
    !isMissingOrTestEnv(env.FIREBASE_PRIVATE_KEY);

  const razorpayEnabled =
    !isMissingOrTestEnv(env.RAZORPAY_KEY_ID) &&
    !isMissingOrTestEnv(env.RAZORPAY_KEY_SECRET);

  return {
    firebaseEnabled,
    razorpayEnabled,
    bypassAuth: !firebaseEnabled,
    bypassPayments: !razorpayEnabled,
    isPreviewMode: !firebaseEnabled || !razorpayEnabled,
  };
}
