import type { SpaceId } from '@tabletop/feudum'
import type { CollectGroup } from '$lib/model/collectChips.js'
import type { LandscapesDraft } from '$lib/model/landscapesDraft.svelte.js'
import { AskTable } from './askTable.svelte.js'
import { planFlights } from './flightPlan.js'

/** R-4.3.4 */
export class CollectTable extends AskTable<SpaceId, CollectGroup, LandscapesDraft> {
    protected override piecesOf({ spaceId }: CollectGroup): readonly SpaceId[] {
        return [spaceId]
    }

    protected override shown(): () => void {
        const { flights, tallies, state } = this.setting
        const tabled = () => this.draft.tabled ?? state()
        const from = tabled()
        return () => {
            const to = tabled()
            const viewerId = this.setting.playerId()
            if (from === to || viewerId === undefined) {
                return
            }
            const plan = planFlights({ from, to, viewerId, collecting: true })
            void flights.playApart(plan)
            for (const tally of plan.tallies ?? []) {
                tallies.tell(tally)
            }
        }
    }
}
