"""Character options and derived adventuring stats for Brackenreach."""

from copy import deepcopy

from . import character_profile, portrait_description, spellbook


ABILITIES = ("Might", "Agility", "Insight", "Presence")
SUBCLASS_SIGILS = ("rune", "star", "gem")


def option(key, name, description, *, stats=None, **properties):
    stats = stats or {}
    effects = [f"{modifier:+d} {ability}" for ability, modifier in stats.items()]
    if "base_hp" in properties:
        effects.insert(0, f"{properties['base_hp']} starting HP")
    if "hp" in properties:
        effects.append(f"{properties['hp']:+d} HP")
    if "damage" in properties:
        effects.append(f"{properties['damage']} damage on a clean hit")
    if "ability" in properties:
        effects.append(f"Attacks use {properties['ability']}")
    if "damage_bonus" in properties:
        effects.append(f"{properties['damage_bonus']:+d} weapon damage")
    if "protection" in properties:
        effects.append(f"{properties['protection']:+d} protection")
    return {"id": key, "name": name, "description": description, "effects": effects, "stats": stats, **properties}


RACES = [
    option("human", "Human", "An adaptable human with rounded ears.", stats={"Insight": 1}),
    option("elf", "Elf", "Long pointed ears and a measured stride. The reeds barely stir when you pass.", stats={"Agility": 1, "Insight": 1}, hp=-1),
    option("dwarf", "Dwarf", "A sturdy frame, strong brow, and the stamina for a long night on the crossing.", stats={"Might": 1}, hp=2),
    option("halfling", "Halfling", "Short, light-footed, and warmly persuasive, with a quick step through tight spaces.", stats={"Agility": 1, "Presence": 1}, hp=-1),
    option("dragonborn", "Dragonborn", "A scaled jaw and swept horns mark a powerful draconic ancestry.", stats={"Might": 1, "Presence": 1}, hp=1),
    option("tiefling", "Tiefling", "Curving horns and a slight frame give you a presence that is hard to ignore.", stats={"Presence": 1, "Insight": 1}, hp=-1),
    option("half-orc", "Half-Orc", "Small tusks and a broad jaw accompany a formidable constitution.", stats={"Might": 2}, hp=1),
    option("gnome", "Gnome", "Winged ears and a compact build suit a curious eye and quick hands.", stats={"Insight": 2, "Agility": 1}, hp=-2),
]


DEFAULT_EQUIPMENT = {
    "weapon": "iron-sword", "armor": "padded-jack", "offhand": "empty-hand", "head": "bare-head",
    "cloak": "travel-cloak", "boots": "river-boots", "accessory": "plain-cord",
}


def gear(key, name, description, look, tone, **properties):
    return option(key, name, description, look=look, tone=tone, **properties)


EQUIPMENT = {
    "weapon": [
        gear("iron-sword", "Iron short sword", "A familiar blade that holds up in a close fight.", "sword", "iron", damage=5, ability="Might"),
        gear("reed-rapier", "Reed rapier", "A thin, quick blade with a lacquered green basket hilt.", "sword", "green", damage=4, ability="Agility", stats={"Agility": 1}),
        gear("brass-dagger", "Brass-hilted dagger", "Easy to conceal beneath a cloak. Its short reach rewards quick hands.", "dagger", "bronze", damage=3, ability="Agility", stats={"Agility": 1, "Insight": 1}),
        gear("woodaxe", "Ash-handled axe", "A woodcutter's axe that delivers a heavy blow at the cost of balance.", "axe", "iron", damage=6, ability="Might", stats={"Agility": -1}),
        gear("oath-hammer", "Oath hammer", "The promise etched into its brass head is visible in torchlight.", "hammer", "gold", damage=5, ability="Might", stats={"Presence": 1}),
        gear("ash-staff", "Ashwood staff", "Silver wire marks where to grip it when you have to stand your ground.", "staff", "ivory", damage=4, ability="Insight"),
        gear("lantern-staff", "Lantern staff", "A violet crystal shows the way and puts your nerve to the test.", "staff", "violet", damage=5, ability="Presence", stats={"Insight": 1, "Agility": -1}),
        gear("willow-bow", "Willow bow", "A springy shortbow made for low ceilings and tangled banks.", "bow", "leather", damage=5, ability="Agility", stats={"Insight": 1}),
        gear("guard-spear", "Watch spear", "A long bronze-headed spear that keeps an opponent back.", "spear", "bronze", damage=4, ability="Might", protection=1),
        gear("bright-dagger", "Ivory dueling knife", "Pale carved scales make it easy to keep an eye on the blade.", "dagger", "ivory", damage=4, ability="Presence", stats={"Presence": 1}),
    ],
    "armor": [
        gear("padded-jack", "Padded jack", "Layered brown cloth stays quiet on a cold crossing.", "cloth", "leather"),
        gear("travel-robes", "Indigo travel robes", "Wide sleeves and a loose cut leave your hands free.", "cloth", "blue", stats={"Agility": 1}, hp=-1),
        gear("reed-leather", "Reed-dyed leather", "Green layers bend easily and muffle the sound of your gear.", "leather", "green", stats={"Agility": 1}),
        gear("riveted-mail", "Riveted river mail", "Narrow rings absorb blows but catch against one another.", "mail", "iron", stats={"Agility": -1}, protection=1),
        gear("council-plate", "Council plate", "Heavy black plates protect well and announce your arrival.", "plate", "black", stats={"Agility": -2}, protection=2),
        gear("red-hide", "Red layered hide", "Broad shoulders and layers of hide work well over rough ground.", "leather", "crimson", stats={"Agility": -1}, hp=2, protection=1),
    ],
    "offhand": [
        gear("empty-hand", "Empty hand", "One hand stays free for working a lock or catching a rope.", "empty", "black"),
        gear("copper-buckler", "Copper buckler", "Light enough to move quickly, with room for one good parry.", "shield", "bronze", protection=1),
        gear("watch-shield", "Watch shield", "A large shield steadies the arm and earns the attention of a crowd.", "shield", "iron", stats={"Agility": -1, "Presence": 1}, protection=2),
        gear("tide-tome", "Tide almanac", "A violet leather book of crossings, old signals, and weather.", "tome", "violet", stats={"Insight": 1}),
        gear("hand-lantern", "Pilgrim lantern", "A flame visible from the other side of the water reassures people around you.", "lantern", "gold", stats={"Presence": 1}),
        gear("waxed-quiver", "Waxed quiver", "A tight strap keeps fletching from snagging when you duck.", "quiver", "leather", stats={"Agility": 1}),
    ],
    "head": [
        gear("bare-head", "No headwear", "Leave your hair, ears, horns, or crest visible.", "bare", "black"),
        gear("wayfarer-hood", "Wayfarer's hood", "A deep green hood breaks up your silhouette.", "hood", "green", stats={"Agility": 1}),
        gear("storm-hat", "Storm hat", "A broad violet brim keeps your fragile ears dry on long nights.", "hat", "violet", hp=1),
        gear("iron-helm", "Iron helm", "It cushions a blow, but its eye slits make small details hard to see.", "helm", "iron", stats={"Insight": -1}, hp=2),
        gear("sun-circlet", "Sun circlet", "A simple gold band you could recognize through the fog.", "circlet", "gold", stats={"Presence": 1}),
        gear("scarlet-cap", "Scarlet river cap", "The folded brim is a river skipper's nod to another crew.", "hat", "crimson", stats={"Presence": 1, "Agility": -1}, hp=1),
    ],
    "cloak": [
        gear("no-cloak", "No cloak", "Travel light without cloth at your back.", "bare", "black"),
        gear("travel-cloak", "Travel cloak", "Well-worn brown wool lined for a cold night.", "cloak", "leather", hp=1),
        gear("fog-shawl", "Fog shawl", "An ivory wrap that fades into a pale fogbank.", "shawl", "ivory", stats={"Agility": 1}),
        gear("warden-mantle", "Warden mantle", "A dark blue mantle with a cut made to command a room.", "mantle", "blue", stats={"Presence": 1}),
        gear("mire-cloak", "Mire cloak", "A mossy outer layer with deep pockets for your field notes.", "cloak", "green", stats={"Insight": 1}),
        gear("ember-mantle", "Ember mantle", "A thick red mantle sewn to keep the frost off your shoulders.", "mantle", "crimson", stats={"Agility": -1}, hp=2),
    ],
    "boots": [
        gear("river-boots", "River boots", "Brown leather with a high collar for shallow water.", "boots", "leather"),
        gear("felt-shoes", "Felt-soled shoes", "Soft soles barely make a sound on old boards.", "shoes", "black", stats={"Agility": 1}),
        gear("iron-greaves", "Iron greaves", "Heavy plates shield your shins while you hold your ground.", "greaves", "iron", stats={"Agility": -1}, protection=1),
        gear("pilgrim-sandals", "Pilgrim sandals", "Traditional ivory straps mark the road-trained pilgrim.", "sandals", "ivory", stats={"Presence": 1}),
        gear("tracker-boots", "Tracker boots", "Deep green cuffs and notched soles help you pause on shifting slopes.", "boots", "green", stats={"Insight": 1}),
    ],
    "accessory": [
        gear("plain-cord", "Plain cord", "A light belt tied to leave room for found objects.", "belt", "leather"),
        gear("bronze-ring", "Bronze ring", "The owner has polished its old maker's stamp to a shine.", "ring", "bronze", stats={"Presence": 1}),
        gear("river-amulet", "River amulet", "An indigo river stone that helps you keep a clear head.", "amulet", "blue", stats={"Insight": 1}),
        gear("herbal-brooch", "Herbal brooch", "A tiny green clasp doubles as a vial of riverbank tonic.", "brooch", "green", hp=2),
        gear("farrier-belt", "Farrier's belt", "A broad black belt steadies your back when you lift or strike.", "belt", "black", stats={"Might": 1}),
        gear("threaded-ring", "Silver thread ring", "A narrow ivory coil worn by field scouts.", "ring", "ivory", stats={"Agility": 1}),
    ],
}


def profession(key, name, description, base_hp, stats, subclasses, **loadout):
    return option(
        key, name, description, stats=stats, base_hp=base_hp, subclasses=subclasses,
        default_subclass=subclasses[0]["id"], starting_equipment={**DEFAULT_EQUIPMENT, **loadout},
    )


CLASSES = [
    profession("fighter", "Fighter", "A practical warrior who can hold a line or press an opening.", 10, {"Might": 2, "Agility": 1, "Presence": 1}, [
        option("vanguard", "Vanguard", "You set your feet and take the first hit the rest cannot afford.", hp=1, protection=1),
        option("duelist", "Duelist", "Measured footwork turns a small opening into an advantage.", stats={"Agility": 1}, damage_bonus=1),
        option("banneret", "Banneret", "A steady voice can restore a shaken crew.", stats={"Presence": 1}, hp=2),
    ]),
    profession("rogue", "Rogue", "A quick hand and a light step get you through where force draws notice.", 9, {"Agility": 2, "Insight": 1, "Presence": 1}, [
        option("shadow", "Shadow", "You know precisely when to move between breaths.", stats={"Agility": 1}),
        option("swashbuckler", "Swashbuckler", "A flash of steel and a confident grin make an effective distraction.", stats={"Presence": 1}, damage_bonus=1),
        option("investigator", "Investigator", "You notice the clues people step over on their way to the obvious ones.", stats={"Insight": 2}),
    ], weapon="brass-dagger", head="wayfarer-hood"),
    profession("wizard", "Wizard", "The patient study of wards and signs helps you read a dangerous room.", 8, {"Agility": 1, "Insight": 2, "Presence": 1}, [
        option("runewright", "Runewright", "You remember which scratches on a beam are warnings instead of tally marks.", stats={"Insight": 1}, protection=1),
        option("battle-mage", "Battle Mage", "You learned to keep your grip when someone comes for you.", hp=2, damage_bonus=1),
        option("veilweaver", "Veilweaver", "You have spent enough time studying misdirection to move unnoticed yourself.", stats={"Agility": 1, "Presence": 1}),
    ], weapon="ash-staff", armor="travel-robes", offhand="tide-tome", head="storm-hat"),
    profession("cleric", "Cleric", "A keeper of village rites whose counsel carries weight at the landing.", 10, {"Might": 1, "Insight": 1, "Presence": 2}, [
        option("lantern-priest", "Lantern Priest", "You keep a flame for those who have to find their own way home.", stats={"Presence": 1}, hp=1),
        option("river-keeper", "River Keeper", "You recognize subtle currents and the rituals that follow them.", stats={"Agility": 1, "Insight": 1}),
        option("grave-warden", "Grave Warden", "You stand watch without flinching and remember every promise made in your hearing.", stats={"Might": 1}, protection=1),
    ], weapon="oath-hammer", offhand="hand-lantern"),
    profession("ranger", "Ranger", "A tracker who can read an overgrown towpath and get off it in a hurry.", 10, {"Might": 1, "Agility": 2, "Insight": 1}, [
        option("pathfinder", "Pathfinder", "You're practiced at spotting the way through and taking it quietly.", stats={"Agility": 1, "Insight": 1}),
        option("beast-warden", "Beast Warden", "Long days near skittish wildlife have taught you restraint and endurance.", stats={"Presence": 1}, hp=2),
        option("mire-stalker", "Mire Stalker", "You can brace for a clean shot even when your boots sink in the silt.", stats={"Might": 1}, damage_bonus=1),
    ], weapon="willow-bow", armor="reed-leather", offhand="waxed-quiver", cloak="mire-cloak", boots="tracker-boots"),
    profession("paladin", "Paladin", "An armored oathkeeper accustomed to standing between harm and a promise.", 11, {"Might": 2, "Insight": 1, "Presence": 1}, [
        option("dawn-oath", "Oath of Dawn", "You believe a clear promise is a light that others can follow.", stats={"Presence": 1}, hp=1),
        option("iron-oath", "Oath of Iron", "You keep your word under pressure and hold your ground when challenged.", stats={"Might": 1}, protection=1),
        option("pilgrim-oath", "Pilgrim's Oath", "Your vows are made on long roads where listening and quick judgment keep people safe.", stats={"Agility": 1, "Insight": 1}),
    ], weapon="oath-hammer", armor="riveted-mail", offhand="copper-buckler", cloak="warden-mantle"),
    profession("barbarian", "Barbarian", "A hard-traveling fighter who can take a rough landing and stay on their feet.", 13, {"Might": 2, "Agility": 1}, [
        option("bear-heart", "Bear Heart", "A stubborn reserve of strength shows up when you need it.", stats={"Might": 1}, hp=2),
        option("storm-blood", "Storm Blood", "You meet trouble with swift feet and a sharper attack.", stats={"Agility": 1}, damage_bonus=1),
        option("stone-skin", "Stone Skin", "Years of difficult crossings have taught you how and when to brace.", stats={"Insight": 1}, protection=1),
    ], weapon="woodaxe", armor="red-hide", cloak="no-cloak", accessory="farrier-belt"),
    profession("bard", "Bard", "A practiced storyteller who knows how to turn company into confidants.", 9, {"Agility": 1, "Insight": 1, "Presence": 2}, [
        option("skald", "Skald", "Your best stories come from the middle of a fight.", stats={"Might": 1}, damage_bonus=1),
        option("lore-singer", "Lore Singer", "You remember an old account whenever someone insists there is no precedent.", stats={"Insight": 2}),
        option("court-jester", "Court Jester", "A well-timed joke earns a hearing, and quick feet get you out of one.", stats={"Presence": 1, "Agility": 1}),
    ], weapon="bright-dagger", armor="travel-robes", head="scarlet-cap", cloak="fog-shawl", accessory="bronze-ring"),
    profession("druid", "Druid", "A student of the marsh, from the water under its reeds to the birds above them.", 10, {"Agility": 1, "Insight": 2, "Presence": 1}, [
        option("reed-circle", "Circle of Reeds", "You learned to bend with the river without letting it carry you away.", stats={"Agility": 1}, hp=1),
        option("stone-circle", "Circle of Stones", "You spent enough winters on the old banks to take a hit and hold your ground.", hp=2, protection=1),
        option("storm-circle", "Circle of Storms", "You read the sky the way others read a face, then strike when the time is right.", stats={"Insight": 1}, damage_bonus=1),
    ], weapon="ash-staff", armor="reed-leather", cloak="mire-cloak", boots="tracker-boots", accessory="herbal-brooch"),
    profession("monk", "Monk", "A practiced traveler who makes every step and breath count.", 10, {"Might": 1, "Agility": 2, "Insight": 1}, [
        option("still-water", "Way of Still Water", "When a room grows loud, you hear the quiet thing that matters.", stats={"Insight": 1, "Presence": 1}),
        option("turning-reed", "Way of the Turning Reed", "You slip just far enough aside and let the next step carry you.", stats={"Agility": 1}, hp=1),
        option("iron-palm", "Way of the Iron Palm", "You train to put the full weight of a step behind a single strike.", stats={"Might": 1}, damage_bonus=1),
    ], weapon="guard-spear", cloak="no-cloak", boots="felt-shoes"),
    profession("sorcerer", "Sorcerer", "An innately magical traveler with a talent for holding attention under pressure.", 8, {"Agility": 1, "Insight": 1, "Presence": 2}, [
        option("river-blood", "River Blood", "You feel shifts in the water before the surface shows them.", stats={"Agility": 1, "Insight": 1}),
        option("cinder-soul", "Cinder Soul", "When you're cornered, the heat within keeps your hands steady.", hp=1, damage_bonus=1),
        option("star-spark", "Star Spark", "A patient light helps you keep your bearings even when the night closes in.", stats={"Presence": 1}, protection=1),
    ], weapon="lantern-staff", armor="travel-robes", head="sun-circlet", cloak="fog-shawl", accessory="river-amulet"),
    profession("warlock", "Warlock", "A keeper of a private bargain who knows what a promise can cost.", 8, {"Insight": 2, "Presence": 2}, [
        option("drowned-pact", "Drowned Pact", "A voice from the deep taught you to listen for the sound behind the sound.", stats={"Insight": 1}, hp=2),
        option("ember-pact", "Ember Pact", "The terms are always clear when you make them beside a fire.", stats={"Presence": 1}, damage_bonus=1),
        option("thorn-pact", "Thorn Pact", "Your side of the bargain bears thorns for anyone who gets too close.", stats={"Agility": 1}, protection=1),
    ], weapon="bright-dagger", offhand="tide-tome", head="wayfarer-hood", cloak="ember-mantle", accessory="threaded-ring"),
]


def look(key, name, description):
    return {"id": key, "name": name, "description": description}


APPEARANCE = {
    "hair": [
        look("cropped", "Cropped", "Close-cut hair with an even outline."),
        look("swept", "Swept", "An off-center part swept over the brow."),
        look("long", "Long", "Loose hair reaching past the shoulders."),
        look("braids", "Braids", "Two braids tied away from the eyes."),
        look("bald", "Shaved", "A clean-shaven scalp."),
        look("curly", "Curls", "Rounded curls layered around the face."),
        look("mohawk", "Mohawk", "A raised crest with closely cropped sides."),
        look("bun", "Bun", "Hair gathered into a knot above the brow."),
        look("bob", "Bob", "A chin-length cut with an off-center part."),
        look("locs", "Locs", "Long, individually defined locs framing the face."),
        look("undercut", "Undercut", "Clipped sides with a longer top swept to one side."),
    ],
    "build": [
        look("slender", "Slender", "A lean outline with narrow shoulders."),
        look("balanced", "Balanced", "An even outline and relaxed stance."),
        look("broad", "Broad", "A sturdy outline and broad shoulders."),
        look("stout", "Stout", "A compact outline with a wide stance."),
    ],
    "skin": [
        look("fair", "Fair", "Light skin with cool undertones."),
        look("tawny", "Tawny", "Warm golden brown."),
        look("brown", "Brown", "A rich copper brown."),
        look("deep", "Deep", "Deep brown with warm undertones."),
        look("ash", "Ash", "Muted gray with cool undertones."),
        look("moss", "Moss", "Deep green with warm undertones."),
        look("crimson", "Crimson", "Deep brick red."),
        look("azure", "Azure", "Cool river blue."),
        look("porcelain", "Porcelain", "A pale ivory tone with cool shadows."),
        look("plum", "Plum", "A muted violet tone."),
        look("gold", "Gold", "Sunlit gold with ochre shadows."),
        look("olive", "Olive", "Muted yellow green."),
        look("slate", "Slate", "Deep violet gray."),
        look("obsidian", "Obsidian", "Violet black."),
        look("brass", "Brass", "A muted yellow metal."),
        look("bronze", "Bronze", "Russet bronze."),
        look("copper", "Copper", "Red-orange copper."),
        look("silver", "Silver", "Cool silver."),
        look("ivory", "Ivory", "Soft warm ivory."),
        look("jade", "Jade", "A rich blue green."),
        look("sapphire", "Sapphire", "Deep blue."),
        look("amber", "Amber", "A warm orange."),
    ],
    "eyes": [
        look("hazel", "Hazel", "Green-brown irises."),
        look("amber", "Amber", "Golden amber irises."),
        look("blue", "Blue", "Clear blue irises."),
        look("green", "Green", "Moss-green irises."),
        look("silver", "Silver", "Pale gray irises."),
        look("violet", "Violet", "Soft violet irises."),
        look("red", "Red", "Crimson irises."),
        look("white", "White", "Luminous white irises."),
        look("mismatched", "Amber and blue", "One amber iris and one ice-blue iris."),
    ],
    "face": [
        look("heart", "Heart", "High cheekbones that taper into a short chin."),
        look("oval", "Oval", "A longer, rounded jawline."),
        look("square", "Square", "A broad, straight jawline."),
        look("angular", "Angular", "Defined cheeks with a tapered jaw."),
        look("round", "Round", "Rounded cheeks and a soft chin."),
        look("long", "Long", "An elongated outline with a tall forehead."),
    ],
    "hair_color": [
        look("night", "Night black", "Black with cool undertones."),
        look("chestnut", "Chestnut", "Deep reddish brown."),
        look("straw", "Straw blond", "Warm, muted blond."),
        look("copper", "Copper", "Warm copper red."),
        look("silver", "Silver", "Cool silver gray."),
        look("white", "White", "Pale white with cool highlights."),
        look("indigo", "Indigo", "An inky violet-blue."),
        look("jade", "Jade", "A soft blue-green."),
        look("rose", "Rose", "A saturated rose pink."),
    ],
    "nose_shape": [
        look("straight", "Straight", "A smooth bridge leading to an even tip."),
        look("aquiline", "Aquiline", "A high bridge with a slight hook in profile."),
        look("button", "Button", "A short bridge and a lifted, rounded tip."),
        look("broad", "Broad", "A wider bridge and nostrils."),
        look("crooked", "Crooked", "A bridge that bends off center."),
    ],
    "eye_shape": [
        look("almond", "Almond", "Tapered corners around an open iris."),
        look("hooded", "Heavy-lidded", "A low upper lid partly covers the iris."),
        look("round", "Round", "A taller opening with a rounded upper lid."),
        look("upturned", "Upturned", "The outer corners rise above the inner corners."),
    ],
    "brow_shape": [
        look("natural", "Natural", "A gentle arch on both sides."),
        look("straight", "Straight", "Low brows with a level line."),
        look("arched", "Arched", "Both brows lift toward their outer peaks."),
        look("skeptical", "One raised brow", "One eyebrow sits higher than the other."),
    ],
    "hair_part": [
        look("natural", "Original part", "Use the hairstyle’s own part."),
        look("left", "Left part", "Part the hair on the character’s left."),
        look("center", "Center part", "Divide the hair at the center."),
        look("right", "Right part", "Part the hair on the character’s right."),
    ],
    "hair_streak": [
        look("none", "None", "Keep the hair its base color."),
        look("crimson", "Crimson", "A ribbon of bright red in the hair."),
        look("silver", "Silver", "A silver highlight in the hair."),
        look("gold", "Gold", "A golden highlight in the hair."),
        look("teal", "Teal", "A blue-green streak in the hair."),
    ],
    "lighting": [
        look("studio", "Studio", "Balanced light for reviewing colors and features."),
        look("amber", "Amber", "Warm light with violet in the shadows."),
        look("overcast", "Overcast", "Cool light like a clouded sky."),
    ],
    "face_detail": [
        look("none", "None", "An unmarked face."),
        look("freckles", "Freckles", "Small flecks across the cheeks."),
        look("scar", "Scar", "A pale diagonal scar."),
        look("crackle", "Crackle", "Fine cracks like fired glaze."),
    ],
    "adornment": [
        look("none", "None", "No portrait accessory."),
        look("spectacles", "Spectacles", "Circular spectacles with a fine bridge."),
        look("earrings", "Earrings", "A pair of small hanging ornaments."),
        look("face-paint", "Face paint", "Graphic marks painted over the face."),
    ],
    "style": [
        look("simple", "Simple", "A plain shirt and clean neckline."),
        look("workwear", "Workwear", "Practical layers with visible stitching."),
        look("formal", "Formal", "A structured collar and lapels."),
        look("street", "Streetwear", "A loose collar and layered top."),
        look("woodland", "Woodland", "Draped layers with a leaf-like outline."),
    ],
    "clothing_color": [
        look("auto", "Default palette", "Use the outfit's original colors."),
        look("cream", "Cream", "Warm off-white cloth."),
        look("umber", "Umber", "Earthy brown cloth."),
        look("burgundy", "Burgundy", "Dark red cloth."),
        look("forest", "Forest", "Deep green cloth."),
        look("navy", "Navy", "Deep blue cloth."),
        look("violet", "Violet", "Muted purple cloth."),
        look("black", "Black", "Near-black cloth."),
    ],
}

# Stable, bounded IDs keep the appearance recipe identical across saves,
# the browser and the optional studio exporter. Age here is surface detail.
FACE_CONTROLS = {
    "jaw_width": ("Jaw width", "Tapered", "Square"),
    "cheek_relief": ("Cheekbones", "Soft", "High"),
    "bridge_height": ("Nose or muzzle", "Low", "High"),
    "eye_spacing": ("Eye spacing", "Close", "Wide"),
    "lip_volume": ("Lips or muzzle pad", "Thin", "Full"),
    "face_age": ("Facial aging", "Soft", "Weathered"),
}
for field, (title, low, high) in FACE_CONTROLS.items():
    APPEARANCE[field] = [
        look(f"step-{n}", "Natural" if n == 5 else f"{low if n < 5 else high} {abs(n-5)}", title)
        for n in range(11)
    ]

DEFAULT_APPEARANCE = {
    **dict.fromkeys(FACE_CONTROLS, "step-5"),
    "hair": "cropped", "build": "balanced", "skin": "tawny", "eyes": "hazel", "face": "oval", "hair_color": "chestnut",
    "face_detail": "none", "adornment": "none", "style": "simple", "clothing_color": "auto",
    "nose_shape": "straight", "eye_shape": "almond", "brow_shape": "natural",
    "hair_part": "natural", "hair_streak": "none", "lighting": "studio",
}

GENDERS = [
    {"id": "male", "name": "Male"},
    {"id": "female", "name": "Female"},
    {"id": "nonbinary", "name": "Non-binary"},
]

DEFAULTS = {
    "race": "human", "class": "fighter", "subclass": "vanguard",
    "equipment": DEFAULT_EQUIPMENT, "appearance": DEFAULT_APPEARANCE, "gender": None,
    "profile": {}, "spells": None,
}

RACE_APPEARANCE = {
    "elf": {"face": "angular", "build": "slender"},
    "dwarf": {"face": "square", "build": "stout"},
    "halfling": {"face": "heart", "build": "stout"},
    "dragonborn": {"skin": "crimson", "hair": "bald", "eyes": "amber", "build": "broad"},
    "tiefling": {"skin": "ash", "eyes": "violet", "face": "angular"},
    "half-orc": {"skin": "moss", "build": "broad", "face": "square"},
    "gnome": {"face": "heart", "build": "slender"},
}


# A lineage uses the existing race ID channel all the way through saves,
# character exchange and narration. Its family controls the second picker.
# Bonuses are Brackenreach's own four-ability rules.
def _ancestry(key, name, traits, scores, skin="tawny", face="oval", build="balanced",
              eyes="hazel", hair="cropped", color="chestnut", *, family=None, group="Other realms", **features):
    stats = {a: scores.count(a[0]) for a in ABILITIES if a[0] in scores}
    RACES.append(option(key, name, traits, stats=stats, origin=family or key, category=group))
    RACE_APPEARANCE[key] = dict(skin=skin, face=face, build=build, eyes=eyes, hair=hair, hair_color=color, **features)


for _base in RACES:
    _base.update(origin=_base["id"], category="Core")
_ancestry("half-elf", "Half-Elf", "Human proportions with shorter, gently swept ear tips.", "AP", group="Core")
_ancestry("drow", "Drow", "Deep violet skin, pale hair and long, raised ears.", "AI",
          "plum", "angular", "slender", "violet", color="white", group="Core")
_ancestry("githyanki", "Githyanki", "A narrow bridge, swept ears and stippled temples.", "MA",
          "moss", "long", "slender", "amber", nose_shape="button", group="Core")
_ancestry("aasimar", "Aasimar", "Luminous eyes and paired rays of light along the temples.", "IP",
          "brown", "oval", "balanced", "silver", group="Core")
_ancestry("goliath", "Goliath", "A tall, broad figure with stone markings on the brow.", "MM",
          "ash", "square", "broad", "blue", "bald", group="Core")
_ancestry("orc", "Orc", "A heavy brow, strong neck, sloping ears and pronounced lower tusks.", "MP",
          "moss", "square", "broad", "amber", group="Core", nose_shape="broad")
_ancestry("githzerai", "Githzerai", "A shallow nose and tapering ears frame an angular face.", "II",
          "olive", "angular", "slender", "silver", nose_shape="button")

# Each branch inherits the family's rule bonuses. Players may change any
# suggested colours after choosing a lineage.
def _branch(family, key, name, **appearance):
    root = next(r for r in RACES if r["id"] == family)
    RACES.append({**root, "id": key, "name": name})
    RACE_APPEARANCE[key] = {**RACE_APPEARANCE.get(family, {}), **appearance}


_branch("elf", "high-elf", "High Elf", skin="fair", eyes="blue")
_branch("elf", "wood-elf", "Wood Elf", skin="brown", eyes="green")
_branch("elf", "sea-elf", "Sea Elf", skin="azure", eyes="silver")
_branch("elf", "astral-elf", "Astral Elf", skin="porcelain", eyes="white", hair_color="silver")
_branch("elf", "eladrin", "Eladrin", skin="gold", eyes="green", hair_color="copper")
_branch("elf", "shadar-kai", "Shadar-kai", skin="ash", eyes="silver", hair_color="night")
_branch("elf", "lorwyn-elf", "Lorwyn-Shadowmoor Elf", skin="olive", hair_color="night")
_branch("drow", "lolth-sworn", "Lolth-Sworn Drow", skin="slate", eyes="red")
_branch("drow", "seldarine", "Seldarine Drow", skin="plum", eyes="blue", hair_color="silver")
_branch("half-elf", "high-half-elf", "High Half-Elf", skin="fair", eyes="blue", face="angular")
_branch("half-elf", "wood-half-elf", "Wood Half-Elf", skin="brown", eyes="green")
_branch("half-elf", "drow-half-elf", "Drow Half-Elf", skin="slate", hair_color="silver", eyes="violet")
_branch("half-elf", "khoravar", "Khoravar", face="heart", eyes="amber")
_branch("halfling", "lightfoot", "Lightfoot Halfling", build="slender", eyes="green")
_branch("halfling", "strongheart", "Strongheart Halfling", face="round", skin="brown")
_branch("halfling", "ghostwise", "Ghostwise Halfling", skin="ash", eyes="silver")
_branch("dwarf", "gold-dwarf", "Gold Dwarf", skin="brown", eyes="amber")
_branch("dwarf", "shield-dwarf", "Shield Dwarf", skin="fair", hair_color="copper")
_branch("dwarf", "duergar", "Duergar", skin="slate", hair_color="silver")
_branch("gnome", "forest-gnome", "Forest Gnome", skin="brown", eyes="green")
_branch("gnome", "rock-gnome", "Rock Gnome", face="round", eyes="blue")
_branch("gnome", "deep-gnome", "Deep Gnome", skin="ash", eyes="silver", hair_color="night")
_branch("tiefling", "asmodeus", "Asmodeus Tiefling", skin="crimson", eyes="amber")
_branch("tiefling", "mephistopheles", "Mephistopheles Tiefling", skin="azure", eyes="silver")
_branch("tiefling", "zariel", "Zariel Tiefling", skin="bronze", eyes="red")
_branch("tiefling", "feral-tiefling", "Feral Tiefling", skin="plum", eyes="amber")
for _metal, _skin in {
    "black": "obsidian", "blue": "azure", "brass": "brass", "bronze": "bronze", "copper": "copper",
    "gold": "gold", "green": "moss", "red": "crimson", "silver": "silver", "white": "porcelain",
    "amethyst": "plum", "crystal": "ivory", "emerald": "jade", "sapphire": "sapphire", "topaz": "amber",
}.items():
    _branch("dragonborn", _metal+"-dragonborn", _metal.title()+" Dragonborn", skin=_skin)

_ancestry("changeling", "Changeling", "Pale, quiet features and glassy eyes.", "AP", "porcelain", "heart", "slender", "white", color="white")
_branch("changeling", "lorwyn-changeling", "Lorwyn Changeling", skin="azure", eyes="green")
_ancestry("kalashtar", "Kalashtar", "Delicate paired markings rise along the brows.", "IP", "deep", "angular", eyes="blue")
_ancestry("warforged", "Warforged", "Segmented metal cheeks and a bright central crest.", "MI", "bronze", "square", "broad", "blue", "bald")
_ancestry("autognome", "Autognome", "A small brass body with a fitted faceplate.", "AI", "brass", "round", "stout", "green", "bald")
_ancestry("plasmoid", "Plasmoid", "A smooth, jelly-like silhouette with suspended motes.", "AP", "jade", "round", "balanced", "white", "bald")
_ancestry("vedalken", "Vedalken", "A tall, hairless figure with blue skin.", "II", "azure", "long", "slender", "silver", "bald")
_ancestry("simic-hybrid", "Simic Hybrid", "Finlike ear frills and layered dermal ridges.", "MA", "jade", "angular", eyes="amber")
_ancestry("dhampir", "Dhampir", "A cold complexion with two fine upper fangs.", "AP", "porcelain", "angular", "slender", "red", color="night")
_ancestry("reborn", "Reborn", "Faint binding seams cross a weathered face.", "MI", "ash", "long", eyes="white")
_ancestry("hexblood", "Hexblood", "A forked crown grows around the temples.", "IP", "plum", "heart", eyes="amber")
_ancestry("duskling", "Duskling", "Indigo features framed by small, winged ears.", "AI", "slate", "heart", eyes="violet", color="indigo")
_ancestry("triton", "Triton", "Webbed ears flare along a sea-blue jaw.", "MP", "azure", "angular", eyes="blue")
_ancestry("fairy", "Fairy", "Diaphanous leaf-shaped wings and small pointed ears.", "AP", "fair", "heart", "slender", "green")
_branch("fairy", "faerie", "Faerie", skin="plum", eyes="silver", hair_color="indigo")
_ancestry("satyr", "Satyr", "Curved horns, a fine muzzle and split hooves.", "AP", "brown", eyes="amber")
_ancestry("firbolg", "Firbolg", "A large forest dweller with a broad nose and low ears.", "MI", "ash", "round", "broad", nose_shape="broad")
_ancestry("kender", "Kender", "Compact stature, tapered ears and keen eyes.", "AP", "fair", "angular", "slender", "green")
_ancestry("kithkin", "Kithkin", "A compact frame with round eyes and a high brow.", "IP", "brown", "round", eye_shape="round")
_ancestry("goblin", "Goblin", "Wide, lateral ears and sharp teeth on a small frame.", "AA", "moss", "heart", "slender", "amber")
_branch("goblin", "boggart", "Boggart", skin="bronze", face="round")
_ancestry("hobgoblin", "Hobgoblin", "A strong red brow and long side-swept ears.", "MI", "crimson", "square", "broad", "amber")
_ancestry("bugbear", "Bugbear", "Long arms, shaggy cheeks and a short muzzle.", "MA", "brown", "square", "broad", "amber")
_ancestry("verdan", "Verdan", "Green skin and wide, horizontally swept ears.", "IP", "jade", "oval", "balanced", "silver")

for _kind, _tone, _eye in [("Air", "porcelain", "blue"), ("Water", "azure", "green"),
                          ("Earth", "bronze", "amber"), ("Fire", "crimson", "red")]:
    _ancestry(_kind.lower()+"-genasi", _kind+" Genasi", "Elemental traces follow the cheek and brow.",
              "IP", _tone, "angular", eyes=_eye, group="Elemental")
_ancestry("flamekin", "Flamekin", "Ember points grow from dark stone skin.", "MP", "obsidian", "angular", eyes="red", hair="bald", group="Elemental")
_ancestry("rimekin", "Rimekin", "A crest of icy facets frames a pale brow.", "AI", "porcelain", "angular", eyes="blue", hair="bald", group="Elemental")

# Nonhuman forms share the equipment rig while retaining distinct heads.
for _id, _name, _traits, _scores, _skin, _face, _build in [
    ("aarakocra", "Aarakocra", "A hooked bill, swept head feathers and broad wings.", "AA", "bronze", "angular", "slender"),
    ("kenku", "Kenku", "Glossy plumage and a long, dark bill.", "AI", "obsidian", "angular", "slender"),
    ("owlin", "Owlin", "Large round eyes and a short beak framed by feathers.", "AI", "ivory", "round", "slender"),
    ("grung", "Grung", "A small amphibian with wide-set eyes.", "AA", "jade", "round", "slender"),
    ("locathah", "Locathah", "Fin-shaped ears and a narrow dorsal crest.", "MI", "olive", "round", "balanced"),
    ("kobold", "Kobold", "A narrow snout and a small, scaled frame.", "AI", "copper", "angular", "slender"),
    ("lizardfolk", "Lizardfolk", "An elongated muzzle and a ridged crown.", "MI", "moss", "oval", "broad"),
    ("yuan-ti", "Yuan-ti", "Reptilian eyes with scale clusters at the temples.", "IP", "olive", "angular", "slender"),
    ("tortle", "Tortle", "A rounded beak and domed shell.", "MI", "moss", "round", "stout"),
    ("giff", "Giff", "A deep rectangular muzzle and small round ears.", "MM", "ash", "square", "broad"),
    ("loxodon", "Loxodon", "Broad ears, ivory tusks and an articulated trunk.", "MI", "ash", "long", "broad"),
    ("leonin", "Leonin", "Feline muzzle and a heavy mane.", "MP", "gold", "square", "broad"),
    ("tabaxi", "Tabaxi", "High feline ears and a short whiskered muzzle.", "AA", "copper", "heart", "slender"),
    ("lupin", "Lupin", "Tapering canine muzzle and upright ears.", "AI", "brown", "angular", "balanced"),
    ("shifter", "Shifter", "Pointed ears and cheek fur hint at a bestial origin.", "MA", "tawny", "angular", "balanced"),
    ("harengon", "Harengon", "An upright pair of long ears and a small split lip.", "AA", "ivory", "round", "slender"),
    ("hadozee", "Hadozee", "Broad round ears and a projecting muzzle.", "AI", "brown", "round", "slender"),
    ("minotaur", "Minotaur", "Outward horns and a broad bovine muzzle.", "MM", "brown", "square", "broad"),
    ("centaur", "Centaur", "An equine lower body carries a human torso.", "MA", "tawny", "oval", "broad"),
    ("bariaur", "Bariaur", "A horned head and a four-legged, woolly lower body.", "MI", "brown", "square", "stout"),
    ("thri-kreen", "Thri-kreen", "Curving antennae, chitinous mandibles and a second set of arms.", "AA", "olive", "angular", "slender"),
]:
    _ancestry(_id, _name, _traits, _scores, _skin, _face, _build, "amber",
              "cropped" if _id in {"centaur","bariaur","shifter","yuan-ti"} else "bald", group="Beast and kin")



def catalog():
    """Return the public character choices and their effects."""
    races = [{**race, "starting_appearance": {**DEFAULT_APPEARANCE, **RACE_APPEARANCE.get(race["id"], {})}} for race in RACES]
    return deepcopy({
        "races": races, "classes": CLASSES, "equipment": EQUIPMENT,
        "appearance": APPEARANCE, "face_controls": FACE_CONTROLS, "genders": GENDERS, "defaults": DEFAULTS,
        "appearance_description_limit": portrait_description.DESCRIPTION_LIMIT,
        "life_stages": character_profile.STAGES, "max_age": character_profile.MAX_AGE, "magic": spellbook.catalog(),
    })


def choose(options, value, label):
    for entry in options:
        if entry["id"] == value:
            return entry
    raise ValueError(f"Choose a valid {label}.")


def merge_settings(value, defaults, label):
    if not isinstance(value, dict) or (value.keys() - defaults.keys()):
        raise ValueError(f"Choose valid {label} settings.")
    return {**defaults, **value}


def character_appearance(choices, defaults):
    appearance = merge_settings(choices, defaults, "appearance")
    for group, value in appearance.items():
        choose(APPEARANCE[group], value, group.replace("_", " "))
    return appearance


PORTRAIT_LABELS = {
    **{k: v[0] for k, v in FACE_CONTROLS.items()},
    "hair": "Hairstyle", "hair_color": "Hair color", "build": "Build", "skin": "Skin tone", "eyes": "Eyes",
    "face": "Face shape", "face_detail": "Face detail", "adornment": "Accessory", "style": "Clothing style",
    "clothing_color": "Clothing color",
    "nose_shape": "Nose", "eye_shape": "Eye shape", "brow_shape": "Brows", "hair_part": "Hair part",
    "hair_streak": "Hair streak", "lighting": "Portrait light",
}


def portrait_summary(visual, description=""):
    """Describe selected portrait traits using names from the game catalog."""
    defaults = {**DEFAULT_APPEARANCE, **RACE_APPEARANCE.get(visual.get("race"), {})}
    explicit = portrait_description.interpret(description, APPEARANCE)["appearance"] if description else {}
    return [f"{PORTRAIT_LABELS[field]}: {entry['name']}" for field, entries in APPEARANCE.items()
            if field in explicit or visual.get(field) != defaults[field]
            for entry in entries if entry["id"] == visual.get(field)]


def build(name, choices=None, *, mode="adventure"):
    """Turn validated choices into the character sheet used by the rules engine."""
    if not isinstance(name, str) or not name.strip():
        raise ValueError("Enter a name for your hero.")
    if choices is None:
        choices = {}
    if mode not in ("adventure", "relationship", "business", "general"):
        raise ValueError("Choose a valid story mode.")
    grounded = mode != "adventure"
    grounded_defaults = {"gender": None, "profile": {}, "appearance": DEFAULT_APPEARANCE}
    settings = merge_settings(choices, grounded_defaults if grounded else DEFAULTS, "character")
    gender = choose(GENDERS, settings["gender"], "gender") if settings["gender"] is not None else None
    identity = {"gender": gender["name"], "gender_id": gender["id"]} if gender else {}
    portrait = {"gender": gender["id"]} if gender else {}
    profile = character_profile.validate(settings["profile"], human=grounded or settings["race"] == "human")
    if profile:
        identity["profile"] = profile
    if "life_stage" in profile:
        portrait["life_stage"] = profile["life_stage"]
    if grounded:
        appearance = character_appearance(choices["appearance"], DEFAULT_APPEARANCE) if "appearance" in choices else {}
        visual = {"race": "human", **appearance, **portrait}
        summary = portrait_summary(visual, profile.get("appearance", ""))
        return {"name": name, "grounded": True, "visual": visual, **identity,
                **({"visual_summary": summary} if summary else {})}
    race = choose(RACES, settings["race"], "race")
    role = choose(CLASSES, settings["class"], "class")
    subclass = choose(role["subclasses"], choices.get("subclass", role["default_subclass"]), "subclass for this class")
    gear_settings = merge_settings(choices.get("equipment", {}), role["starting_equipment"], "equipment")
    equipped_items = {slot: choose(options, gear_settings[slot], slot) for slot, options in EQUIPMENT.items()}
    appearance_settings = {**DEFAULT_APPEARANCE, **RACE_APPEARANCE.get(race["id"], {})}
    appearance = character_appearance(choices.get("appearance", {}), appearance_settings)

    sources = [race, role, subclass, *equipped_items.values()]
    abilities = {
        ability: max(-2, min(5, sum(source["stats"].get(ability, 0) for source in sources)))
        for ability in ABILITIES
    }
    hp = role["base_hp"] + sum(source.get("hp", 0) for source in sources)
    weapon = equipped_items["weapon"]
    damage = min(7, weapon["damage"] + sum(source.get("damage_bonus", 0) for source in sources))
    protection = min(2, sum(source.get("protection", 0) for source in sources))
    inventory = [item["name"] for item in equipped_items.values() if item["look"] not in {"bare", "empty"}]
    sigil = SUBCLASS_SIGILS[role["subclasses"].index(subclass) % len(SUBCLASS_SIGILS)]
    visual = {"race": race["id"], "class": role["id"], "subclass": subclass["id"], "sigil": sigil, **appearance, **portrait}
    summary = portrait_summary(visual, profile.get("appearance", ""))
    return {
        "name": name, "race": race["name"], "class": role["name"], "subclass": subclass["name"], "level": 1, **identity,
        "race_id": race["id"], "class_id": role["id"], "subclass_id": subclass["id"],
        "hp": hp, "max_hp": hp, "inventory": inventory, "abilities": abilities,
        "equipment": deepcopy(equipped_items), "appearance": appearance, "visual": visual,
        **({"visual_summary": summary} if summary else {}),
        "spellbook": spellbook.prepare(role["id"], subclass["id"], settings["spells"]),
        "combat": {"ability": weapon["ability"], "damage": damage, "protection": protection, "weapon": weapon["name"]},
    }
