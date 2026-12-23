<script lang="ts">
    import { assertExists, Color } from '@tabletop/common'
    import { EndReason } from '@tabletop/amazons'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import LaurelBadge from './LaurelBadge.svelte'

    const session = getGameSession()

    const winner = $derived.by(() => {
        const [first] = session.gameState.winningPlayerIds
        assertExists(first, 'An ended game of Amazons names its winner')
        return first
    })

    const REASONS: Record<EndReason, (loser: string) => string> = {
        [EndReason.Blocked]: (loser) => `${loser} cannot move`,
        [EndReason.Sealed]: () => {
            const territory = session.gameState.board.territory()
            return `All amazons sealed off, ${territory[Color.White]} to ${territory[Color.Black]}`
        }
    }

    const reason = $derived.by(() => {
        if (session.gameCall) return undefined
        const loser = session.gameState.opponentOf(winner)
        const name = loser === session.myPlayer?.id ? 'you' : session.getPlayerName(loser)
        return REASONS[session.gameState.endReason()](name)
    })
</script>

<div class="ending">
    {#if session.gameCall}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <!-- The winner's laurel, as on their card; the reason drops to a line of its own when
             the two don't fit side by side. -->
        <span class="won">
            <span class="laurel" aria-hidden="true"><LaurelBadge /></span>
            <span class="winner">
                {winner === session.myPlayer?.id
                    ? 'You win'
                    : `${session.getPlayerName(winner)} wins`}
            </span>
        </span>
        <span class="reason">{reason}</span>
    {/if}
</div>

<style>
    .ending {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        column-gap: 12px;
        row-gap: 0;
        min-width: 0;
        max-width: 100%;
    }

    .won {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        max-width: 100%;
    }

    .laurel {
        flex-shrink: 0;
        width: 34px;
        height: 34px;
    }

    /* The face has no bold: carved capitals, spaced, carry the win. */
    .winner {
        font-size: 20px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--amazons-ink);
    }

    .reason {
        font-size: 15px;
        letter-spacing: 0.04em;
        padding-top: 2px;
        white-space: nowrap;
        color: var(--amazons-ink-quiet);
    }
</style>
