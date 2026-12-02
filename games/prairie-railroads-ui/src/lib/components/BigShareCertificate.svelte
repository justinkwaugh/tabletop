<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let {
        railroadId,
        note = 'one share',
        label,
        choice
    }: {
        railroadId: RailroadId
        // The line under the short name, after its label, which a phone leaves out.
        note?: string
        label?: string
        // A certificate to choose: what it is called, the line under it, and the press.
        choice?: { label: string; note: string; onchoose: () => void }
    } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const definition = $derived(railroadDefinition(railroadId))
</script>

{#if choice}
    <button
        type="button"
        class="choice"
        aria-label={choice.label}
        disabled={!gameSession.canAct}
        onclick={choice.onchoose}
    >
        <span class="face" style:background={style.fill} style:color={style.text}
            >{definition.shortName}</span
        >
        <span class="note">{choice.note}</span>
    </button>
{:else}
    <div class="cert" style:background={style.fill} style:color={style.text}>
        <b class="short">{definition.shortName}</b>
        <small
            >{#if label}<span class="label">{label}</span>{' '}{/if}{note}</small
        >
    </div>
{/if}

<style>
    .cert {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 92px;
        height: 44px;
        border: 1px solid var(--pr-frame);
        border-radius: 6px;
        line-height: 1.05;
    }

    .short {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 19px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .cert small {
        font-size: 10.5px;
        white-space: nowrap;
    }

    .choice {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        border: 2px solid var(--pr-lit);
        border-radius: 6px;
        padding: 4px;
        background: var(--pr-lit-fill);
        color: var(--pr-ink);
        cursor: pointer;
    }

    /* While a save is in flight. */
    .choice:disabled {
        border-color: var(--pr-line);
        background: var(--pr-pill);
        cursor: default;
    }

    .choice:disabled .note {
        color: var(--pr-grid);
    }

    .face {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 58px;
        height: 34px;
        border: 1px solid var(--pr-frame);
        border-radius: 4px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-weight: 700;
        letter-spacing: 0.05em;
    }

    .note {
        margin-top: 2px;
        color: var(--pr-ink-soft);
        font-size: 11px;
    }

    @media (max-width: 639px) {
        .cert {
            width: 70px;
            height: 40px;
        }

        .short {
            font-size: 16px;
        }

        .label {
            display: none;
        }
    }
</style>
