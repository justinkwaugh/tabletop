<script lang="ts">
    let { color }: { color: string } = $props()
</script>

<span class="route-color" style:background={color} aria-hidden="true"></span>

<style>
    .route-color {
        flex-shrink: 0;
        width: 5px;
        height: 14px;
        border-radius: 2px;
    }
</style>
