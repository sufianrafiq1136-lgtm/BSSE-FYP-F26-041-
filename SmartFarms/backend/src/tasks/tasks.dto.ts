import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { TaskFrequency, TaskPriority } from './tasks.entities';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateWorkerTaskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsUUID()
  shedId?: string | null;

  @IsIn(['daily', 'weekly', 'one_time'])
  frequency!: TaskFrequency;

  @IsString()
  @Matches(DATE_PATTERN, { message: 'startDate must be YYYY-MM-DD' })
  startDate!: string;

  @IsString()
  @Matches(TIME_PATTERN, { message: 'scheduledTime must be HH:MM (24-hour)' })
  scheduledTime!: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;

  @IsIn(['low', 'medium', 'high'])
  priority!: TaskPriority;
}

export class UpdateWorkerTaskDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsUUID()
  shedId?: string | null;

  @IsOptional()
  @IsIn(['daily', 'weekly', 'one_time'])
  frequency?: TaskFrequency;

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'startDate must be YYYY-MM-DD' })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(TIME_PATTERN, { message: 'scheduledTime must be HH:MM (24-hour)' })
  scheduledTime?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string | null;

  @IsOptional()
  @IsIn(['low', 'medium', 'high'])
  priority?: TaskPriority;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ToggleTaskOccurrenceDto {
  @IsBoolean()
  completed!: boolean;
}

export class WorkerTasksQueryDto {
  @IsOptional()
  @IsIn(['all', 'pending', 'completed', 'overdue'])
  status?: 'all' | 'pending' | 'completed' | 'overdue';

  @IsOptional()
  @IsIn(['all', 'low', 'medium', 'high'])
  priority?: 'all' | 'low' | 'medium' | 'high';

  @IsOptional()
  @IsIn(['all', 'daily', 'weekly', 'one_time'])
  frequency?: 'all' | 'daily' | 'weekly' | 'one_time';

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date?: string;
}
