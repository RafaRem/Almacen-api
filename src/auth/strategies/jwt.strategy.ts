import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../../users/users.service';
import { User, UserStatusId } from '../../users/entities/user.entity';

interface JwtPayload {
  sub: string;
  email: string;
  tipo: string;
  type?: string;
  ver?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
  ) {
    const secret = configService.get<string>('JWT_SECRET');
    if (!secret) {
      throw new Error(
        'JWT_SECRET is required. Set it in environment variables.',
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload): Promise<User> {
    if (payload.type && payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    let user: User;
    try {
      user = await this.usersService.findOne(payload.sub);
    } catch {
      throw new UnauthorizedException();
    }

    if (!user || user.statusId !== UserStatusId.ACTIVE) {
      throw new UnauthorizedException();
    }

    const tokenVersion = Number(payload.ver) || 0;
    if (tokenVersion !== (Number(user.tokenVersion) || 0)) {
      throw new UnauthorizedException('Session has been revoked');
    }

    return user;
  }
}
