<script lang="ts">
    import { card, isRed } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardLabel, cardTitle } from '$lib/utils/cardStyle.js'
    import Chip from './Chip.svelte'

    let { cardId }: { cardId: string } = $props()

    const gameSession = getGameSession()
    const style = $derived(gameSession.cardStyle)
    const found = $derived(card(cardId))
</script>

<Chip
    text={cardLabel(cardId, style)}
    red={found.kind === 'suit' && isRed(found.suit)}
    label={cardTitle(cardId, style)}
/>
