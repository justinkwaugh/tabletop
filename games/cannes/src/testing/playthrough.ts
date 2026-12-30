import { MachineState } from '../definition/states.js'
import { chooseMove } from './bot.js'
import type { Table } from './table.js'

export function randomFrom(seed: number): () => number {
    let value = seed + 1
    return () => {
        value = (value * 1103515245 + 12345) % 2147483648
        return value / 2147483648
    }
}

export function playOn(
    table: Table,
    seed: number,
    until: (table: Table) => boolean = () => false,
    limit = 5000
): Table {
    const random = randomFrom(seed)
    for (let step = 0; table.state.machineState !== MachineState.EndOfGame; step++) {
        if (until(table)) break
        if (step >= limit) throw Error(`No end after ${limit} moves`)
        const { type, fields } = chooseMove(table.hydrated, random)
        table.act(type, fields)
    }
    return table
}
