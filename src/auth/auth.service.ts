import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { User, UserStatusId } from '../users/entities/user.entity';
import {
  RefreshSessionContext,
  RefreshTokensService,
} from './services/refresh-tokens.service';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private refreshTokensService: RefreshTokensService,
    private configService: ConfigService,
  ) {}

  async validateUser(
    emailOrUsername: string,
    password: string,
  ): Promise<Omit<User, 'password'> | null> {
    const identificador =
      typeof emailOrUsername === 'string' ? emailOrUsername.trim() : '';
    if (!identificador || !password) {
      return null;
    }
    const userByEmail = await this.usersService.findByEmail(identificador);
    const userByUsername =
      await this.usersService.findByUsername(identificador);
    const user = userByEmail || userByUsername;

    if (
      user &&
      user.statusId === UserStatusId.ACTIVE &&
      (await bcrypt.compare(password, user.password))
    ) {
      const { password: _pwd, ...result } = user;
      return result;
    }
    return null;
  }

  async login(
    user: Omit<User, 'password'>,
    context: RefreshSessionContext = {},
  ) {
    const session = await this.refreshTokensService.createSession(
      user,
      context,
    );
    const access_token = await this.signAccessToken(user);

    return {
      access_token,
      refresh_token: session.refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        tipo: user.tipo,
      },
    };
  }

  async refreshToken(
    refreshToken: string,
    context: RefreshSessionContext = {},
  ) {
    try {
      const rotated = await this.refreshTokensService.rotate(
        refreshToken,
        context,
      );
      return {
        access_token: await this.signAccessToken(rotated.user),
        refresh_token: rotated.refreshToken,
      };
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(refreshToken: string): Promise<void> {
    await this.refreshTokensService.revokeSession(refreshToken, 'logout');
  }

  private async signAccessToken(
    user: Pick<User, 'id' | 'email' | 'tipo' | 'tokenVersion'>,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        email: user.email,
        sub: user.id,
        tipo: user.tipo,
        ver: Number(user.tokenVersion) || 0,
        type: 'access',
      },
      { expiresIn: this.accessTokenExpiresIn() },
    );
  }

  private accessTokenExpiresIn(): StringValue {
    return this.configService.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      this.configService.get<string>('JWT_EXPIRES_IN', '15m'),
    ) as StringValue;
  }
}
