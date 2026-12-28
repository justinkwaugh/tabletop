// Lets a tween turn something that is no property, by the share of the way it has gone.
export class Drive {
    private at = 0

    constructor(private readonly turn: (share: number) => void) {}

    get share() {
        return this.at
    }
    set share(share: number) {
        this.at = share
        this.turn(share)
    }
}
