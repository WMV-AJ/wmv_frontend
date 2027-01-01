import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    // Errors only. Server tracing stored thousands of transactions a day in
    // the error tracker, hundreds of them for the /api/error-report relay
    // itself, and counting requests as sessions sent a report every minute.
    // Server errors are still reported (onRequestError in src/instrumentation.ts).
    integrations: [Sentry.httpIntegration({ trackIncomingRequestsAsSessions: false })],
    sendClientReports: false,
    sendDefaultPii: false,
  });
}
