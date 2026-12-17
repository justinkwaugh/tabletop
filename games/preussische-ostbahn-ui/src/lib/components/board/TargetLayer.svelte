<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hexPoints } from '$lib/utils/boardGeometry.js'

    const gameSession = getGameSession()
    const geometry = $derived(gameSession.geometry)
    const targets = $derived([
        ...gameSession.expansionTargets.map(({ spaceId, cost }) => ({
            spaceId,
            tag: `$${cost}`,
            action: 'Build in'
        })),
        ...gameSession.startTargets.map((spaceId) => ({
            spaceId,
            tag: undefined,
            action: 'Start in'
        }))
    ])
</script>

<g class="targets">
    {#each targets as target (target.spaceId)}
        {@const space = gameSession.map.space(target.spaceId)}
        {@const center = geometry.spaceCenterById(target.spaceId)}
        <g
            role="button"
            tabindex="0"
            aria-label={`${target.action} ${space.city?.name ?? target.spaceId}${target.tag ? ` for ${target.tag}` : ''}`}
            class="target"
            onclick={() => gameSession.chooseSpace(target.spaceId)}
            onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ')
                    gameSession.chooseSpace(target.spaceId)
            }}
        >
            {#each space.hexes as coords (`${coords.q},${coords.r}`)}
                <polygon points={hexPoints(geometry.hexCenter(coords), 36)} class="target-ring"
                ></polygon>
            {/each}
            {#if target.tag}
                <g transform={`translate(${center.x + 17}, ${center.y - 20})`}>
                    <rect x="-14" y="-9" width="28" height="18" rx="9" class="tag"></rect>
                    <text y="4.5" text-anchor="middle" class="tag-text">{target.tag}</text>
                </g>
            {/if}
        </g>
    {/each}
</g>

<style>
    .target {
        cursor: pointer;
    }

    .target-ring {
        fill: rgba(31, 58, 95, 0.1);
        stroke: #1f3a5f;
        stroke-width: 3;
    }

    .target:hover .target-ring,
    .target:focus-visible .target-ring {
        fill: rgba(31, 58, 95, 0.26);
    }

    .target:focus {
        outline: none;
    }

    .tag {
        fill: #1f3a5f;
    }

    .tag-text {
        fill: #f6f1e2;
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 11px;
        font-weight: 700;
    }
</style>
