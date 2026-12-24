# Brackenreach character graphics

The game builds one character rig for live WebGL play and Unreal Engine 5 art review. Both views use the character’s face, body, and equipment placements. Unreal Editor uses its native materials, lights, and orthographic cameras to inspect the exported pose. The illustrated Canvas view is available in the browser.

## Shape guide

Aim for a hand-carved figure with a painted finish. Check the silhouette in flat light before adding decoration. Keep the brow and upper eyelid darker than the lower lid, the cheek broad and unbroken, and the underside of the chin distinct from the neck. Use the lightest accent sparingly for eyes, polished edges and hair ribbons. Use the character’s own skin and cloth colors in shadow.

| Study | Face on | Three quarters | Profile |
| --- | --- | --- | --- |
| Human, adult | Plain cropped hair and a neutral face | Keep a slope from brow to nose, with a soft transition at the cheek | The bridge, lip and chin read as three separate planes |
| Gold Dragonborn | Sloping brow, two nostrils and a broad jaw | The near cheek joins the wedge of the snout | The nose projects beyond the lower jaw. Keep the eye visible above the bridge |
| Elf, adult | Tapered chin and lifted outer lids | Show where the ear joins the temple | The point of the ear sweeps back from the jaw hinge |

Measure height on the standing figure from sole to crown, excluding hats and hair. Aim for six to seven head lengths on a balanced human adult. A child has a larger head relative to the rib cage and shorter limbs. Keep the orbit at about half skull height. Leave room for the neck between the chin and collar. Keep relaxed hands near the upper thigh and a visible bend at a working elbow. Inspect the fingers, grip and point of the elbow together.

Review the three studies in the same light at 0°, 40° and 90°, then turn each around with gear. Check both the small campaign portrait and the full figure. The illustrations guide the shapes. Only captures of the running renderer represent gameplay.

## Ancestry and jaw checks

The Tabletop picker groups the 107 entries in `brackenreach/character.py` by origin. The exact ID is stored in the existing race field. Keep the renderer’s origin lookup in step with the catalog. Branches share the base skeleton and bonuses. In the full-body view, hooves replace shoes on hoofed forms, and shells and four-legged bodies take priority over a trailing cloak. Inventory choices remain on the character.

The jaw, underside, nape and throat form one indexed skin surface. Keep the final neck rings inside the shoulder volume. For a new snout, check the widest distance between adjacent rings and inspect a long face at elder age before adjusting the spacing. Compare the same head without hair at 0, 45, 90 and 180 degrees. Confirm that the shaded edge under the jaw stays on the skin as the chin turns away.

### Facial structure

The 3D head is a shared topology with original regional controls. The game deforms the face directly, using separate controls for identity and expression. In `static/character-mesh-head.js`, `skulls` sets the neutral proportions, `lineageKeys` adjusts the family, and `crania` replaces the human mid-face and lower jaw sections for sixteen creature forms. The draconic cage has its own geometry. A glasses frame follows the orbital spacing and the cheek pads follow the final snout. Color and equipment stay outside the identity calculation.

To compare two shapes, set the same age, oval face, straight nose and balanced build. Inspect the indexed skin alone under one light. Compare the distance between eye sockets, the brow in profile, the cheek below the outer eye, the angle of the jaw and the curve back to the throat. Then put the remaining parts back and inspect both sides. Distinct vertex positions can still look alike at small sizes.

| Reference | What to inspect in Brackenreach |
| --- | --- |
| Nyl’s public notes on facial controls, retargeting and material separation | Fit eyelids, markings and frames to the new sockets after a proportion change. Check that changing the coat color leaves these locations alone. |
| [Blender shape keys](https://docs.blender.org/manual/en/5.0/animation/shape_keys/shape_keys_panel.html) and [corrective smoothing](https://docs.blender.org/manual/en/4.4/modeling/modifiers/deform/corrective_smooth.html) | Preserve vertex correspondence within one character and limit smoothing near the nasal tip and eyelids. |
| Animal Diversity Web on [cats](https://animaldiversity.org/accounts/Felidae/), [canids](https://animaldiversity.org/accounts/Canidae/) and [rabbits](https://animaldiversity.org/accounts/Leporidae/) | Compare the muzzle length, cheek width and orbital placement without the ear silhouette. |
| [Cornell raptor anatomy](https://alumni.cornell.edu/wp-content/uploads/2026/07/CAU_Lecture1_Raptor-Definition-Groups-Anatomy.pdf#page=62) and [San Diego Zoo elephant anatomy](https://animals.sandiegozoo.org/animals/elephant) | Check the beak-to-orbit relationship, the base of the trunk and the position of the tusks. |

## Phase II fitting and expression checks

1. **Clothing.** Compare the portrait and full body. Inspect the sleeve returns, the collar over the throat, the cape lining, the belt, and both ends of the shoulder strap. Check a narrow and broad build in profile. The garment sections follow the same torso and limb measurements as the body. Mail uses curved raised links. Plate uses overlapping sections with a separate breastplate and shoulder guards. These surfaces have no cloth physics.
2. **Face.** Open **Appearance → Sculpt the face**. Each control has eleven positions. The center (`step-5`) preserves the base face when loading an older character. Try a different jaw, cheek, bridge, eye spacing, lip or muzzle pad, and visible age. Turn through a profile and check the lower jaw against the throat. Reset proportions and compare the same character. Facial aging changes appearance only. Campaign age remains in the profile.
3. **Expression.** Preview neutral, skeptical, amused, concerned and curious in the builder. The WebGL stage changes the eyelids, gaze, brows and mouth using separate motion data. Journal reactions use the current speaker’s position, roll result, question marks and a small set of words. The expression preview is temporary. With reduced motion enabled, check that the face stays still between manual changes.
4. **Hair and headwear.** Compare loose hair with the fitted versions under a hood, hat and helmet. Inspect both temples, the braid tips and the rim around each horn or projecting ear. Try child, adult and elder profiles before changing color. Mantles, raised lapels and large shoulder pieces still need close inspection in three-quarter views.

The illustrated fallback keeps the earlier appearance system. Unreal review meshes capture the selected facial proportions in a static pose. Use the live WebGL stage to judge timing. The Blender study stores paired shape keys and expression controls for editing. It does not ship with the game.

## Matching a drawing in three dimensions

Begin with an adult and the standard haircut for each ancestry, without jewelry or headgear. Keep the camera, light, and pose fixed. Rotate through the profile to the back and inspect the jaw, underside of the chin, neck and collar as a single silhouette. Then check the other ages, face shapes and equipment.

- [Blender Studio’s head study](https://studio.blender.org/training/stylized-character-workflow/5d3a1fe14980f083715e410f/) and [aging study](https://studio.blender.org/training/realistic-human-research/wrinkles-aging/) guide the brow, cheeks and jaw. Change the underlying volume first. Short crease strips should sit on the cheek even at profile.
- [Creating facial shapes](https://studio.blender.org/training/realistic-human-research/creating-facial-shapes/) and the [shape key panel](https://docs.blender.org/manual/en/5.0/animation/shape_keys/shape_keys_panel.html) guide the independent nose, age and elven keys. Check their combinations with all five nose settings. The Dragonborn has a separate muzzle and orbital shelf.
- [Hair topology](https://studio.blender.org/training/stylized-character-workflow/9-hair-retopology/) and [curve profiles](https://docs.blender.org/manual/en/4.3/modeling/curves/properties/geometry.html) inform the tapered locks. Each guide carries position and radius. Highlights wrap around a solid cross-section. Inspect the nape from the back and the braid ties in profile.
- Compare the game and editor at identical angles. The [subdivision modifier](https://docs.blender.org/manual/en/4.2/modeling/modifiers/generate/subdivision_surface.html) defines the surface. Lighting and outlines are renderer specific. A separately lit Blender render is useful for seeing intersections.

## Rebuild the head studies

Use the standalone Python module from [Blender](https://pypi.org/project/bpy/) in a dedicated Python 3.11 environment. The Blender script runs in its own process. Use the script as the source of truth, since edits to the inspection file do not flow back automatically.

```powershell
python -m pip install "bpy==4.5.18" "numpy<2"
python -B graphics/sculpt.py --blend
```

The command checks the embedded samples and writes an editable study to `.runtime/rig-study/Brackenreach.blend`. Change the section guides in [sculpt.py](../graphics/sculpt.py), run it with `--write` to update the sampled arrays, then run without options to check the result. Blender is unnecessary for play or installation.

The arm solver uses fixed lengths relative to stature and chooses the elbow plane from the grip. Both views bake the resulting pose. A GLB is a static snapshot. Check an empty hand, a raised hand in workwear, a rapier, a two-piece shield grip and a grounded staff. Inspect a robe over the forward shin and a side view of the mail.

## Where to make a change

| Area | Game source | What to preserve in the Unreal stage |
| --- | --- | --- |
| Skull, face, hair, and headwear | [Character head](../static/character-mesh-head.js) | A skull shell with shaped rings and features attached to its surface. The same head node carries ears, horns, hair, and headwear. |
| Body, clothing, and equipment | [Character body](../static/character-mesh-body.js) | A body built around joints and attachment points. The head, props, and back-mounted equipment move with the body. |
| Geometry and projection | [Character mesh](../static/character-mesh.js) | An indexed mesh assembled from shells, rings, panels, and other shapes. The renderer combines their local positions, rotations, scales, and normals. |
| Lighting and turntable | [Character stage](../static/character-stage.js) | An orthographic camera in a viewport with a warm key, a cool rim, and material-specific shading. |
| Preview controls and fallback | [Character builder](../static/character-builder.js), [illustrated portraits](../static/portrait-renderer.js) | The browser selects the display path and maintains the preview controls. The Canvas renderer uses the same character choices for its illustrated portrait and tabletop loadout. |
| Appearance and gear data | [Character catalog](../brackenreach/character.py) | The hero supplies `visual`, `equipment`, and `grounded`. Use `profile.life_stage` as the age fallback for older records. The catalog defines the IDs, display names, and available combinations. |

### Match geometry before matching color

- The game uses metres, Y up, and a face looking toward positive Z. The binary glTF carries that right-handed space. The studio checks the imported mesh bounds and places the camera using Unreal’s centimetres and Z-up coordinates. Inspect an asymmetric hair part or a shield before changing the conversion. [Unreal coordinate system](https://dev.epicgames.com/documentation/en-us/unreal-engine/coordinate-system-and-spaces-in-unreal-engine) · [glTF coordinate system](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#coordinate-system-and-units)
- Two levels of Catmull-Clark subdivision produce 101 horizontal sections on the human head and 93 on the draconic head. The exporter follows edges between the midline and the back of the skull. Every row holds a height, then 57 X and 57 depth coordinates in hundred-thousandths of a local unit. The temple sits at column 40. Rear loops use every other sample. The other half mirrors these points before the asymmetrical nose deformation. Runtime shell rings are `[height, halfWidth, frontDepth, backDepth]` in height order. The face uses `pin()` to put the eyebrows, eyes, and mouth on that curved surface. When a face shape changes, update the contour and inspect its pins together. Check the front and side, where lifted features are easier to see. [Blender shape keys](https://docs.blender.org/manual/en/5.0/animation/shape_keys/introduction.html) · [Disney’s facial rigging paper](https://media.disneyanimation.com/uploads/production/publication_asset/97/asset/facial.pdf)
- Review the iron helm in both the studio and the game. Start with a plum Half-Orc so any skin showing through the visor or dome is easy to spot. Check both sides and the back, where braids and locs tuck under the rim.
- The Wayfarer’s hood joins the cloth at the back to the face opening. Turn a round, moss-scaled Dragonborn from the front to the back. The opening should preserve the eyes and snout, and the cloth should cover the scalp.
- Braids follow a guide curve from the head and narrow toward the ends. Review the roots at the temple or under the headwear and the silhouette beside the cheek and shoulder. Check the dark and light hair colors at portrait size to see whether individual strands remain readable. [Art Directing Asha’s Braids in Disney’s Wish](https://disneyanimation.com/publications/art-directing-asha-s-braids-in-disney-s-wish/)
- Both stages use an orthographic camera. The native Unreal material reads the original pigments and surface normals to paint cheek and nose planes, cloth, metal, and gems under the selected lighting preset. A short camera depth range keeps the fine layers of the eyes distinct. Compare silhouette, shading planes, and gear placement in both views. [Unreal orthographic cameras](https://dev.epicgames.com/documentation/en-us/unreal-engine/orthographic-camera-in-unreal-engine) · [Khronos WebGL 2](https://registry.khronos.org/webgl/specs/latest/2.0/)

## Open the Unreal character studio

Install Unreal Engine 5 with Epic Games Launcher. The studio was tested on Windows with Unreal Editor 5.8.4 using Epic’s Python Editor Script and Interchange plugins. Install Node.js 18.3 or later for the mesh exporter. Run the following from the source checkout. [Epic installation guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/install-unreal-engine) · [Scripting the Unreal Editor](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python)

```powershell
python -B -m graphics.studio
```

On Windows you can also double-click [Open Unreal Studio](../graphics/Open%20Unreal%20Studio.cmd). The launcher opens the game in your browser and a private working project in Unreal Editor. Change your appearance or gear, start a story, advance a Life Paths birthday, or load a slot. Each completed edit produces two native mesh imports, one for the portrait and one for the full body. The game stays responsive during import. Source-checkout studio campaigns persist under `.runtime/unreal-session/`. Closing the studio removes the temporary meshes. Supply `--editor` for a custom engine location. For the local model use an existing installation or pass `--runtime` with its storyteller directory. Use `--built-in` for built-in narration.

In a studio session, expand **Unreal camera** beneath a game portrait to see the editor’s square capture. Switch to **Full body** or **Loadout** for the second camera. Each image belongs to one appearance and revision. When an edit is waiting for Unreal, the panel shows its status and the interactive game portrait stays available.

In Unreal Editor, open the **Brackenreach** menu to switch between **Portrait** and **Full body**. Choose **Side view** to check the nose, jaw, and weapon grip. Choose **Back view** to check the hair under a hat, cloak, and quiver. **Three-quarter view** restores the original angle.

The studio redraws a stationary character when you move the camera or change the look. If the asset drawer covers the figure after an import, press **Ctrl+Space** to tuck it away. To give Qwen more graphics memory, close the **Unreal Editor window** and keep the launcher open. You can take the next turn in the same browser tab. The game switches back to its interactive character view and keeps your storyteller and save open. Close the launcher when you have finished playing.

For the installed Windows game, select **Add the Unreal Studio shortcut** during setup. Close the regular game, then start **Brackenreach (Unreal Studio)**. This edition uses the installed game’s six slots and existing storyteller. Install UE5 and Node.js separately to use the shortcut.

The exchange contains posed geometry, normals, materials, attachment locations, and camera framing. Shape and pose changes are evaluated by the game before export. The result is a pair of static meshes. Character names, free-text descriptions, journals, and model files stay out of them. The player installer runs independently of the editor.

For repeatable art review, export a fictional character and open the [studio project](../graphics/unreal/BrackenreachStudio.uproject).

```powershell
node graphics/exchange/export-character.js --fixture human --pair .runtime/unreal-exchange/human
```

In the editor’s Output Log run `py import portrait_studio as studio; studio.build()`. Switch cameras with `py studio.view('loadout')`. Take a native square with `py studio.capture('loadout', 1024)`, or use size 152 to compare at journal scale. Captures go beneath the project’s Saved/Screenshots directory. The other fixtures are `dragonborn` and `elf`. To inspect the exchange without the editor, use `python -B -m graphics.studio --exchange-only --built-in` and open the printed directory during the session.

## Reproduce a comparison

Run `python -B -m quality.portrait_study` from the source checkout, then open the generated `.runtime/portrait-study/index.html` in a browser. It uses the game’s character builder and assets to show four same-palette faces at ages 17, 36, and 75. Each portrait occupies a 152-pixel square. Compare bare heads, storm hats and hoods, turn the heads, or switch between robes and mail. Choose **Try a blind match** to match a teen to their older self with the names hidden. For the illustrated renderer, append `?renderer=illustrated` to the file URL. The study uses fictional characters and runs offline.

Start the browser game with a separate review database from the project folder. This also lets you review art without starting the downloaded storyteller. Use **New Game** and an empty slot to make one of the characters below. To review an existing save, close the game first, then launch against a copy of its database and load the same slot in each build.

```powershell
python -B -m brackenreach.app --open --db data/graphics-review.sqlite3
```

Use the Appearance and Equipment controls for a quick visual pass. For scripted comparisons, make the resolved hero with `brackenreach.character.build(name, choices, mode=...)` and pass the same `visual` and `equipment` records to both renderers. Record equipment IDs as well as names. The reed rapier and an iron short sword share a broad appearance category and need distinct grips and guards.

| Character to make | Outfit and equipment to compare | Look for |
| --- | --- | --- |
| Adult broad azure Dragonborn, round face, shaved | Council plate, oath hammer, watch shield, Warden mantle, iron greaves | Snout profile, arms and hands, layered armor, and side silhouette. Switch to the Wayfarer’s hood for a second capture. |
| Adult slender deep-skinned Elf, long face, copper braids, spectacles | Storm hat, indigo travel robes, fog shawl, ashwood staff | Eyes through spectacles, warm shadows on deep skin, hatband continuity, and braids behind the brim. |
| Elder stout porcelain-skinned Dwarf, square face, silver locs | Iron helm, riveted river mail, reed rapier, copper buckler | Iris clearance, hair through the guard, mail rings versus plate, and contact between the rapier and the hand. |
| Teen broad Half-Orc, heart face, undercut, woodland clothes | Sun circlet, willow bow, waxed quiver, Mire cloak | Tusk and lip alignment, bowstring behind the hand, and the quiver seated against the back. |
| Grounded human child, deep skin, curls, burgundy streetwear | Clothing only | The same face, age, and outfit from the portrait to the full-body view. |

1. Keep the character record, outfit, viewport crop, and renderer version with the captures. Take a PNG of the same square character stage in **Portrait** and **Loadout** or **Full body**. Check the builder and the campaign character card as well.
2. Use **Reset angle** for the default **−19°** yaw. The rotation controls move in 30° increments. Use three right turns for **71°**, three left turns from reset for **−109°**, and six right turns from reset for **161°**. Inspect the full orbit when an attachment disappears or shows through another surface.
3. In Unreal, compare the same exported portrait and loadout in the studio cameras. Their widths and look targets come from the mesh snapshot. Use the same outfit, light, pose, and square image size for before-and-after captures. Check the lit cheek and the hair part to confirm the camera side.

## Visual priorities

- **Faces first.** Shape the brow ridge, eyelids, cheeks, and jaw before increasing surface detail. Keep the eyelids close to the eye surface from both sides. Recheck the neck, jaw, collar, and ears as connected forms on short and long faces. Use deliberate contour changes for age. A facial highlight should be legible across deep, porcelain, and fantasy skin tones. Keep outlines and pigment shifts out of the eyes and nose, and inspect the snout and mouth plane on draconic faces. [Disney’s facial rigging paper](https://media.disneyanimation.com/uploads/production/publication_asset/97/asset/facial.pdf) · [Valve’s illustrative rendering paper](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf)
- **Tailor clothes to the body.** Review sleeve cuffs and footwear against their joints across child, adult, slender, and broad proportions. Give the largest folds a silhouette, then add material details such as mail rings, mantle piping, and coat seams. Follow the same shoulder, chest, and wrist attachment points so those details stay seated through the orbit. Check thin layers against adjacent surfaces to catch depth flicker. [Blender bone structure](https://docs.blender.org/manual/en/latest/animation/armatures/bones/structure.html) · [Character stylization in Disney’s *Wish*](https://cdn.disneyanimation.com/uploads/publications/WishCharStylization_sig2024_talk.pdf)
- **Check equipment by how it is held.** At front, side, and back angles, the hand should close around the grip, the shield should sit against the arm, and the string and quiver should appear behind the appropriate parts of the body. Start with those attachment points when adjusting the prop’s size or rotation.
- **Keep material choices readable in both views.** Matte fabric needs broad value changes, metal benefits from a deliberate narrow glint, and gem accents can be brighter. Review the small version beside the conversation before adding detail that only reads in a reference capture. [Godot standard materials](https://docs.godotengine.org/en/4.6/tutorials/3d/standard_material_3d.html) · [Valve’s illustrative rendering paper](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf)

## Verification before sharing an update

| Check | What should pass |
| --- | --- |
| Head geometry | Exercise each base ancestry and its lineages, six face shapes, four life stages, eleven hairstyles, and six headwear choices. Cycle the skin palette, eye colors, face detail, and accessories. Require finite positions and normals, valid triangle indices, and stable attachment points. Visually inspect the fixture faces at left, front, and right angles for clipping and lifted features. |
| Body and equipment | Exercise all four builds with each ancestry and life stage. Cycle each armor, cloak, footwear, weapon, and offhand form. Compare both views and rotate the loadout. Verify that switching appearance changes its geometry while the active view and rotation stay usable. Baseline grip positions against the hand joints and check contact at the wrist or shoulder. |
| Saved character | Load a campaign created before the art change, then compare its choices and both views after restarting. Check any saved record with missing optional visual fields. Confirm that an equipment update reflects on the character card and preserves the journal. |
| Stage fallback | Check `data-renderer` on `.character-art` in the browser inspector. A working WebGL stage reports `mesh` and offers rotation. In a test browser without WebGL, `illustrated` should show the Canvas portrait and tabletop loadout, with rotation hidden. The final `paper` view covers cases where Canvas drawing is unavailable. Use a test harness against the WebGL context to simulate loss and restoration. After restoration, the mounted preview should return to its selected view and angle. |
| Input and sizing | At normal size and on a narrow window, tab to the rotate buttons and activate them with Enter or Space. Test a pointer drag, release outside the stage, view switch, and reset. Check that reduced motion leaves the user’s manual controls available and any optional motion suppressed. |
| Performance | Record mesh build time separately from repeated draws and measure updates with the same fixture. Rotate both views and change several traits in succession. Keep frame timing and memory usage beside the baseline, especially when adding hair strands, mail rings, or high-resolution geometry. |

Use the built-in unit tests for character and save compatibility. Run the geometry and visual checks above separately. [WebGL context-loss testing](https://registry.khronos.org/webgl/extensions/WEBGL_lose_context/) · [W3C reduced-motion guidance](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)

```powershell
python -B -m unittest quality.characters quality.character_profiles quality.portrait_descriptions quality.save_slots
```

When reporting a visual regression, attach before and after images from the same angle, record the build or commit, view, renderer, selected appearance and equipment, and the exact step that exposes it. For a rig issue, circle the affected socket or edge on a copy. Include a synthetic character recipe so other people can reproduce the result from a fresh slot.

[Project credits and research attributions](../CREDITS.md)
