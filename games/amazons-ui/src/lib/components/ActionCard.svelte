<script lang="ts">
    import ActionPanel from './ActionPanel.svelte'
</script>

<!-- A slab of the board's own pale stone. -->
<div class="action-card"><ActionPanel /></div>

<style>
    .action-card {
        margin: 0 8px 3px;
        border-radius: 8px;
        background: var(--amazons-slab);
        box-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.35),
            inset 0 1px 0 rgb(255 250 230 / 0.45),
            0 3px 0 #6d6350,
            0 4px 8px rgb(10 15 5 / 0.35);
    }
</style>
