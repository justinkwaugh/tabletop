<script lang="ts">
    import { slotOf } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'

    // Two market cards stand level for the last rupee of a cost.
    let {
        cardIds,
        chosenId,
        label = 'Put the last rupee on',
        onpress
    }: {
        cardIds: readonly number[]
        // Left out where a press acts at once.
        chosenId?: number | null
        label?: string
        onpress: (cardId: number) => void
    } = $props()

    const session = getGameSession()
    const held = (cardId: number) => slotOf(session.gameState.market, cardId)?.card.rupees ?? 0
</script>

<ChoiceRow {label}>
    {#each cardIds as cardId (cardId)}
        <Choice
            {...chosenId === undefined ? {} : { chosen: chosenId === cardId }}
            disabled={!session.canAct}
            onpress={() => onpress(cardId)}
        >
            <span><CardName {cardId} /></span>
            {#if held(cardId) > 0}<Rupees count={held(cardId)} size={16} />{/if}
        </Choice>
    {/each}
</ChoiceRow>
