import { IsOptional, IsString, MaxLength } from 'class-validator';

export class VetLicenseDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  province?: string;
}
