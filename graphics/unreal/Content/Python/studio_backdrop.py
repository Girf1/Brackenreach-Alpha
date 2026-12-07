"""Build the two-ring, lamplit paper from the original six-metre character stage."""

import unreal as ue


PAINT = """
float2 p = float2(length(RelativeCm.xy), -RelativeCm.z) / 600.0;
p.y += 0.5 - HaloCenter;
float radius = length(p);
float lamp = 0.82 * exp(-29.0 * dot(p, p));
// The authored wall, lamp and brass values were sRGB source colors. Mix in linear light.
float3 wall = pow((float3(.089,.069,.119) + .055) / 1.055, 2.4);
float3 glow = pow((float3(.280,.170,.225) + .055) / 1.055, 2.4);
float3 brass = pow((float3(.570,.415,.305) + .055) / 1.055, 2.4);
// Average the two ring edges over a pixel footprint so fine brass survives a journal crop.
float footprint = 0;
#if PIXELSHADER
footprint = fwidth(radius);
#endif
float2 samples = radius + float2(-.25,.25) * footprint;
float2 band = 1.0 - smoothstep(.0008, .0025, abs(samples - HaloRadius));
float2 fine = 1.0 - smoothstep(.0004, .0011, abs(samples - 1.09 * HaloRadius));
return lerp(lerp(wall, glow, lamp), brass, dot(band, float2(.24,.24)) + dot(fine, float2(.11,.11)));
"""


def framing(view, width_metres):
    # Each actor has a six-metre backdrop. The halo tracks the orthographic crop.
    if view == "portrait":
        return .47, .57 * width_metres / (1.08 * 6)
    return .425, .85 * width_metres / (2.55 * 6)


def material(root):
    assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
    name = "M_PlumHalo"
    path = root + "/" + name
    if assets.does_asset_exist(path):
        return assets.load_asset(path)
    mat = ue.AssetToolsHelpers.get_asset_tools().create_asset(name, root, ue.Material, ue.MaterialFactoryNew())
    mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    edit = ue.MaterialEditingLibrary
    create = edit.create_material_expression
    world = create(mat, ue.MaterialExpressionWorldPosition, -800, -250)
    origin = create(mat, ue.MaterialExpressionActorPositionWS, -800, -100)
    rel = create(mat, ue.MaterialExpressionSubtract, -530, -190)
    params = {}
    for index, (key, value) in enumerate((("HaloCenter", .47), ("HaloRadius", .095))):
        param = create(mat, ue.MaterialExpressionScalarParameter, -530, 20 + 160 * index)
        param.set_editor_property("parameter_name", key)
        param.set_editor_property("default_value", value)
        param.set_editor_property("use_custom_primitive_data", True)
        param.set_editor_property("primitive_data_index", index)
        params[key] = param
    shader = create(mat, ue.MaterialExpressionCustom, -200, -50)
    inputs = []
    for key in ("RelativeCm", *params):
        pin = ue.CustomInput()
        pin.set_editor_property("input_name", key)
        inputs.append(pin)
    shader.set_editor_property("inputs", inputs)
    shader.set_editor_property("code", PAINT)
    shader.set_editor_property("output_type", ue.CustomMaterialOutputType.CMOT_FLOAT3)
    wires = [(world, rel, "A"), (origin, rel, "B"), (rel, shader, "RelativeCm")]
    wires.extend((param, shader, key) for key, param in params.items())
    for source, target, pin_name in wires:
        if not edit.connect_material_expressions(source, "", target, pin_name):
            raise RuntimeError("Could not connect the native backdrop material pin " + pin_name)
    if not edit.connect_material_property(shader, "", ue.MaterialProperty.MP_EMISSIVE_COLOR):
        raise RuntimeError("Could not connect the native backdrop pigment.")
    edit.recompile_material(mat)
    if not assets.save_loaded_asset(mat):
        raise RuntimeError("Could not save the native backdrop material.")
    return mat
