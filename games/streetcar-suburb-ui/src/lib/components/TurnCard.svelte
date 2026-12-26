<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lineColors } from '$lib/board/palette.js'
    import ActionPanel from './ActionPanel.svelte'
    import Header from './Header.svelte'

    const session = getGameSession()

    const playerId = $derived(
        session.gameState.result !== undefined
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.activePlayerIds[0]
    )
    const line = $derived(
        playerId === undefined ? undefined : lineColors(session.colorOf(playerId))
    )
</script>

<!-- The turn, made as the players' cards are: whose it is, across a band in their line's colour with
     the way back, and under it what to do. -->
<div
    class="turn-card"
    style:--line={line?.line ?? 'var(--sc-accent)'}
    style:--line-dark={line?.dark ?? 'var(--sc-ink)'}
>
    <div class="band"><Header /></div>
    <ActionPanel />
</div>

<style>
    .turn-card {
        /* The lists and the question the band's buttons open are cards too. */
        --header-popover-border: 1px solid var(--sc-panel-edge);
        --header-popover-radius: 8px;
        --header-popover-surface: var(--sc-panel);
        --header-popover-text: var(--sc-ink);
        --header-popover-dim: var(--sc-ink-quiet);
        --header-popover-rule: var(--sc-panel-rule);
        --header-popover-hover: var(--sc-panel-hover);
        --header-popover-font: var(--sc-body);
        --header-popover-size: 15.5px;
        --header-popover-heading-font: var(--sc-display);
        --header-popover-heading-size: 17px;
        --header-popover-heading-weight: 400;
        --header-popover-button-surface: var(--sc-panel-inset);
        --header-popover-button-weight: 700;
        --header-popover-solid: var(--line);
        --header-popover-solid-text: #fff;
        position: relative;
        width: calc(100% - 16px);
        max-width: 620px;
        margin: 0 auto 4px;
        border-radius: 8px;
        background: var(--sc-panel);
        box-shadow:
            inset 0 0 0 1px var(--sc-panel-edge),
            0 2px 0 rgb(0 0 0 / 0.25),
            0 5px 12px rgb(0 0 0 / 0.35);
    }

    .band {
        container: turn / inline-size;
        border-radius: 8px 8px 0 0;
        background: linear-gradient(
            to bottom,
            color-mix(in srgb, var(--line) 88%, #fff),
            var(--line) 55%,
            color-mix(in srgb, var(--line) 82%, var(--line-dark))
        );
        box-shadow: inset 0 -1px 0 var(--line-dark);
        color: #fff;
        text-shadow: 0 1px 0 rgb(0 0 0 / 0.25);
    }

    .band :global([popover]) {
        text-shadow: none;
    }

    @media (width < 40rem) {
        .turn-card {
            margin-top: 7px;
        }
    }
</style>
