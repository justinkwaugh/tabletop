<script lang="ts">
    import { SAINT_NAMES, saintProgress } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import SaintEmblem from './SaintEmblem.svelte'

    const session = getGameSession()
    const { city } = session

    const progress = $derived.by(() => {
        const { me, gameState } = session
        if (!me) return new Map()
        const { land } = session.land
        return new Map(
            city.saints.map((saint) => [saint, saintProgress(gameState, me, saint, land)])
        )
    })
</script>

<div class="saints" role="radiogroup" aria-label="Saint">
    {#each city.saints as saint (saint)}
        {@const words = SAINT_WORDS[saint]}
        {@const reached = progress.get(saint)}
        <button
            type="button"
            role="radio"
            aria-checked={city.saint === saint}
            class:held={city.saint === saint}
            onclick={() => city.chooseSaint(saint)}
        >
            <span class="emblem"><SaintEmblem {saint} size={52} /></span>
            <span class="name">{SAINT_NAMES[saint]}</span>
            {#if reached}<span class="now">{reached.have} of {reached.need} {words.counted}</span
                >{/if}
            <span class="aim"><b>To win</b> {words.aim}</span>
            <span class="gift"><b>Gift</b> {words.gift}</span>
        </button>
    {/each}
</div>

<style>
    .saints {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    button {
        display: grid;
        grid-template-columns: auto 1fr auto;
        gap: 1px 8px;
        padding: 6px 8px 8px;
        border: 2px solid transparent;
        border-top-color: var(--aq-rule);
        font-size: 14.5px;
        line-height: 1.25;
        text-align: left;
    }

    button:first-child {
        border-top-color: transparent;
    }

    .held,
    .held:first-child {
        border-color: var(--aq-ink);
        background: var(--aq-paper-bright);
    }

    .emblem {
        grid-row: 1 / span 3;
        align-self: center;
        margin-right: 4px;
    }

    .name {
        font-family: var(--aq-display);
        font-size: 18px;
        font-weight: 600;
    }

    .now {
        align-self: center;
        color: var(--aq-ink-quiet);
    }

    .aim,
    .gift {
        grid-column: 2 / -1;
    }

    @media (hover: hover) {
        button:not(.held):hover {
            background: var(--aq-paper-hover);
        }
    }

    @container stage (width < 330px) {
        .emblem {
            margin: 0;
        }

        .emblem :global(img) {
            width: 36px;
            height: 36px;
        }
    }

    @container offers (height < 205px) {
        .saints {
            flex-direction: row;
        }

        button {
            align-content: start;
            width: 252px;
            padding: 3px 8px;
            border-top-color: transparent;
            font-size: 14px;
            line-height: 1.18;
        }

        .name {
            font-size: 16.5px;
        }

        .emblem {
            align-self: start;
            margin: 2px 0 0;
        }

        .emblem :global(img) {
            width: 40px;
            height: 40px;
        }
    }
</style>
