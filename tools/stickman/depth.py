"""Estimate and cache relative photo depth using only local assets."""
from dataclasses import dataclass
from functools import lru_cache
import hashlib
from math import exp
from pathlib import Path
import subprocess
import sys
from typing import Callable, Sequence

from commons import _atomic_write
import repo_paths

SIZE = 160
MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
CACHE = repo_paths.CACHE_ROOT / "depth"
SUFFIX = ".depth.png"
PNG = b"\x89PNG\r\n\x1a\n"


@dataclass(frozen=True)
class Backend:
    key: str
    estimate: Callable[[bytes], Sequence[float]]  # SIZE * SIZE grayscale values, bright is near


def _ffmpeg(data, *args):
    return subprocess.run(["ffmpeg", "-v", "error", *args], input=data, capture_output=True, check=True).stdout


def _box(values, radius):
    """Soften depth across edges to keep the continuous warp from folding."""
    def axis(rows):
        for row in rows:
            padded = [row[0]] * radius + list(row) + [row[-1]] * radius
            width = 2 * radius + 1
            total = sum(padded[:width])
            result = [total / width]
            for i in range(1, SIZE):
                total += padded[i + width - 1] - padded[i - 1]
                result.append(total / width)
            yield result

    rows = (values[i:i + SIZE] for i in range(0, len(values), SIZE))
    return [value for row in zip(*axis(zip(*axis(rows)))) for value in row]


def heuristic(data):
    """Use ground position and broad areas of local contrast as depth cues."""
    gray = _ffmpeg(data, "-i", "pipe:0", "-vf", f"scale={SIZE}:{SIZE}:flags=area,format=gray",
                   "-frames:v", "1", "-f", "rawvideo", "pipe:1")
    if len(gray) != SIZE * SIZE:
        raise ValueError("no photo pixels")
    local = _box(gray, 3)
    detail = _box([abs(value - mean) for value, mean in zip(gray, local)], 7)
    depth = []
    for i, contrast in enumerate(detail):
        x, y = (i % SIZE) / (SIZE - 1), (i // SIZE) / (SIZE - 1)
        center = exp(-5 * (x - 0.5) ** 2 - 5 * (y - 0.60) ** 2)
        depth.append(255 * (0.08 + 0.66 * y + 0.26 * center * min(contrast / 13, 1)))
    return depth


HEURISTIC = Backend("heuristic-v1", heuristic)


def _fallback(reason, error):
    detail = " ".join(str(error).splitlines())
    print(f"Depth warning: falling back to {HEURISTIC.key}: {reason} ({detail})", file=sys.stderr)
    return HEURISTIC


@lru_cache(maxsize=1)
def preferred_backend():
    """Load Depth Anything V2 Small only when its libraries and snapshot are local."""
    try:
        from huggingface_hub import snapshot_download
        from huggingface_hub.errors import LocalEntryNotFoundError
        from PIL import Image, ImageOps
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation
        from io import BytesIO
    except ImportError as error:
        return _fallback("required library unavailable", error)
    except (OSError, RuntimeError, ValueError) as error:
        return _fallback("library load error", error)

    try:
        root = snapshot_download(MODEL, local_files_only=True)
        processor = AutoImageProcessor.from_pretrained(root, local_files_only=True, use_fast=False)
        model = AutoModelForDepthEstimation.from_pretrained(root, local_files_only=True, use_safetensors=True).eval()
    except LocalEntryNotFoundError as error:
        return _fallback(f"missing local snapshot for {MODEL}", error)
    except (ImportError, OSError, RuntimeError, ValueError) as error:
        return _fallback(f"model load error for {MODEL}", error)

    def estimate(data):
        with Image.open(BytesIO(data)) as photo, torch.inference_mode():
            inputs = processor(images=ImageOps.exif_transpose(photo).convert("RGB"), return_tensors="pt")
            prediction = model(**inputs).predicted_depth[:, None]
            depth = torch.nn.functional.interpolate(prediction, (SIZE, SIZE), mode="bilinear",
                                                    align_corners=False).flatten()
            lo, hi = torch.quantile(depth, torch.tensor([0.02, 0.98]))
            return ((depth - lo) / (hi - lo).clamp_min(1e-6)).clamp(0, 1).mul(255).tolist()

    return Backend("depth-anything-v2-small-v1-" + Path(root).name, estimate)


def model_available():
    """True when Depth Anything runs here (torch and the local snapshot), not only the heuristic."""
    return preferred_backend() is not HEURISTIC


def _cached(data, backend):
    key = hashlib.sha256(backend.key.encode() + b"\0" + data).hexdigest()
    entry = CACHE / (key + ".png")
    try:
        png = entry.read_bytes()
        if png.startswith(PNG):
            return png
    except FileNotFoundError:
        pass
    depth = backend.estimate(data)
    if len(depth) != SIZE * SIZE:
        raise ValueError("invalid depth dimensions")
    pixels = bytes(round(min(255, max(0, value))) for value in _box(depth, 4))
    png = _ffmpeg(pixels, "-f", "rawvideo", "-pixel_format", "gray", "-video_size", f"{SIZE}x{SIZE}",
                  "-i", "pipe:0", "-frames:v", "1", "-c:v", "png", "-f", "image2pipe", "pipe:1")
    if not png.startswith(PNG):
        raise ValueError("no depth PNG")
    CACHE.mkdir(parents=True, exist_ok=True)
    _atomic_write(entry, png)
    return png


def stage(image, *, backend=None):
    """Stage a sidecar, sharing estimates by image content and backend across episodes."""
    target = image.with_name(image.name + SUFFIX)
    try:
        data = image.read_bytes()
        selected = backend or preferred_backend()
        try:
            png = _cached(data, selected)
        except (RuntimeError, ValueError, OSError, subprocess.CalledProcessError):
            if selected is HEURISTIC:
                raise
            png = _cached(data, HEURISTIC)
        if not target.is_file() or target.read_bytes() != png:
            _atomic_write(target, png)
    except (RuntimeError, OSError, ValueError, subprocess.CalledProcessError):
        return None
    return target
