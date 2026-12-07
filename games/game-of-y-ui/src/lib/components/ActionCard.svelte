<script lang="ts">
    import ActionPanel from './ActionPanel.svelte'
</script>

<!-- A plank of the board's own wood. -->
<div class="action-card"><ActionPanel /></div>

<style>
    .action-card {
        margin: 0 8px 3px;
        border-radius: 8px;
        background: var(--y-wood) center / 900px auto;
        box-shadow:
            inset 0 0 0 1px rgb(110 70 25 / 0.35),
            inset 0 1px 0 rgb(255 240 210 / 0.5),
            0 3px 0 #b7843f,
            0 4px 8px rgb(60 40 20 / 0.28);
    }
</style>
