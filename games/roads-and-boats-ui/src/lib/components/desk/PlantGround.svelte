<script lang="ts">
    import { tileOf, type Fuel } from '@tabletop/roads-and-boats'
    import type { ColdPlant } from '$lib/model/plantDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import GoodTile from '../ui/GoodTile.svelte'
    import Source from '../ui/Source.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Sign from './Sign.svelte'

    let { plant, fuels }: ColdPlant = $props()

    const session = getGameSession()
    const { plant: desk } = session

    const tile = $derived(tileOf(plant.place))
    const fromWhom = ({ from }: Fuel) => holderName(session.gameState, from)
</script>

<Ground {tile} label="Power plant">
    {#snippet sky()}
        <Houses {tile} />
        <Sign>Power plant <small>doubles producers on its power lines</small></Sign>
    {/snippet}
    <div class="fuels">
        {#each fuels as fuel (`${fuel.from} ${fuel.good}`)}
            <button
                type="button"
                class="rb-button"
                aria-label="Burn {goodName(fuel.good)} from {fromWhom(fuel)}"
                onclick={() => desk.fire(plant.id, fuel)}
                >Burn <GoodTile good={fuel.good} size={34} flat />
                <Source from={fuel.from} width={32} /></button
            >
        {/each}
        <button type="button" class="rb-button" onclick={() => desk.leaveCold(plant.id)}
            >Burn nothing</button
        >
    </div>
</Ground>

<style>
    small {
        font-size: 14px;
        font-weight: 700;
        color: var(--rb-quiet);
    }

    .fuels {
        display: flex;
        flex-wrap: wrap;
        align-content: center;
        justify-content: center;
        gap: 8px;
        min-height: var(--rb-strip-least, 118px);
        padding: 14px 9px 10px;
    }

    button {
        min-height: 48px;
    }
</style>
