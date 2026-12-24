# Brackenreach credits

Brackenreach is an independent solo storytelling game from **Fenlatch Games**. © 2026 Fenlatch Games for the portions it owns. The Brackenreach license accompanies the game. The credits below identify third-party materials, licenses, and design references.

## Software and distribution

Brackenreach Studio uses Unreal® Engine. Unreal® is a trademark or registered trademark of Epic Games, Inc. in the United States of America and elsewhere.

Unreal® Engine, Copyright 1998–2026, Epic Games, Inc. All rights reserved. [Epic attribution terms](https://www.unrealengine.com/eula/unreal)

| Contributor | Use in Brackenreach | License and source |
| --- | --- | --- |
| Qwen Team | The local storyteller uses the original Qwen2.5 7B Instruct GGUF model shards. The launcher downloads the pinned model files from the Qwen Team’s Hugging Face repository. | [Pinned model revision](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/tree/bb5d59e06d9551d752d08b292a50eb208b07ab1f) · [Apache License 2.0](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/blob/bb5d59e06d9551d752d08b292a50eb208b07ab1f/LICENSE) |
| The ggml authors and llama.cpp contributors | The launcher obtains the Windows Vulkan or CPU runtime from the pinned llama.cpp release. The local storyteller uses the llama.cpp C API. | [Release b12843](https://github.com/ggml-org/llama.cpp/releases/tag/b12843) · [MIT license](https://github.com/ggml-org/llama.cpp/blob/b12843/LICENSE) |
| LLVM and OpenMP contributors | The upstream Windows engine includes the OpenMP runtime and its notice. | [LLVM OpenMP license and notices](https://github.com/llvm/llvm-project/blob/main/openmp/LICENSE.TXT) |
| Python Software Foundation and CPython contributors | The Windows setup downloads the official CPython 3.14.10 x64 embeddable package from python.org during installation. The package’s license file is installed alongside Python. | [CPython release](https://www.python.org/downloads/release/python-31410/) · [Python licenses and notices](https://docs.python.org/3.14/license.html) |
| Jordan Russell, Martijn Laan, and Inno Setup contributors | Inno Setup 6.7.2 builds the Windows installer and creates the two Start menu shortcuts. The installer wizard credits Inno Setup and RemObjects Pascal Script. | [Pinned tool release](https://github.com/jrsoftware/issrc/releases/tag/is-6_7_2) · [Inno Setup license](https://github.com/jrsoftware/issrc/blob/is-6_7_2/license.txt) · [Commercial license guidance](https://jrsoftware.org/inno-setup/purchase) |

The Windows builds include the game’s credits and applicable notices. [Third-party license texts](static/third-party-notices.txt)

Browser typography uses font families available on the player’s device. [Microsoft guidance on CSS font stacks](https://learn.microsoft.com/en-us/typography/fonts/font-faq#web)

Scene backdrops, portrait background textures, and storefront graphics include generated illustrations. The source PNGs retain their Content Credentials. Brackenreach gameplay screenshots show the game as it runs. Qwen generates story text during play. [itch.io disclosure guidance](https://itch.io/docs/creators/quality-guidelines#accurately-tag-your-use-of-generative-ai)

## Tabletop terminology

Brackenreach uses selected ancestry and class names from the reference below with its own descriptions, ability names, and tabletop rules.

This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

## Design and development references

Fenlatch Games created the facial profiles, hair variations, portrait lighting presets, and four-character comparison for this update. The painterly rendering references below informed how the game groups light and shadow at small portrait sizes.

- **Candywriter, LLC.** The description of *BitLife* was a design reference for how education, work, and relationships can unfold year by year. Brackenreach’s Life Paths rules, events, and interface were written for this game. [BitLife product listing](https://apps.apple.com/us/app/bitlife-life-simulator/id1374403536)
- **Wizards of the Coast.** The description of play in the Basic Rules informed the sequence of player action, uncertain outcome, and narration in Tabletop Adventure. [Playing the Game](https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game)

- **Epic Games.** The optional art studio uses Unreal Editor, its Python scripting tools, Interchange glTF import, and orthographic cameras. Install Unreal Engine through Epic. Fenlatch Games supplies the character geometry, original materials, and studio scripts. [Unreal Engine](https://www.unrealengine.com/) · [Epic installation guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/install-unreal-engine) · [Interchange import reference](https://dev.epicgames.com/documentation/en-us/unreal-engine/interchange-import-reference-in-unreal-engine)
- **Khronos Group and glTF contributors.** The character exchange uses the glTF 2.0 binary format for mesh geometry, surface normals, materials, and attachment points. [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)
- **Node.js contributors.** The optional studio uses a separately installed Node.js runtime to run the same character geometry code as the browser and write the mesh exchange. [Node.js](https://nodejs.org/)
- **Godot Engine contributors.** The earlier graphics lab used Godot’s mesh, transform, light, and orthographic camera APIs. That work informed the iron helm fit, the continuous cloth inside the Wayfarer’s hood, and the rig now shared with the Unreal studio. [Godot license](https://godotengine.org/license/) · [ArrayMesh](https://docs.godotengine.org/en/4.7/tutorials/3d/procedural_geometry/arraymesh.html)
- **Khronos Group and WebGL Working Group.** The WebGL 2 specification informed the browser mesh renderer. [WebGL 2.0 specification](https://registry.khronos.org/webgl/specs/latest/2.0/)
- **Liberated Pixel Cup contributors.** The Universal LPC Spritesheet Character Generator informed the layering of characters and equipment. Upstream contributors include Gaurav0, sanderfrenken, jrconway3, and bluecarrot16. [Project and contributor credits](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator)
- **Jason Mitchell, Moby Francke, and Dhabih Eng at Valve.** Their research on silhouette, colored shadows, and edge highlights informed the illustrated portraits, including reflected light tuned to the skin color. [Illustrative Rendering in Team Fortress 2](https://cdn.steamstatic.com/apps/valve/2007/NPAR07_IllustrativeRenderingInTeamFortress2.pdf)
- **Katie Bassett, Ilya Baran, Johannes Schmid, Markus Gross, and Robert W. Sumner.** Their painterly character research informed how Brackenreach places drawn accents over the underlying face and equipment forms. [Authoring and Animating Painterly Characters](https://people.csail.mit.edu/ibaran/papers/2013-TOG-Painterly.pdf)
- **Walt Disney Animation Studios visual development artists.** Their studio notes informed the review of facial shapes, palette, and costume readability. [Visual Development](https://www.disneyanimation.com/process/visual-development/)
- **Avneet Kaur, Jennifer Stratton, Nikki Mull, and David Hutchins.** Their SIGGRAPH talk on shaping braids around a guide curve informed Brackenreach’s original braid geometry and taper. [Art Directing Asha’s Braids in Disney’s Wish](https://disneyanimation.com/publications/art-directing-asha-s-braids-in-disney-s-wish/)
- **John Kahwaty, Gene S. Lee, Greg Smith, Andy Lin, and Matt Schiller.** Their facial rigging paper informed the use of shared facial landmarks and authored shapes in the portrait and loadout views. [A Deformer-Based Approach to Facial Rigging](https://media.disneyanimation.com/uploads/production/publication_asset/97/asset/facial.pdf)
- **Blender Foundation and Blender contributors.** The head studies use the Blender 4.5 LTS Python module, Catmull-Clark subdivision and a nasal shape key. The game includes sampled surfaces from these original studies. Blender is a separate authoring tool. [Blender](https://www.blender.org/) · [Python API](https://docs.blender.org/api/4.5/)
- **Blender Manual contributors.** The shape-key documentation informed the facial blends, and the armature guide informed how joints connect in the full-body pose. [Shape keys](https://docs.blender.org/manual/en/4.5/animation/shape_keys/introduction.html) · [Bone structure](https://docs.blender.org/manual/en/4.5/animation/armatures/bones/structure.html)
- **Ching-Kuang Shene.** The Bézier curve notes informed how the face outline uses bounded control points and continuous curves at the cheeks. [Construction of Bézier curves](https://pages.mtu.edu/~shene/COURSES/cs3621/NOTES/spline/Bezier/bezier-construct.html)
- **WHATWG contributors.** The Canvas drawing specification informed how the renderer clips hair around headwear, light to the muzzle, and ring mesh to the outline of the armor. [Canvas paths and clipping](https://html.spec.whatwg.org/multipage/canvas.html#dom-context-2d-clip)
- **Tameem Safi.** TypewriterJS informed the gradual dialogue reveal. [TypewriterJS](https://github.com/tameemsafi/typewriterjs)
- **W3C Web Accessibility Initiative.** Form grouping and status announcements informed the character builder. Technique C39 guided support for reduced motion. [Grouping controls](https://www.w3.org/WAI/tutorials/forms/grouping/) · [Status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) · [W3C technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)
- **Chrome for Developers.** Native dialog and view transition guidance informed the interface motion. [Dialog transitions](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/animate-to-from-top-layer) · [Same-document view transitions](https://developer.chrome.com/docs/web-platform/view-transitions/same-document)
- **Larian Studios.** The *Baldur’s Gate 3* combat notes informed how Brackenreach presents tactical choices. [Larian’s combat notes](https://baldursgate3.game/news/a-little-about-combat-stealth_3)
- **Yonatan Geifman and Ran El-Yaniv.** Their research on selective classification informed when the game asks players to clarify an action. [NeurIPS paper](https://papers.neurips.cc/paper/2017/hash/4a8423d5e91fda00bb7e46540e2b0cf1-Abstract.html)
- **inkle.** *Writing with ink* informed how the campaign carries consequences and revisions to earlier decisions across scenes. [Writing with ink](https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md)
- **Microsoft.** Windows process and AppContainer documentation informed how the local storyteller runs. [Process documentation](https://learn.microsoft.com/en-us/windows/win32/procthread/processes-and-threads) · [AppContainer documentation](https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer)
- **Saleema Amershi and colleagues.** Their human–AI interaction guidelines informed how players apply, revise, and undo portrait suggestions. [Microsoft Research](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)
- **Marco Tulio Ribeiro, Tongshuang Wu, Carlos Guestrin, and Sameer Singh.** Their CheckList research informed storyteller evaluation. [CheckList paper](https://aclanthology.org/2020.acl-main.442/)
- **Qwen Team.** The ChatML documentation informed how the local storyteller separates its role and instructions from player text. [Qwen chat templates](https://qwen.readthedocs.io/en/v2.5/inference/chat.html)
- **Unicode Consortium.** The bidirectional text standard informed handling for pasted directional controls. [Unicode Bidirectional Algorithm](https://www.unicode.org/reports/tr9/#Explicit_Directional_Overrides)
