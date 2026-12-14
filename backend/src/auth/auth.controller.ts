import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Query,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ValidationPipe,
  ForbiddenException,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto, ChangePasswordDto } from './dto/update-profile.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { EstablishmentQueryDto } from './dto/establishment-query.dto';
import { AdminQueryDto } from './dto/admin-query.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { VetLicenseDto } from './dto/vet-license.dto';
import { imagenesYPdf, soloImagenes } from '../common/archivos';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from './user.entity';
import { permisosBaseDe } from '../common/permisos';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('directorio')
  getDirectorio(@Query(new ValidationPipe({ transform: true })) query: EstablishmentQueryDto) {
    return this.authService.getDirectorio(query.search);
  }

  @Post('register')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  register(@Body(ValidationPipe) dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  login(@Body(ValidationPipe) dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @HttpCode(HttpStatus.OK)
  refresh(@Body(ValidationPipe) dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Body(ValidationPipe) dto: RefreshTokenDto) {
    return this.authService.revokeRefreshToken(dto.refreshToken);
  }

  @Post('forgot-password')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  forgotPassword(@Body(ValidationPipe) dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  resetPassword(@Body(ValidationPipe) dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  async me(@GetUser() user: User) {
    return this.buildUserResponse(user);
  }

  /** Borra (anonimiza) la cuenta del propio usuario. Requerido por App Store. */
  @Delete('me')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteMe(@Body(ValidationPipe) dto: DeleteAccountDto, @GetUser() user: User) {
    return this.authService.deleteAccount(user, dto.password);
  }

  /** Shape único del usuario autenticado (lo consumen /me y PATCH /profile). */
  private async buildUserResponse(user: User) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      plan: user.plan ?? 'free',
      plan_expires_at: user.plan_expires_at,
      avatar_url: user.avatar_url ?? null,
      avatar_color: user.avatar_color ?? null,
      phone: user.phone ?? null,
      whatsapp_opt_in: user.whatsapp_opt_in ?? false,
      cover_url: user.cover_url ?? null,
      vet_license_number: user.vet_license_number ?? null,
      vet_province: user.vet_province ?? null,
      vet_license_url: user.vet_license_url ?? null,
      vet_license_status: user.vet_license_status ?? 'none',
      cuit: user.cuit ?? null,
      permissions: permisosBaseDe(user.role),
    };
  }

  @Post('vet-license')
  @UseGuards(AuthGuard('jwt'))
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: imagenesYPdf }))
  async submitVetLicense(
    @UploadedFile() file: Express.Multer.File,
    @Body(ValidationPipe) body: VetLicenseDto,
    @GetUser() user: User,
  ) {
    if (user.role !== 'veterinario') {
      throw new ForbiddenException('Solo los veterinarios pueden cargar su matrícula');
    }
    if (file) {
      await this.authService.uploadVetLicense(user, file);
    }
    const updated = await this.authService.submitVetLicense(user, {
      number: body.number,
      province: body.province,
    });
    return this.buildUserResponse(updated);
  }

  @Post('avatar')
  @UseGuards(AuthGuard('jwt'))
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: soloImagenes }))
  uploadAvatar(@UploadedFile() file: Express.Multer.File, @GetUser() user: User) {
    return this.authService.uploadProfileImage(user, file, 'avatar');
  }

  @Post('cover')
  @UseGuards(AuthGuard('jwt'))
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: soloImagenes }))
  uploadCover(@UploadedFile() file: Express.Multer.File, @GetUser() user: User) {
    return this.authService.uploadProfileImage(user, file, 'cover');
  }

  @Get('admin/overview')
  @UseGuards(AuthGuard('jwt'))
  getAdminOverview(
    @GetUser() user: User,
    @Query(new ValidationPipe({ transform: true })) query: AdminQueryDto,
  ) {
    if (user.role !== 'admin') throw new ForbiddenException();
    return this.authService.getAdminOverview(query);
  }

  @Get('admin/stats')
  @UseGuards(AuthGuard('jwt'))
  getAdminStats(@GetUser() user: User) {
    if (user.role !== 'admin') throw new ForbiddenException();
    return this.authService.getAdminStats();
  }

  /**
   * Directorio para elegir a quién asignar. Los establecimientos (caballerizas y
   * haras) son un directorio público: el dueño elige "Dónde está" su caballo.
   * Propietarios y veterinarios son personas: listarlos enteros solo lo hace el
   * admin; el resto busca a una persona por su email exacto (`users/buscar`).
   */
  @Get('users')
  @UseGuards(AuthGuard('jwt'))
  findUsersByRole(@Query('role') role: string, @GetUser() user: User) {
    if (!['establecimiento', 'propietario', 'veterinario'].includes(role)) {
      throw new BadRequestException('Rol no válido');
    }
    if (role !== 'establecimiento' && user.role !== 'admin') {
      throw new ForbiddenException('Buscá a la persona por su email');
    }
    return this.authService.findByRole(role);
  }

  /**
   * Una persona por su email EXACTO (y rol): devuelve solo `{ id, name }`, o
   * `null` si no hay coincidencia. Sirve para transferir un caballo o asignar un
   * veterinario sin exponer la lista de usuarios. Limitado para que no sirva
   * para barrer emails.
   */
  @Get('users/buscar')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  buscarPorEmail(@Query('email') email: string, @Query('role') role: string, @GetUser() user: User) {
    if (!['propietario', 'veterinario', 'establecimiento'].includes(role)) {
      throw new BadRequestException('Rol no válido');
    }
    // Solo quien transfiere caballos, asigna veterinarios o emite contratos.
    if (!['propietario', 'establecimiento', 'admin'].includes(user.role)) {
      throw new ForbiddenException('No tenés permiso para buscar personas');
    }
    if (typeof email !== 'string' || !email.trim()) return null;
    return this.authService.buscarPorEmailYRol(email, role);
  }

  /**
   * Busca una cuenta por email (el establecimiento lo usa para mandar un
   * contrato). Restringido a quien emite contratos: abierto, servía para
   * averiguar si un email está registrado y con qué rol.
   */
  @Get('users/lookup')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  lookupByEmail(@Query('email') email: string, @GetUser() user: User) {
    if (user.role !== 'establecimiento' && user.role !== 'admin') {
      throw new ForbiddenException();
    }
    if (typeof email !== 'string' || !email.trim()) return null;
    return this.authService.lookupByEmail(email);
  }

  @Post('push-token')
  @UseGuards(AuthGuard('jwt'))
  @HttpCode(HttpStatus.NO_CONTENT)
  savePushToken(@Body('token') token: string | null, @GetUser() user: User) {
    // token null = el usuario apagó las notificaciones desde Configuración:
    // sin token guardado, el gateway no le envía más push.
    if (token != null && (typeof token !== 'string' || token.length > 255)) {
      throw new BadRequestException('Token de notificaciones inválido');
    }
    return this.authService.savePushToken(user.id, token ?? null);
  }

  @Patch('profile')
  @UseGuards(AuthGuard('jwt'))
  async updateProfile(
    @Body(ValidationPipe) dto: UpdateProfileDto,
    @GetUser() user: User,
  ) {
    const updated = await this.authService.updateProfile(user, dto);
    return this.buildUserResponse(updated);
  }

  /** Devuelve un par de tokens nuevo: el cambio corta todas las sesiones anteriores. */
  @Post('change-password')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  changePassword(
    @Body(ValidationPipe) dto: ChangePasswordDto,
    @GetUser() user: User,
  ) {
    return this.authService.changePassword(user, dto);
  }
}
