"""The skeleton of the infected and how they move."""

import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from .person import JOINTS, joint
from .studio import only

FPS = 30


def bones(crippled=False):
    """Name: parent, head, tail."""
    found = {
        "hips": (None, JOINTS["hips"], JOINTS["spine"]),
        "spine": ("hips", JOINTS["spine"], JOINTS["chest"]),
        "chest": ("spine", JOINTS["chest"], JOINTS["neck"]),
        "neck": ("chest", JOINTS["neck"], JOINTS["head"]),
        "head": ("neck", JOINTS["head"], JOINTS["crown"]),
    }
    for side, end in ((1, ".L"), (-1, ".R")):
        found["upperArm" + end] = ("chest", joint("shoulder", side), joint("elbow", side))
        found["foreArm" + end] = ("upperArm" + end, joint("elbow", side), joint("wrist", side))
        found["hand" + end] = ("foreArm" + end, joint("wrist", side), joint("fingers", side))
        found["thigh" + end] = ("hips", joint("hip", side), joint("knee", side))
        found["shin" + end] = ("thigh" + end, joint("knee", side), joint("ankle", side))
        found["foot" + end] = ("shin" + end, joint("ankle", side), joint("toe", side))
    return found


def skeleton(name="rig"):
    data = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(rig)
    only(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, head, tail) in bones().items():
        new = data.edit_bones.new(bone)
        new.head, new.tail = head, tail
        new.roll = 0
        if parent:
            new.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
    return rig


def bind(thing, rig, sharpness=5.0, to=None):
    """Every corner follows the bones nearest to it, up to four, or only the one it is bound `to`."""
    names = list(bones())
    count = len(thing.data.vertices)
    at = np.empty(count * 3, dtype=np.float32)
    thing.data.vertices.foreach_get("co", at)
    at = at.reshape(-1, 3)
    away = np.empty((len(names), count), dtype=np.float32)
    for index, name in enumerate(names):
        _, head, tail = bones()[name]
        a, b = np.array(head, dtype=np.float32), np.array(tail, dtype=np.float32)
        way = b - a
        t = np.clip((at - a) @ way / (way @ way), 0, 1)
        away[index] = np.linalg.norm(at - a - t[:, None] * way, axis=1)
        x = at[:, 0]
        if name.startswith(("hips", "spine", "chest")):
            # Trunk bones run through the middle of something wide.
            away[index] = np.maximum(away[index] - (0.095 if name != "hips" else 0.06), 0.004)
        if name.startswith(("thigh", "shin", "foot")):
            side = 1 if name.endswith(".L") else -1
            away[index] += np.clip(-x * side, 0, 1) * 6
            if name.startswith("thigh"):
                away[index] += np.clip(at[:, 2] - 0.93, 0, 1) * 3
        if name.startswith("head"):
            away[index] = np.maximum(away[index] - 0.06, 0.004) + np.clip(1.555 - at[:, 2], 0, 1) * 2 * (at[:, 1] > -0.03)
        if name.startswith(("upperArm",)):
            side = 1 if name.endswith(".L") else -1
            away[index] += np.clip(0.15 - x * side, 0, 1) * 2.5
    weight = (1 / np.maximum(away, 0.004)) ** sharpness
    order = np.sort(weight, axis=0)
    weight[weight < order[-4]] = 0
    weight /= weight.sum(axis=0)
    weight[weight < 0.03] = 0
    weight /= weight.sum(axis=0)
    if to:
        weight = np.array([[float(name == to)] * count for name in names])
    thing.vertex_groups.clear()
    for index, name in enumerate(names):
        group = thing.vertex_groups.new(name=name)
        for corner in np.nonzero(weight[index])[0]:
            group.add([int(corner)], float(weight[index][corner]), "REPLACE")
    thing.parent = rig
    modifier = thing.modifiers.new("rig", "ARMATURE")
    modifier.object = rig


class Pose:
    """Turns of the joints in degrees, around the axes of the room: x leans forward, y tilts, z turns."""

    def __init__(self, rig):
        self.rig = rig
        self.turns = {}
        self.move = Vector((0, 0, 0))

    def turn(self, bone, x=0.0, y=0.0, z=0.0):
        rotation = Matrix.Rotation(math.radians(z), 3, "Z") @ Matrix.Rotation(math.radians(y), 3, "Y") @ Matrix.Rotation(math.radians(x), 3, "X")
        self.turns[bone] = rotation @ self.turns.get(bone, Matrix.Identity(3))
        return self

    def set(self):
        for bone in self.rig.pose.bones:
            rest = bone.bone.matrix_local.to_3x3()
            turned = rest.inverted() @ self.turns.get(bone.name, Matrix.Identity(3)) @ rest
            bone.rotation_quaternion = turned.to_quaternion()
            bone.location = (rest.inverted() @ self.move) if bone.name == "hips" else (0, 0, 0)

    def ground(self, soles=True):
        """Lets the lowest foot touch the ground, so nobody floats or sinks."""
        self.set()
        bpy.context.view_layer.update()
        bone = self.rig.pose.bones
        lowest = []
        for end in (".L", ".R"):
            foot = bone["foot" + end]
            rest = foot.bone.matrix_local
            for sole in ((0.0, 0.075, 0.0), (0.0, -0.165, 0.0)):
                x, y, z = joint("ankle", 1 if end == ".L" else -1)
                lowest.append((foot.matrix @ rest.inverted() @ Vector((x, sole[1], 0.0))).z)
        self.move.z -= min(lowest)
        self.set()


    def reach(self, end, ahead, high):
        """Bends one arm until its hand is this far ahead (y) and this high (z)."""
        bones = ("upperArm" + end, "foreArm" + end)

        def missed():
            self.set()
            bpy.context.view_layer.update()
            hand = self.rig.pose.bones["hand" + end].tail
            return (hand.y - ahead) ** 2 + (hand.z - high) ** 2

        best, step = missed(), 24.0
        while step > 0.6 and best > 1e-5:
            better = False
            for bone in bones:
                for change in (step, -step):
                    before = self.turns.get(bone, Matrix.Identity(3))
                    self.turn(bone, x=change)
                    now = missed()
                    if now < best:
                        best, better = now, True
                    else:
                        self.turns[bone] = before
            if not better:
                step /= 2


def record(rig, name, seconds, pose_at):
    """One clip. `pose_at(share, pose)` sets the pose at a share of the clip from 0 to 1."""
    action = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = action
    frames = max(1, round(seconds * FPS))
    last = {}
    for frame in range(frames + 1):
        pose = Pose(rig)
        pose_at(frame / frames, pose)
        pose.set()
        for bone in rig.pose.bones:
            rotation = bone.rotation_quaternion
            if bone.name in last and rotation.dot(last[bone.name]) < 0:
                bone.rotation_quaternion = rotation = -rotation
            last[bone.name] = rotation.copy()
            bone.keyframe_insert("rotation_quaternion", frame=frame)
            if bone.name == "hips":
                bone.keyframe_insert("location", frame=frame)
    action.use_fake_user = True
    return action


def wave(share, shift=0.0, times=1):
    return math.sin((share * times + shift) * math.tau)


def ease(share, start, end):
    """0 before start, 1 after end, soft in between."""
    t = min(1, max(0, (share - start) / (end - start)))
    return t * t * (3 - 2 * t)


def arms(pose, raised, spread=0.0, bent=20.0, uneven=0.0):
    """Arms from hanging (0) to reaching ahead (90). The model holds them 39 degrees away from the body."""
    for side, end in ((1, ".L"), (-1, ".R")):
        up = raised + uneven * side
        # First down to the side, then forward.
        pose.turn("upperArm" + end, y=side * (33 - spread))
        pose.turn("upperArm" + end, x=-up)
        pose.turn("foreArm" + end, x=-bent * 0.8, y=side * 4)
        pose.turn("hand" + end, x=-8)


def stand(pose, stoop=10.0, head=0.0):
    pose.turn("spine", x=stoop * 0.5)
    pose.turn("chest", x=stoop * 0.7)
    pose.turn("neck", x=stoop * 0.3)
    pose.turn("head", x=-stoop * 0.8 + head)


def legs(pose, share, swing, lift, bend=8.0, drag=0.0):
    """One step with each leg per clip. `drag` keeps the right leg stiff behind."""
    for side, end, shift in ((1, ".L", 0.0), (-1, ".R", 0.5)):
        stiff = 1 - drag * (side < 0)
        phase = share + shift
        forward = wave(phase)
        # The knee bends while the foot comes forward.
        lifting = max(0.0, math.cos(phase * math.tau)) ** 1.2
        thigh = -swing * stiff * forward - lift * 0.45 * lifting * stiff - bend * 0.5
        knee = bend + lift * lifting * stiff
        pose.turn("thigh" + end, x=thigh)
        pose.turn("shin" + end, x=knee)
        pose.turn("foot" + end, x=-(thigh + knee) * 0.75 + 10 * max(0.0, -forward) * stiff)


def clips(rig, running=False):
    """Every clip the game plays for the infected who walk upright. Names are what the game looks for."""

    def idle(share, pose):
        stand(pose, 13 + 1.5 * wave(share), head=9)
        pose.turn("hips", y=2.5 * wave(share))
        pose.turn("spine", y=-3 * wave(share), z=3 * wave(share, 0.2))
        pose.turn("head", y=9 + 3 * wave(share, 0.1), z=5 * wave(share, 0.3))
        arms(pose, 4 + 2 * wave(share, 0.15), bent=14, uneven=3)
        for end, x in ((".L", 5), (".R", 3)):
            pose.turn("thigh" + end, x=-x, y=-2.5 * wave(share)).turn("shin" + end, x=2 * x).turn("foot" + end, x=-x)
        pose.ground()

    def search(share, pose):
        stand(pose, 14, head=2)
        pose.turn("chest", z=16 * wave(share)).turn("neck", z=14 * wave(share, -0.04)).turn("head", z=24 * wave(share, -0.08), x=5 * wave(share, 0, 2), y=8)
        arms(pose, 10 + 3 * wave(share, 0.1), bent=24, uneven=4)
        for end in (".L", ".R"):
            pose.turn("thigh" + end, x=-5).turn("shin" + end, x=9).turn("foot" + end, x=-4)
        pose.ground()

    def walk(share, pose):
        legs(pose, share, 19, 30, drag=0.5)
        pose.turn("hips", z=7 * wave(share), y=4 * wave(share, 0.25))
        stand(pose, 15 + 2 * wave(share, 0.1, 2), head=6)
        pose.turn("spine", y=-7 * wave(share, 0.22), z=-6 * wave(share))
        pose.turn("head", y=11 + 5 * wave(share, 0.35), x=3 * wave(share, 0.2, 2))
        arms(pose, 14, bent=24, uneven=6)
        pose.turn("upperArm.L", x=9 * wave(share)).turn("upperArm.R", x=-6 * wave(share))
        pose.ground()

    def run(share, pose):
        # Flat out: long leaps, the body thrown ahead of the legs.
        legs(pose, share, 44, 84, bend=20)
        pose.turn("hips", z=13 * wave(share), y=3 * wave(share, 0.25))
        stand(pose, 36 + 4 * wave(share, 0.1, 2), head=-8)
        pose.turn("spine", z=-15 * wave(share))
        pose.turn("head", y=5 * wave(share, 0.3), z=5 * wave(share, 0.4))
        arms(pose, 38, spread=8, bent=58)
        pose.turn("upperArm.L", x=42 * wave(share)).turn("upperArm.R", x=-42 * wave(share))
        pose.ground()
        # Both feet leave the ground between two steps.
        pose.move.z += 0.07 * max(0.0, -wave(share, 0.125, 2))

    def chase(share, pose):
        legs(pose, share, 27, 46, bend=14, drag=0.22)
        pose.turn("hips", z=9 * wave(share), y=3 * wave(share, 0.25))
        stand(pose, 25 + 3 * wave(share, 0.1, 2), head=-4)
        pose.turn("spine", y=-5 * wave(share, 0.22), z=-9 * wave(share))
        pose.turn("head", y=6 + 5 * wave(share, 0.3), z=6 * wave(share, 0.4))
        arms(pose, 66 + 5 * wave(share, 0.2, 2), spread=4, bent=26, uneven=8 + 6 * wave(share, 0.1))
        pose.ground()

    def attack(share, pose):
        # Both arms go up and back, then rake down. The hit lands at two fifths.
        back, strike, rest = ease(share, 0, 0.24), ease(share, 0.24, 0.42), ease(share, 0.55, 1)
        reach = 68 + 62 * back - 95 * strike + 33 * rest
        stand(pose, 25 - 20 * back + 38 * strike - 18 * rest, head=-8 * back)
        pose.turn("spine", z=16 * back - 34 * strike + 18 * rest)
        pose.turn("head", y=6, x=-10 * strike + 10 * rest)
        arms(pose, reach, spread=8 * back, bent=26 + 40 * back - 44 * strike + 4 * rest, uneven=14 - 20 * strike + 6 * rest)
        for end, x in ((".L", -24 * strike + 24 * rest), (".R", 14 * strike - 14 * rest)):
            pose.turn("thigh" + end, x=x - 7).turn("shin" + end, x=14).turn("foot" + end, x=-7 - x * 0.7)
        pose.ground()

    def notice(share, pose):
        # Jerks upright and screams.
        up, shake = ease(share, 0, 0.3), wave(share, 0, 6) * ease(share, 0.25, 0.4)
        stand(pose, 14 - 24 * up, head=8 - 20 * up)
        pose.turn("head", z=5 * shake, y=9 - 9 * up)
        pose.turn("chest", z=2 * shake)
        arms(pose, 6 + 22 * up, spread=26 * up, bent=16 + 42 * up)
        for end in (".L", ".R"):
            pose.turn("thigh" + end, x=-6).turn("shin" + end, x=12).turn("foot" + end, x=-6)
        pose.ground()

    def death(share, pose):
        # Knees give way, then onto the back.
        fold, fall, rest = ease(share, 0, 0.35), ease(share, 0.22, 0.8), ease(share, 0.74, 0.9) - ease(share, 0.88, 1)
        stand(pose, 14 * (1 - fall) - 8 * fall, head=16 * fold - 22 * fall)
        pose.turn("head", z=28 * fall, y=9)
        arms(pose, 20 * fold * (1 - fall) - 9 * fall, spread=44 * fall, bent=18 * (1 - fall))
        for end, side in ((".L", 1), (".R", -1)):
            bent = 55 * fold * (1 - fall) + (12 if side > 0 else 5) * fall
            pose.turn("thigh" + end, x=-bent * 0.62, y=-side * 9 * fall).turn("shin" + end, x=bent * 1.35).turn("foot" + end, x=-bent * 0.7 * (1 - fall) + 24 * fall)
        pose.ground()
        pose.turn("hips", x=-88 * fall)
        high = pose.move.z
        pose.move = Vector((0, 0.5 * fall, high * (1 - fall) + (0.165 - 0.93) * fall + 0.14 * math.sin(math.pi * fall) + 0.03 * rest))

    def crawl(share, pose, hands=None):
        # Flat on the belly, pulled along by the arms: one hand reaches out while the other pulls.
        pose.turn("hips", x=84, z=5 * wave(share))
        pose.turn("spine", x=-10, z=-8 * wave(share)).turn("chest", x=-14, z=-6 * wave(share))
        pose.turn("neck", x=-22).turn("head", x=-30, z=8 * wave(share, 0.2), y=6)
        pose.move = Vector((0, -0.05, 0.13 + 0.015 * abs(wave(share)) - 0.93))
        for side, end in ((1, ".L"), (-1, ".R")):
            phase = share + (0 if side > 0 else 0.5)
            pull = wave(phase)
            pose.turn("thigh" + end, x=4 - 3 * pull, y=-side * (6 + 4 * pull)).turn("shin" + end, x=2 + 4 * max(0.0, pull))
            pose.turn("upperArm" + end, y=side * 14, x=-128)
            pose.turn("hand" + end, x=20)
            ahead, high = (hands or {}).get(end, (-0.72 - 0.17 * pull, 0.035 + 0.09 * max(0.0, wave(phase, 0.25))))
            pose.reach(end, ahead, high)

    def crawl_attack(share, pose):
        strike = ease(share, 0.1, 0.4) - ease(share, 0.5, 1)
        raised = ease(share, 0, 0.2) - ease(share, 0.25, 0.4)
        crawl(0, pose, {".L": (-0.72, 0.035), ".R": (-0.72 - 0.24 * strike, 0.035 + 0.3 * raised)})
        pose.turn("head", x=-8 * strike)

    def crawl_death(share, pose):
        flat = ease(share, 0, 0.6)
        crawl(0, pose, {end: (-0.72 - 0.06 * flat, 0.035) for end in (".L", ".R")})
        pose.turn("neck", x=12 * flat).turn("head", x=18 * flat, z=34 * flat)
        pose.move.z -= 0.02 * flat

    record(rig, "idle", 4, idle)
    record(rig, "search", 4, search)
    record(rig, "walk", 1.4, walk)
    record(rig, "chase", 0.6 if running else 0.8, run if running else chase)
    record(rig, "attack", 1, attack)
    record(rig, "notice", 1.2, notice)
    record(rig, "death", 1.1, death)
    return {"crawl": (1.2, crawl), "attack": (1, crawl_attack), "death": (0.8, crawl_death)}


def rest(rig):
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.rotation_quaternion = (1, 0, 0, 0)
        bone.location = (0, 0, 0)
    bpy.context.view_layer.update()
