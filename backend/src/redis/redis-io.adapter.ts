import { INestApplication, Logger } from '@nestjs/common'
import { IoAdapter } from '@nestjs/platform-socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import type { Redis } from 'ioredis'
import type { Server, ServerOptions } from 'socket.io'
import { RedisService } from './redis.service.ts'

export class RedisIoAdapter extends IoAdapter {
    private redisLogger = new Logger(RedisIoAdapter.name)
    private pubClient?: Redis
    private subClient?: Redis
    private adapterConstructor?: ReturnType<typeof createAdapter>

    constructor(private readonly app: INestApplication) {
        super(app)
    }

    async connectToRedis() {
        const redis = this.app.get(RedisService)
        this.pubClient = redis.duplicate({ enableOfflineQueue: true, lazyConnect: true })
        this.subClient = redis.duplicate({ enableOfflineQueue: true, lazyConnect: true })

        this.pubClient.on('error', error => this.redisLogger.error(`Redis pub client error: ${error.message}`))
        this.subClient.on('error', error => this.redisLogger.error(`Redis sub client error: ${error.message}`))

        await Promise.all([this.pubClient.connect(), this.subClient.connect()])
        this.adapterConstructor = createAdapter(this.pubClient, this.subClient)
        this.redisLogger.log('Socket.io Redis adapter connected')
    }

    createIOServer(port: number, options?: ServerOptions): Server {
        const server: Server = super.createIOServer(port, options)
        server.adapter(this.adapterConstructor!)
        return server
    }

    async dispose() {
        await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()])
    }
}
