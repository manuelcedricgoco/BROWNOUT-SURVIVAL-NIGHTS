"""From the numbers of one kind of infected to its meshes, textures, bones and clips."""

import bpy

from . import person, rig, sculpt, studio

NEAR, FAR = 5000, 1000


def modelled(look, voxel=0.004, size=1024):
    """The mesh for up close and the one for far away. Both use the same textures."""
    detailed = person.sculpted(look, voxel)
    detailed.data.materials.append(studio.painted_material("painted"))
    near = studio.reduced(detailed, "near", NEAR, person.detail(sculpt.places_of(detailed)))
    studio.unwrap(near, enlarge=person.enlarge)
    color, relief = studio.bake(detailed, near, look.name, size)
    near.data.materials.append(studio.textured_material("infected", color, relief))
    for layer in list(near.data.color_attributes):
        near.data.color_attributes.remove(layer)
    near.vertex_groups.clear()
    far = studio.reduced(near, "far", FAR)
    bpy.data.objects.remove(detailed)
    return near, far


def glowing_eyes():
    """Red, and lit by themselves: how players notice the infected in the dark."""
    for side in person.SIDES:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.0128, location=(side * 0.031, -0.0672, 1.65))
        bpy.context.object.name = f"eye{side}"
    studio.only(bpy.data.objects["eye1"], bpy.data.objects["eye-1"])
    bpy.ops.object.join()
    eyes = bpy.context.object
    eyes.name = eyes.data.name = "eyes"
    bpy.ops.object.transform_apply(location=True)
    material = bpy.data.materials.new("glow-eyes")
    material.use_nodes = True
    material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 0.04, 0.025, 1)
    eyes.data.materials.append(material)
    return eyes


def moving(near, far, eyes, crippled=False, running=False):
    skeleton = rig.skeleton()
    for mesh in (near, far):
        rig.bind(mesh, skeleton)
    rig.bind(eyes, skeleton, to="head")
    lying = rig.clips(skeleton, running)
    if crippled:
        for name in list(bpy.data.actions.keys()):
            bpy.data.actions.remove(bpy.data.actions[name])
        for name, (seconds, pose) in lying.items():
            rig.record(skeleton, name, seconds, pose)
    rig.rest(skeleton)
    return skeleton


def build(look, running=False, size=768, views=None):
    """Everything for one kind, from its looks to its file."""
    studio.start()
    near, far = modelled(look, size=size)
    eyes = glowing_eyes()
    skeleton = moving(near, far, eyes, look.crippled, running)
    studio.export(f"zombies/{look.name}.glb", (skeleton, near, far, eyes), clips=True)
    pictures(look.name, skeleton, near, far, **({"views": views} if views else {}))


def pictures(name, skeleton, near, far, views=(("walk", 0.25), ("chase", 0.1), ("attack", 0.2), ("attack", 0.4), ("death", 0.5), ("death", 1.0))):
    if not studio.PICTURES:
        return
    scene = bpy.context.scene
    far.hide_render = True
    studio.picture(f"{name}-front", (0, 0, 0.92), 3.0, angle=20)
    studio.picture(f"{name}-face", (0, -0.03, 1.6), 0.75, angle=25, height=0.05)
    for clip, share in views:
        action = bpy.data.actions[clip]
        skeleton.animation_data.action = action
        scene.frame_set(round(action.frame_range[1] * share))
        studio.picture(f"{name}-{clip}-{int(share * 100)}", (0, 0, 0.8), 3.4, angle=60, size=(420, 420))
