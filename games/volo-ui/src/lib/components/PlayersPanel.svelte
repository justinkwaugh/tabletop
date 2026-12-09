<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BirdIcon from './BirdIcon.svelte'
    import { cloudOutline } from './cloudOutline.js'

    const session = getGameSession()
    const playing = $derived(session.gameState.activePlayerIds)

    // Each card's size, to draw its cloud to.
    let sizes = $state<{ width: number; height: number }[]>([])

    // The cover's gull, wings raised: a unit wide either side of its body.
    const GULL =
        'M -1,-0.1 C -0.8,-0.6 -0.36,-0.74 0,-0.12 C 0.36,-0.74 0.8,-0.6 1,-0.1 C 0.72,-0.34 0.4,-0.3 0.12,0.2 Q 0,0.34 -0.12,0.2 C -0.4,-0.3 -0.72,-0.34 -1,-0.1 Z'

    // Where the cloud's body starts, below the billows along its top.
    const CLOUD_TOP = 34
</script>

<div class="flex flex-col gap-3">
    {#each session.gameState.players as player, index (player.playerId)}
        {@const flockSizes = session.gameState.board
            .flocks(player.birds)
            .map((flock) => flock.length)
            .sort((a, b) => b - a)}
        {@const flocks = flockSizes.length}
        {@const onTurn = playing.includes(player.playerId)}
        {@const size = sizes[index] ?? { width: 0, height: 0 }}
        <div
            class="card"
            class:playing={onTurn}
            style:--player={session.colors.getPlayerBgColorValue(player.playerId)}
            style:--player-ink={session.colors.getPlayerTextColorValue(player.playerId)}
            style:padding-top="{CLOUD_TOP + 8}px"
            bind:clientWidth={() => size.width, (width) => (sizes[index] = { ...size, width })}
            bind:clientHeight={() => size.height, (height) => (sizes[index] = { ...size, height })}
        >
            {#if size.width > 0}
                {@const left = 16}
                {@const right = size.width - left}
                {@const bottom = size.height - 10}
                {@const outline = cloudOutline(left, right, CLOUD_TOP, bottom, index)}
                <svg class="backdrop" width={size.width} height={size.height} aria-hidden="true">
                    <rect class="tile" width={size.width} height={size.height} rx="12"></rect>
                    <path class="cloud" d={outline}></path>
                </svg>
            {/if}
            {#if onTurn}
                <svg class="gull" viewBox="-1.15 -0.8 2.3 1.2" aria-hidden="true">
                    <path d={GULL}></path>
                </svg>
            {/if}

            <div class="name truncate">{session.getPlayerName(player.playerId)}</div>

            <div class="rows">
                <span class="count">{session.gameState.supplyOf(player.playerId)}</span>
                <span class="what"
                    ><span class="icon"><BirdIcon color={player.birds} size={18} /></span> in supply</span
                >

                <span class="count">{session.gameState.board.countOf(player.birds)}</span>
                <span class="what"
                    ><span class="icon"><BirdIcon color={player.birds} size={18} /></span> in the sky</span
                >

                <span class="count">{flocks}</span>
                <span class="what">{flocks === 1 ? 'flock' : 'flocks'}</span>

                {#if flocks > 0}
                    <span></span>
                    <span class="bar">
                        {#each flockSizes as flock, f (f)}
                            <span class="segment" style:flex="{flock} 1 0px">{flock}</span>
                        {/each}
                    </span>
                {/if}
            </div>
        </div>
    {/each}
</div>

<style>
    /* The counts on a shaded cumulus in a sky of the player's colour; the cover's gull flies by on
       the player's turn. */
    .card {
        position: relative;
        padding: 0 28px 20px;
        border-radius: 12px;
        color: var(--volo-card-ink);
        box-shadow: 0 2px 6px rgb(30 45 60 / 0.25);
    }

    .backdrop {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .tile {
        fill: var(--player);
    }

    /* Flat white, like the rest of the table. */
    .cloud {
        fill: #ffffff;
    }

    .name,
    .rows {
        position: relative;
    }

    /* Its own row inside the cloud, under the billows, so a long name always has room. */
    .name {
        margin-bottom: 4px;
        font-size: 24px;
        font-weight: 600;
        line-height: 1.25;
        letter-spacing: 0.02em;
    }

    .rows {
        display: grid;
        grid-template-columns: 2.2ch 1fr;
        align-items: center;
        gap: 3px 8px;
    }

    .count {
        font-weight: 700;
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    .what {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .icon {
        display: inline-flex;
    }

    /* The flocks, largest first, each as long as its birds. */
    .bar {
        display: flex;
        flex-wrap: wrap;
        gap: 3px;
        margin: 1px 0 2px;
    }

    .segment {
        min-width: 16px;
        height: 18px;
        border-radius: 5px;
        background: var(--player);
        color: var(--player-ink);
        font-size: 12px;
        font-weight: 700;
        line-height: 18px;
        text-align: center;
        font-variant-numeric: tabular-nums;
    }

    .gull {
        position: absolute;
        width: 72px;
        top: 3px;
        right: 10px;
        transform: rotate(-8deg);
        overflow: visible;
    }

    .gull path {
        fill: #ffffff;
        stroke: var(--volo-outline);
        stroke-width: 0.06;
        stroke-linejoin: round;
    }
</style>
