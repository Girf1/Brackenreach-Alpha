# Brackenreach

Brackenreach is a solo storytelling RPG I’m making as **Fenlatch Games**. Take your chances at the tabletop, play a life one year at a time, or make a character with a goal only you could come up with. Each save gets its own rules and campaign journal.

> **Still in Alpha.** The graphics are a work in progress, especially the character art. I’m sharing the game now because I want people to have fun with the stories they can tell.

[Brackenreach on itch.io](https://girf1.itch.io/brackenreach) · [Windows Alpha](https://github.com/Girf1/Brackenreach-Alpha/releases/tag/v0.4.0-alpha) · [Report a bug](https://github.com/Girf1/Brackenreach-Alpha/issues)

## Choose how to play

| Mode | What you do |
| --- | --- |
| **Tabletop Adventure** | Build an adventurer with ancestry, class, and gear. Say what you try. The narrator describes the outcome, and uncertain actions can come down to a d20 roll. |
| **Life Paths** | Spend your time on school, work, wellbeing, or the people close to you. A paid shift can help with rent or tuition. Over the years you can earn a promotion, form a household, buy a home, or retire. You decide when to advance a year. |
| **Free Roam** | Describe the situation you want to play. Choose your character’s age, family or other close ties, optional sex, interests, and goal. Use **Edit story details** during play if their plans or relationships change. |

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
- **3D character previews** use the head, body, and gear rig from the Godot graphics lab. Skin, scales, cloth, leather, and metal respond to the light as you turn the figure. Braids taper as they fall from the head and meet the edge of hats, helms, and hoods. The game uses the illustrated view when WebGL 2 is unavailable.
- **Campaign journals** record decisions and conversations. Choose **Load earlier turns** to read older pages. Open pages stay available as you play, and saving feedback returns you to the turn you reviewed. **Continue** resumes the last selected campaign. **Load Game** opens a slot, and **Restart** returns that slot to its original character and premise.

Windows saves are under `%LOCALAPPDATA%\Fenlatch Games\Brackenreach Data\saves`. Source launches use `data/campaigns.sqlite3`. Close the launcher before copying a save database for backup.

## Feedback

If a turn misunderstands what you meant, **Give feedback** saves a note on your computer. I’d love to hear which choice surprised you or what made you laugh. Leave a comment on itch.io or open a GitHub issue. A useful bug report includes your game version, what you did, and what you expected. For character graphics, a screenshot and the appearance choices that produced it help me reproduce the look. [itch.io](https://girf1.itch.io/brackenreach) · [GitHub Issues](https://github.com/Girf1/Brackenreach-Alpha/issues)

## Development

With Python 3.10 or later, run **Play Brackenreach.cmd** or `python -B -m brackenreach --open` from the project folder. The rules, storyteller, and campaign storage are in `brackenreach/`, and the browser interface is in `static/`. Run `installer/Build-Installer.ps1` in PowerShell with Python on `PATH` to build the Windows setup under `.runtime/installer/`.

### Character graphics

The portrait and full-body view use the same 3D character. The shoulders, elbows, wrists, hips, knees, ankles, and head attach to a shared rig. A change to your character’s build, life stage, or ancestry carries into both views. The close-up and full-body views use separate camera framing, and held gear appears in the full-body view.

The browser draws the meshes with WebGL 2. The graphics guide describes how to reproduce a Godot comparison and check headwear clearance in the browser before releasing an art change. [Character graphics guide](docs/character-graphics.md) · [Credits](CREDITS.md)

<details>
<summary>Storyteller setup for source launches</summary>

Keep the original Windows x64 Vulkan archive in `.runtime/downloads/` and extract its contents to `.runtime/engine/`. Put both Q4_K_M model shards in `.runtime/models/` with their original filenames. The Windows storyteller runs in an offline AppContainer. [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b12843) · [Qwen model files](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/tree/bb5d59e06d9551d752d08b292a50eb208b07ab1f)

For a compatible chat completions endpoint, set `DND_AI_URL` and `DND_AI_MODEL` locally. If the provider requires a key, set `DND_AI_KEY` in your environment. A configured hosted provider receives the story context used for setup and narration.

</details>

## Credits and licenses

© 2026 Fenlatch Games for the portions it owns. Brackenreach is unaffiliated with Dungeons & Dragons and Wizards of the Coast. The credits cover tabletop terminology, software, artwork provenance, and design references. [Credits](CREDITS.md) · [Game license](LICENSE) · [Third-party notices](static/third-party-notices.txt)
