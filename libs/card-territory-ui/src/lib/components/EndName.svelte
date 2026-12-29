<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'

    // A player named in the game's end, in the panel's own type: "You" for the viewer.
    let { playerId, capitalized = false }: { playerId: string; capitalized?: boolean } = $props()
</script>

<PlayerName
    {playerId}
    capitalization={capitalized ? 'capitalize' : 'none'}
    backgroundOpacity={0}
    additionalClasses="!px-0 !font-semibold"
/>
