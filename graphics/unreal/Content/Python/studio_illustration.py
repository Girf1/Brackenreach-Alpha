"""Native material for the character stage's painted surfaces and ink silhouettes."""

import unreal as ue


PAINT = """
// Rotate the native world normal into the shared camera and light coordinate system.
float a = Quarter * 1.57079633;
float x = dot(GeomNormal.xy, float2(cos(a), sin(a)));
float z = dot(GeomNormal.xy, float2(-sin(a), cos(a)));
float3 n = normalize(float3(.9455186*x - .3255682*z, GeomNormal.z, .9455186*z + .3255682*x));
float3 key = normalize(float3(-.50,.74,.48));
float3 rim = normalize(float3(.68,.38,-.62));
float sun = saturate(dot(n,key));
float facet = .48*smoothstep(-.13,.24,dot(n,key)) + .34*smoothstep(.27,.70,sun) + .18*sun;
float3 fill = float3(.59,.61,.73), light = float3(1.18,1.13,1.03), edge = float3(.15,.21,.40);
if (Lighting > 1.5) {
    facet = .30*smoothstep(.08,.32,sun) + .70*sun;
    fill = float3(.68,.74,.83); light = float3(1.02,1.12,1.20); edge = float3(.11,.15,.21);
} else if (Lighting > .5) {
    fill = float3(.61,.46,.72); light = float3(1.29,1.03,.80); edge = float3(.29,.18,.40);
}
// Palette and brush values share the browser illustrator's sRGB pigment space.
float3 paint = Pigment * (lerp(fill,light,facet) + edge*saturate(dot(n,rim)));
float highlight = saturate(dot(n, normalize(key + float3(0,.04,1))));
if (Finish > 2.5) paint = Pigment;
else if (Finish > 1.5) paint += Pigment*.33 + smoothstep(.83,.98,highlight)*.36;
else if (Finish > .5) paint += float3(.22,.20,.16)*smoothstep(.84,.95,highlight);
float3 rgb = saturate(paint);
return lerp(rgb / 12.92, pow((rgb+.055)/1.055,2.4), step(.04045,rgb));
"""


def _parent(root, assets):
    edit = ue.MaterialEditingLibrary
    name = "M_CharacterPigment"
    path = root + "/" + name
    if assets.does_asset_exist(path):
        return assets.load_asset(path)
    mat = ue.AssetToolsHelpers.get_asset_tools().create_asset(name, root, ue.Material, ue.MaterialFactoryNew())
    mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
    create = edit.create_material_expression
    vertex_normal = create(mat, ue.MaterialExpressionVertexNormalWS, -800, -200)
    normal = create(mat, ue.MaterialExpressionVertexInterpolator, -550, -200)
    if not edit.connect_material_expressions(vertex_normal, "", normal, "VS"):
        raise RuntimeError("Could not pass the authored vertex normals to the character brush.")
    pins = {"GeomNormal": normal}
    for index, name in enumerate(("Quarter", "Lighting", "Finish", "Pigment")):
        cls = ue.MaterialExpressionVectorParameter if name == "Pigment" else ue.MaterialExpressionScalarParameter
        param = create(mat, cls, -550, index * 160)
        param.set_editor_property("parameter_name", name)
        if name in ("Quarter", "Lighting"):
            param.set_editor_property("use_custom_primitive_data", True)
            param.set_editor_property("primitive_data_index", index)
        pins[name] = param
    shader = create(mat, ue.MaterialExpressionCustom, -200, -100)
    inputs = []
    for name in pins:
        pin = ue.CustomInput()
        pin.set_editor_property("input_name", name)
        inputs.append(pin)
    shader.set_editor_property("inputs", inputs)
    shader.set_editor_property("code", PAINT)
    shader.set_editor_property("output_type", ue.CustomMaterialOutputType.CMOT_FLOAT3)
    for name, param in pins.items():
        if not edit.connect_material_expressions(param, "", shader, name):
            raise RuntimeError("Could not connect the character material pin " + name)
    if not edit.connect_material_property(shader, "", ue.MaterialProperty.MP_EMISSIVE_COLOR):
        raise RuntimeError("Could not connect the native character pigment.")
    edit.recompile_material(mat)
    if not assets.save_loaded_asset(mat):
        raise RuntimeError("Could not save the character material.")
    return mat


def apply(root, mesh, pigments):
    # Interchange creates a separate editable instance for each named glTF swatch. Reuse it
    # rather than generating a second palette every time a coat, complexion or blade changes.
    assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
    parent = _parent(root, assets)
    edit = ue.MaterialEditingLibrary
    for slot in mesh.static_materials:
        instance = slot.material_interface
        name = instance.get_name()
        if name not in pigments or not isinstance(instance, ue.MaterialInstanceConstant):
            raise RuntimeError("Interchange did not retain the character pigment slot " + name)
        rgb, finish = pigments[name]
        edit.set_material_instance_parent(instance, parent)
        color = ue.VectorParameterValue(parameter_info=ue.MaterialParameterInfo(name="Pigment"),
                                        parameter_value=ue.LinearColor(*rgb, 1))
        surface = ue.ScalarParameterValue(parameter_info=ue.MaterialParameterInfo(name="Finish"),
                                          parameter_value=float(finish))
        instance.set_editor_property("vector_parameter_values", [color])
        instance.set_editor_property("scalar_parameter_values", [surface])
        edit.update_material_instance(instance)
        applied = edit.get_material_instance_vector_parameter_value(instance, "Pigment")
        if max(abs(x-y) for x, y in zip(rgb, (applied.r, applied.g, applied.b))) > .0001:
            raise RuntimeError("The imported pigment does not match its source swatch: " + name)
        if not assets.save_loaded_asset(instance, only_if_is_dirty=False):
            raise RuntimeError("Could not save the imported pigment " + name)
