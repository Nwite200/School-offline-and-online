import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppVariables, Env } from './env.js';
import { authRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/public.js';
import { websiteRoutes } from './routes/website.js';
import { cbtRoutes } from './routes/cbt.js';
import { onboardingRoutes } from './routes/onboarding.js';
import { supportRoutes } from './routes/support.js';
import { schoolRoutes } from './routes/school.js';
import { portalRoutes } from './routes/portal.js';
import { admissionsRoutes } from './routes/admissions.js';
import { billingRoutes } from './routes/billing.js';

export const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.use('*', secureHeaders());

function isAllowedOrigin(origin: string, env: Env): boolean {
  try {
    const url = new URL(origin);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
    const domain = env.APP_DOMAIN;
    if (!domain) return false;
    return url.hostname === domain || url.hostname.endsWith(`.${domain}`);
  } catch {
    return false;
  }
}

app.use('*', (c, next) =>
  cors({
    origin: (origin) => (origin && isAllowedOrigin(origin, c.env) ? origin : null),
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86_400,
  })(c, next)
);

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: 'Internal server error' }, 500);
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    service: 'school-platform-worker',
    environment: c.env.ENVIRONMENT ?? 'development',
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/website', websiteRoutes);
app.route('/api/cbt', cbtRoutes);
app.route('/api/onboarding', onboardingRoutes);
app.route('/api/support', supportRoutes);
app.route('/api/school', schoolRoutes);
app.route('/api/portal', portalRoutes);
app.route('/api/admissions', admissionsRoutes);
app.route('/api/billing', billingRoutes);

export default app;
