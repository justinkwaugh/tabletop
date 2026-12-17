<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Picture } from '$lib/utils/describe.js'
    import { pieceColors } from '$lib/utils/palette.js'

    let {
        picture,
        squarePx = 13,
        cardHeightPx = 30
    }: { picture: Picture; squarePx?: number; cardHeightPx?: number } = $props()

    const session = getGameSession()
    const colors = $derived(
        picture.kind === 'level'
            ? pieceColors(session.colors.getPlayerColor(picture.playerId))
            : undefined
    )
</script>

{#if picture.kind === 'level'}
    <span
        class="level"
        style:width="{squarePx * 1.7}px"
        style:height="{squarePx * 1.7}px"
        style:font-size="{squarePx}px"
        style:background={colors?.fill}
        style:color={colors?.ink}
        style:border-color={colors?.outline}>{picture.level}</span
    >
{:else if picture.kind === 'tile'}
    <img
        class="tile"
        src={picture.art}
        alt={picture.name}
        title={picture.name === '' ? undefined : picture.name}
        style:width="{picture.width * squarePx}px"
        style:height="{picture.height * squarePx}px"
    />
{:else}
    <img class="card" src={picture.art} alt={picture.name} style:height="{cardHeightPx}px" />
{/if}

<style>
    .level {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        border: 1.5px solid;
        border-radius: 50%;
        font-family: var(--gz-display);
        font-weight: 700;
        line-height: 1;
        vertical-align: middle;
    }
    img {
        display: inline-block;
        flex: none;
        vertical-align: middle;
    }
    .tile {
        border-radius: 2px;
    }
    .card {
        width: auto;
        border-radius: 2px;
    }
</style>
