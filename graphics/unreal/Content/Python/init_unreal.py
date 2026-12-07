"""Start the optional local companion only in a studio session opened by Brackenreach."""

import os
import unreal as ue


def add_camera_menu():
    menus = ue.ToolMenus.get()
    main = menus.extend_menu("LevelEditor.MainMenu")
    camera = main.add_sub_menu("BrackenreachStudio", "MainMenu", "BrackenreachCamera", "Brackenreach")
    commands = (
        ("Portrait", "Portrait", "view('portrait')"),
        ("Loadout", "Full body", "view('loadout')"),
        ("Front", "Three-quarter view", "turn(-19)"),
        ("Side", "Side view", "turn(71)"),
        ("Back", "Back view", "turn(161)"),
    )
    camera.add_section("Cameras", "Character cameras")
    for key, label, action in commands:
        item = ue.ToolMenuEntry(name="Brackenreach" + key, type=ue.MultiBlockType.MENU_ENTRY)
        item.set_label(label)
        item.set_string_command(ue.ToolMenuStringCommandType.PYTHON, "",
                                "import portrait_studio as studio; studio." + action)
        camera.add_menu_entry("Cameras", item)
    menus.refresh_all_widgets()

if os.environ.get("BRACKENREACH_LIVE_STAGE"):
    import portrait_studio
    portrait_studio.start_live()

add_camera_menu()
