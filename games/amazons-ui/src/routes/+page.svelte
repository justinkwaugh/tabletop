<script lang="ts">
    import type { GameUiDefinition } from '@tabletop/frontend-components'
    import type { GameState, HydratedGameState } from '@tabletop/common'
    import { UiDefinition } from '../lib/definitions/definition.js'
    import { Harness } from '@tabletop/frontend-components'
    import { CRATER_LOOKS } from '../lib/board/craterLooks.js'
    import { craterChoice } from '../lib/board/craters.svelte.js'
    import '../app.css'
    const definition = UiDefinition as unknown as GameUiDefinition<GameState, HydratedGameState>

    // The harness only: which crater style the board shows, for comparing them in play, and
    // whether with the arrow's red dust over it.
    const KEY = 'amazons-crater-style'
    const RED_KEY = 'amazons-crater-red'
    const styles = Object.entries(CRATER_LOOKS).filter(([key]) => !key.endsWith('r'))
    try {
        const saved = localStorage.getItem(KEY)
        if (saved !== null && saved in CRATER_LOOKS) craterChoice.style = saved
        craterChoice.red = localStorage.getItem(RED_KEY) === 'true'
    } catch {
        // Without storage the board shows the first style.
    }
    function save(key: string, value: string) {
        try {
            localStorage.setItem(key, value)
        } catch {
            // The choice lasts until the page reloads.
        }
    }
    function choose(style: string) {
        craterChoice.style = style
        save(KEY, style)
    }
    function toggleRed() {
        craterChoice.red = !craterChoice.red
        save(RED_KEY, `${craterChoice.red}`)
    }
    let open = $state(true)
</script>

<Harness {definition} />

<aside class="crater-panel" aria-label="Crater style">
    <button class="title" onclick={() => (open = !open)} aria-expanded={open}>
        Craters {open ? '▾' : '▸'}
    </button>
    {#if open}
        {#each styles as [key, { label }] (key)}
            <button
                class="choice"
                class:chosen={craterChoice.style === key}
                aria-pressed={craterChoice.style === key}
                onclick={() => choose(key)}
            >
                <span class="key">{key}</span>
                {label}
            </button>
        {/each}
        <button
            class="choice red"
            class:chosen={craterChoice.red}
            aria-pressed={craterChoice.red}
            onclick={toggleRed}
        >
            <span class="key">{craterChoice.red ? '✓' : ''}</span>
            Red dust
        </button>
    {/if}
</aside>

<style>
    .crater-panel {
        position: fixed;
        left: 12px;
        bottom: 12px;
        z-index: 1000;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px;
        border-radius: 8px;
        background: rgb(20 26 18 / 0.92);
        box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
        font:
            13px system-ui,
            sans-serif;
        color: #eee;
    }

    button {
        all: unset;
        cursor: pointer;
        padding: 6px 10px;
        border-radius: 6px;
    }

    .title {
        font-weight: 700;
        padding: 2px 6px;
    }

    .choice {
        background: rgb(255 255 255 / 0.06);
    }

    .choice:hover {
        background: rgb(255 255 255 / 0.14);
    }

    .choice.chosen {
        background: #b5502f;
        color: #fff;
    }

    .choice.red {
        margin-top: 4px;
    }

    .key {
        display: inline-block;
        width: 1.4em;
        font-weight: 700;
    }
</style>
