import { Injectable, InternalServerErrorException, Logger, OnModuleDestroy } from '@nestjs/common';
import PG from 'pg';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
    
    private logger = new Logger(DatabaseService.name)
    
    private pool = new PG.Pool({
        connectionString: process.env.DATABASE_URL,
        max: 10
    })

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
