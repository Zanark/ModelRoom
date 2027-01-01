extends SceneTree
## Run inside TrickRoom's existing Godot project with synthetic poses only.

var actor
var out: String
var camera: Camera3D


func _initialize() -> void:
	_run.call_deferred()


func _capture(label: String) -> Image:
	await RenderingServer.frame_post_draw
	var image := root.get_texture().get_image()
	var center := image.get_size() / 2
	var crop := image.get_region(Rect2i(center - Vector2i(260, 245), Vector2i(520, 490)))
	if label:
		assert(crop.save_png(out.path_join(label + ".png")) == OK)
	return crop


func _changes(a: Image, b: Image) -> int:
	var changed := 0
	for y in range(a.get_height()):
		for x in range(a.get_width()):
			if a.get_pixel(x, y) != b.get_pixel(x, y):
				changed += 1
	return changed


func _drive(mask: int, rotations: Array, weights: Array) -> void:
	actor.apply({"mask": mask, "rotations": rotations, "weights": weights})
	for binding in actor.shapes:
		var value: float = binding.mesh.get_blend_shape_value(binding.shape)
		assert(is_equal_approx(value, weights[binding.channel]))
	for bone in actor.bones:
		var pose: Transform3D = actor.skeleton.get_bone_pose(bone)
		assert(pose.is_finite() and pose.origin.is_equal_approx(actor.skeleton.get_bone_rest(bone).origin))


func _joggers(garment, demo: Dictionary) -> Dictionary:
	garment.bind(actor)
	if not garment.mesh:
		return {}
	var original: Skin = garment.mesh.skin
	var rotations := []
	for q in demo.rotations:
		rotations.append(Quaternion(q[0], q[1], q[2], q[3]).normalized())
	_drive(int(demo.mask), rotations, demo.weights)
	var hips: Vector3 = actor.skeleton.get_bone_global_rest(actor.skeleton.find_bone("Hips")).origin
	var focus := hips * .55
	camera.position = focus + Vector3(.75, .12, 1.85)
	camera.look_at(focus)
	camera.fov = 42
	var samples := []
	var differences := []
	# Run the stage's own J/C code for two cycles. Record the rendered skin's
	# actual joint binds, not just the spring's internal displacement.
	for tick in 193:
		garment.step_demo(tick / 60.0)
		garment.simulate(1.0 / 60.0, 1.0, 1)
		if tick % 6 != 0:
			continue
		var skin: Skin = garment.mesh.skin
		assert(skin != original)
		var joints := {}
		for leg in garment._legs:
			for slot in [leg.upper_slot, leg.lower_slot]:
				var bone := skin.get_bind_bone(slot)
				var q: Quaternion = actor.skeleton.get_bone_pose_rotation(bone)
				var bind := skin.get_bind_pose(slot)
				var values := []
				for column in [bind.basis.x, bind.basis.y, bind.basis.z, bind.origin]:
					values.append_array([column.x, column.y, column.z])
				joints[actor.skeleton.get_bone_name(bone)] = {"rotation": [q.x, q.y, q.z, q.w], "bind": values}
		samples.append({"tick": tick, "joints": joints})
		if tick in [108, 156]:
			garment.mesh.skin = original
			var still := await _capture("step-%d-off" % tick)
			garment.mesh.skin = skin
			var moving := await _capture("step-%d-on" % tick)
			differences.append(_changes(still, moving))
			assert(differences.back() > 0)
	garment.reset()
	assert(garment.mesh.skin == original)
	return {"samples": samples, "changed_pixels": differences}


func _run() -> void:
	assert(DisplayServer.get_name() != "headless")
	out = OS.get_cmdline_user_args()[0]
	var spec = JSON.parse_string(FileAccess.get_file_as_string(out.path_join("poses.json")))
	var stage = load("res://stage.tscn").instantiate()
	root.add_child(stage)
	stage.set_process(false)
	stage.set_physics_process(false)
	stage.hud.visible = false
	actor = stage.actor
	var error: String = actor.bind_character(spec, spec)
	if error:
		push_error(error)
		quit(1)
		return
	var rest := []
	for bone in actor.bones:
		rest.append(actor.skeleton.get_bone_rest(bone).basis.get_rotation_quaternion())
	var all: int = (1 << rest.size()) - 1
	var zero := []
	zero.resize(12)
	zero.fill(0.0)
	_drive(all, rest, zero)
	var head: int = actor.skeleton.find_bone("Head")
	var focus: Vector3 = actor.skeleton.get_bone_global_rest(head).origin + Vector3(0, .16, .12)
	var distance := .82
	for surface in actor._surfaces:
		var item: MeshInstance3D = surface.mesh
		if surface.used == (1 << actor.bones.find(head)) and item.find_blend_shape_by_name("TR_Blink_L") >= 0:
			distance = maxf(distance, item.mesh.get_aabb().size.x * 2.9)
	camera = root.get_camera_3d()
	camera.position = focus + Vector3(0, 0, distance)
	camera.look_at(focus)
	camera.fov = 33
	await _capture("")
	var neutral := await _capture("neutral")
	var channels := {}
	for i in range(12):
		var name: String = spec.morphs[i].name
		var changes := []
		for amount in [.25, .5, .75, 1.0]:
			var weights := zero.duplicate()
			weights[i] = amount
			_drive(all, rest, weights)
			var view := await _capture(name if amount == 1.0 else "")
			changes.append(_changes(view, neutral))
		assert(changes[-1] > 0, name + " did not change the rendered face")
		var carriers := 0
		for binding in actor.shapes:
			if binding.channel != i:
				continue
			var mesh: MeshInstance3D = binding.mesh
			var base: PackedVector3Array = mesh.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			var baked := mesh.bake_mesh_from_current_blend_shape_mix()
			var moved: PackedVector3Array = baked.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			assert(base.size() == moved.size())
			var maximum := 0.0
			for j in range(base.size()):
				assert(moved[j].is_finite())
				maximum = maxf(maximum, moved[j].distance_to(base[j]))
			assert(maximum > .000001, name + " has a stationary carrier")
			carriers += 1
		channels[name] = {"changed_pixels": changes, "carriers": carriers}
		_drive(all, rest, zero)
		assert(_changes(await _capture(""), neutral) == 0, name + " failed to reset")
	for sample in spec.frames:
		var rotations := []
		for q in sample.rotations:
			rotations.append(Quaternion(q[0], q[1], q[2], q[3]).normalized())
		_drive(int(sample.mask), rotations, sample.weights)
		if sample.mode == "demo" and is_equal_approx(sample.time, .72):
			await _capture("turn")
			for combo in [["TR_Blink_L", "TR_Smile"], ["TR_Blink_L", "TR_Blink_R", "TR_Jaw_Open"],
					["TR_Brow_Up_L", "TR_Look_Right"], ["TR_Jaw_Open", "TR_Smile"]]:
				var weights := zero.duplicate()
				for i in range(12):
					if spec.morphs[i].name in combo:
						weights[i] = 1.0
				_drive(all, rotations, weights)
				await _capture("+".join(combo))
		await process_frame
	var joggers := await _joggers(stage.garment, spec.frames[0])
	actor.clear()
	assert(not actor.visible)
	var output := FileAccess.open(out.path_join("result.json"), FileAccess.WRITE)
	output.store_string(JSON.stringify({"sha256": spec.sha256, "channels": channels, "joggers": joggers,
		"poses": spec.frames.size(), "graphics": true, "engine": Engine.get_version_info().string}, "  "))
	output.close()
	quit(0)
