"""Everything between a sculpted shape and a finished GLB: fewer triangles, textures, export and pictures."""

import math
import os

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
MODELS = os.path.join(ROOT, "assets-src", "realistic", "models")
SOURCES = os.path.join(ROOT, "assets-src", "realistic", "blend")
PICTURES = os.environ.get("BROWNOUT_PICTURES")


def start():
    """An empty scene in metres, with the renderer that can bake."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.fps = 30
    scene.view_settings.view_transform = "Standard"


def only(*things):
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.hide_set(False)
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[-1]


def triangles(thing):
    return sum(len(face.vertices) - 2 for face in thing.data.polygons)


def reduced(thing, name, count, keep=None):
    """A copy with about this many triangles. `keep` is 0 to 1 per corner: where to save detail."""
    copy = thing.copy()
    copy.data = thing.data.copy()
    copy.name = copy.data.name = name
    bpy.context.collection.objects.link(copy)
    only(copy)
    modifier = copy.modifiers.new("fewer", "DECIMATE")
    modifier.ratio = min(1, count / triangles(copy))
    modifier.use_collapse_triangulate = True
    if keep is not None:
        group = copy.vertex_groups.new(name="keep")
        for level in range(1, 11):
            corners = np.nonzero(np.round(np.asarray(keep) * 10) == level)[0]
            group.add([int(c) for c in corners], level / 10, "REPLACE")
        modifier.vertex_group = group.name
        modifier.invert_vertex_group = True
        modifier.vertex_group_factor = 1.0
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    copy.data.validate()
    copy.data.shade_smooth()
    return copy


def unwrap(thing, angle=66, margin=0.004, enlarge=None):
    """`enlarge` moves corners while unwrapping: what it makes larger gets more of the texture."""
    only(thing)
    corners = np.empty(len(thing.data.vertices) * 3, dtype=np.float32)
    thing.data.vertices.foreach_get("co", corners)
    if enlarge:
        thing.data.vertices.foreach_set("co", enlarge(corners.reshape(-1, 3)).astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")
    thing.data.vertices.foreach_set("co", corners)
    thing.data.update()


def image(name, size, color=True, fill=(0.5, 0.5, 0.5, 1)):
    picture = bpy.data.images.new(name, size, size, float_buffer=False)
    picture.colorspace_settings.name = "sRGB" if color else "Non-Color"
    picture.generated_color = fill
    return picture


def pixels(picture):
    flat = np.empty(picture.size[0] * picture.size[1] * 4, dtype=np.float32)
    picture.pixels.foreach_get(flat)
    return flat.reshape(picture.size[1], picture.size[0], 4)


def set_pixels(picture, values):
    picture.pixels.foreach_set(np.asarray(values, dtype=np.float32).ravel())
    picture.update()
    picture.pack()


def painted_material(name, layer="paint"):
    """Shows the colours of the corners, as light, so they can be baked as they are."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    source = nodes.new("ShaderNodeVertexColor")
    source.layer_name = layer
    light = nodes.new("ShaderNodeEmission")
    links.new(source.outputs["Color"], light.inputs["Color"])
    links.new(light.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    return material


def textured_material(name, color, normal=None, roughness=0.9, metallic=0.0, strength=1.0):
    """What the game gets: a colour and a normal texture."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    # Everything is a closed shape, so nobody sees the inside.
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = color
    links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    if normal:
        bumps = nodes.new("ShaderNodeTexImage")
        bumps.image = normal
        turn = nodes.new("ShaderNodeNormalMap")
        turn.inputs["Strength"].default_value = strength
        links.new(bumps.outputs["Color"], turn.inputs["Color"])
        links.new(turn.outputs["Normal"], shader.inputs["Normal"])
    return material


def bake(detailed, simple, name, size, reach=0.02, shade=0.75, normals=True, distance=0.25):
    """Moves colour, soft shade in the hollows and fine relief from a detailed mesh to a simple one."""
    scene = bpy.context.scene
    simple.data.materials.clear()
    target = bpy.data.materials.new(f"{name}-bake")
    target.use_nodes = True
    simple.data.materials.append(target)
    slot = target.node_tree.nodes.new("ShaderNodeTexImage")
    target.node_tree.nodes.active = slot
    settings = scene.render.bake
    settings.use_selected_to_active = True
    settings.cage_extrusion = reach
    settings.max_ray_distance = reach * 5
    settings.margin = 6

    def once(kind, picture, samples):
        slot.image = picture
        scene.cycles.samples = samples
        only(detailed, simple)
        bpy.ops.object.bake(type=kind)

    color = image(f"{name}-color", size)
    once("EMIT", color, 4)
    if shade > 0:
        if scene.world is None:
            scene.world = bpy.data.worlds.new("world")
        scene.world.light_settings.distance = distance
        dark = image(f"{name}-shade", size, color=False)
        once("AO", dark, 48)
        whole = pixels(color)
        light = pixels(dark)[:, :, :1]
        whole[:, :, :3] *= 1 - shade * (1 - np.clip(light, 0, 1))
        set_pixels(color, whole)
        bpy.data.images.remove(dark)
    relief = None
    if normals:
        relief = image(f"{name}-normal", size, color=False, fill=(0.5, 0.5, 1, 1))
        once("NORMAL", relief, 4)
        relief.pack()
    color.pack()
    simple.data.materials.clear()
    bpy.data.materials.remove(target)
    return color, relief


def export(path, things, clips=False, quality=82):
    """Writes a GLB for the game, and the scene it came from for whoever wants to go on by hand."""
    target = os.path.join(MODELS, path)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    only(*things)
    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=not clips,
        export_image_format="WEBP",
        export_image_quality=quality,
        export_animations=clips,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_skins=clips,
        export_all_influences=False,
        export_tangents=False,
        export_vertex_color="ACTIVE",
        export_extras=True,
    )
    os.makedirs(SOURCES, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    source = os.path.join(SOURCES, os.path.splitext(os.path.basename(path))[0] + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=source, compress=True)
    print(f"wrote {path}: {os.path.getsize(target) // 1024} KB, " + ", ".join(f"{t.name} {triangles(t)}" for t in things if t.type == "MESH"))


def picture(name, look_at, distance, angle=30, height=0.2, size=(640, 720), lens=50, power=1.0):
    """A quick picture to judge a model by. Only drawn when BROWNOUT_PICTURES names a folder."""
    if not PICTURES:
        return
    scene = bpy.context.scene
    aim = Vector(look_at)
    turn = math.radians(angle)
    eye = aim + Vector((math.sin(turn), -math.cos(turn), height)) * distance
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = lens
    camera.data.clip_start = 0.01
    camera.location = eye
    camera.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
    lamps = []
    for energy, spread, at in ((3.2 * power, 0.2, (0.5, 0.3, -0.7)), (1.0 * power, 1.5, (-0.8, 0.3, -0.3))):
        lamp = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        lamp.data.energy = energy
        lamp.data.angle = spread
        lamp.rotation_euler = Vector(at).to_track_quat("-Z", "Y").to_euler()
        lamps.append(lamp)
    for thing in (camera, *lamps):
        scene.collection.objects.link(thing)
    scene.camera = camera
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.2, 0.23, 0.27, 1)
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.filepath = os.path.join(PICTURES, name + ".png")
    bpy.ops.render.render(write_still=True)
    for thing in (camera, *lamps):
        bpy.data.objects.remove(thing)
