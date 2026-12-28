<script lang="ts">
    import type { TileId } from '@tabletop/roads-and-boats'
    import { anatomyOf } from '$lib/map/anatomy.js'
    import { buildingArt, hexArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { atTile } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import { inView } from './inView.js'

    let { tile, chosen }: { tile: TileId; chosen: boolean } = $props()

    const session = getGameSession()

    const building = $derived(session.gameState.buildingsOn(tile).at(0))
    const [builder] = $derived(session.construction.buildersOn(tile))
    const label = $derived(`Build ${atTile(session.gameState, session.land, tile)}`)
</script>

<button
    type="button"
    aria-pressed={chosen}
    {@attach inView(chosen)}
    aria-label={label}
    title={label}
    style:background-image="url({hexArt(anatomyOf(session.land, tile).art.name)})"
    onclick={() => {
        session.map.seek()
        session.lookAt(chosen ? undefined : tile)
    }}
>
    {#if building}<img src={buildingArt(building)} alt="" />{/if}
    {#if builder}<span class:beside={building}
            ><Fleet
                kind={builder.kind}
                fill={session.colorOf(builder.playerId)}
                width={building ? 25 : 33}
            /></span
        >{/if}
</button>

<style>
    button {
        position: relative;
        display: grid;
        flex: none;
        place-items: center;
        width: 47px;
        height: 47px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        background-position: center;
        background-size: 74px;
        touch-action: manipulation;
    }

    button[aria-pressed='true'] {
        outline: 3px solid var(--rb-ink);
        box-shadow: inset 0 0 0 2.5px #fff;
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: 1px;
    }

    img {
        width: 27px;
        height: 27px;
        margin: 0 12px 12px 0;
        border: 1.5px solid var(--rb-ink);
        border-radius: 2px;
    }

    .beside {
        position: absolute;
        right: 1px;
        bottom: 1px;
    }
</style>
