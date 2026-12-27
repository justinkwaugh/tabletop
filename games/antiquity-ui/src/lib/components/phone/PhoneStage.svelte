<script lang="ts">
    import type { Snippet } from 'svelte'

    let { children, rail }: { children: Snippet; rail: Snippet } = $props()
</script>

<div class="phone">
    <div class="board">{@render children()}</div>
    <div class="rail">{@render rail()}</div>
</div>

<style>
    .phone {
        display: flex;
        height: 100%;
        background: var(--aq-table-deep);
    }

    .board {
        position: relative;
        flex: 1;
        min-width: 0;
        min-height: 0;
    }

    .rail {
        position: relative;
        display: flex;
        flex: none;
        flex-direction: column;
        justify-content: center;
        gap: 6px;
        padding: 0 5px;
    }

    @container stage (max-aspect-ratio: 1/1) {
        .phone {
            flex-direction: column;
        }

        .rail {
            flex-flow: row wrap;
            align-items: center;
            padding: 5px 0;
        }
    }

    /* Too low for all the keys one above the other. */
    @container stage (height < 225px) and (min-aspect-ratio: 1/1) {
        .rail {
            display: grid;
            grid-template-columns: auto auto;
            align-content: center;
            align-items: center;
        }
    }
</style>
