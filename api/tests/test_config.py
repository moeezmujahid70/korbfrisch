import pytest
from pydantic import ValidationError

from app.config import Config

BUCKET = {
    "PHOTO_BUCKET": "photos",
    "PHOTO_BUCKET_ENDPOINT": "https://bucket.example",
    "PHOTO_BUCKET_KEY_ID": "id",
    "PHOTO_BUCKET_SECRET": "secret",
}


def test_buckets_of_other_projects_are_ignored(monkeypatch):
    """Many developers have general AWS settings in their shell."""
    monkeypatch.setenv("S3_BUCKET", "something-else")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "someone")
    config = Config(_env_file=None)
    assert (config.photo_bucket, config.photo_bucket_key_id) == ("", "")


@pytest.mark.parametrize("missing", [None, *list(BUCKET)[1:]])
def test_bucket_needs_its_own_endpoint_and_keys(monkeypatch, missing):
    for name, value in BUCKET.items():
        monkeypatch.setenv(name, "" if name == missing else value)
    if missing is None:
        assert Config(_env_file=None).photo_bucket == "photos"
    else:
        with pytest.raises(ValidationError):
            Config(_env_file=None)
