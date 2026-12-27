<script lang="ts">
    import WonderBoard from '../WonderBoard.svelte'
</script>

<div class="peek"><WonderBoard /></div>

<style>
    .peek {
        width: 186px;
        height: 88px;
        margin-left: auto;
        border: 2.5px solid var(--rb-ink);
        border-bottom: 0;
    }
</style>
