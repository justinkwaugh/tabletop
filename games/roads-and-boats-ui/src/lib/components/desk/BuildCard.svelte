<script lang="ts">
    import { BUILDINGS, BuildingType, type Goods } from '@tabletop/roads-and-boats'
    import { buildingArt } from '$lib/images/art.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import { buildingName } from '$lib/words/landWords.js'
    import Price from '../ui/Price.svelte'

    let {
        building,
        name = buildingName(building),
        cost = BUILDINGS[building].cost,
        chosen,
        pale = false,
        onpress
    }: {
        building: BuildingType
        name?: string
        cost?: Goods
        chosen: boolean
        pale?: boolean
        onpress: () => void
    } = $props()
</script>

<button
    type="button"
    class:pale
    aria-pressed={chosen}
    aria-label="{name}, for {goodsWords(cost)}{pale ? ', you lack the goods' : ''}"
    onclick={onpress}
>
    <span class="art" class:rig={building === BuildingType.Mine}
        ><img src={buildingArt({ type: building })} alt="" /></span
    >
    <Price {cost} size={17} />
    <span class="name">{name}</span>
</button>

<style>
    button {
        display: flex;
        flex: 0 0 82px;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        min-height: 92px;
        padding: 5px 2px 5px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        color: var(--rb-ink);
        background: var(--rb-paper);
        touch-action: manipulation;
    }

    button[aria-pressed='true'] {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: -5px;
    }

    .pale {
        border-color: #8d806c;
        color: #6f6353;
        background: var(--rb-board);
    }

    .art {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        margin-bottom: 1px;
    }

    img {
        width: 100%;
        height: 100%;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
    }

    .rig img {
        width: auto;
        height: 40px;
        border: 0;
    }

    .pale img {
        opacity: 0.55;
    }

    .name {
        font-size: 14px;
        font-weight: 700;
        line-height: 0.95;
        text-align: center;
        text-wrap: balance;
    }
</style>
