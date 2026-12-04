<script lang="ts">
    import { MigrationOutcome, type Migrant } from '@tabletop/bridges-of-shangri-la'
    import { TOKEN_HEIGHT, TOKEN_RADIUS, tokenFoot } from '$lib/board/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { rankOnArrival } from '$lib/utils/migrationDetails.js'
    import Token from './Token.svelte'

    const session = getGameSession()

    const shown = $derived.by(() => {
        const { preview, origin, previewDestination } = session
        return preview && origin !== undefined && previewDestination !== undefined
            ? { migrants: preview.migrants, origin, destination: previewDestination }
            : undefined
    })

    function arrivals(migrants: Migrant[]) {
        return migrants.filter((migrant) => migrant.outcome !== MigrationOutcome.Returns)
    }

    function departures(migrants: Migrant[]) {
        return migrants.filter((migrant) => migrant.outcome === MigrationOutcome.Returns)
    }
</script>

{#snippet cross(x: number, y: number)}
    <g transform="translate({x} {y - TOKEN_HEIGHT})">
        <path class="cross-edge" d="M-13-13 13 13M13-13-13 13"></path>
        <path class="cross" d="M-13-13 13 13M13-13-13 13"></path>
    </g>
{/snippet}

{#if shown}
    <g class="preview">
        {#each departures(shown.migrants) as migrant (migrant.discipline)}
            {@const at = tokenFoot(shown.origin, migrant.discipline, 'student')}
            {@render cross(at.x, at.y)}
        {/each}
        {#each arrivals(shown.migrants) as migrant (migrant.discipline)}
            {@const rank = rankOnArrival(migrant.outcome)}
            {@const at = tokenFoot(shown.destination, migrant.discipline, rank)}
            <g transform="translate({at.x} {at.y})">
                <Token
                    discipline={migrant.discipline}
                    tone={session.toneOf(migrant.playerId)}
                    {rank}
                />
                <circle class="arrival-edge" cy={-TOKEN_HEIGHT} r={TOKEN_RADIUS}></circle>
                <circle class="arrival" cy={-TOKEN_HEIGHT} r={TOKEN_RADIUS}></circle>
            </g>
        {/each}
    </g>
{/if}

<style>
    .preview {
        pointer-events: none;
    }

    .cross-edge {
        stroke: #ffffff;
        stroke-width: 12;
        stroke-linecap: round;
    }

    .cross {
        stroke: #d3222f;
        stroke-width: 7.5;
        stroke-linecap: round;
    }

    .arrival-edge {
        fill: none;
        stroke: #1b1712;
        stroke-width: 7;
    }

    .arrival {
        fill: none;
        stroke: #ffe94a;
        stroke-width: 4;
    }
</style>
