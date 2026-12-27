<script lang="ts">
    import ActionPanel from '../ActionPanel.svelte'
</script>

<div class="ask"><ActionPanel /></div>

<style>
    .ask {
        container: dock / inline-size;
        grid-area: ask;
        min-height: 0;
        border-bottom: 1px solid #17120d;
    }

    @media (height < 480px) and (orientation: landscape) {
        .ask {
            overflow-y: auto;
            border-bottom: 0;
        }
    }
</style>
