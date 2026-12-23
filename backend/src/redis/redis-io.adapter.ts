import { INestApplication, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { IoAdapter } from '@nestjs/platform-socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { Redis } from 'ioredis'
import type { Server, ServerOptions } from 'socket.io'

export class RedisIoAdapter extends IoAdapter {
    private redisLogger = new Logger(RedisIoAdapter.name)
    private pubClient?: Redis
    private subClient?: Redis
    private adapterConstructor?: ReturnType<typeof createAdapter>

    constructor(private readonly app: INestApplication) {
        super(app)
    }

    async connectToRedis() {
        const config = this.app.get(ConfigService)

        this.pubClient = new Redis({
            host: config.get<string>('REDIS_HOST', 'localhost'),
            port: config.get<number>('REDIS_PORT', 6379),
            password: config.getOrThrow<string>('REDIS_PASSWORD'),
            lazyConnect: true,
        })
        this.subClient = this.pubClient.duplicate()

        for (const [name, client] of [['pub', this.pubClient], ['sub', this.subClient]] as const)
            client.on('error', error => this.redisLogger.error(`Redis ${name} client error: ${error.message}`))

        await Promise.all([this.pubClient.connect(), this.subClient.connect()])

        this.adapterConstructor = createAdapter(this.pubClient, this.subClient)
        this.redisLogger.log('Socket.io Redis adapter connected')
    }

    createIOServer(port: number, options?: ServerOptions): Server {
        if (!this.adapterConstructor)
            throw new Error('Call connectToRedis() before the app starts')
        const server: Server = super.createIOServer(port, options)
        server.adapter(this.adapterConstructor)
        return server
    }

    async dispose() {
        await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()])
    }
}
