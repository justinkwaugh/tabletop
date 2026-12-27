# 18MEX UI

`@tabletop/18mex-ui` is the Svelte Game Client for 18MEX. It uses the logic in `@tabletop/18mex`
and the shared 18xx table from `@tabletop/18xx-ui`. The map is the boardless presentation: there
is no board artwork. Companies are drawn in their charters' colours with their logos. Mexico City
and Puebla print as one double hex, laid and highlighted as one piece. The NdM merger's offers and
the NdM president's choices appear in the action area.

`pnpm --filter @tabletop/18mex-ui dev` serves the standalone harness on port 4252.

The Pacific Railroad's logo is named `PAC`, the rulebook's initials. The cover sets the title over José María Velasco's
_Cañada de Metlac_ (1893, public domain); `tools/cover-art` renders it.
