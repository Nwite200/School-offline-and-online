import { Hono } from 'hono';
import { cors } from 'hono/cors';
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

app.use('*', cors());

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
