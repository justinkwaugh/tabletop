import { untrack } from 'svelte'

/** In px: the least a line of the log is tall, an entry's gap to the next one included. */
const LineHeight = 40
const ScreensAtOnce = 2
const AddedEachFrame = 6

export interface LogParts {
    readonly newest: number
    readonly oldest: number
    /**
     * Until the frame after the last lines joined, so that they too are told from one that arrives.
     */
    readonly filling: boolean
}

interface Filling {
    readonly lines: number
    readonly stood: number
    readonly toJoin: number
    readonly sinceFrame: number
}

export class LogFill {
    private frame = $state(0)
    private readonly atOnce: number
    private fill: Filling

    constructor(lines: number, windowHeight: number) {
        this.atOnce = Math.ceil((windowHeight * ScreensAtOnce) / LineHeight)
        this.fill = this.begun(lines, 0)
    }

    private begun(lines: number, stood: number): Filling {
        const toJoin = Math.max(0, lines - stood - this.atOnce)
        return { lines, stood, toJoin, sinceFrame: untrack(() => this.frame) }
    }

    private joinedIn({ sinceFrame }: Filling): number {
        return (this.frame - sinceFrame) * AddedEachFrame
    }

    private isFilling(fill: Filling): boolean {
        return fill.toJoin > 0 && this.joinedIn(fill) < fill.toJoin + AddedEachFrame
    }

    get filling(): boolean {
        return this.isFilling(this.fill)
    }

    private fillFor(lines: number): Filling {
        const before = this.fill.lines
        if (lines - before > this.atOnce) {
            return this.begun(lines, before)
        }
        return lines === before ? this.fill : { ...this.fill, lines }
    }

    partsOf(lines: number): LogParts {
        const fill = this.fillFor(lines)
        const { stood, toJoin } = fill
        const missing = Math.max(0, toJoin - this.joinedIn(fill))
        const newest = Math.min(lines, Math.max(lines - stood - missing, this.atOnce))
        return { newest, oldest: Math.min(stood, lines - newest), filling: this.isFilling(fill) }
    }

    readonly run = (lines: number): (() => void) => {
        this.fill = untrack(() => this.fillFor(lines))
        let asked: number | undefined
        const next = () => {
            asked = untrack(() => this.filling) ? requestAnimationFrame(add) : undefined
        }
        const add = () => {
            this.frame += 1
            next()
        }
        next()
        return () => {
            if (asked !== undefined) {
                cancelAnimationFrame(asked)
            }
        }
    }
}
