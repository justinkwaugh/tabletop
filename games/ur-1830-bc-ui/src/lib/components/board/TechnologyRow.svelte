<script lang="ts">
    import { ERAS, ERA_DEFINITIONS, availableEra, type UrGameState } from '@tabletop/ur-1830-bc'

    let { gameState }: { gameState: UrGameState } = $props()

    const current = $derived(availableEra(gameState))
</script>

<!-- Technological development: the card stacks, most primitive first. -->
<div class="tech">
    {#each ERAS as era (era)}
        {@const definition = ERA_DEFINITIONS[era]}
        {@const left = definition.cards === undefined ? undefined : gameState.cardsLeft[era - 1]}
        <div
            class="tablet"
            class:current={era === current}
            class:spent={left === 0}
            class:dawned={era <= gameState.era}
        >
            <div class="era">{definition.name}</div>
            <div class="uses">
                <div class="use" title="Reservoir capacity · price">
                    <svg viewBox="-12 -12 24 24" class="glyph"><circle r="9"></circle></svg>
                    <b>{definition.reservoir.capacity}</b><span>{definition.reservoir.price}</span>
                </div>
                <div class="use" title="Pump reach · price">
                    <svg viewBox="-12 -12 24 24" class="glyph"
                        ><path d="M-9,8 L0,-9 L9,8 z"></path></svg
                    >
                    <b>{definition.pump.reach}</b><span>{definition.pump.price}</span>
                </div>
                <div class="use" title="Digging crew · price">
                    <svg viewBox="-12 -12 24 24" class="glyph"
                        ><path d="M-8,9 L4,-3 M1,-8 L9,0 L6,3 L-2,-5 z"></path></svg
                    >
                    <b>{definition.crew.label}</b><span>{definition.crew.price}</span>
                </div>
            </div>
            <div class="foot">
                <span title="Water per river"
                    ><svg viewBox="-8 -10 16 20" class="drop"
                        ><path d="M0,-9 C-3,-3 -6,0 -6,4 a6,6 0 0 0 12,0 C6,0 3,-3 0,-9 z"
                        ></path></svg
                    >{definition.waterPerRiver}</span
                >
                <span title="Harvest per area"
                    ><svg viewBox="-8 -10 16 20" class="ear"
                        ><path
                            d="M0,10 V-9 M0,-6 l-4,-3 M0,-6 l4,-3 M0,-1 l-4,-3 M0,-1 l4,-3 M0,4 l-4,-3 M0,4 l4,-3"
                        ></path></svg
                    >{definition.yieldPerArea}</span
                >
                <span class="left">{left === undefined ? '∞' : `${left} left`}</span>
            </div>
        </div>
    {/each}
</div>

<style>
    .tech {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
        gap: 12px;
        font-family: 'Ur Inter', sans-serif;
    }
    .tablet {
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        border: 2px solid var(--ur-bitumen);
        border-radius: 14px 14px 18px 18px;
        padding: 6px 10px 6px;
    }
    .tablet.spent {
        opacity: 0.45;
    }
    .tablet.current {
        outline: 4px solid var(--ur-carnelian);
        outline-offset: 2px;
    }
    .era {
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 26px;
        text-align: center;
        line-height: 1.1;
    }
    .uses {
        display: grid;
        gap: 2px;
    }
    .use {
        display: grid;
        grid-template-columns: 22px 1fr auto;
        align-items: center;
        font-size: 15px;
    }
    .use b {
        font-size: 17px;
    }
    .use span {
        color: #6b5a48;
        font-weight: 600;
    }
    .glyph {
        width: 18px;
        height: 18px;
        fill: none;
        stroke: var(--ur-bitumen);
        stroke-width: 2.4;
        stroke-linejoin: round;
        stroke-linecap: round;
    }
    .drop {
        display: inline-block;
        width: 11px;
        height: 14px;
        margin-right: 2px;
        vertical-align: -2px;
        fill: var(--ur-canal);
    }
    .ear {
        display: inline-block;
        width: 11px;
        height: 14px;
        margin-right: 2px;
        vertical-align: -2px;
        fill: none;
        stroke: #8a6d2a;
        stroke-width: 1.8;
        stroke-linecap: round;
    }
    .foot {
        display: flex;
        justify-content: space-between;
        border-top: 1.5px solid var(--ur-bitumen);
        margin-top: 4px;
        padding-top: 3px;
        font-size: 13px;
        font-weight: 700;
    }
</style>
