"""Private image decoding and storage; no paths or original metadata leave the API."""

import warnings
from io import BytesIO
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import Settings

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 24_000_000


def prepare(data: bytes):
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "IMAGE_TOO_LARGE")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
                if (
                    source.width * source.height > MAX_PIXELS
                    or getattr(source, "n_frames", 1) != 1
                ):
                    raise HTTPException(422, "INVALID_IMAGE")
                source.load()
                image = ImageOps.exif_transpose(source).convert("RGB")
                width, height = image.size
                original = BytesIO()
                image.save(original, format="WEBP", quality=90)
                image.thumbnail((320, 320), Image.Resampling.LANCZOS)
                thumbnail = BytesIO()
                image.save(thumbnail, format="WEBP", quality=80)
                return original.getvalue(), thumbnail.getvalue(), width, height
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        raise HTTPException(422, "INVALID_IMAGE") from None


def location(identifier: UUID, variant: str):
    configured = Settings().private_files_dir
    root = (
        Path(configured)
        if configured
        else Path(__file__).resolve().parents[2] / ".private-files"
    )
    return root / f"{identifier}-{variant}.webp"


def store(identifier: UUID, original: bytes, thumbnail: bytes):
    try:
        for variant, data in (("original", original), ("thumbnail", thumbnail)):
            target = location(identifier, variant)
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_suffix(".tmp")
            temporary.write_bytes(data)
            temporary.replace(target)
    except OSError:
        try:
            remove(identifier)
        except OSError:
            # Cleanup must not hide the original storage failure.
            pass
        raise HTTPException(503, "FILE_STORAGE_UNAVAILABLE") from None


def remove(identifier: UUID):
    for variant in ("original", "thumbnail"):
        target = location(identifier, variant)
        target.unlink(missing_ok=True)
        target.with_suffix(".tmp").unlink(missing_ok=True)
