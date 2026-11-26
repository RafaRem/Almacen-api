import { ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  const context = (user: any) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as any;

  it('permite administradores', () => {
    expect(guard.canActivate(context({ tipo: 'admin' }))).toBe(true);
  });

  it('rechaza usuarios sin sesión', () => {
    expect(() => guard.canActivate(context(null))).toThrow(ForbiddenException);
  });

  it('rechaza usuarios que no son admin', () => {
    expect(() => guard.canActivate(context({ tipo: 'usuario' }))).toThrow(
      ForbiddenException,
    );
  });
});
