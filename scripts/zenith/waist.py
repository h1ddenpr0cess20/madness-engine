"""Paint the fitted suit and all pieces of its belt in the Blender rig."""


def paint_waist(obj, unit):
    belt = obj.name.startswith("Belt")
    if not belt and not obj.name.startswith("Anatomy"):
        return
    groups = obj.vertex_groups
    hips = groups.get("hips") or groups.new(name="hips")

    def ease(x):
        x = max(0., min(1., x))
        return x * x * (3 - 2 * x)

    if belt:
        # Piping, leather and the buckle share a single rigid frame.
        ids = list(range(len(obj.data.vertices)))
        for group in groups:
            if group.name in ("spine", "chest", "thighL", "thighR"):
                group.remove(ids)
        hips.add(ids, 1., "REPLACE")
        return

    for vertex in obj.data.vertices:
        height = vertex.co.z / unit
        if not 83 < height < 123:
            continue
        # Preserve arms and hands alongside the waist. Fade the thighs
        # into the pelvis before the belt, then release into the spine.
        original = [(groups[w.group], w.weight) for w in vertex.groups]
        transfer = 0.
        for group, weight in original:
            if group.name in ("thighL", "thighR"):
                amount = ease((height - 83) / 20)
            elif group.name in ("spine", "chest"):
                amount = ease((123 - height) / 12)
            else:
                continue
            transfer += amount * weight
            group.add([vertex.index], weight * (1 - amount), "REPLACE")
        if transfer:
            hips.add([vertex.index], transfer, "ADD")
