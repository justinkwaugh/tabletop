# 1848

`@tabletop/1848` is the deterministic logic package for 1848: Australia (GMT Games, 2021), by
Helmut Ohley and Leonhard Orgler. It depends on `@tabletop/18xx` and `@tabletop/common`; its Game
Client is `@tabletop/1848-ui`.

The privates are sold at falling prices; eight public companies borrow from a Bank of England the
players hold shares in; every colony border is a change of gauge that counts against a train's
range; the 2E Ghan runs to Alice Springs; and a company whose price reaches the left column goes
into receivership, its stations passing to the Bank of England. See
[the title design note](title-design.md) for the rulings followed and the family additions.

## Development

Run `pnpm --filter @tabletop/1848 build`, `check` and `test`. Whole-game sweeps take
`SWEEP=<seeds> pnpm exec vitest run src/fullGame.spec.ts`.
