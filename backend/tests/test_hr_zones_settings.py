"""Runner-set HR zones (settings): validation, precedence over Strava, re-binning."""

from unittest.mock import patch

import pytest

from app.models import UserProfile
from app.services.analysis.zones import effective_zone_bounds, validate_hr_zone_bounds


class _P:
    def __init__(self, hr_zones=None, hr_zones_source=None, max_hr=None):
        self.hr_zones = hr_zones
        self.hr_zones_source = hr_zones_source
        self.max_hr = max_hr


def test_effective_bounds_prefer_stored_zones_then_max_hr():
    assert effective_zone_bounds(_P([90, 120, 140, 155, 170], "user")) == (
        [90, 120, 140, 155, 170], "user",
    )
    assert effective_zone_bounds(_P(max_hr=200)) == ([100, 120, 140, 160, 180], "max_hr")
    # Implausible max falls back to 190, exactly as analysis does.
    assert effective_zone_bounds(_P(max_hr=120))[0][1] == 114
    assert effective_zone_bounds(None) == ([95, 114, 133, 152, 171], "max_hr")


@pytest.mark.parametrize("bad", [[1, 2, 3, 4], [100, 120, 120, 150, 170], [0, 20, 130, 150, 170]])
def test_invalid_bounds_are_rejected(bad):
    with pytest.raises(ValueError):
        validate_hr_zone_bounds(bad)


def test_put_hr_zones_saves_user_zones_and_queues_rebin(client, db):
    with patch("app.jobs.reanalyze_history.enqueue_reanalyze") as enqueue:
        res = client.put("/api/profile/hr-zones", json={"bounds": [100, 125, 140, 155, 170]})
    assert res.status_code == 200
    assert res.json() == {"bounds": [100, 125, 140, 155, 170], "source": "user"}
    enqueue.assert_called_once()
    profile = db.query(UserProfile).first()
    assert profile.hr_zones_source == "user"
    assert client.get("/api/profile/hr-zones").json()["source"] == "user"


def test_put_hr_zones_rejects_descending_bounds(client):
    res = client.put("/api/profile/hr-zones", json={"bounds": [170, 155, 140, 125, 100]})
    assert res.status_code == 422


def test_clearing_user_zones_falls_back(client, db):
    with patch("app.jobs.reanalyze_history.enqueue_reanalyze"):
        client.put("/api/profile/hr-zones", json={"bounds": [100, 125, 140, 155, 170]})
        res = client.put("/api/profile/hr-zones", json={"bounds": None})
    assert res.json()["source"] == "max_hr"


def test_unchanged_zones_do_not_requeue(client):
    with patch("app.jobs.reanalyze_history.enqueue_reanalyze") as enqueue:
        client.put("/api/profile/hr-zones", json={"bounds": [100, 125, 140, 155, 170]})
        client.put("/api/profile/hr-zones", json={"bounds": [100, 125, 140, 155, 170]})
    assert enqueue.call_count == 1


@pytest.mark.asyncio
async def test_strava_sync_never_overwrites_user_zones(db):
    from app.models import StravaAccount, User
    from app.services.strava_ingestion.in_memory_adapter import InMemoryStravaAdapter
    from app.services.strava_ingestion.zone_sync import sync_athlete_zones

    user = User(email="z@example.com")
    db.add(user)
    db.commit()
    db.add(UserProfile(
        user_id=user.id, goal_type="general", experience_level="intermediate",
        weekly_days_available=4, upcoming_races=[],
        hr_zones=[0, 120, 140, 155, 170], hr_zones_source="user",
    ))
    account = StravaAccount(user_id=user.id, strava_athlete_id=1, access_token="a",
                            refresh_token="r", expires_at=0, scope="read")
    db.add(account)
    db.commit()
    adapter = InMemoryStravaAdapter()
    adapter.seed_athlete_zones({"heart_rate": {"custom_zones": False, "zones": [
        {"min": 0, "max": 125}, {"min": 125, "max": 155}, {"min": 155, "max": 170},
        {"min": 170, "max": 185}, {"min": 185, "max": -1}]}})

    assert await sync_athlete_zones(db, account, adapter, "token") is None
    profile = db.query(UserProfile).filter_by(user_id=user.id).one()
    assert profile.hr_zones == [0, 120, 140, 155, 170]
    assert profile.hr_zones_source == "user"
