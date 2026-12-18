# Zombie Model Overhaul – Build Status

This pass is model-focused and follows the supplied 30-character design bible and the individual voxel build sheets. The models are assembled from shared low-poly rectangular-prism geometry and material layers to preserve the Boxhead silhouette and remain inexpensive to render.

## Shared base construction

The standard rig now has a taller humanoid proportion, a separate shirt and trouser palette, a square head with jaw, recessed mouth, teeth, tongue, neck, pelvis, layered torn shirt, segmented-looking upper/lower limb blocks, square hands with fingers, oversized shoes and visible clothing/blood patches. Anatomical parts are named for later rigging and inspection.

Environmental variants retain the same primary body proportions and six-part ragdoll anchor layout, while changing their skin/clothing palettes and adding characteristic surface growths or debris.

## Model-by-model construction

| Character | Reference-driven model construction |
|---|---|
| Standard Zombie | Tall square-headed humanoid, pale torn shirt, dark trousers, separate pelvis/neck/jaw, open mouth, pale eyes, block fingers and large shoes. |
| Exploder | Standard base plus an enlarged faceted abdomen. The belly is a named `ExploderBellyWeakPoint` module with yellow-green infected tissue and a glowing core. Ragged shirt hem exposes the swelling. |
| Spitter | Hunched standard body, open jaw, named throat/acid-sac module, green growth patches and asymmetrical shoulder pustules. |
| Brute | Wide shoulders and chest, thick limbs, smaller head-to-body ratio and heavy fists/feet. Base outfit remains distinct from the armoured variants in the concept sheet. |
| Screamer | Slimmer frame, long block hair strips and an exaggerated open-mouth face. |
| Child Screamer | Reduced body and limb proportions, enlarged head and small chest accessory to establish a child silhouette. |
| Lurker | Low forward-crouched pose, elongated arms, lowered head and clawed hands. |
| Leaper | Heavy rear legs, larger feet and forward launch posture. |
| Disruptor | Narrow frame, angular purple infection/spine details and distinctive head ridges. |
| Runner | Lean forward-tilted body, narrower limbs, elongated legs and a compact head/torso silhouette. |
| Juggernaut | Enlarged torso, shoulders, forearms and fists with a compact head. |
| Crusher | Extra-wide shoulders, enlarged hammer-like forearms and heavy fists. |
| Shielded | Broad riot-shield assembly with a named root, raised rim and rear grip braces. |
| Mutant | Enlarged torso and asymmetrical bony/infected growths along shoulders and back. |
| Blind | Opaque layered blindfold/face covering and altered head silhouette. |
| Climber | Longer arms and legs with block-built claws on hands and feet. |
| Fused | Wider conjoined body, secondary head/neck mass and extra arm mass. |
| Broodmother | Enlarged abdomen with a named `BroodmotherSpawnSac` module, exposed sac core and hair/upper-body silhouette. |
| Darkling | Narrower dark silhouette, black eye centres with red rim treatment and back spines. |
| Tentacle Mutant | Five individually named segmented tentacle groups built from tapered rectangular segments. |
| Drowned | Standard rig with hanging algae strands, wet surface patches and cooler palette. |
| Burned | Standard rig with charred patches, darkened palette and ember-coloured accents. |
| Frostbitten | Standard rig with angular ice growths across the back and head. |
| Toxic | Standard rig with swollen chemical growths and green infected patches. |
| Excavated | Standard rig with stone/debris growths and reinforced digging forearms. |
| The Abomination | Boss-scale core, four additional named secondary arm assemblies (six arms total including the base pair), layered spine/back growth details and a broad torso. |
| The Butcher | Boss-scale body with an oversized named `ButcherCleaverWeapon` module on the right arm and layered chest protection. |
| The Nest Mother | Broad nest-like lower torso, six named segmented appendage groups and visible growth pods around the abdomen. |
| The Juggernaut Prime | Boss-scale layered metal armour assembly across torso, shoulders, arms and legs, plus exposed glowing chest/shoulder weak-point blocks. |
| The Hollow | Elongated limbs, exposed ribcage bars, named segmented spine, extended multi-finger hands, splayed toes and a narrow skull/jaw silhouette. |

## Modular component roots

The following components are named in the scene graph to support later animation, damage and physics work:
- `ExploderBellyWeakPoint`
- `SpitterThroatAndJawGrowth`
- `RiotShieldModule`
- `BroodmotherSpawnSac`
- `ButcherCleaverWeapon`
- `JuggernautPrimeArmorAssembly`
- `SecondaryArm_*` (Abomination)
- `SegmentedTentacle` (Tentacle Mutant and Nest Mother)
- `SegmentedSpine` (The Hollow)

The main head, jaw, torso core, arms and legs are also named.

## Scope and remaining work

- These are still procedural in-game block models, not imported sculpted/hand-authored GLB assets. They follow the supplied block construction guides but have not yet been visually reviewed in the running game.
- The main six ragdoll segments remain torso, head, two arms and two legs. Named submodules follow their parent segment; they are not yet independently damageable or simulated.
- Abomination secondary arms and tentacle groups are modular scene objects, but their attack animation and separate physics joints have not yet been implemented.
- The current mesh materials use flat colour blocks. A compact texture atlas/decal pass for shirt tears, blood, grime, skin mottling and boss material variation is still needed.
- Per-character animation poses and idle cycles need a visual pass after the silhouettes have been reviewed in the game.
- The supplied geometry budgets remain targets: 300–600 triangles for standard zombies, 300–900 for regular specials, 500–1,000 for large non-boss enemies and 3,000–7,000 for bosses. Actual triangle counts should be measured after the model pass is rendered.
