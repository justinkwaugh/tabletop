<script lang="ts">
    // The slate band under a box's status line: what the turn asks for, then the player's cash.
    let { title, funds, cash }: { title: string; funds: string; cash: number } = $props()
</script>

<div class="band">
    <span class="title">{title}</span>
    <span class="funds">{funds} <b class="px">${cash}</b></span>
</div>

<style>
    .band {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 16px;
        min-height: 44px;
        padding: 8px 14px;
        background: #25303a;
        color: #e9eef2;
    }

    .title {
        font-size: 17px;
        font-weight: 700;
    }

    .funds {
        color: #b9c7d3;
        font-size: 14px;
    }

    .px {
        color: #e9eef2;
        font-family: 'LW Abril', Georgia, serif;
        font-size: 18px;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    @container lw-action (width < 56rem) {
        .band {
            min-height: 40px;
            padding: 8px 10px;
        }

        .title {
            font-size: 16px;
        }

        .funds {
            font-size: 13px;
        }

        .px {
            font-size: 17px;
        }
    }
</style>
