"""The trained U-Net really loads and really runs: it reproduces the class maps and hectares the app shows.

Needs the local model (pipeline/inputs/models/unet.pt) and one real Sentinel-2 scene (data/big/*.npz). Both are
kept out of git, so on a fresh clone these tests are skipped and say why.
"""
import sqlite3
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import export_web as E  # noqa: E402
from lakewatch import infer, ml  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
MODEL = ml.MODELS / "unet.pt"
SCENES = sorted(E.BIG.glob("S2*.npz"))
APP_DB = ROOT / "data" / "app.db"
LAKE = "Bellandur"

needs_model = pytest.mark.skipif(not MODEL.exists(), reason="model not on this computer (not in git)")
needs_data = pytest.mark.skipif(not (SCENES and APP_DB.exists()), reason="Sentinel-2 scenes / app.db not on this computer")


@pytest.fixture(scope="module")
def unet():
    return infer.load_unet()


@needs_model
def test_model_loads_with_safe_loader(unet):
    net, mean, std = unet
    assert sum(p.numel() for p in net.parameters()) > 100_000
    assert mean.shape == std.shape == (10,)  # the 10 input channels of ml.cnn_input
    assert (std > 0).all()
    assert not net.training


def test_no_unsafe_model_loading_in_project_code():
    for f in [*(ROOT / "pipeline").rglob("*.py"), *(ROOT / "backend").rglob("*.py")]:
        if "tests" in f.parts:
            continue
        src = f.read_text(encoding="utf-8")
        assert "torch.load(" not in src or "weights_only=True" in src, f"{f} loads a checkpoint unsafely"
        assert "joblib.load(" not in src and "pickle.load(" not in src, f"{f} unpickles a file"


@needs_model
def test_inference_output_is_a_valid_class_map(unet):
    net, mean, std = unet
    bands = np.random.default_rng(0).uniform(0, 0.4, (6, 70, 90)).astype(np.float32)
    p = infer.predict(net, bands, mean, std)
    assert p.shape == (70, 90) and p.dtype == np.uint8
    assert set(np.unique(p)) <= {0, 1, 2, 3}


@needs_model
@needs_data
def test_inference_reproduces_the_stored_map_and_hectares(unet):
    net, mean, std = unet
    path = SCENES[0]
    z = np.load(path)
    scene, date = str(z["scene"]), str(z["date"])
    bands, scl = z["bands"].astype(np.float32), z["scl"]
    lk = E.lake_windows(str(z["crs"]), tuple(float(v) for v in z["bounds"]), scl.shape)[LAKE]
    r0, r1, c0, c1 = lk["slice"]
    sub, cloudy, mask = bands[:, r0:r1, c0:c1], np.isin(scl[r0:r1, c0:c1], E.CLOUDY), lk["mask"]

    p = infer.predict(net, sub, mean, std)

    # the class map the dashboard shows for this lake and date
    stored = np.asarray(Image.open(E.WEB / "lakes" / lk["meta"]["id"] / f"{date}_class.png"))
    usable = stored < E.CLOUD_CODE
    agreement = float((p[usable] == stored[usable]).mean())
    assert agreement > 0.995, f"only {agreement:.4f} of pixels match the stored map"

    # the hectares the API serves for this lake and scene
    con = sqlite3.connect(f"file:{APP_DB}?mode=ro", uri=True)
    row = con.execute("SELECT o.water_ha FROM observations o JOIN lakes l USING (lake_id) "
                      "WHERE l.name = ? AND o.scene_id = ? AND o.method = 'unet_v2'", (LAKE, scene)).fetchone()
    assert row is not None, f"no unet_v2 row for {LAKE} / {scene}"
    water_ha = ((p == 0) & mask & ~cloudy).sum() * E.PX_HA
    assert abs(water_ha - row[0]) <= 0.1, f"recomputed {water_ha:.2f} ha, database has {row[0]} ha"
