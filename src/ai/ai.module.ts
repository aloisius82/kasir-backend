import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaModule } from '../prisma/prisma.module'
import { AuthService } from '../auth/auth.service'
import { AiController } from './ai.controller'
import { AiService } from './ai.service'
import { AiClient } from './ai.client'
import { AI_CONFIG, createAiConfig } from './ai.config'

@Module({
    imports: [PrismaModule],
    controllers: [AiController],
    providers: [
        AuthService,
        AiService,
        AiClient,
        {
            provide: AI_CONFIG,
            inject: [ConfigService],
            useFactory: createAiConfig
        }
    ]
})
export class AiModule {}
