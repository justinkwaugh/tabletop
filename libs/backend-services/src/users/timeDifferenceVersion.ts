import { ClientOfflineError, type RedisClientType } from 'redis'
import { nanoid } from 'nanoid'

const VERSION_KEY = 'time-difference-version-v1'
const COMMAND_TIMEOUT_MS = 2000

// Random rather than counted, so a version lost to eviction is never handed out again.
export class TimeDifferenceVersion {
    private readonly boundedClient: RedisClientType

    constructor(private readonly client: RedisClientType) {
        this.boundedClient = client.withCommandOptions({ timeout: COMMAND_TIMEOUT_MS })
    }

    async read(): Promise<string> {
        try {
            if (!this.client.isReady) throw new ClientOfflineError()
            const version = await this.boundedClient.get(VERSION_KEY)
            if (version) return version
            await this.boundedClient.set(VERSION_KEY, nanoid(), { NX: true })
            return (await this.boundedClient.get(VERSION_KEY)) ?? this.unread()
        } catch (error) {
            console.warn('Could not read the time difference version', error)
            return this.unread()
        }
    }

    async bump(): Promise<void> {
        if (!this.client.isReady) throw new ClientOfflineError()
        await this.boundedClient.set(VERSION_KEY, nanoid())
    }

    // Never repeated, so a response tagged with it is never confirmed.
    private unread(): string {
        return `unread-${nanoid()}`
    }
}
