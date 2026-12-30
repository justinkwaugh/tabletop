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
