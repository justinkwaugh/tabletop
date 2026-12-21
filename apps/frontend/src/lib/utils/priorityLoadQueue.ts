type QueueWaiter = {
    key: string
    priority: boolean
    resolve: () => void
}

export class PriorityLoadQueue {
    private active = 0
    private readonly waitQueue: QueueWaiter[] = []

    constructor(private readonly maxConcurrent: number) {}

    async run<T>(key: string, priority: boolean, task: () => Promise<T>): Promise<T> {
        if (this.active < this.maxConcurrent) {
            this.active++
        } else {
            await new Promise<void>((resolve) => {
                this.enqueue({ key, priority, resolve })
            })
        }
        try {
            return await task()
        } finally {
            const next = this.waitQueue.shift()
            if (next) {
                next.resolve()
            } else {
                this.active--
            }
        }
    }

    promote(key: string): void {
        const index = this.waitQueue.findIndex((item) => item.key === key)
        if (index === -1 || this.waitQueue[index].priority) return
        const [waiter] = this.waitQueue.splice(index, 1)
        waiter.priority = true
        this.enqueue(waiter)
    }

    private enqueue(waiter: QueueWaiter): void {
        if (!waiter.priority) {
            this.waitQueue.push(waiter)
            return
        }
        const firstNonPriority = this.waitQueue.findIndex((item) => !item.priority)
        if (firstNonPriority === -1) {
            this.waitQueue.push(waiter)
        } else {
            this.waitQueue.splice(firstNonPriority, 0, waiter)
        }
    }
}
