<script lang="ts">
    import { CardFrame, CardImage } from '@tabletop/card-games-ui'
    import { ClassicCardBack } from '$lib/images/classicCards.generated.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardShape } from '$lib/utils/cardStyle.js'

    // Every pack shares one drawn back, navy filigree, standing in the chosen pack's proportion so
    // a card keeps its size as it turns over.
    const gameSession = getGameSession()
</script>

<CardFrame label="Face-down card" tooltip={false} shape={cardShape(gameSession.cardStyle)}>
    <CardImage art={ClassicCardBack} name="" />
</CardFrame>
