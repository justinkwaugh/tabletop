<script lang="ts">
    import { stepSegments } from '$lib/history/entryText.js'
    import type { ActionEntry, SystemName } from '$lib/history/historyEntries.js'
    import { starName } from '$lib/board/starNames.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { plasticColor } from '$lib/board/pyramid.js'
    import PieceIcon from './PieceIcon.svelte'

    let { step, brief = false }: { step: ActionEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'you' : session.getPlayerName(playerId)
    }

    function ownerOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'your' : `${session.getPlayerName(playerId)}'s`
    }

    // As the system's label names it on the map.
    function systemOf(name: SystemName): string {
        if (name.kind === 'star') return starName(name.piece)
        return `${ownerOf(name.playerId)} homeworld`
    }
</script>

{#each stepSegments(step, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'piece'}<PieceIcon
            piece={segment.piece}
            ship={segment.ship}
        />{:else if segment.kind === 'player'}{nameOf(
            segment.playerId
        )}{:else if segment.kind === 'owner'}{ownerOf(
            segment.playerId
        )}{:else if segment.kind === 'system'}<span class="system">{systemOf(segment.name)}</span
        >{:else}<span class="color" style:--swatch={plasticColor(segment.color, 'body')}
            >{segment.color}</span
        >{/if}{/each}

<style>
    /* Set like the system labels on the map. */
    .system {
        font-weight: 600;
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
    }

    .color {
        font-weight: 600;
        text-decoration: underline;
        text-decoration-color: var(--swatch);
        text-decoration-thickness: 3px;
        text-underline-offset: 2px;
    }
</style>
