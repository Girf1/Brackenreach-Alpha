# Brackenreach

Brackenreach is a solo storytelling RPG I’m making as **Fenlatch Games**. Pick a premise, make a character, and decide what they do next. If the plan falls apart, at least your character gets a good story out of it.

> **Still in Alpha.** The graphics are a work in progress, especially the character art. I’m sharing the game now because I want people to have fun with the stories they can tell.

[Brackenreach on itch.io](https://girf1.itch.io/brackenreach) · [Windows Alpha](https://github.com/Girf1/Brackenreach-Alpha/releases/tag/v0.3.7-alpha) · [Report a bug](https://github.com/Girf1/Brackenreach-Alpha/issues)

## Play on Windows

Download **Brackenreach-Setup.exe** for 64-bit Windows. Setup downloads the official Python runtime. Open **Brackenreach** from Start and keep its launcher window open while you play in your browser. The first run can download about 4.7 GB for the local storyteller.

1. Choose **New Game**, pick a save slot, and describe your story.
2. Open **Appearance** to describe your character or change features one at a time. Try a different haircut, change the palette, and review the look before you begin. Tabletop characters can also inspect their full-body loadout.
3. Write what your character says or does. The journal stores the conversation and your choices. Use **Continue** to resume or **Load Game** to pick a different slot.

## Meet Qwen

> I’m Qwen, Brackenreach’s storyteller. Tell me where you want to begin and who you want to play. I can suggest a character setup, play the people you meet, and look back through your journal as the story unfolds.

Brackenreach uses Qwen2.5 7B Instruct for narration, character setup, and help interpreting appearance descriptions. It keeps track of scene rules and tries to answer direct questions in the same turn. The game also has a built-in interpreter for common portrait features. The Windows launcher runs the downloaded storyteller locally. [Qwen model card](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct)

## Characters and campaigns

- **Story characters** can start at a chosen age or life stage, with family, work, goals, or contacts. Player-declared time skips can advance their age or life stage.
- **Tabletop characters** have ancestry, class, subclass, and equipment. They use Brackenreach’s d20 checks and can prepare spells where their class supports them. The full-body loadout adjusts the pose to your character’s proportions and shows how they carry their weapons and equipment. Ring mail, mantle trim, and clothing details carry between the portrait and loadout.
- **Illustrated portraits** build a three-quarter view from a shared facial rig. The cheek, neck, and collar follow the face shape, and hats and crowns fit around the temples. Skin, scales, cloth, leather, and metal have their own highlights and shadows. Pick a bob, locs, an undercut, or another hairstyle in the appearance menu or describe the look yourself.
- **Campaign journals** record decisions and conversations. **Continue** resumes the last selected campaign. **Load Game** opens a slot, and **Restart** returns that slot to its original character and premise. **Give feedback** records what you meant or how a turn played.

Windows saves are under `%LOCALAPPDATA%\Fenlatch Games\Brackenreach Data\saves`. Source launches use `data/campaigns.sqlite3`. Close the launcher before copying a save database for backup.

## Feedback

If a turn misunderstands what you meant, **Give feedback** saves a note on your computer. I’d love to hear which choice surprised you or what made you laugh. Leave a comment on itch.io or open a GitHub issue. A useful bug report includes your game version, what you did, and what you expected. For character graphics, a screenshot and the appearance choices that produced it help me reproduce the look. [itch.io](https://girf1.itch.io/brackenreach) · [GitHub Issues](https://github.com/Girf1/Brackenreach-Alpha/issues)

## Development

With Python 3.10 or later, run **Play Brackenreach.cmd** or `python -B -m brackenreach --open` from the project folder. The rules, storyteller, and campaign storage are in `brackenreach/`, and the browser interface is in `static/`. Run `installer/Build-Installer.ps1` in PowerShell with Python on `PATH` to build the Windows setup under `.runtime/installer/`.

### Portrait rendering

The portrait and loadout share one three-quarter head rig. Face shapes blend between authored landmarks while the ears stay rooted at the jaw hinges. The cheek and jaw have their own curves. The neck starts beneath the jaw and meets a collar positioned from the same landmarks.

The renderer fits headwear to the temples and clips the hair against the resulting shape. The light comes from above and to the left. Cheek color and reflected light are derived from the selected skin tone, and nose and muzzle highlights stay on their own surfaces. The full-body view uses joints for the shoulders, elbows, wrists, hips, knees, and ankles. Sleeves, boots, and weapon grips follow those joints. The bowstring sits behind the gripping arm. The [credits](CREDITS.md) link to the rigging and rendering references.

<details>
<summary>Storyteller setup for source launches</summary>

Keep the original Windows x64 Vulkan archive in `.runtime/downloads/` and extract its contents to `.runtime/engine/`. Put both Q4_K_M model shards in `.runtime/models/` with their original filenames. The Windows storyteller runs in an offline AppContainer. [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b12843) · [Qwen model files](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/tree/bb5d59e06d9551d752d08b292a50eb208b07ab1f)

For a compatible chat completions endpoint, set `DND_AI_URL` and `DND_AI_MODEL` locally. If the provider requires a key, set `DND_AI_KEY` in your environment. A configured hosted provider receives the story context used for setup and narration.

</details>

## Credits and licenses

© 2026 Fenlatch Games for the portions it owns. Brackenreach is unaffiliated with Dungeons & Dragons and Wizards of the Coast. The credits cover tabletop terminology, software, artwork provenance, and design references. [Credits](CREDITS.md) · [Game license](LICENSE) · [Third-party notices](static/third-party-notices.txt)
