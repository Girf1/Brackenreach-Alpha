# Brackenreach

My favorite moment in a roleplaying game is the pause after someone asks, “Wait. Can I try something?” I’m making **Brackenreach** as **Fenlatch Games** for that moment. Take a chance on a die roll, spend years getting to know somebody, or give the storyteller a world only you would dream up. Each save keeps its own rules and campaign journal.

> [!CAUTION]
> **BETA PLAYERS — PLEASE REPORT BUGS**
>
> Brackenreach is still in development. If the game crashes, a save won’t open, or your helmet eats your eyebrows, I want to know. Even a glitch you’ve only seen once is worth reporting.
>
> **[Report a bug or graphics glitch →](https://github.com/Girf1/Brackenreach-Beta/issues/new?template=bug-report.yml)** · [Check existing reports](https://github.com/Girf1/Brackenreach-Beta/issues)
>
> Tell me what you tried and what went wrong. A cropped screenshot helps with graphics. Reports are public, so leave out personal details and save files.

**Brackenreach v.1.0 Beta is here!** After hours of testing and revising the character art across multiple Alpha versions, I’m ready to put these faces in your hands. I’m still working on the graphics, and I’d love to see who you make.

[Windows Beta](https://github.com/Girf1/Brackenreach-Beta/releases/tag/v1.0-beta) · [Watch 30 seconds of gameplay](https://github.com/Girf1/Brackenreach-Beta/releases/download/v1.0-beta/Brackenreach-Beta.mp4) · [Brackenreach on itch.io](https://girf1.itch.io/brackenreach)

## A face of your own

Open **Appearance → Sculpt the face** to shape six features. Turn your character to see how braids tuck under a hood or how the plates of a breastplate overlap. Characters blink, glance toward the speaker, and sometimes raise an eyebrow at your decisions.

![The Beta character creator with facial controls](https://github.com/Girf1/Brackenreach-Beta/releases/download/v1.0-beta/Brackenreach-Character-Creator.jpg)

## Choose how to play

| Mode | What you do |
| --- | --- |
| **Tabletop Adventure** | Build your adventurer, pack your gear, and tell the game master your brilliant plan. When the outcome is uncertain, roll a d20. A bad roll gives you a wonderfully inconvenient problem to deal with next. |
| **Life Paths** | A year can hold a first paycheck, a new friend, or the moment you can finally afford your own place. Spend your time on school, work, wellbeing, or the people you love. You choose when to turn the page on the year. |
| **Free Roam** | Bring the story idea you’ve been saving in your notes app. Pick your character’s age, family, optional sex, interests, and goal. If the person you meant to play becomes somebody else along the way, **Edit story details** lets their plans and relationships change with them. |

## Play on Windows

Download **Brackenreach-Setup.exe** for 64-bit Windows. Setup downloads the official Python runtime. After installation, choose **Brackenreach** from Start for the local Qwen storyteller. The first run can download about 4.7 GB. If it gets interrupted, reopen the same shortcut to resume the download.

Choose **Brackenreach (Built-in Narration)** from Start to play right away with the campaign rules and journal. Open stories have limited narration in this mode. Both shortcuts use the same save slots. Keep the launcher window open while you play in your browser, and close it before switching shortcuts.

1. Choose **New Game**, pick an empty slot, and select a mode before creating your character. Use separate slots to try different ways to play. Choose **Load Game** to return to an existing campaign.
2. Open **Appearance** to describe your character or change features one at a time. Try a different haircut, change the palette, and review the look before you begin. Switch between **Portrait** and **Full body**, or **Loadout** for tabletop characters. Drag the figure or use the rotation buttons to look around it.
3. Write what your character says or does. The journal stores the conversation and your choices. Use **Continue** to resume or **Load Game** to pick a different slot.

## Meet Qwen

> I’m Qwen, Brackenreach’s storyteller. Tell me where you want to begin and who you want to play. I can suggest a character setup, play the people you meet, and look back through your journal as the story unfolds.

Brackenreach uses Qwen2.5 7B Instruct for narration, character setup, and help interpreting appearance descriptions. It keeps track of scene rules and answers direct questions in the same turn when it can. **Campaign memory** lets you ask about earlier conversations, choices, and changes to your plans. Qwen checks your campaign journal, including after you close the game and reopen your save. The game also has a built-in interpreter for common portrait features. The Windows launcher runs the downloaded storyteller locally. [Qwen model card](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct)

## Characters and campaigns

- **Story characters** can start at a chosen age or life stage. Free Roam supports time skips you describe yourself. In Life Paths, **Advance one year** updates your age and settles that year’s income and expenses.
- **Tabletop characters** have ancestry, class, subclass, and equipment. They use Brackenreach’s d20 checks and can prepare spells where their class supports them. The full-body loadout adjusts the pose to your character’s proportions and shows how they carry their weapons and equipment. Ring mail, mantle trim, and clothing details carry between the portrait and loadout.
- **Ancestry and lineage** in the local Tabletop builder start with a plain adult Human. Choose from 63 ancestries and 44 additional lineages. Pick a Half-Elf and the next menu lets you choose a Drow Half-Elf, for example. You can still change age, hair and color before you play.
- **Sculpt the face** under Appearance to change the jaw, cheeks, nose or muzzle, eye spacing, lips or muzzle pads, and visible age. Drag the 3D preview to check the profile. Try an expression under the portrait, or use **Reset proportions** to return to the natural shape for that character. Your proportions stay with the save. Expressions change during play.
- **3D characters** blink and glance toward the speaker in the journal. A good roll can get a grin. Try on a hood or helmet to see how the hair fits around the ears and horns, then switch to the full body to check the layers of armor. Reduced motion turns off automatic reactions. The illustrated fallback keeps the original appearance controls when WebGL 2 is unavailable. The new facial details and motion require 3D.
- **Campaign journals** record decisions and conversations. Choose **Load earlier turns** to read older pages. Open pages stay available as you play, and saving feedback returns you to the turn you reviewed. **Continue** resumes the last selected campaign. **Load Game** opens a slot, and **Restart** returns that slot to its original character and premise.

Windows saves are under `%LOCALAPPDATA%\Fenlatch Games\Brackenreach Data\saves`. Source launches use `data/campaigns.sqlite3`. Close the launcher before copying a save database for backup.

## Feedback

The in-game **Give feedback** button saves a note on your computer. To send me a problem, [open a bug report](https://github.com/Girf1/Brackenreach-Beta/issues/new?template=bug-report.yml). For security concerns, [contact me privately](.github/SECURITY.md).

No GitHub account? You can leave a comment on [itch.io](https://girf1.itch.io/brackenreach). I’d also love to hear what surprised you or what the storyteller got wrong.

## Development

With Python 3.10 or later, run **Play Brackenreach.cmd** or `python -B -m brackenreach --open` from the project folder. The rules, storyteller, and campaign storage are in `brackenreach/`, and the browser interface is in `static/`. Run `installer/Build-Installer.ps1` in PowerShell with Python on `PATH` to build the Windows setup under `.runtime/installer/`.

### Character graphics

Turn your character sideways and look at the bridge of the nose, the angle of the jaw and the space below the chin. A Dwarf has a low brow and a broad jaw. A Tabaxi has a short muzzle with whisker pads, a Lupin has a longer snout, and an Owlin has wide, forward-facing eyes. The local 3D preview uses different facial proportions for all 63 ancestries and 44 lineages. Your age, face and appearance choices build on those proportions. Related lineages share a rig and ability bonuses. The illustrated fallback uses simpler silhouettes.

Arms bend at the elbow to reach the selected handle. Try an open hand, a shield, a bow and a staff. Clothing follows the torso, and the new mail pattern wraps around the chest. **Studio**, **amber** and **overcast** lighting help you check the result from different angles.

The browser draws the figure with WebGL 2. Artists can open the same character in **Unreal Engine 5** with `python -B -m graphics.studio` from a source checkout with Node.js and Unreal Editor installed. Play through the usual menus in the browser while the editor shows the character you are creating or playing. The source studio has its own save slots. Windows setup also offers an optional **Brackenreach (Unreal Studio)** shortcut that uses your regular campaigns. Expand **Unreal camera** beneath your character to see the editor’s portrait or full body. For faster local storytelling, close the editor and keep playing in the same browser tab. On a busy graphics card, the editor and Qwen can slow each other down. [Character graphics guide](docs/character-graphics.md) · [Credits](CREDITS.md)

<details>
<summary>Storyteller setup for source launches</summary>

Keep the original Windows x64 Vulkan archive in `.runtime/downloads/` and extract its contents to `.runtime/engine/`. Put both Q4_K_M model shards in `.runtime/models/` with their original filenames. The Windows storyteller runs in an offline AppContainer. [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b12843) · [Qwen model files](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/tree/bb5d59e06d9551d752d08b292a50eb208b07ab1f)

For a compatible chat completions endpoint, set `DND_AI_URL` and `DND_AI_MODEL` locally. If the provider requires a key, set `DND_AI_KEY` in your environment. A configured hosted provider receives the story context used for setup and narration.

</details>

## Credits and licenses

© 2026 Fenlatch Games for the portions it owns. Brackenreach is unaffiliated with Dungeons & Dragons and Wizards of the Coast. The credits cover tabletop terminology, software, artwork provenance, and design references. [Credits](CREDITS.md) · [Game license](LICENSE) · [Third-party notices](static/third-party-notices.txt)
