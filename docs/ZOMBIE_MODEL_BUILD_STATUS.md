# Zombie Model Overhaul – Silhouette Rebuild (Pass 2)

This pass responds to the visual gap between the first procedural models and the supplied voxel build sheets. The first pass added detail, but retained too much of one upright humanoid mannequin. This pass changes the actual mass distribution, stance, proportions and silhouette of the archetypes.

## Reference rules applied

- Preserve the block-mesh construction language shown in the standard zombie build guide: distinct head, neck, torso, hip, upper/lower arms, hands, thighs, shins and feet.
- Keep joints visually separated. Avoid turning limbs into single long rectangular bars.
- Use silhouette first: a character should be recognisable from its outline before colour, face details or effects are considered.
- Keep regular enemies readable at gameplay distance and boss assemblies visibly larger and more complex.
- Keep secondary limbs, armour, tentacles, pods and growths named for later animation and damage routing.

## Pass 2 silhouette changes

| Archetype | Silhouette and construction pass |
|---|---|
| Walker | Base reference proportions refined: square head, separated limbs, long forearms, broad shoes and restrained clothing/blood panels. |
| Runner | Forward-leaning body, narrower torso, elongated legs and rear spine mass. |
| Lurker | Low crouched body, dropped head, lowered elongated arms and raised shoulder hump. |
| Climber | Forward climbing posture, extended arms, hand and foot claws, dorsal spikes. |
| Leaper | Enlarged rear-leg launch mass and forward-tilted torso. |
| Brute | Smaller head, broad torso, oversized shoulders, heavy arms and belly mass. |
| Juggernaut | Armour silhouette with broad chest, shoulder pauldrons, abdominal plates and oversized arms. |
| Crusher | Wider shoulder mantle and exceptionally heavy forearms/hammer fists. |
| Shielded | Reinforced armoured body silhouette behind the shield module. |
| Exploder | Enlarged two-stage abdominal swelling with distinct lower and upper masses. |
| Spitter | Hunched posture, lowered head and enlarged acid crop. |
| Disruptor | Narrow torso, tall dorsal signal spines and visible core. |
| Mutant | Expanded torso, shoulder mantle and bony back spines. |
| Blind | Wrapped face mass and raised hearing crest. |
| Fused | Second torso/head mass and an additional secondary arm. |
| Broodmother | Large suspended brood sac and six-part rear tentacle fan. |
| Tentacle Mutant | Five long segmented appendages with tapered hook tips and dorsal growths. |
| Darkling | Narrow body, compact head and tall dorsal silhouette. |
| Drowned | Waterlogged abdomen and hanging algae strands. |
| Burned | Charred chest plating and ember-like dorsal remnants. |
| Frostbitten | Tall ice-shard crest and angular shoulder crystals. |
| Toxic | Enlarged abdominal gland and shoulder blisters. |
| Excavated | Rock carapace and reinforced digging forearms. |
| The Abomination | Enlarged core, broad mantle, four additional arms (six total) and tall spine. |
| The Butcher | Heavy torso, apron bib and oversized cleaver blade assembly. |
| The Nest Mother | Broad nest carapace, exposed brood core, eight tentacles and six egg pods. |
| The Juggernaut Prime | Massive armoured torso, helmet, gauntlets, knee plates and exposed chest core. |
| The Hollow | Narrow elongated frame, exposed ribcage, long limbs and trailing appendages. |
| Child Screamer / Screamer | Existing head and hair treatment retained; their proportions remain distinct from the heavy archetypes. |

## Implementation notes

- New parts are attached under named silhouette roots and use rectangular-prism meshes to match the supplied guides.
- Main ragdoll anchors remain the existing head, torso, arms and legs. Extra limbs and tentacle assemblies are named but are not yet independent physics bodies.
- This is a silhouette-focused procedural pass, not a final texture/decal pass.
- Bosses still need a dedicated visual review for scale, floor contact and camera readability.
- The final visual match cannot be confirmed without running the game and comparing screenshots from the same camera angle as the reference sheets.

## Remaining work

1. Render all 30 models in the test facility and inspect front, side and three-quarter views.
2. Correct any clipping, overlapping parts, floor penetration and scale mismatches.
3. Replace any remaining generic anatomy with per-character block assemblies.
4. Add material variation, torn clothing, grime, blood decals and damage states.
5. Rig secondary arms, tentacles, pods and armour modules independently where the design requires it.
6. Measure triangle counts against the roster budgets after rendering.
