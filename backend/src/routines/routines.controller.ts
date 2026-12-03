import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  UseGuards,
  ValidationPipe,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RoutinesService } from './routines.service';
import { UpsertRoutineDto } from './dto/upsert-routine.dto';
import { SetTaskDto } from './dto/set-task.dto';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';

@ApiTags('routines')
@ApiBearerAuth()
@Controller('horses/:horseId/routines')
@UseGuards(AuthGuard('jwt'))
export class RoutinesController {
  constructor(private readonly routinesService: RoutinesService) {}

  @Get()
  findByHorse(
    @Param('horseId') horseId: string,
    @GetUser() user: User,
    @Query('limit') limit?: string,
  ) {
    // Tope de 100: sin él, ?limit=1000000 hacía traer toda la tabla.
    const n = Math.min(Math.max(parseInt(limit ?? '', 10) || 30, 1), 100);
    return this.routinesService.findByHorse(horseId, user, n);
  }

  @Post()
  upsert(
    @Param('horseId') horseId: string,
    @Body(ValidationPipe) dto: UpsertRoutineDto,
    @GetUser() user: User,
  ) {
    return this.routinesService.upsert(horseId, dto, user);
  }

  /**
   * Tilda o destilda UNA tarea del día. Idempotente: repetir el pedido deja
   * el mismo estado. Devuelve la rutina del día completa (con `task_log`).
   */
  @Put(':date/tasks/:task')
  setTask(
    @Param('horseId') horseId: string,
    @Param('date') date: string,
    @Param('task') task: string,
    @Body(ValidationPipe) dto: SetTaskDto,
    @GetUser() user: User,
  ) {
    return this.routinesService.setTask(
      horseId,
      date,
      task,
      dto.done,
      user,
      dto.at,
    );
  }
}

@ApiTags('routines')
@ApiBearerAuth()
@Controller('routines')
@UseGuards(AuthGuard('jwt'))
export class RoutinesSupervisionController {
  constructor(private readonly routinesService: RoutinesService) {}

  /** Avance del día por categoría, por caballo y por persona. `?date=YYYY-MM-DD` (por defecto, hoy en AR). */
  @Get('supervision')
  supervision(@GetUser() user: User, @Query('date') date?: string) {
    return this.routinesService.supervision(user, date || undefined);
  }
}
