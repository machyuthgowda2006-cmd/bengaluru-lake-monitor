"""Machine learning for Lake Watch v2: learn land cover from millions of real Sentinel-2 pixels.

Inputs : 6 Sentinel-2 bands (blue, green, red, NIR, SWIR1, SWIR2), 10 m, many dates (data/big/).
Labels : ESA WorldCover 10 m land-cover map (2020 / 2021), an independent product we did NOT make.
Classes: 0 water, 1 vegetation, 2 built-up, 3 dry/bare/crop.
Split  : the city is cut into 128 x 128 pixel blocks; each block goes to train (70 %), validation
         (15 %) or test (15 %). The model never sees test blocks, so the score is for unseen places.
Models : (a) HistGradientBoosting on 13 per-pixel features, (b) a small U-Net CNN (PyTorch).
Baselines: NDWI > 0 and MNDWI > threshold (tuned on validation blocks) for water.
"""
from __future__ import annotations

import time
from pathlib import Path

import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
BIG = ROOT / "data" / "big"
MODELS = ROOT / "pipeline" / "inputs" / "models"   # copied from _source/lake-watch/models
CLASSES = ["water", "vegetation", "built", "dry"]
BAND_NAMES = ["blue", "green", "red", "nir", "swir1", "swir2"]
BLUE, GREEN, RED, NIR, SW1, SW2 = range(6)
TRAIN_YEARS = (2020, 2021)           # scenes whose year has a WorldCover map


# ----------------------------------------------------------------------------- data
def load_scene(path):
    z = np.load(path)
    return z["bands"].astype(np.float32), z["scl"], str(z["date"]), str(z["scene"])


def scene_files():
    return sorted(BIG.glob("S2*.npz"))


def wc_to_classes(wc):
    """ESA WorldCover codes -> our 4 classes."""
    out = np.full(wc.shape, 3, np.uint8)                 # dry / bare / cropland (dry season) / other
    out[np.isin(wc, [10, 20, 30, 90, 95])] = 1           # trees, shrubs, grass, wetland, mangrove
    out[wc == 50] = 2                                    # built-up
    out[wc == 80] = 0                                    # permanent water
    return out


def block_split(h, w, bs=128, seed=0):
    """0 = train, 1 = validation, 2 = test, assigned per block so test places are never seen in training."""
    rng = np.random.default_rng(seed)
    r = rng.random((-(-h // bs), -(-w // bs)))
    s = np.where(r < 0.70, 0, np.where(r < 0.85, 1, 2)).astype(np.uint8)
    return np.kron(s, np.ones((bs, bs), np.uint8))[:h, :w]


# ----------------------------------------------------------------------------- features
def _nd(a, b):
    return (a - b) / (a + b + 1e-6)


def indices(b):
    return np.stack([_nd(b[GREEN], b[NIR]),               # NDWI
                     _nd(b[GREEN], b[SW1]),               # MNDWI
                     _nd(b[NIR], b[RED]),                 # NDVI
                     _nd(b[SW1], b[NIR])])                # NDBI


def pixel_features(b):
    """13 features per pixel: 6 bands, 4 indices, 3 neighbourhood features (5x5 mean MNDWI, NDVI, NIR std)."""
    idx = indices(b)
    m5 = ndimage.uniform_filter(idx[1], 5)
    v5 = ndimage.uniform_filter(idx[2], 5)
    mean = ndimage.uniform_filter(b[NIR], 5)
    sd = np.sqrt(np.maximum(ndimage.uniform_filter(b[NIR] ** 2, 5) - mean ** 2, 0))
    return np.concatenate([b, idx, np.stack([m5, v5, sd])]).astype(np.float32)


def cnn_input(b):
    """10 channels for the U-Net: 6 bands + 4 indices."""
    return np.concatenate([b, indices(b)]).astype(np.float32)


# ----------------------------------------------------------------------------- metrics
def confusion(y, p, k=4):
    return np.bincount(y.astype(np.int64) * k + p.astype(np.int64), minlength=k * k).reshape(k, k)


def iou_from_confusion(cm):
    tp = np.diag(cm).astype(float)
    return tp / np.maximum(cm.sum(0) + cm.sum(1) - tp, 1)


def binary_iou(y_true, y_pred):
    inter = (y_true & y_pred).sum()
    union = (y_true | y_pred).sum()
    return float(inter / union) if union else 1.0


def prf(y_true, y_pred):
    tp = (y_true & y_pred).sum()
    p = tp / max(y_pred.sum(), 1)
    r = tp / max(y_true.sum(), 1)
    return float(p), float(r), float(2 * p * r / max(p + r, 1e-9))


# ----------------------------------------------------------------------------- U-Net
def build_unet(in_ch=10, n_cls=4, base=24):
    import torch.nn as nn

    def block(i, o):
        return nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(inplace=True),
                             nn.Conv2d(o, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(inplace=True))

    class UNet(nn.Module):
        def __init__(self):
            super().__init__()
            self.e1, self.e2, self.e3 = block(in_ch, base), block(base, base * 2), block(base * 2, base * 4)
            self.pool = nn.MaxPool2d(2)
            self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
            self.d2 = block(base * 4, base * 2)
            self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
            self.d1 = block(base * 2, base)
            self.out = nn.Conv2d(base, n_cls, 1)

        def forward(self, x):
            import torch
            e1 = self.e1(x)
            e2 = self.e2(self.pool(e1))
            e3 = self.e3(self.pool(e2))
            d2 = self.d2(torch.cat([self.up2(e3), e2], 1))
            d1 = self.d1(torch.cat([self.up1(d2), e1], 1))
            return self.out(d1)

    return UNet()


def apply_water_threshold(proba, thr):
    """proba: (4,H,W). Water if P(water) > thr, otherwise the best of the other three classes."""
    other = proba[1:].argmax(0).astype(np.uint8) + 1
    return np.where(proba[0] > thr, 0, other).astype(np.uint8)


def water_threshold():
    import json
    p = MODELS / "unet_threshold.json"
    return json.loads(p.read_text())["water_threshold"] if p.exists() else None


def unet_predict(model, x, mean, std, tile=384, pad=16, with_proba=False, water_thr="auto"):
    """Sliding-window inference over a (C,H,W) array with edge context. Returns a class map (H,W) uint8.
    water_thr="auto" uses the water threshold tuned on validation blocks (models/unet_threshold.json)."""
    import torch
    model.eval()
    c, h, w = x.shape
    xn = (x - mean[:, None, None]) / std[:, None, None]
    proba = np.zeros((4, h, w), np.float16)
    with torch.no_grad():
        for r in range(0, h, tile):
            for q in range(0, w, tile):
                r0, r1, q0, q1 = max(r - pad, 0), min(r + tile + pad, h), max(q - pad, 0), min(q + tile + pad, w)
                t = torch.from_numpy(xn[:, r0:r1, q0:q1])[None]
                ph, pw = (-t.shape[2]) % 4, (-t.shape[3]) % 4
                if ph or pw:
                    t = torch.nn.functional.pad(t, (0, pw, 0, ph), mode="replicate")
                pr = torch.softmax(model(t)[0, :, :r1 - r0, :q1 - q0], 0).numpy()
                a, b_ = r - r0, q - q0
                hh, ww = min(tile, h - r), min(tile, w - q)
                proba[:, r:r + hh, q:q + ww] = pr[:, a:a + hh, b_:b_ + ww]
    if water_thr == "auto":
        water_thr = water_threshold()
    if water_thr is None:
        out = proba.astype(np.float32).argmax(0).astype(np.uint8)
    else:
        out = apply_water_threshold(proba.astype(np.float32), water_thr)
    return (out, proba) if with_proba else out


def timer():
    t0 = time.time()
    return lambda: time.time() - t0
