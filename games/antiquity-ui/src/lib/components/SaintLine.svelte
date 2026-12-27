<script lang="ts">
    import {
        SAINT_NAMES,
        saintProgress,
        type HydratedAntiquityPlayerState
    } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import SaintEmblem from './SaintEmblem.svelte'

    let { player }: { player: HydratedAntiquityPlayerState } = $props()

    const session = getGameSession()
    const saint = $derived(player.cities.saint())
    const progress = $derived(
        saint && saintProgress(session.gameState, player, saint, session.land.land)
    )
</script>

{#if player.isEliminated}
    <div class="saint"><b>Lost in round {player.eliminatedRound}</b></div>
{:else if saint && progress}
    {@const left = progress.need - progress.have}
    <div class="saint patron" title={SAINT_WORDS[saint].aim}>
        <SaintEmblem {saint} size={31} />
        <div class="progress">
            <b class="name">{SAINT_NAMES[saint]}</b>
            <span
                >{#if progress.met}<b>fulfilled</b>{:else}<b>{left} to go</b>
                    {progress.have} of {progress.need}
                    {SAINT_WORDS[saint].counted}{/if}</span
            >
            <span class="bar"
                ><span style:width="{Math.min(1, progress.have / progress.need) * 100}%"
                ></span></span
            >
        </div>
    </div>
{:else}
    <div class="saint"><span class="none">No cathedral yet</span></div>
{/if}

<style>
    .saint {
        font-size: 14.5px;
        line-height: 1.3;
    }

    .patron {
        display: flex;
        gap: 6px;
        margin-left: -2px;
    }

    .progress {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0 4px;
        min-width: 0;
    }

    .name {
        font-family: var(--aq-display);
        font-size: 16.5px;
        font-weight: 600;
    }

    .none {
        color: var(--aq-ink-quiet);
    }

    .bar {
        flex-basis: 100%;
        height: 7px;
        margin-top: 3px;
        border: 1px solid var(--aq-ink);
    }

    .bar span {
        display: block;
        height: 100%;
        background: var(--aq-ink);
    }
</style>
