"""Device-aware U-Net loading and inference.

Same sliding-window logic as `ml.unet_predict` (copied from the supplied project), but the
network runs on the GPU when one is available, and the checkpoint is loaded without
executing arbitrary pickled code.
"""
from __future__ import annotations

import numpy as np

from . import ml


def device():
    import torch
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def load_unet(dev=None):
    """Returns (net, mean, std). weights_only=True refuses anything but tensors and numpy arrays."""
    import torch
    from torch.serialization import safe_globals

    allowed = [np.core.multiarray._reconstruct, np.ndarray, np.dtype,
               type(np.dtype("float32")), type(np.dtype("float64"))]
    with safe_globals(allowed):
        ck = torch.load(ml.MODELS / "unet.pt", weights_only=True, map_location="cpu")
    net = ml.build_unet()
    net.load_state_dict(ck["state"])
    dev = dev or device()
    net.to(dev).eval()
    return net, np.asarray(ck["mean"], np.float32), np.asarray(ck["std"], np.float32)


def predict(net, bands, mean, std, tile=384, pad=16):
    """bands: (6,H,W) reflectance. Returns class map (H,W) uint8: 0 water, 1 vegetation, 2 built, 3 dry."""
    import torch
    dev = next(net.parameters()).device
    x = ml.cnn_input(bands)
    c, h, w = x.shape
    xn = (x - mean[:, None, None]) / std[:, None, None]
    proba = np.zeros((4, h, w), np.float32)
    with torch.no_grad():
        for r in range(0, h, tile):
            for q in range(0, w, tile):
                r0, r1, q0, q1 = max(r - pad, 0), min(r + tile + pad, h), max(q - pad, 0), min(q + tile + pad, w)
                t = torch.from_numpy(np.ascontiguousarray(xn[:, r0:r1, q0:q1]))[None].to(dev)
                ph, pw = (-t.shape[2]) % 4, (-t.shape[3]) % 4
                if ph or pw:
                    t = torch.nn.functional.pad(t, (0, pw, 0, ph), mode="replicate")
                pr = torch.softmax(net(t)[0, :, :r1 - r0, :q1 - q0], 0).cpu().numpy()
                a, b_ = r - r0, q - q0
                hh, ww = min(tile, h - r), min(tile, w - q)
                proba[:, r:r + hh, q:q + ww] = pr[:, a:a + hh, b_:b_ + ww]
    # the supplied pipeline stores probabilities as float16 before thresholding; match it exactly
    proba = proba.astype(np.float16).astype(np.float32)
    thr = ml.water_threshold()
    return ml.apply_water_threshold(proba, thr) if thr is not None else proba.argmax(0).astype(np.uint8)
