"""Old owned resource URLs are refreshed in the fields the client uses."""
import pytest
from services import media_access, storage


@pytest.mark.parametrize('field', ['previewUrl', 'avatarUrl', 'primaryReferenceUrl', 'referenceImages', 'sourceImages'])
def test_owned_resource_media_fields_receive_fresh_capabilities(monkeypatch, field):
    monkeypatch.setenv('BOT_TOKEN', 'test-resource-signing-key')
    monkeypatch.setenv('WEBAPP_URL', 'https://api.test')
    monkeypatch.setattr(storage, 'presigned_get_url', lambda *a, **k: '')
    old = 'https://api.test/api/public/storage/generated/video-inputs/old.jpg?media_exp=1&media_sig=expired'
    value = [old] if field.endswith('Images') else old
    result = media_access.sign_response_media({'resources': {'characters': [{field: value}]}})
    fresh = result['resources']['characters'][0][field]
    urls = fresh if isinstance(fresh, list) else [fresh]
    assert all(media_access.valid_media_url(url) for url in urls)
    assert not media_access.valid_media_url(old)
    media_access.validate_input_media({'image_options': {field: fresh}})


def test_arbitrary_text_and_external_media_are_not_resigned(monkeypatch):
    monkeypatch.setenv('BOT_TOKEN', 'test-resource-signing-key')
    monkeypatch.setenv('WEBAPP_URL', 'https://api.test')
    value = {'prompt': '/webapp/generated/private.jpg', 'avatarUrl': 'https://foreign.test/generated/a.jpg'}
    assert media_access.sign_response_media(value) == value
