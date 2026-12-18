# Zombie Roster and Test Facility

This document records how the roster from the supplied **Zombie Game – Enemy Roster & Boss Design Bible** is represented in the project. The accompanying visual references are voxel/block-model build sheets; the current implementation uses lightweight Three.js blockout meshes that follow their shared visual language.

## Roster and bay order

The test facility has 30 individual bays arranged in a five-column by six-row grid. Each bay pre-spawns one specimen at session start. Selecting a bay teleports the player to it and activates that specimen's AI focus. The panel can filter the roster by family.

| Bay | Enemy | Family | Visual direction / identity |
|---:|---|---|---|
| 01 | Standard Zombie | Basic | Shared boxy humanoid base: square head/jaw, block torso, separated limbs, oversized feet, forward-hanging arms and worn clothing. |
| 02 | Exploder | Special | Swollen abdomen with infected/emissive patches. |
| 03 | Spitter | Special | Hunched body, enlarged throat, damaged jaw and shoulder pustules. |
| 04 | Screamer | Special | Thin adult silhouette, long blocky hair and open scream mouth. |
| 05 | Child Screamer | Special | Child proportions, larger head, hair and a small chest accessory for the optional toy. |
| 06 | Lurker | Special | Low, emaciated corpse-like stance with long arms and lowered head. |
| 07 | Leaper | Special | Lean frame, powerful extended legs, oversized feet and launch-ready posture. |
| 08 | Disruptor | Special | Thin elongated frame with purple emissive crack details. |
| 09 | Runner | Basic | Narrow torso, slimmer limbs and forward-leaning agile silhouette. |
| 10 | Brute | Heavy | Broad chest, heavy shoulders and optional modular armour plates. |
| 11 | Juggernaut | Heavy | Wide, armoured charge silhouette with oversized forearms and shoulders. |
| 12 | Crusher | Heavy | Very bulky shoulders and enlarged forearms/fists for the ground-slam identity. |
| 13 | Shielded | Heavy | Broad front-facing shield plate attached to the torso rig. |
| 14 | Mutant | Heavy | Regenerative mutation with blocky bone-like shoulder/back growths. |
| 15 | Blind | Special | Eye covering and sensory-led identity. |
| 16 | Climber | Special | Longer arms and visible block claws for wall/ceiling traversal. |
| 17 | Fused | Special | Conjoined silhouette with an additional head and limb mass. |
| 18 | Broodmother | Special | Enlarged abdomen and distinct hair/upper-body silhouette. |
| 19 | Darkling | Special | Glossy black eye centres with a red luminous rim and dark infection accents. |
| 20 | Tentacle Mutant | Special | Four block-segmented back appendages in this first visual pass. |
| 21 | Drowned | Environmental | Standard rig with wet/algae-like surface pieces. |
| 22 | Burned | Environmental | Standard rig with charred and ember-like patches. |
| 23 | Frozen / Frostbitten | Environmental | Standard rig with angular frost/ice growths. |
| 24 | Toxic | Environmental | Standard rig with leaking infected growths and green patches. |
| 25 | Excavated | Environmental | Standard rig with dirt/rock debris and a digging-tool detail. |
| 26 | The Abomination | Boss | Oversized multi-arm torso silhouette. |
| 27 | The Butcher | Boss | Heavy weapon arm with a large block blade. |
| 28 | The Nest Mother | Boss | Enlarged lower nest mass and visible growth pods. |
| 29 | The Juggernaut Prime | Boss | Oversized armour plates and enlarged arms. |
| 30 | The Hollow | Boss | Elongated limbs, narrow body, extended jaw and claws. |

## Shared technical approach

- The roster is data-driven in `src/data/enemies.json`; each entry has a stable ID, family, prototype combat stats, colours, proportions, mass/knockback values, rewards, unlock wave and a behaviour summary.
- `src/data/TestRoster.ts` is the single source for test bay order and grid coordinates.
- Environmental variants reuse the standard humanoid proportions and the shared ragdoll body. Their differences are represented as materials and attached details.
- Special variants use the shared base with additional silhouette pieces. The current extras are blockout details parented to torso, head or limb segments so they follow the relevant body part in the common ragdoll.
- Bosses use scaled base proportions plus additional visual masses. Their extra arms, armour plates, pods, and weapon details are not yet independent damageable or independently simulated body parts.
- The current shared death ragdoll uses the existing torso, head, two arms and two legs as its six primary segments. It also logs ragdoll samples through the existing test session logger.

## Behaviour implementation status

The behaviour summaries shown in the test panel are **design targets from the supplied bible**, not claims that every mechanic is already active.

| Behaviour family | Current status |
|---|---|
| Standard zombie | Existing basic chase/melee behaviour. Coordinated horde piling / zombie-ladder formation remains future work. |
| Exploder | Existing special contact/death detonation handling; the full approach, warning wind-up, belly weak point and residue behaviour remain future work. |
| Other special zombies | Spawn and use the common current chase/melee AI. Their individual attacks, sensory systems, light responses, ambush states, spawns, ranged attacks and traversal mechanics remain future work. |
| Environmental variants | Use the shared humanoid model/ragdoll baseline. Water, fire, cold, poison-cloud and dig/ambush interactions remain future work. |
| Bosses | Can be selected, spawned, fought and inspected in the facility using their prototype scale/stats and shared ragdoll baseline. Boss phases, modular weak points, independent limb/pod/armour health and bespoke attacks remain future work. |

## Ragdoll and damage roadmap

The goal is to keep a single reliable physics foundation for the roster while allowing class-specific body parts to be added where the design requires them.

1. Preserve the shared six-segment ragdoll as the baseline for ordinary humanoids.
2. Add named, independently damageable components for design-critical parts: Exploder abdomen, Spitter jaw/throat, Shielded shield, Broodmother spawn sac, Juggernaut Prime armour plates, Abomination arms, Butcher weapon arm, Nest Mother growth pods/core, and Hollow limbs.
3. Register each detached component with the same physics/diagnostic system instead of building a separate death system for every enemy.
4. Add purpose-built animations and AI states only after each silhouette can be inspected reliably in its bay.
5. Keep effects such as acid, fire, poison clouds, frost trails, tentacle projectiles and boss shockwaves as separate game objects/effects rather than baking them into character geometry.

## Prototype tuning note

The values in `src/data/enemies.json` are starting prototypes. Only the original four archetypes had pre-existing combat tuning. New archetype values are initial placeholders to make each specimen spawnable and distinguishable in the test facility; they need playtesting and balancing before being added to normal wave progression.

The standard survival `NormalMode` spawner is intentionally unchanged in this branch. This keeps unfinished behaviours and prototype stats out of ordinary campaign waves while the models and ragdolls are being developed.
