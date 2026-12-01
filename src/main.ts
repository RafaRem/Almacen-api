import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import * as express from 'express';
import { AppModule } from './app.module';
import { ValidationErrorFilter } from './common/filters/validation-error.filter';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.DATABASE_SYNCHRONIZE === 'true'
  ) {
    throw new Error(
      'DATABASE_SYNCHRONIZE=true no permitido en produccion. Establece DATABASE_SYNCHRONIZE=false',
    );
  }

  const isProduction = process.env.NODE_ENV === 'production';
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (isProduction && configuredOrigins.length === 0) {
    throw new Error('CORS_ORIGINS es obligatorio en produccion');
  }
  if (configuredOrigins.includes('*')) {
    throw new Error('CORS_ORIGINS no permite el origen comodin *');
  }

  const developmentOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://tauri.localhost',
  ];
  const allowedOrigins =
    configuredOrigins.length > 0 ? configuredOrigins : developmentOrigins;

  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition'],
    credentials: false,
    maxAge: 86400,
    optionsSuccessStatus: 204,
  });

  // Aumentar límite de payload para permitir upload de CSV/Excel grandes
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  app.useGlobalFilters(new ValidationErrorFilter(), new AllExceptionsFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap().catch((err) => {
  console.error('Error starting application:', err);
  process.exit(1);
});
