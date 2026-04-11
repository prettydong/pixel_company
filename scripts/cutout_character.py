#!/usr/bin/env python3
from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Remove a plain/light background from a character image.")
    parser.add_argument("input", type=Path, help="Source image path")
    parser.add_argument("output", type=Path, help="Output PNG path")
    parser.add_argument("--crop", action="store_true", help="Trim transparent margins after cutout")
    parser.add_argument(
        "--feather-radius",
        type=float,
        default=1.4,
        help="Gaussian blur radius applied to the alpha edge",
    )
    return parser.parse_args()


def collect_edge_pixels(rgb: np.ndarray, edge_width: int = 12) -> np.ndarray:
    h, w = rgb.shape[:2]
    strips = [
        rgb[:edge_width, :, :],
        rgb[h - edge_width :, :, :],
        rgb[:, :edge_width, :],
        rgb[:, w - edge_width :, :],
    ]
    edge_pixels = np.concatenate([strip.reshape(-1, 3) for strip in strips], axis=0)
    return edge_pixels.astype(np.float32)


def build_background_mask(rgb: np.ndarray) -> np.ndarray:
    h, w = rgb.shape[:2]
    edge_pixels = collect_edge_pixels(rgb)
    bg_color = np.median(edge_pixels, axis=0)

    edge_distances = np.linalg.norm(edge_pixels - bg_color, axis=1)
    base_threshold = max(18.0, float(np.percentile(edge_distances, 92)) + 8.0)
    grow_threshold = base_threshold + 10.0

    rgb_f = rgb.astype(np.float32)
    distance = np.linalg.norm(rgb_f - bg_color, axis=2)

    visited = np.zeros((h, w), dtype=bool)
    background = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def try_seed(y: int, x: int) -> None:
        if visited[y, x]:
            return
        if distance[y, x] <= base_threshold:
            visited[y, x] = True
            background[y, x] = True
            queue.append((y, x))

    for x in range(w):
        try_seed(0, x)
        try_seed(h - 1, x)
    for y in range(h):
        try_seed(y, 0)
        try_seed(y, w - 1)

    neighbors = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    while queue:
        y, x = queue.popleft()
        for dy, dx in neighbors:
            ny, nx = y + dy, x + dx
            if ny < 0 or ny >= h or nx < 0 or nx >= w or visited[ny, nx]:
                continue
            visited[ny, nx] = True
            if distance[ny, nx] <= grow_threshold:
                background[ny, nx] = True
                queue.append((ny, nx))

    return background


def alpha_from_background(background: np.ndarray, feather_radius: float) -> Image.Image:
    foreground = (~background).astype(np.uint8) * 255
    alpha = Image.fromarray(foreground, mode="L")
    if feather_radius > 0:
        alpha = alpha.filter(ImageFilter.GaussianBlur(radius=feather_radius))
    return alpha


def crop_to_alpha(image: Image.Image) -> Image.Image:
    alpha = image.getchannel("A")
    bbox = alpha.getbbox()
    if bbox is None:
        return image
    return image.crop(bbox)


def main() -> None:
    args = parse_args()
    source = Image.open(args.input).convert("RGBA")
    rgb = np.array(source)[..., :3]

    background = build_background_mask(rgb)
    alpha = alpha_from_background(background, args.feather_radius)
    result = source.copy()
    result.putalpha(alpha)

    if args.crop:
        result = crop_to_alpha(result)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    result.save(args.output)
    print(args.output)


if __name__ == "__main__":
    main()
