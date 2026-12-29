<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AuctionGround from './AuctionGround.svelte'
    import BuildGround from './BuildGround.svelte'
    import EndGround from './EndGround.svelte'
    import ExchangeGround from './ExchangeGround.svelte'
    import FloodGround from './FloodGround.svelte'
    import HandGround from './HandGround.svelte'
    import MakeGround from './MakeGround.svelte'
    import OpenGround from './OpenGround.svelte'
    import OrderGround from './OrderGround.svelte'
    import PlanGround from './PlanGround.svelte'
    import PlantGround from './PlantGround.svelte'
    import TradeGround from './TradeGround.svelte'
    import WonderGround from './WonderGround.svelte'

    const session = getGameSession()
    const { plant: desk } = session

    const { scene } = $derived(session)
</script>

{#if scene?.kind === 'end'}<EndGround />
{:else if scene?.kind === 'auction'}<AuctionGround />
{:else if scene?.kind === 'order'}<OrderGround slots={scene.slots} phase={scene.phase} />
{:else if scene?.kind === 'plan'}<PlanGround />
{:else if scene?.kind === 'plants'}
    {#each desk.plants as { plant, fuels } (plant.id)}<PlantGround {plant} {fuels} />{/each}
{:else if scene?.kind === 'exchange'}<ExchangeGround hand={scene.hand} partner={scene.partner} />
{:else if scene?.kind === 'hand'}<HandGround hand={scene.hand} />
{:else if scene?.kind === 'job'}<MakeGround job={scene.job} />
{:else if scene?.kind === 'building'}<BuildGround tile={scene.tile} />
{:else if scene?.kind === 'tile'}<OpenGround tile={scene.tile} />
{:else if scene?.kind === 'trade'}<TradeGround />
{:else if scene?.kind === 'wonder'}<WonderGround />
{:else if scene?.kind === 'flood'}<FloodGround />
{/if}
