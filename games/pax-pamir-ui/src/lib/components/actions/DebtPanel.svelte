<script lang="ts">
    import { Impact, PieceKind, hasImpact } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import Panel from './Panel.svelte'
    import PieceChoices from './PieceChoices.svelte'

    const session = getGameSession()
    const debt = $derived(session.debt)
    const leveraged = $derived(
        session.debtPieces.some(
            (piece) => piece.kind === PieceKind.Card && hasImpact(piece.cardId, Impact.Leveraged)
        )
    )
</script>

{#if debt}
    {#snippet card()}<span class="whitespace-nowrap"><CardName cardId={debt.cardId} live />.</span
        >{/snippet}
    <Panel>
        {#snippet prompt()}
            You still owe <Rupees count={debt.rupees} size={18} spelled /> for {@render card()}
            Choose a cube or a card of yours to give up.
        {/snippet}
        {#snippet detail()}
            The card was Leveraged, and its rupees fall due as it leaves. Each cube or tableau card
            given up covers one.
            {#if leveraged}A Leveraged card given up brings a debt of its own.{/if}
        {/snippet}
        <PieceChoices pieces={session.debtPieces} />
    </Panel>
{/if}
