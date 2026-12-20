<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { CardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import type { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import PlayerTray from './PlayerTray.svelte'

    // The animators are the table's, which outlive this panel.
    let { cards, ticker }: { cards: CardAnimator; ticker: ScoreTicker } = $props()

    const session = getGameSession()
</script>

<div class="flex flex-col gap-3">
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {cards} {ticker} />
    {/each}
</div>
