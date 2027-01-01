import type { GuildId } from '@tabletop/feudum'
import type { PickFrame } from '$lib/model/pickFrame.js'

export class OpenPick {
    frame: PickFrame | undefined = $state.raw(undefined)

    grown: GuildId | undefined = $state.raw(undefined)

    flying = $state.raw(false)

    readonly read = (): PickFrame | undefined => this.frame
    readonly holds = (): GuildId | undefined => this.grown
    readonly flies = (): boolean => this.flying
}
