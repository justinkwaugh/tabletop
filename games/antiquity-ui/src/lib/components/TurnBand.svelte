<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PhaseTrack from './PhaseTrack.svelte'
    import UndoRedo from './UndoRedo.svelte'

    const session = getGameSession()

    const others = $derived(session.gameState.activePlayerIds)
    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (session.gameState.result) return 'End of game'
        if (session.acting) return 'Your turn'
        return others.length === 1 ? undefined : 'Waiting for others'
    })
</script>

<section class="band">
    <div class="where">
        <h1 class:named={title === undefined}>
            {#if title}{title}{:else}<PlayerName
                    playerId={others[0]}
                    possessive
                    capitalization="none"
                    additionalClasses="name"
                /> turn{/if}
        </h1>
        <PhaseTrack brief={session.compact} />
    </div>
    <div class="keys">
        <UndoRedo />
        <button
            type="button"
            class="aid"
            aria-label="Player aid"
            aria-haspopup="dialog"
            title="Player aid"
            onclick={() => (session.aidOpen = true)}>?</button
        >
    </div>
</section>

<style>
    .band {
        --header-popover-border: 1.5px solid var(--aq-ink);
        --header-popover-radius: 3px;
        --header-popover-surface: var(--aq-paper);
        --header-popover-text: var(--aq-ink);
        --header-popover-dim: var(--aq-ink-quiet);
        --header-popover-rule: var(--aq-rule);
        --header-popover-hover: var(--aq-paper-hover);
        --header-popover-font: var(--aq-body);
        --header-popover-size: 16px;
        --header-popover-heading-font: var(--aq-display);
        --header-popover-heading-size: 18px;
        --header-popover-heading-weight: 600;
        --header-popover-button-padding: 6px 12px;
        --header-popover-button-border: 1.5px solid var(--aq-ink);
        --header-popover-button-radius: 3px;
        --header-popover-button-surface: var(--aq-paper-bright);
        --header-popover-button-weight: 700;
        --header-popover-solid: var(--aq-go);
        --header-popover-solid-text: var(--aq-paper-bright);
        display: flex;
        flex: none;
        align-items: center;
        gap: 12px;
        min-height: 50px;
        padding: 6px 10px 6px 16px;
        border-bottom: 2px solid #17120d;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    .where {
        display: flex;
        align-items: baseline;
        gap: 26px;
        min-width: 0;
    }

    h1 {
        flex: 0 1 auto;
        min-width: 0;
        margin: 0;
        overflow: hidden;
        font-family: var(--aq-display);
        font-size: 27px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .named {
        display: flex;
        align-items: baseline;
        gap: 0.28em;
    }

    .named :global(.name) {
        min-width: 0;
        overflow: hidden;
        border-radius: 3px;
        font-size: 0.84em;
        font-weight: 600;
        line-height: 1.3;
        text-overflow: ellipsis;
    }

    .keys {
        display: flex;
        flex: none;
        gap: 6px;
        margin-left: auto;
    }

    .aid {
        min-width: 34px;
        min-height: 32px;
        border: 1.5px solid var(--aq-ink);
        border-radius: 3px;
        font-family: var(--aq-display);
        font-size: 20px;
        font-weight: 700;
        line-height: 1;
        color: var(--aq-ink);
        background: var(--aq-paper-bright);
    }

    @media (hover: hover) {
        .aid:hover {
            background: var(--aq-paper-hover);
        }
    }

    @container game (width < 1080px) {
        .where {
            gap: 18px;
        }
    }

    @container game (width < 780px) {
        .band {
            min-height: 48px;
            padding: 4px 8px 5px 12px;
        }

        .where {
            flex-direction: column;
            gap: 0;
        }

        h1 {
            max-width: 100%;
            font-size: 20px;
            line-height: 1.15;
        }
    }

    @container game (width < 400px) {
        .band {
            gap: 8px;
        }

        .keys {
            gap: 5px;
        }

        .aid {
            min-width: 32px;
        }
    }

    /* A phone on its side has the width for one line, and little height. */
    @media (height < 480px) and (orientation: landscape) {
        @container game (width < 780px) {
            .band {
                min-height: 40px;
                padding-block: 2px;
            }

            .where {
                flex-direction: row;
                gap: 14px;
            }
        }
    }
</style>
