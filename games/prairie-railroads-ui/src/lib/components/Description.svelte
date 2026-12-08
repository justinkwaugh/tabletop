<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CARD_LOOK } from '$lib/utils/cards.js'
    import { playerLabel, type Description } from '$lib/utils/describeAction.js'
    import Die from './Die.svelte'
    import RailroadBadge from './RailroadBadge.svelte'

    let { description }: { description: Description } = $props()

    const gameSession = getGameSession()

    const reader = $derived({
        viewerId: gameSession.myPlayerId,
        nameOf: (playerId: string) => gameSession.getPlayerName(playerId)
    })
</script>

<span class="description"
    >{#each description as segment, index (index)}{#if typeof segment === 'string'}<span
                >{segment}</span
            >{:else if 'playerId' in segment}<span
                class="seat"
                style:--seat={gameSession.colors.getPlayerUiColor(segment.playerId)}
                >{playerLabel(segment.playerId, index, reader)}</span
            >{:else if 'railroadId' in segment}<RailroadBadge
                railroadId={segment.railroadId}
            />{:else if 'card' in segment}<span
                class="card"
                style:background={CARD_LOOK[segment.card].fill}
                >{CARD_LOOK[segment.card].short}{#if segment.drawn}<small>drawn</small>{/if}</span
            >{:else}<span class="dice"
                ><Die value={segment.dice[0]} size={18} /><Die
                    value={segment.dice[1]}
                    size={18}
                /></span
            >{/if}{/each}</span
>

<style>
    .description {
        white-space: pre-wrap;
    }

    .seat {
        border-bottom: 2.5px solid var(--seat);
        font-weight: 700;
    }

    .card {
        display: inline-flex;
        align-items: baseline;
        gap: 4px;
        border: 1px solid var(--pr-line);
        border-radius: 4px;
        padding: 0 5px;
        color: var(--pr-ink);
        font-size: 12px;
        font-weight: 800;
    }

    .card small {
        color: var(--pr-ink-soft);
        font-size: 10px;
        font-weight: 600;
    }

    .dice {
        display: inline-flex;
        gap: 2px;
        vertical-align: middle;
    }
</style>
