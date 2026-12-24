# Brackenreach

My favorite moment in a roleplaying game is the pause after someone asks, “Wait. Can I try something?” I’m making **Brackenreach** as **Fenlatch Games** for that moment. Take a chance on a die roll, spend years getting to know somebody, or give the storyteller a world only you would dream up. Each save keeps its own rules and campaign journal.

> **Still in Alpha.** I’m one person making this, and the character art is still finding its feet. If you come away with one story you can’t wait to tell somebody, that’s the part I care about most.

[Brackenreach on itch.io](https://girf1.itch.io/brackenreach) · [Windows Alpha](https://github.com/Girf1/Brackenreach-Alpha/releases/tag/v0.6.0-alpha) · [Report a bug](https://github.com/Girf1/Brackenreach-Alpha/issues)

## A familiar face

A crooked nose. One eyebrow that never quite buys your story. A streak of red under a travel hood. I want you to recognize the person you made, even after a lifetime of questionable decisions.

Try the new faces in **Appearance**. Turn a Dragonborn sideways to see the long jaw and swept horns. Switch from a bow to a hammer and watch where the hands settle. The same saved character picks up the new proportions when you open the slot.

## Choose how to play

| Mode | What you do |
| --- | --- |
| **Tabletop Adventure** | Build your adventurer, pack your gear, and tell the game master your brilliant plan. When the outcome is uncertain, roll a d20. A bad roll gives you a wonderfully inconvenient problem to deal with next. |
| **Life Paths** | A year can hold a first paycheck, a new friend, or the moment you can finally afford your own place. Spend your time on school, work, wellbeing, or the people you love. You choose when to turn the page on the year. |
| **Free Roam** | Bring the story idea you’ve been saving in your notes app. Pick your character’s age, family, optional sex, interests, and goal. If the person you meant to play becomes somebody else along the way, **Edit story details** lets their plans and relationships change with them. |

[See the mode picker and a turn from each mode](https://github.com/Girf1/Brackenreach-Alpha/releases/tag/v0.4.0-alpha)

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
- **3D character previews** share one rig from eyebrows to boots. Turn your character to see the edge of a helm, a braid tucked under its rim, or the way a metal clasp catches the light. The game uses the illustrated view when WebGL 2 is unavailable.
- **Campaign journals** record decisions and conversations. Choose **Load earlier turns** to read older pages. Open pages stay available as you play, and saving feedback returns you to the turn you reviewed. **Continue** resumes the last selected campaign. **Load Game** opens a slot, and **Restart** returns that slot to its original character and premise.

Windows saves are under `%LOCALAPPDATA%\Fenlatch Games\Brackenreach Data\saves`. Source launches use `data/campaigns.sqlite3`. Close the launcher before copying a save database for backup.

## Feedback

If a turn misunderstands what you meant, **Give feedback** saves a note on your computer. I’d love to hear which choice surprised you or what made you laugh. Leave a comment on itch.io or open a GitHub issue. A useful bug report includes your game version, what you did, and what you expected. For character graphics, tell me what you noticed first. If a hat, sleeve or weapon clips, a screenshot and the appearance choices help me find the same angle. [itch.io](https://girf1.itch.io/brackenreach) · [GitHub Issues](https://github.com/Girf1/Brackenreach-Alpha/issues)

## Development

With Python 3.10 or later, run **Play Brackenreach.cmd** or `python -B -m brackenreach --open` from the project folder. The rules, storyteller, and campaign storage are in `brackenreach/`, and the browser interface is in `static/`. Run `installer/Build-Installer.ps1` in PowerShell with Python on `PATH` to build the Windows setup under `.runtime/installer/`.

### Character graphics

The head starts with an original Blender study. The game uses compact samples of the surface to fit features to the selected face. Dragonborn have a separate skull. The browser and the Unreal studio share the resulting geometry, including the hands and equipment.

Arms bend at the elbow to reach the selected handle. Try an open hand, a shield, a bow and a staff. Clothing follows the torso, and the new mail pattern wraps around the chest. **Studio**, **amber** and **overcast** lighting help you check the result from different angles.

The browser draws the figure with WebGL 2. Artists can open the same character in **Unreal Engine 5** with `python -B -m graphics.studio` from a source checkout with Node.js and Unreal Editor installed. Play through the usual menus in the browser while the editor shows the character you are creating or playing. The source studio has its own save slots. Windows setup also offers an optional **Brackenreach (Unreal Studio)** shortcut that uses your regular campaigns. Expand **Unreal camera** beneath your character to see the editor’s portrait or full body. For faster local storytelling, close the editor and keep playing in the same browser tab. On a busy graphics card, the editor and Qwen can slow each other down. [Character graphics guide](docs/character-graphics.md) · [Credits](CREDITS.md)

<details>
<summary>Storyteller setup for source launches</summary>

Keep the original Windows x64 Vulkan archive in `.runtime/downloads/` and extract its contents to `.runtime/engine/`. Put both Q4_K_M model shards in `.runtime/models/` with their original filenames. The Windows storyteller runs in an offline AppContainer. [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b12843) · [Qwen model files](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/tree/bb5d59e06d9551d752d08b292a50eb208b07ab1f)

For a compatible chat completions endpoint, set `DND_AI_URL` and `DND_AI_MODEL` locally. If the provider requires a key, set `DND_AI_KEY` in your environment. A configured hosted provider receives the story context used for setup and narration.

</details>

## Credits and licenses

© 2026 Fenlatch Games for the portions it owns. Brackenreach is unaffiliated with Dungeons & Dragons and Wizards of the Coast. The credits cover tabletop terminology, software, artwork provenance, and design references. [Credits](CREDITS.md) · [Game license](LICENSE) · [Third-party notices](static/third-party-notices.txt)
