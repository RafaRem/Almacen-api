import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { User, UserStatusId } from '../../users/entities/user.entity';
import { UsersService } from '../../users/users.service';
import { RefreshToken } from '../entities/refresh-token.entity';

export interface RefreshSessionContext {
  ip?: string;
  userAgent?: string;
}

export interface CreatedRefreshSession {
  refreshToken: string;
  familyId: string;
}

export interface RotatedRefreshSession {
  user: User;
  refreshToken: string;
  familyId: string;
}

@Injectable()
export class RefreshTokensService {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshTokensRepository: Repository<RefreshToken>,
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

  async createSession(
    user: Pick<User, 'id' | 'tokenVersion'>,
    context: RefreshSessionContext = {},
  ): Promise<CreatedRefreshSession> {
    const familyId = randomUUID();
    const refreshToken = this.generateToken();
    const now = new Date();

    await this.refreshTokensRepository.save(
      this.refreshTokensRepository.create({
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        tokenVersion: Number(user.tokenVersion) || 0,
        expiresAt: this.expiresAt(),
        ip: this.normalizeIp(context.ip),
        userAgent: this.normalizeUserAgent(context.userAgent),
        createdAt: now,
      }),
    );

    return { refreshToken, familyId };
  }

  async rotate(
    rawToken: string,
    context: RefreshSessionContext = {},
  ): Promise<RotatedRefreshSession> {
    const tokenHash = this.hashToken(rawToken);

    const result = await this.dataSource.transaction(async (manager) => {
      const stored = await manager.findOne(RefreshToken, {
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });

      if (!stored) {
        return { kind: 'missing' as const };
      }

      if (stored.revokedAt) {
        return {
          kind: 'revoked' as const,
          familyId: stored.familyId,
          reason: stored.revokedReason,
        };
      }

      if (new Date(stored.expiresAt).getTime() <= Date.now()) {
        return { kind: 'expired' as const };
      }

      let user: User;
      try {
        user = await this.usersService.findOne(stored.userId);
      } catch {
        return { kind: 'user_missing' as const };
      }

      if (user.statusId !== UserStatusId.ACTIVE) {
        return { kind: 'inactive' as const };
      }

      if (
        (Number(stored.tokenVersion) || 0) !== (Number(user.tokenVersion) || 0)
      ) {
        return { kind: 'version_mismatch' as const };
      }

      const refreshToken = this.generateToken();
      const now = new Date();
      const replacement = manager.create(RefreshToken, {
        userId: stored.userId,
        familyId: stored.familyId,
        tokenHash: this.hashToken(refreshToken),
        tokenVersion: Number(user.tokenVersion) || 0,
        expiresAt: this.expiresAt(),
        ip: this.normalizeIp(context.ip),
        userAgent: this.normalizeUserAgent(context.userAgent),
        lastUsedAt: now,
      });
      const savedReplacement = await manager.save(RefreshToken, replacement);

      stored.revokedAt = now;
      stored.revokedReason = 'rotated';
      stored.replacedByTokenId = savedReplacement.id;
      stored.lastUsedAt = now;
      await manager.save(RefreshToken, stored);

      return {
        kind: 'ok' as const,
        user,
        refreshToken,
        familyId: stored.familyId,
      };
    });

    if (result.kind === 'ok') {
      return {
        user: result.user,
        refreshToken: result.refreshToken,
        familyId: result.familyId,
      };
    }

    if (result.kind === 'revoked') {
      await this.revokeFamily(result.familyId, 'reuse_detected');
      throw new UnauthorizedException('Session has been revoked');
    }

    throw new UnauthorizedException('Invalid or expired refresh token');
  }

  async revokeSession(rawToken: string, reason = 'logout'): Promise<void> {
    if (!rawToken) return;

    const tokenHash = this.hashToken(rawToken);
    await this.dataSource.transaction(async (manager) => {
      const stored = await manager.findOne(RefreshToken, {
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });
      if (!stored) return;

      stored.lastUsedAt = new Date();
      await manager.save(RefreshToken, stored);
      await this.revokeFamilyWithManager(manager, stored.familyId, reason);
    });
  }

  private async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.dataSource.transaction((manager) =>
      this.revokeFamilyWithManager(manager, familyId, reason),
    );
  }

  private async revokeFamilyWithManager(
    manager: EntityManager,
    familyId: string,
    reason: string,
  ): Promise<void> {
    await manager.update(
      RefreshToken,
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedReason: reason },
    );
  }

  private generateToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private expiresAt(): Date {
    const configured = Number(
      this.configService.get<string>('REFRESH_TOKEN_TTL_DAYS', '7'),
    );
    const days = Number.isFinite(configured) && configured > 0 ? configured : 7;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private normalizeIp(ip?: string): string | null {
    return ip ? String(ip).slice(0, 64) : null;
  }

  private normalizeUserAgent(userAgent?: string): string | null {
    return userAgent ? String(userAgent).slice(0, 255) : null;
  }
}
