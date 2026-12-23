"""Skeletons and how they move. Turns are in Blender's space: the front is -y, up is z, and .L is at +x."""

import math

import bpy
from mathutils import Matrix, Vector

FPS = 30

#: One person of 1.75 m, arms a little away from the body. Every kind on two legs has these joints and is scaled.
JOINTS = {
    "hips": (0.0, 0.0, 0.93),
    "spine": (0.0, 0.0, 1.08),
    "chest": (0.0, 0.0, 1.22),
    "neck": (0.0, 0.0, 1.44),
    "head": (0.0, 0.0, 1.49),
    "crown": (0.0, 0.0, 1.79),
    "shoulder": (0.265, 0.0, 1.385),
    "elbow": (0.42, 0.01, 1.175),
    "wrist": (0.55, -0.02, 0.985),
    "fingers": (0.61, -0.04, 0.89),
    "hip": (0.105, 0.0, 0.905),
    "knee": (0.11, -0.005, 0.49),
    "ankle": (0.115, 0.01, 0.085),
    "toe": (0.12, -0.15, 0.02),
}


def joint(name, side=1):
    x, y, z = JOINTS[name]
    return (x * side, y, z)


def here(name, side=1):
    """The same joint in the game's space, for drawing the body around it."""
    x, y, z = joint(name, side)
    return (-x, z, -y)


def person():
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


def skeleton(collection, bones):
    data = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", data)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, head, tail) in bones.items():
        new = data.edit_bones.new(bone)
        new.head, new.tail = head, tail
        new.roll = 0
        if parent:
            new.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
    return rig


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
            bone.location = (rest.inverted() @ self.move) if bone.parent is None else (0, 0, 0)

    def ground(self, soles=True):
        """Lets the lowest foot touch the ground, so nobody floats or sinks."""
        self.set()
        bpy.context.view_layer.update()
        bone = self.rig.pose.bones
        lowest = []
        for end in (".L", ".R"):
            foot = bone["foot" + end]
            rest = foot.bone.matrix_local
            for sole in (0.06, -0.19):
                x, _, _ = joint("ankle", 1 if end == ".L" else -1)
                lowest.append((foot.matrix @ rest.inverted() @ Vector((x, sole, 0.0))).z)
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

    def grasp(self, end, target, out=0.35):
        """Puts a wrist at a place, with the elbow down and `out` to its side. Only while the trunk is upright."""
        side = 1 if end == ".L" else -1
        shoulder, elbow, wrist = (Vector(joint(name, side)) for name in ("shoulder", "elbow", "wrist"))
        upper, fore = (elbow - shoulder).length, (wrist - elbow).length
        way = Vector(target) - shoulder
        away = min(way.length, (upper + fore) * 0.995)
        way.normalize()
        along = (upper**2 - fore**2 + away**2) / (2 * away)
        high = math.sqrt(max(0, upper**2 - along**2))
        pole = Vector((side * out, 0, -1))
        pole = (pole - way * pole.dot(way)).normalized()
        bend, end_at = shoulder + way * along + pole * high, shoulder + way * away
        first = (elbow - shoulder).rotation_difference(bend - shoulder).to_matrix()
        second = (wrist - elbow).rotation_difference(end_at - bend).to_matrix()
        self.turns["upperArm" + end] = first
        self.turns["foreArm" + end] = first.inverted() @ second
        return self


def lowest(rig):
    """Height of whatever hangs lowest, with clothes, hats and growths."""
    graph = bpy.context.evaluated_depsgraph_get()
    found = []
    for thing in rig.children_recursive:
        if thing.type == "MESH":
            posed = thing.evaluated_get(graph)
            found.append(min((posed.matrix_world @ v.co).z for v in posed.to_mesh().vertices))
            posed.to_mesh_clear()
    return min(found)


def record(rig, name, seconds, pose_at, sink=None):
    """
    One clip. `pose_at(share, pose)` sets the pose at a share of the clip from 0 to 1. With `sink`, nothing goes
    further into the ground than that: what would is lifted.
    """
    action = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = action
    frames = max(1, round(seconds * FPS))
    last = {}
    for frame in range(frames + 1):
        pose = Pose(rig)
        pose_at(frame / frames, pose)
        pose.set()
        if sink is not None:
            bpy.context.view_layer.update()
            pose.move.z += max(0, -sink - lowest(rig))
            pose.set()
        for bone in rig.pose.bones:
            rotation = bone.rotation_quaternion
            if bone.name in last and rotation.dot(last[bone.name]) < 0:
                bone.rotation_quaternion = rotation = -rotation
            last[bone.name] = rotation.copy()
            bone.keyframe_insert("rotation_quaternion", frame=frame)
            if bone.parent is None:
                bone.keyframe_insert("location", frame=frame)
    action["brownout"] = True
    action.use_fake_user = True
    return action


def wave(share, shift=0.0, times=1):
    return math.sin((share * times + shift) * math.tau)


def ease(share, start, end):
    """0 before start, 1 after end, soft in between."""
    t = min(1, max(0, (share - start) / (end - start)))
    return t * t * (3 - 2 * t)


def arms(pose, raised, spread=0.0, bent=20.0, uneven=0.0):
    """Arms from hanging (0) to reaching ahead (90). The model holds them 36 degrees away from the body."""
    for side, end in ((1, ".L"), (-1, ".R")):
        up = raised + uneven * side
        # First down to the side, then forward.
        pose.turn("upperArm" + end, y=side * (31 - spread))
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


def infected(rig, running=False, charging=False):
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
        stand(pose, 14 * (1 - fall) - 8 * fall, head=16 * fold - 4 * fall)
        pose.turn("head", z=28 * fall, y=9)
        arms(pose, 20 * fold * (1 - fall) - 9 * fall, spread=44 * fall, bent=18 * (1 - fall))
        for end, side in ((".L", 1), (".R", -1)):
            bent = 55 * fold * (1 - fall) + (12 if side > 0 else 5) * fall
            pose.turn("thigh" + end, x=-bent * 0.62, y=-side * 9 * fall).turn("shin" + end, x=bent * 1.35).turn("foot" + end, x=-bent * 0.7 * (1 - fall) + 24 * fall)
        pose.ground()
        pose.turn("hips", x=-88 * fall)
        high = pose.move.z
        pose.move = Vector((0, 0.5 * fall, high * (1 - fall) + (0.165 - 0.93) * fall + 0.14 * math.sin(math.pi * fall) + 0.03 * rest))

    def aim(share, pose):
        # Bends down and gathers itself before it storms ahead.
        stand(pose, 34 + 3 * wave(share, 0, 2), head=-14)
        pose.turn("spine", z=4 * wave(share))
        arms(pose, -16, spread=22, bent=52, uneven=3 * wave(share, 0, 2))
        for end, x in ((".L", 34), (".R", 12)):
            pose.turn("thigh" + end, x=-x).turn("shin" + end, x=42).turn("foot" + end, x=x - 42)
        pose.ground()

    record(rig, "idle", 4, idle)
    record(rig, "search", 4, search)
    record(rig, "walk", 1.4, walk)
    record(rig, "chase", 0.6 if running else 0.8, run if running else chase)
    record(rig, "attack", 1, attack)
    record(rig, "notice", 1.2, notice)
    record(rig, "death", 1.1, death, sink=0.14)
    if charging:
        record(rig, "aim", 1, aim)
        record(rig, "charge", 0.6, run)


def crawling(rig):
    """For who has lost their legs."""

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

    record(rig, "crawl", 1.2, crawl)
    record(rig, "attack", 1, crawl_attack)
    record(rig, "death", 0.8, crawl_death)


def rest(rig):
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.rotation_quaternion = (1, 0, 0, 0)
        bone.location = (0, 0, 0)
    bpy.context.view_layer.update()


def survivor(rig):
    """Players. Legs and trunk come from one clip and the arms from another, so hands stay on what they hold."""

    def calm(pose, sway=0.0):
        pose.turn("spine", x=3 + sway).turn("chest", x=2).turn("neck", x=-2).turn("head", x=-3)

    def idle(share, pose):
        calm(pose, 0.8 * wave(share))
        pose.turn("head", z=2 * wave(share, 0.2))
        for side, end in ((1, ".L"), (-1, ".R")):
            pose.turn("thigh" + end, x=-4 * side - 3, y=-side * 3).turn("shin" + end, x=6).turn("foot" + end, x=4 * side - 3)
        pose.ground()

    def walk(share, pose):
        legs(pose, share, 26, 38, bend=6)
        pose.turn("hips", z=5 * wave(share), y=1.5 * wave(share, 0.25))
        calm(pose)
        pose.turn("spine", z=-5 * wave(share))
        pose.ground()

    def run(share, pose):
        legs(pose, share, 44, 78, bend=16)
        pose.turn("hips", z=8 * wave(share))
        pose.turn("spine", x=10, z=-8 * wave(share)).turn("chest", x=5).turn("neck", x=-5).turn("head", x=-9)
        pose.ground()
        pose.move.z += 0.05 * max(0.0, -wave(share, 0.125, 2))

    def sit(share, pose):
        # Feet end up where those of someone standing would be; see the seats in shared.
        calm(pose)
        for side, end in ((1, ".L"), (-1, ".R")):
            pose.turn("thigh" + end, x=-80, y=-side * 5).turn("shin" + end, x=62).turn("foot" + end, x=14)

    def downed(share, pose):
        # On the knees and one hand, holding on.
        pose.turn("hips", x=52).turn("spine", x=8 + 2 * wave(share)).turn("chest", x=6).turn("neck", x=-22).turn("head", x=-20 + 4 * wave(share, 0.1))
        for side, end in ((1, ".L"), (-1, ".R")):
            pose.turn("thigh" + end, x=-62 + side * 6).turn("shin" + end, x=100).turn("foot" + end, x=38)
            pose.turn("upperArm" + end, y=side * 30, x=-52 + 4 * side).turn("foreArm" + end, x=-6)
        pose.move = Vector((0, 0.1, 0.52 - 0.93 + 0.006 * wave(share)))

    record(rig, "idle", 4, idle)
    record(rig, "walk", 1.0, walk)
    record(rig, "run", 0.7, run)
    record(rig, "sit", 0.1, sit)
    record(rig, "downed", 3, downed, sink=0.03)
    # Where both wrists are for each way to hold something, right hand first. The game puts the weapon there.
    for name, right, left in (
        ("hold-fists", (-0.17, -0.36, 1.27), (0.17, -0.40, 1.29)),
        ("hold-blade", (-0.24, -0.36, 1.22), (0.25, -0.30, 1.16)),
        ("hold-pistol", (-0.13, -0.44, 1.33), (0.12, -0.40, 1.30)),
        ("hold-long", (-0.17, -0.25, 1.25), (0.02, -0.43, 1.29)),
        ("hold-wheel", (-0.17, -0.42, 1.16), (0.17, -0.42, 1.16)),
    ):
        record(rig, name, 0.1, lambda share, pose, r=right, l=left: pose.grasp(".R", r).grasp(".L", l))


def beast(size):
    """Four legs. `size` has the places of the joints for one kind."""
    s = size
    found = {
        "body": (None, (0, s["back"], s["high"]), (0, 0, s["high"])),
        "chest": ("body", (0, 0, s["high"]), (0, s["front"], s["high"])),
        "neck": ("chest", (0, s["front"], s["high"] + s["rise"] * 0.3), (0, s["head"], s["high"] + s["rise"])),
        "head": ("neck", (0, s["head"], s["high"] + s["rise"]), (0, s["nose"], s["high"] + s["rise"] * 0.8)),
        "jaw": ("head", (0, s["head"], s["high"] + s["rise"] * 0.75), (0, s["nose"], s["high"] + s["rise"] * 0.5)),
        "tail": ("body", (0, s["tail"], s["high"] + 0.04), (0, s["tail"] + 0.25, s["high"] - 0.1)),
    }
    for side, end in ((1, ".L"), (-1, ".R")):
        for name, y, parent in (("fore", s["foreleg"], "chest"), ("hind", s["hindleg"], "body")):
            x = side * s["wide"]
            found[name + "Upper" + end] = (parent, (x, y, s["hip"]), (x, y, s["knee"]))
            found[name + "Lower" + end] = (name + "Upper" + end, (x, y, s["knee"]), (x, y, 0.02))
    return found


def prowling(rig, size, charging=False):
    hip, knee = size["hip"], size["knee"]

    def limbs(pose, share, swing, lift, gallop=False):
        for side, end in ((1, ".L"), (-1, ".R")):
            for name in ("fore", "hind"):
                if gallop:
                    phase = share + (0.0 if name == "fore" else 0.45) + (0.06 if side > 0 else 0)
                else:
                    phase = share + (0.0 if (side > 0) == (name == "fore") else 0.5)
                bent = lift * max(0.0, math.cos(phase * math.tau)) ** 1.2
                forward = 1 if name == "fore" else -1
                pose.turn(name + "Upper" + end, x=-swing * wave(phase) - bent * 0.5 * forward)
                pose.turn(name + "Lower" + end, x=bent * forward)

    def settle(pose):
        """The lowest hoof is on the ground."""
        pose.set()
        bpy.context.view_layer.update()
        low = min(pose.rig.pose.bones[name + "Lower" + end].tail.z for name in ("fore", "hind") for end in (".L", ".R"))
        pose.move.z -= low - 0.02

    def idle(share, pose):
        pose.turn("neck", x=4 + 3 * wave(share)).turn("head", x=6, z=7 * wave(share, 0.2))
        pose.turn("jaw", x=6 + 4 * wave(share, 0, 2)).turn("tail", x=5 * wave(share, 0.1), z=9 * wave(share))
        pose.turn("chest", x=1.2 * wave(share))

    def search(share, pose):
        pose.turn("neck", x=34, z=10 * wave(share)).turn("head", x=14 + 5 * wave(share, 0, 3), z=16 * wave(share, -0.05)).turn("jaw", x=5)
        pose.turn("tail", z=12 * wave(share, 0, 2))

    def walk(share, pose):
        limbs(pose, share, 20, 34)
        pose.turn("body", y=2.5 * wave(share), z=2 * wave(share, 0.25)).turn("neck", x=8 + 4 * wave(share, 0, 2)).turn("head", x=4, z=4 * wave(share)).turn("jaw", x=6)
        pose.turn("tail", z=12 * wave(share))
        settle(pose)

    def chase(share, pose):
        limbs(pose, share, 42, 62, gallop=True)
        arch = wave(share, 0.1)
        pose.turn("body", x=7 * arch).turn("chest", x=-9 * arch).turn("neck", x=-4 - 6 * arch).turn("head", x=5 + 3 * arch).turn("jaw", x=20 + 6 * wave(share, 0, 2))
        pose.turn("tail", x=-30 + 8 * arch)
        settle(pose)
        pose.move.z += hip * 0.12 * max(0.0, wave(share, 0.35))

    def attack(share, pose):
        back, strike, rest = ease(share, 0, 0.24), ease(share, 0.24, 0.42), ease(share, 0.55, 1)
        pose.turn("body", x=6 * back - 14 * strike + 8 * rest)
        pose.turn("neck", x=-26 * back + 44 * strike - 18 * rest).turn("head", x=-12 * back + 14 * strike - 2 * rest)
        pose.turn("jaw", x=36 * back - 34 * strike)
        for end in (".L", ".R"):
            pose.turn("foreUpper" + end, x=-26 * back + 8 * strike + 18 * rest).turn("foreLower" + end, x=34 * back - 34 * strike)
        settle(pose)
        pose.move.y -= hip * (0.35 * strike - 0.35 * rest - 0.12 * back + 0.12 * rest)

    def notice(share, pose):
        up, shake = ease(share, 0, 0.3), wave(share, 0, 6) * ease(share, 0.25, 0.4)
        pose.turn("neck", x=-24 * up).turn("head", x=-8 * up, z=5 * shake).turn("jaw", x=30 * up + 6 * shake).turn("tail", x=-40 * up)

    def death(share, pose):
        fold, fall = ease(share, 0, 0.4), ease(share, 0.25, 0.85)
        pose.turn("body", y=-88 * fall).turn("neck", x=26 * fold, z=12 * fall).turn("head", x=10 * fall).turn("jaw", x=22 * fall)
        for end in (".L", ".R"):
            for name, forward in (("fore", 1), ("hind", -1)):
                pose.turn(name + "Upper" + end, x=-forward * (30 * fold - 14 * fall)).turn(name + "Lower" + end, x=forward * (52 * fold - 30 * fall))
        pose.move = Vector((0, 0, -hip * 0.3 * fold * (1 - fall) - (size["high"] - size["girth"]) * fall))

    def aim(share, pose):
        # Lowers the horns and scrapes the ground.
        scrape = max(0.0, wave(share, 0, 2))
        pose.turn("neck", x=30).turn("head", x=24 + 4 * wave(share, 0, 4)).turn("jaw", x=8).turn("chest", x=6)
        pose.turn("foreUpper.R", x=-34 * scrape + 10).turn("foreLower.R", x=46 * scrape)
        pose.turn("tail", z=26 * wave(share, 0, 2))

    record(rig, "idle", 4, idle)
    record(rig, "search", 3, search)
    record(rig, "walk", 1.2, walk)
    record(rig, "chase", 0.55, chase)
    record(rig, "attack", 1, attack)
    record(rig, "notice", 1.0, notice)
    record(rig, "death", 1.0, death, sink=0.04)
    if charging:
        record(rig, "aim", 1, aim)

        def charge(share, pose):
            chase(share, pose)
            pose.turn("neck", x=26).turn("head", x=20)

        record(rig, "charge", 0.55, charge)
