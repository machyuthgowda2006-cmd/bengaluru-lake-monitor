"""Response models. Field names match the database columns (see app/schema.sql)."""
from typing import Any, Literal

from pydantic import BaseModel

Method = Literal["unet_v2", "rules_v1"]


class LakeSummary(BaseModel):
    lake_id: str
    name: str
    mapped_ha: float
    centroid_lat: float
    centroid_lon: float
    has_v1: bool
    source: str
    open_alerts: int
    latest_year: int | None
    latest_water_ha: float | None


class LakeDetail(LakeSummary):
    geometry: dict[str, Any]
    window: dict[str, Any]
    outline_norm: list[list[list[float]]]


class YearRow(BaseModel):
    year: int
    method: Method
    scenes: int
    water_ha: float | None
    water_spread: float | None
    vegetation_ha: float | None
    vegetation_spread: float | None
    built_ha: float | None
    built_spread: float | None
    dry_ha: float | None
    dry_spread: float | None


class SceneImage(BaseModel):
    date: str
    year: int
    method: Method
    scene_id: str
    cloud_pct: float | None
    skipped: bool
    rgb_url: str | None
    class_url: str | None


class Scene(BaseModel):
    scene_id: str
    date: str
    year: int
    product: str
    offset_removed: bool | None
    lakes_observed: int
    lakes_skipped: int
    mean_lake_cloud_pct: float | None
    city_rgb_url: str | None
    city_class_url: str | None


class LakeYearRow(YearRow):
    lake_id: str
    name: str
    mapped_ha: float


class Alert(BaseModel):
    alert_id: int
    lake_id: str
    lake_name: str
    year: int
    date: str | None
    method: Method
    kind: str
    value: float | None
    message: str
    evidence: dict[str, Any]
    confidence: Literal["low", "medium", "high"]
    confidence_note: str
    status: str
    review_note: str | None
    review_evidence: str | None = None
    reviewed_by: str | None
    reviewed_at: str | None


class Fact(BaseModel):
    key: str
    value: Any
    source_file: str


class Overview(BaseModel):
    lakes: int
    scenes: int
    years: list[int]
    observations: int
    alerts_total: int
    alerts_needing_check: int
    alerts_rules_v1: int
    lakes_with_alerts: list[str]
    steady_lakes: list[str]
