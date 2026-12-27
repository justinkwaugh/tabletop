import {
    hostPicks,
    tableOptions,
    type ConfigOption,
    type GameConfig,
    type GameConfigurator,
    type TableOptions
} from '@tabletop/common'

export class OptionPicks {
    private changed: GameConfig | undefined = $state()
    private stored: GameConfig = $state({})
    private picks = $derived.by(
        () => this.changed ?? hostPicks(this.stored, this.titleConfigurator())
    )

    constructor(
        // Absent until the title has loaded.
        private readonly titleConfigurator: () => GameConfigurator | undefined,
        stored: GameConfig = {}
    ) {
        this.stored = stored
    }

    at(tableSize: number): TableOptions {
        return tableOptions(this.titleConfigurator()?.options ?? [], this.picks, [tableSize])
    }

    pick({ id }: ConfigOption, value: string | number | boolean | null) {
        const picks = { ...this.picks }
        this.titleConfigurator()?.updateConfig(picks, { id, value })
        this.changed = picks
    }

    clear() {
        this.stored = {}
        this.changed = undefined
    }
}
