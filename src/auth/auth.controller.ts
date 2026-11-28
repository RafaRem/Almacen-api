import {
  Controller,
  Post,
  Body,
  Request,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { AuthThrottleService } from './services/auth-throttle.service';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private authThrottle: AuthThrottleService,
  ) {}

  @Post('login')
  async login(@Body() body: LoginDto, @Request() req: any) {
    const ip = this.getClientIp(req);
    await this.authThrottle.assertLoginAllowed(body.emailOrUsername, ip);

    const user = await this.authService.validateUser(
      body.emailOrUsername,
      body.password,
    );

    if (!user) {
      await this.authThrottle.recordLoginFailure(body.emailOrUsername, ip);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.authThrottle.clearLoginFailures(body.emailOrUsername);
    return this.authService.login(user);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto, @Request() req: any) {
    const ip = this.getClientIp(req);
    await this.authThrottle.assertRefreshAllowed(ip);

    try {
      return await this.authService.refreshToken(dto.refresh_token);
    } catch (error) {
      await this.authThrottle.recordRefreshFailure(ip);
      throw error;
    }
  }

  private getClientIp(req: any): string | undefined {
    return req?.ip || req?.socket?.remoteAddress || undefined;
  }

  // @Post('test-create-user')
  // async testCreateUser(@Body() createUserDto: CreateUserDto) {
  //   return this.usersService.createTestUser(createUserDto);
  // }
}
