<script lang="ts">
    import ActionPanel from './ActionPanel.svelte'
    import { layDock } from './dock.js'

    // The step in progress, under a board that fills the screen.
    layDock()
</script>

<div class="dock"><ActionPanel /></div>

<style>
    .dock {
        container: game / inline-size;
        display: flex;
        flex-direction: column;
        color: var(--hc-on);
        background: var(--hc-room);
    }
</style>
