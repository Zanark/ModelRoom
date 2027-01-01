"""Feed deterministic Studio samples to the actual Godot actor, without starting a camera."""

import argparse
import hashlib
import json
import subprocess
import sys
from dataclasses import replace
from pathlib import Path


def samples(asset):
    from trickroom.assets.retarget import AvatarInstance
    from trickroom.bridge.producer import PoseProducer
    from trickroom.demo import demo_observation

    frames = []
    for mode in ("demo", "crop", "faceOnly", "noFace"):
        producer = PoseProducer(AvatarInstance(asset), started=0)
        for t in (0, 0.3, 0.72, 1.36, 2, 3.6, 4.5, 6.2):
            state = demo_observation(t, t, cropped=mode == "crop")
            if mode == "faceOnly":
                state = replace(state, joints=(), world_joints=(), contours=())
            elif mode == "noFace":
                state = replace(state, face=None)
            pose = producer.snapshot(state, t, len(frames) + 1)
            frames.append(
                {
                    "mode": mode,
                    "time": t,
                    "mask": sum(v << i for i, v in enumerate(pose.valid)),
                    "rotations": [[x, -y, -z, w] for x, y, z, w in pose.rotations],
                    "weights": pose.morphs,
                }
            )
    return producer.binding.manifest, frames


def verify(args):
    project = args.trickroom.resolve(strict=True)
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(project / "src"))
    from trickroom.bridge.godot import load_stage_rig

    test = Path(__file__).resolve().parents[1] / "tests" / "godot" / "rehearsal.gd"
    avatar = args.avatar.resolve(strict=True)
    out = args.output.resolve()
    asset = load_stage_rig(avatar)
    rig, frames = samples(asset)
    out.mkdir(parents=True, exist_ok=False)
    data = {"file": str(avatar), "sha256": asset.digest, **rig, "frames": frames}
    (out / "poses.json").write_text(json.dumps(data, allow_nan=False), encoding="utf-8")
    result = subprocess.run(
        [
            sys.executable,
            "-B",
            str(args.godot_tools / "godot.py"),
            "launch",
            str(project / "godot"),
            "--version",
            "4.5.1-stable",
            "--state-dir",
            str(out / "profile"),
            "--",
            "--audio-driver",
            "Dummy",
            "--quit-after",
            "400",
            "--script",
            str(test),
            "--",
            str(out),
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        timeout=120,
        check=False,
    )
    (out / "engine.log").write_text(result.stdout, encoding="utf-8")
    if (
        result.returncode
        or "ERROR:" in result.stdout
        or "SCRIPT ERROR" in result.stdout
    ):
        raise RuntimeError(result.stdout[-2000:])
    report = json.loads((out / "result.json").read_text(encoding="utf-8"))
    assert (
        report["graphics"]
        and report["sha256"] == hashlib.sha256(avatar.read_bytes()).hexdigest()
    )
    assert len(report["channels"]) == 12 and report["poses"] == len(frames)
    joggers = report["joggers"]
    if joggers:
        assert [s["tick"] for s in joggers["samples"]] == list(range(0, 193, 6))
        assert len(joggers["changed_pixels"]) == 2 and min(joggers["changed_pixels"]) > 0
    print(
        avatar.name,
        report["sha256"],
        report["poses"],
        "poses;",
        len(report["channels"]),
        "channels; jogger pixel differences:",
        joggers.get("changed_pixels", "not available"),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--avatar", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--trickroom", type=Path, default=Path(r"C:\devdesk\homedesk\TrickRoom")
    )
    parser.add_argument(
        "--godot-tools", type=Path, default=Path(r"C:\devdesk\gamedesk\GodotTools")
    )
    verify(parser.parse_args())
