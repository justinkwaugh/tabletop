<script lang="ts">
    import { SAINT_NAMES, type Saint } from '@tabletop/antiquity'
    import SaintEmblem from './SaintEmblem.svelte'

    let { saint }: { saint: Saint } = $props()
</script>

<span><SaintEmblem {saint} size={20} /><b>{SAINT_NAMES[saint]}</b></span>

<style>
    span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        vertical-align: bottom;
        white-space: nowrap;
    }
</style>
