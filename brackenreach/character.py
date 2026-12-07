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
    option("human", "Human", "Versatile riverfolk with round ears and a keen eye for trouble.", stats={"Insight": 1}),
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

DEFAULT_APPEARANCE = {
    "hair": "swept", "build": "balanced", "skin": "tawny", "eyes": "hazel", "face": "oval", "hair_color": "chestnut",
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


def catalog():
    """Return the public character choices and their effects."""
    races = [{**race, "starting_appearance": {**DEFAULT_APPEARANCE, **RACE_APPEARANCE.get(race["id"], {})}} for race in RACES]
    return deepcopy({
        "races": races, "classes": CLASSES, "equipment": EQUIPMENT,
        "appearance": APPEARANCE, "genders": GENDERS, "defaults": DEFAULTS,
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
    kit = {slot: choose(options, gear_settings[slot], slot) for slot, options in EQUIPMENT.items()}
    appearance_settings = {**DEFAULT_APPEARANCE, **RACE_APPEARANCE.get(race["id"], {})}
    appearance = character_appearance(choices.get("appearance", {}), appearance_settings)

    sources = [race, role, subclass, *kit.values()]
    abilities = {
        ability: max(-2, min(5, sum(source["stats"].get(ability, 0) for source in sources)))
        for ability in ABILITIES
    }
    hp = role["base_hp"] + sum(source.get("hp", 0) for source in sources)
    weapon = kit["weapon"]
    damage = min(7, weapon["damage"] + sum(source.get("damage_bonus", 0) for source in sources))
    protection = min(2, sum(source.get("protection", 0) for source in sources))
    inventory = [item["name"] for item in kit.values() if item["look"] not in {"bare", "empty"}]
    sigil = SUBCLASS_SIGILS[role["subclasses"].index(subclass) % len(SUBCLASS_SIGILS)]
    visual = {"race": race["id"], "class": role["id"], "subclass": subclass["id"], "sigil": sigil, **appearance, **portrait}
    summary = portrait_summary(visual, profile.get("appearance", ""))
    return {
        "name": name, "race": race["name"], "class": role["name"], "subclass": subclass["name"], "level": 1, **identity,
        "race_id": race["id"], "class_id": role["id"], "subclass_id": subclass["id"],
        "hp": hp, "max_hp": hp, "inventory": inventory, "abilities": abilities,
        "equipment": deepcopy(kit), "appearance": appearance, "visual": visual,
        **({"visual_summary": summary} if summary else {}),
        "spellbook": spellbook.prepare(role["id"], subclass["id"], settings["spells"]),
        "combat": {"ability": weapon["ability"], "damage": damage, "protection": protection, "weapon": weapon["name"]},
    }
