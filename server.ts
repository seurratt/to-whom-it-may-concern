import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { TranslationRequestPayload } from './src/types/os.ts';
import { getAllPolicies, resetPolicies, updatePolicy } from './server/policies/policies.ts';
import { getProviderHealth } from './server/providers/registry.ts';
import { DailyQuota, SlidingWindowRateLimiter } from './server/translation/rateLimiter.ts';
import { executeTranslation } from './server/translation/service.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
/** Local runs stay on 127.0.0.1; a hosting platform sets HOST=0.0.0.0. */
const HOST = process.env.HOST || '127.0.0.1';
const isProduction = process.env.NODE_ENV === 'production';
/**
 * Developer surfaces (testing console, provider override, live policy editing)
 * are available in development, or in production only with EXHIBITION_DEV=1.
 * The exhibition build never lets a participant change policies for later guests.
 */
const devToolsEnabled = !isProduction || process.env.EXHIBITION_DEV === '1';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a hosting proxy, TRUST_PROXY=1 lets req.ip be the visitor's address.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

  const envLimit = (name: string, fallback: number) => {
    const raw = process.env[name]?.trim();
    const value = raw ? Number(raw) : NaN;
    return Number.isInteger(value) && value >= 0 ? value : fallback;
  };
  const rateLimiter = new SlidingWindowRateLimiter(60_000, envLimit('TRANSLATION_RATE_PER_MINUTE', 90));
  const dailyQuota = new DailyQuota(
    envLimit('TRANSLATION_DAILY_GLOBAL', 0),
    envLimit('TRANSLATION_DAILY_PER_CLIENT', 0),
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      devTools: devToolsEnabled,
      ...(devToolsEnabled ? getProviderHealth() : { geminiConfigured: getProviderHealth().geminiConfigured }),
    });
  });

  app.post('/api/translate', async (req, res) => {
    const clientIp = req.ip || 'local';
    const limitResult = rateLimiter.check(clientIp);
    if (!limitResult.allowed) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please pause briefly before sending more translations.',
        code: 'RATE_LIMITED',
        retryAfterSec: limitResult.retryAfterSec,
      });
      return;
    }

    const body = req.body as Partial<TranslationRequestPayload> | undefined;
    if (body && typeof body.sourceText === 'string' && body.sourceText.trim()) {
      const quota = dailyQuota.check(clientIp);
      if (!quota.allowed) {
        // Presented to the visitor as an ordinary service outage; no mock substitution.
        res.status(503).json({ error: 'Translation Services unavailable.', code: 'DAILY_LIMIT' });
        return;
      }
    }

    if (!body || !body.appId || typeof body.sourceText !== 'string' || !body.interactionType) {
      res.status(400).json({
        error: 'Invalid translation request payload. Required: appId, interactionType, sourceText.',
        code: 'INVALID_PAYLOAD',
      });
      return;
    }

    try {
      const result = await executeTranslation({
        appId: body.appId,
        recipientId: body.recipientId,
        recipientName: body.recipientName,
        relationshipContext: body.relationshipContext,
        interactionType: body.interactionType,
        sourceText: body.sourceText,
        unitOfTranslation: body.unitOfTranslation,
        conversationContext: Array.isArray(body.conversationContext) ? body.conversationContext : undefined,
        documentContext: typeof body.documentContext === 'string' ? body.documentContext : undefined,
        previousAttempts: Array.isArray(body.previousAttempts) ? body.previousAttempts : undefined,
        sourceClipboardApp: body.sourceClipboardApp,
        sourceClipboardRecipientId: body.sourceClipboardRecipientId,
        sourceContextKind: body.sourceContextKind,
        sourceRelationshipContext:
          typeof body.sourceRelationshipContext === 'string' ? body.sourceRelationshipContext : undefined,
        sourceProfileId: typeof body.sourceProfileId === 'string' ? body.sourceProfileId : undefined,
        destinationProfileId:
          typeof body.destinationProfileId === 'string' ? body.destinationProfileId : undefined,
        parentEventId: typeof body.parentEventId === 'string' ? body.parentEventId : undefined,
        operationId: typeof body.operationId === 'string' ? body.operationId : undefined,
        translationExplicitlyRequested: body.translationExplicitlyRequested === true,
        sessionId: body.sessionId,
        requestId: body.requestId || `req_${Date.now()}`,
        providerOverride: devToolsEnabled ? body.providerOverride : undefined,
        modelOverride: devToolsEnabled ? body.modelOverride : undefined,
      });

      res.json(result);
    } catch (err) {
      const errorObj = err as Error & { statusCode?: number; code?: string; status?: number };
      const status = errorObj.statusCode || errorObj.status || 500;
      const message = errorObj.message || 'Translation service error.';
      console.error('[translation-error]', errorObj.code || status, message);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        // Provider detail stays in the server log unless developer tools are enabled.
        error: devToolsEnabled ? message : 'Translation Services unavailable.',
        code: errorObj.code || 'TRANSLATION_ERROR',
      });
    }
  });

  // Development / Research policy inspection & live editing endpoints
  app.use('/api/policies', (_req, res, next) => {
    if (!devToolsEnabled) {
      res.status(403).json({ error: 'Not available.', code: 'DEV_TOOLS_DISABLED' });
      return;
    }
    next();
  });

  app.get('/api/policies', (_req, res) => {
    res.json({ policies: getAllPolicies() });
  });

  app.put('/api/policies/:key', (req, res) => {
    const key = decodeURIComponent(req.params.key);
    const updated = updatePolicy(key, req.body || {});
    if (!updated) {
      res.status(404).json({ error: `Policy "${key}" not found.` });
      return;
    }
    res.json({ policy: updated });
  });

  app.post('/api/policies/reset', (_req, res) => {
    resetPolicies();
    res.json({ policies: getAllPolicies() });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`To Whom It May Concern server listening on http://${HOST}:${PORT}`);
    console.log(`Developer tools: ${devToolsEnabled ? 'enabled' : 'disabled'}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
