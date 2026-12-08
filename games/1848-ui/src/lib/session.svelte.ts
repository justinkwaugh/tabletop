import {
    PlaceTasmania,
    TasmaniaHexIds1848,
    TasmaniaPlacementState1848,
    TitleRules1848,
    requireState1848,
    tasmaniaRotations,
    type HydratedState1848,
    type State1848
} from '@tabletop/1848'
import { nextOperatingCompany } from '@tabletop/18xx'
import { assert, assertExists } from '@tabletop/common'
import type { GameSession } from '@tabletop/frontend-components'
import {
    createEighteenXXSessionClass,
    singleChoice,
    type MapLocationChoice
} from '@tabletop/18xx-ui'
import { bankOfEnglandView } from './bankOfEngland.js'
import { compulsoryPurchase } from './compulsoryPurchase.js'
import { MapView1848 } from './mapView.js'
import { Presentation1848 } from './presentation.js'
import { createRouteWorker } from './routeWorker.js'

const BaseSession: ReturnType<
    typeof createEighteenXXSessionClass<typeof State1848, HydratedState1848>
> = createEighteenXXSessionClass<typeof State1848, HydratedState1848>(
    TitleRules1848,
    MapView1848,
    Presentation1848,
    createRouteWorker
)

export class Session1848 extends BaseSession {
    /** The player chose to place the Tasmania tile beside the build, picking its hex on the map. */
    private readonly tasmaniaChoice = singleChoice<true>()
    constructor(options: ConstructorParameters<typeof BaseSession>[0]) {
        super(options)
        this.localSelections.register(this.tasmaniaChoice, 'first')
    }
    private readonly deciding = $derived(this.isPlayable && this.isMyTurn && !this.isViewingHistory)
    private can(type: string): boolean {
        return this.deciding && this.validActionTypes.includes(type)
    }
    private readonly title = $derived(requireState1848(this.gameState))

    /** The Bank of England's charter and loan track, as its panel shows them. */
    readonly bankOfEngland = $derived(bankOfEnglandView(this.title))

    /** Whether the player may place the Tasmania tile now, by choice or as they must (§4.4). */
    readonly tasmaniaPlaceable = $derived(this.can('PlaceTasmania'))
    /** Whether play waits for the Tasmania tile, the first 5 or a receivership forcing it (§4.4). */
    readonly tasmaniaForced = $derived(this.title.machineState === TasmaniaPlacementState1848)
    /**
     * Whether the map offers the Tasmania hexes: at once when the tile must be placed, or once
     * the player chooses to place it beside the build, leaving the map to track until then.
     */
    readonly tasmaniaPicking = $derived(
        this.tasmaniaPlaceable && (this.tasmaniaForced || !!this.tasmaniaChoice.value('choice'))
    )
    pickTasmania(): void {
        assert(this.tasmaniaPlaceable, 'The Tasmania tile cannot be placed now')
        this.tasmaniaChoice.choose('choice', true)
    }
    async placeTasmania(locationId: string): Promise<void> {
        assert(this.tasmaniaPlaceable, 'The Tasmania tile cannot be placed now')
        const [rotation] = tasmaniaRotations(locationId)
        assertExists(rotation, 'The Tasmania tile fits its hex')
        this.tasmaniaChoice.clear()
        await this.applyAction(this.createPlayerAction(PlaceTasmania, { locationId, rotation }))
    }

    /** The borrowing terms of a company that must buy a train it cannot pay for (§8.4). */
    readonly compulsoryPurchase = $derived.by(() => {
        if (!this.can('BuyTrain')) return undefined
        const companyId = nextOperatingCompany(this.title)
        return companyId ? compulsoryPurchase(this.title, companyId) : undefined
    })

    override get mapLocationChoice(): MapLocationChoice | undefined {
        if (this.tasmaniaPicking)
            return {
                locationIds: TasmaniaHexIds1848,
                choose: (locationId) => void this.placeTasmania(locationId)
            }
        return super.mapLocationChoice
    }
}

export function requireSession1848(
    session: GameSession<State1848, HydratedState1848>
): Session1848 {
    assert(session instanceof Session1848, '1848 requires its title session')
    return session
}
