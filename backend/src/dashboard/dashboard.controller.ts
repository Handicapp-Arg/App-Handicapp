import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@UseGuards(AuthGuard('jwt'))
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /** Hoy: la primera pantalla de la familia de gestión (docs/adr/0001). */
  @Get('hoy')
  hoy(@GetUser() user: User) {
    return this.dashboardService.getHoy(user);
  }

  @Get()
  get(@GetUser() user: User) {
    return this.dashboardService.getForUser(user);
  }
}
