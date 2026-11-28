import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ConflictException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User, UserStatusId, UserTipo } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersPermissionsService } from './users-permissions.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @Inject(forwardRef(() => UsersPermissionsService))
    private usersPermissionsService: UsersPermissionsService,
  ) {}

  async create(
    createUserDto: CreateUserDto,
    currentUser?: User,
  ): Promise<User> {
    const existingUser = await this.usersRepository.findOne({
      where: [
        { email: createUserDto.email },
        { username: createUserDto.username },
      ],
    });

    if (existingUser) {
      throw new ConflictException('Email or username already exists');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const isAdmin = currentUser?.tipo === UserTipo.ADMIN;
    const userData: Partial<User> = {
      ...createUserDto,
      password: hashedPassword,
    };
    if (!isAdmin) {
      userData.tipo = UserTipo.USER;
    }

    const user = this.usersRepository.create(userData);

    const savedUser = await this.usersRepository.save(user);

    await this.usersPermissionsService.createDefaultPermissions(
      savedUser.id,
      savedUser.tipo,
    );

    return savedUser;
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find();
  }

  async findOne(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    if (!email?.trim()) return null;
    return this.usersRepository.findOne({ where: { email: email.trim() } });
  }

  async findByUsername(username: string): Promise<User | null> {
    if (!username?.trim()) return null;
    return this.usersRepository.findOne({
      where: { username: username.trim() },
    });
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    currentUser?: User,
  ): Promise<User> {
    if (currentUser && currentUser.tipo !== UserTipo.ADMIN) {
      throw new ForbiddenException(
        'Solo administradores pueden editar usuarios',
      );
    }

    const user = await this.findOne(id);
    if (
      updateUserDto.tipo !== undefined &&
      currentUser?.tipo !== UserTipo.ADMIN
    ) {
      throw new ForbiddenException('Solo administradores pueden cambiar roles');
    }

    const dejaDeSerAdminActivo =
      user.tipo === UserTipo.ADMIN &&
      user.statusId === UserStatusId.ACTIVE &&
      ((updateUserDto.tipo !== undefined &&
        updateUserDto.tipo !== UserTipo.ADMIN) ||
        (updateUserDto.statusId !== undefined &&
          updateUserDto.statusId !== UserStatusId.ACTIVE));
    if (dejaDeSerAdminActivo) {
      await this.ensureAnotherActiveAdmin(user.id);
    }

    const passwordChanged = Boolean(updateUserDto.password);
    const roleChanged =
      updateUserDto.tipo !== undefined && updateUserDto.tipo !== user.tipo;
    const statusChanged =
      updateUserDto.statusId !== undefined &&
      updateUserDto.statusId !== user.statusId;

    if (updateUserDto.password) {
      updateUserDto.password = await bcrypt.hash(updateUserDto.password, 10);
    }

    if (passwordChanged || roleChanged || statusChanged) {
      user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
    }

    Object.assign(user, updateUserDto);
    return this.usersRepository.save(user);
  }

  private async ensureAnotherActiveAdmin(excludeUserId: string): Promise<void> {
    const admins = await this.usersRepository.count({
      where: {
        tipo: UserTipo.ADMIN,
        statusId: UserStatusId.ACTIVE,
      },
    });
    if (admins <= 1) {
      throw new BadRequestException(
        `No se puede quitar el último administrador activo (${excludeUserId})`,
      );
    }
  }

  async createTestUser(createUserDto: CreateUserDto): Promise<User> {
    const existingUser = await this.usersRepository.findOne({
      where: [
        { email: createUserDto.email },
        { username: createUserDto.username },
      ],
    });

    if (existingUser) {
      throw new ConflictException('Email or username already exists');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const userData: Partial<User> = {
      ...createUserDto,
      password: hashedPassword,
      tipo: createUserDto.tipo || UserTipo.USER,
    };

    const user = this.usersRepository.create(userData);
    const savedUser = await this.usersRepository.save(user);

    await this.usersPermissionsService.createDefaultPermissions(
      savedUser.id,
      savedUser.tipo,
    );

    return savedUser;
  }

  async remove(id: string, currentUser?: User): Promise<void> {
    if (currentUser && currentUser.tipo !== UserTipo.ADMIN) {
      throw new ForbiddenException(
        'Solo administradores pueden eliminar usuarios',
      );
    }

    const user = await this.findOne(id);
    if (user.tipo === UserTipo.ADMIN && user.statusId === UserStatusId.ACTIVE) {
      await this.ensureAnotherActiveAdmin(user.id);
    }
    await this.usersPermissionsService.deletePermissionsForUser(id);
    await this.usersRepository.remove(user);
  }
}
