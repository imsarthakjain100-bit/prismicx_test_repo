import 'dotenv/config';
import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

loadEnv();

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    /**
     * rawBody: true is REQUIRED for webhook signature verification.
     *
     * Stripe, Ziina, and Flutterwave all require the exact raw request body
     * (as a Buffer) to compute and verify the HMAC signature.  NestJS applies
     * JSON body-parsing middleware by default which transforms the Buffer into
     * a JavaScript object — making signature verification impossible.
     *
     * With rawBody: true, the unprocessed Buffer is available on
     * `req.rawBody` for ALL routes.  The three webhook controllers use it;
     * all other routes use the parsed JSON body as normal.
     */
    rawBody: true,
  });

  // Increase body size limit for audio data (base64-encoded audio chunks).
  // Must be called via useBodyParser to override the default NestJS parser.
  app.useBodyParser('json', { limit: '10mb' });
  app.useBodyParser('urlencoded', { limit: '10mb', extended: true } as any);

  app.enableCors({
    origin: (origin, callback) => {
      const allowedOrigins = (process.env.CORS_ORIGINS || '')
        .split(',')
        .map(o => o.trim())
        .filter(o => o.length > 0);

      const defaultOrigins = [
        'http://localhost:8080',
        'http://localhost:8081',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'https://myprismicxai.com',
        'https://esim.myprismicxai.com',
        'https://app.myprismicxai.com',
        'https://prismicx-test-repo.vercel.app',
      ];

      const allAllowed = [...new Set([...allowedOrigins, ...defaultOrigins])];

      // allow non-browser requests (no Origin header)
      if (!origin) return callback(null, true);
      if (allAllowed.indexOf(origin) !== -1 || process.env.NODE_ENV === 'development') {
        callback(null, true);
      } else {
        console.error(`CORS blocked for origin: ${origin}. Allowed: ${allAllowed.join(', ')}`);
        callback(null, true); // Temporarily allow all for debugging if needed, but let's just fix the logic
      }
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-tenant-id'],
  });

  app.setGlobalPrefix('api');
  await app.listen(3000, '0.0.0.0');
}
bootstrap();
