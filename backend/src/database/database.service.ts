import { Injectable, InternalServerErrorException, Logger, OnModuleDestroy } from '@nestjs/common';
import PG from 'pg';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
    
    private logger = new Logger(DatabaseService.name)
    
    private pool = new PG.Pool({
        connectionString: process.env.DATABASE_URL,
        max: 30
    })

    constructor() {
        // Postgres can drop an idle connection (restart, network blip). Without a listener
        // the pool's 'error' event crashes the process; with one, the pool just replaces the connection.
        this.pool.on('error', (error) => {
            this.logger.error('Idle database connection error:\n', error)
        })
    }

    onModuleDestroy() {
        this.pool.end()
    }

    async query<T extends PG.QueryResultRow = any>(text: string, params?: any[]): Promise<T[]> {
        const result = await this.pool.query<T>(text, params)
        return result.rows
    }

    async transaction<T>(fn:(client: PG.PoolClient) => Promise<T>): Promise<T> {
        const client = await this.pool.connect()
        try {
            await client.query('BEGIN')
            const result = await fn(client)
            await client.query('COMMIT')
            return result
        } catch(error) {
            this.logger.error('Error in database transaction\n', error)
            await client.query('ROLLBACK')
            throw new InternalServerErrorException('Something went wrong, try again later.')
        } finally {
            client.release()
        }
    }
}
