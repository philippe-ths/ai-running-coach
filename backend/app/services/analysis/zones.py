"""HR-zone binning domain knowledge (#297).

The parser that turns a Strava `/athlete/zones` payload into the five ascending
lower bounds `calculate_time_in_zones` bins against. It lives with the analysis
it serves rather than inside the ingestion writer: the ingestion-time
zone-sync (`strava_ingestion.zone_sync`) calls this to calibrate, and the
analysis pipeline reads the stored bounds off `UserProfile.hr_zones`.
"""


def extract_hr_zone_bounds(raw_zones: dict | None) -> list[int] | None:
    """Pull the 5 ascending HR-zone lower bounds (bpm) from a Strava
    `/athlete/zones` payload, or None if the shape is not as expected (#297).

    Strava returns ``{"heart_rate": {"custom_zones": bool, "zones": [{"min",
    "max"}, ...]}}``. We keep each zone's ``min`` as its lower bound; the binning
    only needs the ordering. A payload that is not exactly 5 ascending integer
    zones is rejected so analysis falls back to the %-of-max-HR scheme rather
    than binning against garbage.
    """
    if not isinstance(raw_zones, dict):
        return None
    hr = raw_zones.get("heart_rate")
    if not isinstance(hr, dict):
        return None
    zones = hr.get("zones")
    if not isinstance(zones, list) or len(zones) != 5:
        return None
    bounds: list[int] = []
    for zone in zones:
        if not isinstance(zone, dict):
            return None
        low = zone.get("min")
        if not isinstance(low, (int, float)) or isinstance(low, bool):
            return None
        bounds.append(int(low))
    if bounds != sorted(bounds):
        return None
    return bounds


# The generic %-of-max-HR lower bounds `calculate_time_in_zones` falls back to.
FALLBACK_ZONE_FRACTIONS = (0.5, 0.6, 0.7, 0.8, 0.9)
DEFAULT_MAX_HR = 190


def validate_hr_zone_bounds(bounds: list[int]) -> list[int]:
    """Check runner-entered zone lower bounds: exactly 5 whole bpm values, strictly
    ascending, within a plausible heart-rate range. Raises ValueError otherwise."""
    if len(bounds) != 5:
        raise ValueError("hr_zones must hold exactly 5 lower bounds (Z1-Z5)")
    # Z1's floor is never a cut point (anything under Z2 counts as Z1), so 0 is
    # fine there, as Strava itself sends.
    if not 0 <= bounds[0] <= 230 or any(not 30 <= b <= 230 for b in bounds[1:]):
        raise ValueError("zone lower bounds must be between 30 and 230 bpm")
    if any(b >= n for b, n in zip(bounds, bounds[1:])):
        raise ValueError("zone lower bounds must be strictly ascending")
    return bounds


def effective_zone_bounds(profile) -> tuple[list[int], str]:
    """The 5 zone lower bounds analysis bins against for this runner, and where
    they came from: ``"user"`` (set in settings), ``"strava"`` (synced), or
    ``"max_hr"`` (the %-of-max fallback). Mirrors the analysis pipeline's choice
    so what the runner is shown is what their activities were binned against."""
    if profile is not None and profile.hr_zones:
        return list(profile.hr_zones), profile.hr_zones_source or "strava"
    max_hr = getattr(profile, "max_hr", None) if profile is not None else None
    effective_max = max_hr if max_hr and max_hr > 150 else DEFAULT_MAX_HR
    return [round(f * effective_max) for f in FALLBACK_ZONE_FRACTIONS], "max_hr"
