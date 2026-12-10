import { MachineState } from '@tabletop/coiffeur-jass'

export type Role = 'Declarer' | 'Defender'

type RoleTable = { readonly machineState: MachineState; readonly declarerId?: string }

// While a hand is played, the declarer plays against the two others.
export function roleOf(table: RoleTable, playerId: string): Role | undefined {
    if (table.machineState !== MachineState.Playing || table.declarerId === undefined) {
        return undefined
    }
    return table.declarerId === playerId ? 'Declarer' : 'Defender'
}
