<script lang="ts">
    import { PhaseName } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The round's sequence of play, with the phase in progress picked out (no selling-round number).
    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const current = $derived(state.phaseManager.currentPhase?.name)
    const roundNumber = $derived(state.round())
    const phases = $derived([
        { name: PhaseName.Development, label: 'Development' },
        gameSession.buyAndShip
            ? { name: PhaseName.CapacityAndFirstShipment, label: 'Capacity & First Sale' }
            : { name: PhaseName.ProductionCapacity, label: 'Production Capacity' },
        { name: PhaseName.Production, label: 'Production' },
        { name: PhaseName.Taxes, label: 'Taxes' },
        { name: PhaseName.MarketDemands, label: 'Market Demands' }
    ])
</script>

<div class="track">
    <span class="round">{state.result ? 'Game over' : `Round ${roundNumber}`}</span>
    <ol aria-label="Sequence of play">
        {#each phases as phase (phase.name)}
            {@const active = !state.result && phase.name === current}
            <li class:active aria-current={active ? 'step' : undefined}>
                {phase.label}
            </li>
        {/each}
    </ol>
</div>

<style>
    .track {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    .round {
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #232d36;
    }

    ol {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        border: 1.5px solid #a7b8c5;
        border-radius: 999px;
        padding: 1px 9px;
        color: #627688;
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        white-space: nowrap;
    }

    @container lw-action (width < 56rem) {
        .round,
        li {
            padding: 0 6px;
            font-size: 9.5px;
            letter-spacing: 0.03em;
        }
    }

    li.active {
        border-color: #25303a;
        background: #25303a;
        color: #e9eef2;
    }
</style>
