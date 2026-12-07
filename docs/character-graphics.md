# Brackenreach character graphics

The browser renders Godot-derived character geometry in WebGL. Portrait and Loadout use the same head, body, and equipment placements. Compare a fresh and a saved character in both views before changing the rig, then check the same angles after the change. A local Godot scene can be used for side-by-side art review. The browser game and the steps below work from this repository.

## Where to make a change

| Area | Browser source | Godot prototype equivalent |
| --- | --- | --- |
| Skull, face, hair, and headwear | [Character head](../static/character-mesh-head.js) | A skull shell with shaped rings and features attached to its surface. The same head node carries ears, horns, hair, and headwear. |
| Body, clothing, and equipment | [Character body](../static/character-mesh-body.js) | A body built around joints and attachment points. The head, props, and back-mounted equipment move with the body. |
| Geometry and projection | [Character mesh](../static/character-mesh.js) | An indexed mesh assembled from shells, rings, panels, and other shapes. The renderer combines their local positions, rotations, scales, and normals. |
| Lighting and turntable | [Character stage](../static/character-stage.js) | An orthographic camera in a viewport with a warm key, a cool rim, and material-specific shading. |
| Preview controls and fallback | [Character builder](../static/character-builder.js), [illustrated portraits](../static/portrait-renderer.js) | The browser selects the display path and maintains the preview controls. The Canvas renderer uses the same character choices for its illustrated portrait and tabletop loadout. |
| Appearance and gear data | [Character catalog](../brackenreach/character.py) | The hero supplies `visual`, `equipment`, and `grounded`. Use `profile.life_stage` as the age fallback for older records. The catalog defines the IDs, display names, and available combinations. |

### Match geometry before matching color

- In the head and body recipes, X is horizontal, Y is up, and the face points toward positive Z. A Godot camera at positive Z looks toward the character. The head rotates with its body parent. Keep coordinates local to their attachment point until the renderer applies the parent transform. [Godot’s 3D coordinate system](https://docs.godotengine.org/en/4.7/tutorials/3d/introduction_to_3d.html)
- Skull shell rings are `[height, halfWidth, frontDepth, backDepth]`, in height order. The face uses `pin()` to put the eyebrows, eyes, and mouth on that curved surface. When a face shape changes, update the contour and inspect its pins together. Check the front and side, where lifted features are easier to see. [Blender shape keys](https://docs.blender.org/manual/en/5.0/animation/shape_keys/introduction.html) · [Disney’s facial rigging paper](https://media.disneyanimation.com/uploads/production/publication_asset/97/asset/facial.pdf)
- The iron helm’s dome follows the upper skull. Review the clearance where it meets the visor and above the brow in Godot and the browser. Start with a plum Half-Orc in an iron helm so any visible skin against the steel is easy to spot. Check both sides and the back, where the upper sections of long hair, braids, and locs should tuck under the rim. [Godot indexed meshes](https://docs.godotengine.org/en/4.7/tutorials/3d/procedural_geometry/arraymesh.html)
- The Wayfarer’s hood joins the cloth around the back of the head to the face opening. Review the rim from the default angle, both sides, and the back. Start with a round, moss-scaled Dragonborn with the hood equipped. Confirm the eyes and snout are visible from the front and that the cloth covers the scalp as the character turns. [Godot indexed meshes](https://docs.godotengine.org/en/4.7/tutorials/3d/procedural_geometry/arraymesh.html)
- Braids follow a guide curve from the head and narrow toward the ends. Review the roots at the temple or under the headwear and the silhouette beside the cheek and shoulder. Check the dark and light hair colors at portrait size to see whether individual strands remain readable. [Art Directing Asha’s Braids in Disney’s Wish](https://disneyanimation.com/publications/art-directing-asha-s-braids-in-disney-s-wish/)
- The Godot prototype used toon diffuse and specular shading for matte, metal, and gem materials. The browser uses a shader approximation of the warm key and cool rim, an unlit finish for small details, and a silhouette pass for selected meshes. CSS supplies the background. Compare the large light and dark planes first. Compare exact colors on the same renderer and device with matching lighting and exposure. [Godot spatial shaders](https://docs.godotengine.org/en/4.7/tutorials/shaders/shader_reference/spatial_shader.html) · [Khronos WebGL 2](https://registry.khronos.org/webgl/specs/2.0.0/)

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
3. For a Godot comparison scene, use a square `SubViewport` and an orthogonal `Camera3D` with height kept fixed. Apply the chosen yaw to the parent character node. Use `portrait_y` or `full_y` from the mesh’s framing values as the camera target. Put the camera five units in front of the target and raise it by `0.14` for the portrait or `0.48` for the loadout. Set `Camera3D.size` to the corresponding `portrait_size` or `full_size`, which describes the visible height at a square aspect. Match the warm key direction and cool rim, and write down the light and exposure settings. [Godot viewports](https://docs.godotengine.org/en/4.7/tutorials/rendering/viewports.html) · [Camera3D](https://docs.godotengine.org/en/4.7/classes/class_camera3d.html) · [Godot environments and post-processing](https://docs.godotengine.org/en/4.7/tutorials/3d/environment_and_post_processing.html)

## Visual priorities

- **Faces first.** Shape the brow ridge, eyelids, cheeks, and jaw before increasing surface detail. Keep the eyelids close to the eye surface from both sides. Recheck the neck, jaw, collar, and ears as connected forms on short and long faces. Use deliberate contour changes for age. A facial highlight should be legible across deep, porcelain, and fantasy skin tones. Keep outlines and pigment shifts out of the eyes and nose, and inspect the snout and mouth plane on draconic faces. [Disney’s facial rigging paper](https://media.disneyanimation.com/uploads/production/publication_asset/97/asset/facial.pdf) · [Valve’s illustrative rendering paper](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf)
- **Tailor clothes to the body.** Review sleeve cuffs and footwear against their joints across child, adult, slender, and broad proportions. Give the largest folds a silhouette, then add material details such as mail rings, mantle piping, and coat seams. Follow the same shoulder, chest, and wrist attachment points so those details stay seated through the orbit. Check thin layers against adjacent surfaces to catch depth flicker. [Blender bone structure](https://docs.blender.org/manual/en/latest/animation/armatures/bones/structure.html) · [Character stylization in Disney’s *Wish*](https://cdn.disneyanimation.com/uploads/publications/WishCharStylization_sig2024_talk.pdf)
- **Check equipment by how it is held.** At front, side, and back angles, the hand should close around the grip, the shield should sit against the arm, and the string and quiver should appear behind the appropriate parts of the body. Start with those attachment points when adjusting the prop’s size or rotation.
- **Keep material choices readable in both views.** Matte fabric needs broad value changes, metal benefits from a deliberate narrow glint, and gem accents can be brighter. Review the small version beside the conversation before adding detail that only reads in a reference capture. [Godot standard materials](https://docs.godotengine.org/en/4.6/tutorials/3d/standard_material_3d.html) · [Valve’s illustrative rendering paper](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf)

## Verification before sharing an update

| Check | What should pass |
| --- | --- |
| Head geometry | Exercise all eight ancestries, six face shapes, four life stages, eleven hairstyles, and six headwear choices. Cycle the skin palette, eye colors, face detail, and accessories. Require finite positions and normals, valid triangle indices, and stable attachment points. Visually inspect the fixture faces at left, front, and right angles for clipping and lifted features. |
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
