// Presses that come while the last one is still being shown count too: each waits its turn.
export class PressQueue<Press> {
    private presses: Press[] = []

    constructor(private readonly settled: () => Promise<void>) {}

    get current(): Press | undefined {
        return this.presses.at(0)
    }

    push(press: Press) {
        this.presses.push(press)
    }

    async run(first: Press, play: (press: Press) => Promise<boolean>) {
        const presses = (this.presses = [first])
        try {
            for (const press of presses) {
                if (!(await play(press))) return
                await this.settled()
            }
        } finally {
            this.presses = []
        }
    }
}
