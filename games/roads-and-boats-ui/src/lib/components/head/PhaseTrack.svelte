<script lang="ts">
    import { MachineState, PHASES } from '@tabletop/roads-and-boats'
    import { phaseArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'

    const session = getGameSession()

    const underWay = $derived(
        ![MachineState.Auctioning, MachineState.ChoosingHomes, MachineState.EndOfGame].includes(
            session.machineState
        )
    )
</script>

<span class="track" role="list" aria-label="Phases of the turn">
    {#each PHASES as phase (phase)}
        {@const now = underWay && phase === session.phase}
        <span class="phase" class:now role="listitem" aria-current={now ? 'step' : undefined}>
            <img src={phaseArt(phase)} alt={PHASE_NAMES[phase]} />
            <span class="name" aria-hidden="true">{PHASE_NAMES[phase]}</span>
        </span>
    {/each}
</span>

<style>
    .track {
        display: flex;
        flex: none;
        gap: 2px;
    }

    .phase {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 6px;
        border-radius: 3px;
        font: 900 19px/1 var(--rb-cut);
        color: #b3a78f;
    }

    .now {
        color: var(--rb-ink);
        background: var(--rb-board);
    }

    img {
        width: auto;
        height: 21px;
        max-width: 34px;
        object-fit: contain;
        opacity: 0.6;
    }

    .now img {
        filter: brightness(0);
        opacity: 0.85;
    }

    .name {
        display: none;
    }

    @container game (width >= 780px) {
        .track {
            gap: 0;
            padding: 6px 8px 6px 6px;
        }

        .phase {
            padding: 0 11px;
        }

        img {
            height: 26px;
            max-width: 38px;
        }
    }

    @container game (width >= 1080px) {
        .name {
            display: inline;
        }
    }
</style>
