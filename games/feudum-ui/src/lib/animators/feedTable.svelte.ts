import { untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { PawnNumber } from '@tabletop/feudum'
import type { FeedGroup } from '$lib/model/feedTabs.js'
import type { NourishDraft, PawnMeal } from '$lib/model/nourishDraft.svelte.js'
import { AskTable } from './askTable.svelte.js'
import { planMeal } from './flightPlan.js'

/** R-4.10.1 */
export class FeedTable extends AskTable<PawnNumber, FeedGroup, NourishDraft> {
    hung: readonly HTMLElement[] = $state.raw([])

    readonly hangs: Attachment<HTMLElement> = (node) => {
        this.hung = [...untrack(() => this.hung), node]
        return () => {
            this.hung = this.hung.filter((one) => one !== node)
        }
    }

    protected override piecesOf({ pawns }: FeedGroup): readonly PawnNumber[] {
        return pawns
    }

    protected override shown(): () => void {
        const before = this.draft.meals
        return () => this.fly(before, this.draft.meals)
    }

    private fly(
        before: ReadonlyMap<PawnNumber, PawnMeal>,
        after: ReadonlyMap<PawnNumber, PawnMeal>
    ) {
        const { flights, tallies } = this.setting
        const playerId = this.setting.playerId()
        if (playerId === undefined) {
            return
        }
        const state = this.setting.state()
        const moved = [
            ...[...before].filter(([n, meal]) => after.get(n)?.good !== meal.good),
            ...[...after].filter(([n, meal]) => before.get(n)?.good !== meal.good)
        ]
        moved.forEach(([n, meal]) => {
            const back = before.get(n) === meal
            void flights.playApart(planMeal(state, playerId, { ...meal, n, back }))
            if (meal.good === 'food' && meal.tileId === undefined) {
                const change = back ? 1 : -1
                tallies.tell({ playerId, cell: 'good:food', count: 0, change, at: 0 })
            }
        })
    }
}
