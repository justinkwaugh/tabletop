# 1839 UI

`@tabletop/1839-ui` is the Svelte Game Client for 1839 (J C Lawrence), railways of the Netherlands.
It uses the logic in `@tabletop/1839` and the shared 18xx table from `@tabletop/18xx-ui`. The map is
the boardless presentation in the printed board's colors: blue, gray and red off-boards, gray towns
and the red barriers. The board view fits both stock markets above the west coast and the depot in
the sea below them.

`pnpm --filter @tabletop/1839-ui dev` serves the standalone harness on port 4286. Its scenarios are
written by `scripts/scenarios.build.spec.ts` from the logic package's seeded bot:
`pnpm exec vitest run --config scripts/vitest.config.ts`, after building `@tabletop/1839`.

The company logos in `src/lib/images/logos` follow the tokens in the designer's papers, and the
cover is the designer's box cover with its blank upper band shortened to the cover's proportions.
Both are from <https://kanga.nu/~claw/1839/>, CC BY-NC-SA 4.0.
