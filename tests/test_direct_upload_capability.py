"""Real middleware + upload handlers; storage and identities are local fakes."""
import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

import httpx
import pytest
from fastapi import FastAPI, Request

import main
from services import account_erasure, security, storage

COMPLETE = '/api/public/prostudio/upload-media/complete'
INIT = '/api/public/prostudio/upload-media/init'


def telegram_headers(uid=101):
    data = {'user': json.dumps({'id': uid}), 'auth_date': str(int(time.time()))}
    check = '\n'.join(f'{k}={data[k]}' for k in sorted(data))
    data['hash'] = hmac.new(hmac.new(b'WebAppData', b'test-upload-bot', hashlib.sha256).digest(),
                            check.encode(), hashlib.sha256).hexdigest()
    return {'X-Telegram-Init-Data': urlencode(data)}


@pytest.fixture
def upload_app(monkeypatch):
    monkeypatch.setenv('BOT_TOKEN', 'test-upload-bot')
    monkeypatch.delenv('TELEGRAM_BOT_TOKEN', raising=False)
    monkeypatch.setenv('WEBAPP_URL', 'https://api.test')
    monkeypatch.setenv('WEBSITE_ORIGINS', 'https://site.test')
    monkeypatch.setattr(security, 'web_session_account_id_from_cookie_header',
                        lambda cookie: (7, 0) if 'test-web-session' in cookie else (0, 0))
    monkeypatch.setattr(security, 'current_web_session_generation', lambda uid: 0)
    monkeypatch.setattr(security, 'resolve_web_session_uid', lambda uid: 900000000007)
    monkeypatch.setattr(account_erasure, 'register_direct_upload', lambda *a: None)
    monkeypatch.setattr(account_erasure, 'finish_direct_upload', lambda *a: None)
    monkeypatch.setattr(main, 'storage_direct_upload_enabled', lambda: True)
    monkeypatch.setattr(main, 'storage_presigned_put_url', lambda *a: 'https://storage.test/put')
    monkeypatch.setattr(storage, 'presigned_get_url', lambda *a, **k: '')
    reads, deletes = [], []
    monkeypatch.setattr(main, 'storage_head_object', lambda key: reads.append(key) or {'size': 5})

    def copy(key, destination, limit):
        destination.write_bytes(b'image')
        return 5

    monkeypatch.setattr(main, '_copy_storage_object_to_path', copy)
    monkeypatch.setattr(main, 'validated_upload_path', lambda *a: 'image/jpeg')
    monkeypatch.setattr(main, 'storage_register_existing_object',
                        lambda key, *a: 'https://api.test/api/public/storage/' + key)
    monkeypatch.setattr(main, 'storage_delete', lambda key: deletes.append(key))
    app = FastAPI()
    app.add_api_route(INIT, main.public_prostudio_upload_media_init, methods=['POST'])
    app.add_api_route(COMPLETE, main.public_prostudio_upload_media_complete, methods=['POST'])

    @app.post('/api/public/prostudio/draft')
    async def draft(request: Request):
        return {'ok': True}

    app.add_middleware(security.SecurityMiddleware)
    return app, reads, deletes


async def descriptor(client, headers):
    data = {'filename': 'photo.jpg', 'content_type': 'image/jpeg', 'kind': 'image', 'size': 5}
    response = await client.post(INIT, headers=headers, json=data)
    assert response.status_code == 200, response.text
    return {**data, **response.json()}


@pytest.mark.asyncio
@pytest.mark.parametrize('surface', ['telegram', 'web'])
async def test_valid_capability_reaches_verification_and_completes(upload_app, surface):
    app, reads, deletes = upload_app
    headers = telegram_headers() if surface == 'telegram' else {
        'Cookie': 'test-web-session=1', 'Origin': 'https://site.test'}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        data = await descriptor(client, headers)
        response = await client.post(COMPLETE, headers=headers, json=data)
    assert response.status_code == 200, response.text
    assert response.json()['ok'] is True
    assert reads == [data['object_key']] and deletes == []


@pytest.mark.asyncio
@pytest.mark.parametrize('tamper', ['token', 'owner', 'key', 'size', 'content_type', 'expired'])
async def test_tampered_capability_never_reads_or_deletes_an_object(upload_app, tamper):
    app, reads, deletes = upload_app
    headers = telegram_headers()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        data = await descriptor(client, headers)
        if tamper == 'token': data['upload_token'] = 'invalid'
        elif tamper == 'owner': headers = telegram_headers(202)
        elif tamper == 'key': data['object_key'] = 'generated/video-inputs/someone-else.jpg'
        elif tamper == 'size': data['size'] = 4
        elif tamper == 'content_type': data['content_type'] = 'image/png'
        else:
            data['expires'] = 1
            data['upload_token'] = main._direct_upload_capability(101, data['object_key'], 5, 'image/jpeg', 1)
        response = await client.post(COMPLETE, headers=headers, json=data)
    assert response.status_code == 403
    assert response.json()['error'] == 'invalid_upload_capability'
    assert reads == deletes == []


@pytest.mark.asyncio
async def test_completion_exemption_does_not_authorize_other_media_or_other_routes(upload_app):
    app, reads, deletes = upload_app
    headers = telegram_headers()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        data = await descriptor(client, headers)
        extra = await client.post(COMPLETE, headers=headers, json={**data, 'image_url': '/webapp/generated/private.jpg'})
        other = await client.post('/api/public/prostudio/draft', headers=headers, json={'object_key': data['object_key']})
        anonymous = await client.post(COMPLETE, json=data)
    assert extra.status_code == other.status_code == 403
    assert extra.json()['error'] == other.json()['error'] == 'media_authorization_required'
    assert anonymous.status_code == 401
    assert reads == deletes == []
