<script lang="ts">
    import Clock from '../ui/Clock.svelte'
</script>

<span><Clock size={20} /></span>

<style>
    span {
        position: absolute;
        top: -5px;
        left: -5px;
        display: flex;
    }
</style>
