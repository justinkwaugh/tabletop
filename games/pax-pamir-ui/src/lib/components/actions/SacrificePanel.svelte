<script lang="ts">
    import { Headline, PieceKind } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import DebtWarning from './DebtWarning.svelte'
    import Panel from './Panel.svelte'
    import PieceChoices from './PieceChoices.svelte'

    const session = getGameSession()
    const cardIds = $derived(
        session.sacrifices.flatMap((piece) => (piece.kind === PieceKind.Card ? [piece.cardId] : []))
    )
</script>

<Panel>
    {#snippet prompt()}
        <CardName cardId={Headline.EuropeFrustrated} live />: choose the Patriot or the gift you
        lose.
    {/snippet}
    {#snippet detail()}<DebtWarning {cardIds} />{/snippet}
    <PieceChoices pieces={session.sacrifices} />
</Panel>
