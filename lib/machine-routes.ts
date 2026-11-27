/** Trusted Vercel Queue callbacks and payment-provider webhooks.
 *
 * The web proxy must not attempt interactive Supabase session refresh or API
 * rate-limit checks for these machine-to-machine deliveries. Authentication
 * remains mandatory inside the route handler / queue platform.
 *
 * The priority lane is a separate route even though it re-exports the normal
 * worker callback. Keep this list synchronized with vercel.json queue triggers.
 */
const MACHINE_ROUTES = new Set([
  "/api/billing/webhook",
  "/api/queues/process",
  "/api/queues/process-priority",
  "/api/queues/process-native",
  "/api/queues/process-native-priority",
  "/api/queues/export",
  "/api/queues/export-schedules",
  "/api/queues/semantic-enrichment",
  "/api/cron/exports",
  "/api/cron/source-cleanup",
  "/api/cron/semantic-recovery",
]);

export function isMachineRoute(pathname: string): boolean {
  return MACHINE_ROUTES.has(pathname);
}
