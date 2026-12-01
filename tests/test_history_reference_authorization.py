"""Expired history reuse through real auth middleware and isolated PostgreSQL.

No provider requests, real R2 access, production data or wallet writes.
"""
import json
import time
from urllib.parse import parse_qs, urlsplit
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI, Request, Response

from services import account_erasure, history_media, media_access, security, storage
from test_direct_upload_capability import telegram_headers
from test_generation_result_postgres_roundtrip import result_database

KEY = 'generated/images/jobs/' + 'a' * 64 + '/' + 'b' * 64 + '.jpeg'
OLD = 'https://api.test/api/public/storage/' + KEY + '?media_exp=1&media_sig=expired'
OLD_DIRECT = 'https://r2.test/bucket/' + KEY + '?X-Amz-Expires=1&X-Amz-Signature=expired#media_exp=1&media_sig=expired'


@pytest.fixture
def history_app(monkeypatch, result_database):
    db = result_database
    monkeypatch.setenv('DATABASE_URL', 'isolated-history-test')
    monkeypatch.setenv('BOT_TOKEN', 'test-upload-bot')
    monkeypatch.setenv('WEBAPP_URL', 'https://api.test')
    monkeypatch.setenv('WEBSITE_ORIGINS', 'https://site.test')
    monkeypatch.setenv('R2_ENDPOINT', 'https://r2.test')
    monkeypatch.setenv('R2_BUCKET', 'bucket')
    monkeypatch.setattr(history_media, 'db_connect', lambda *a: db.connect())
    # This isolated schema contains history, not the account-erasure journal.
    # Keep the real guard invocation; the denied-account case below tests it.
    monkeypatch.setattr(account_erasure, 'check_subject_access', lambda *a, **k: None)
    monkeypatch.setattr(storage, 'presigned_get_url', lambda *a, **k: '')
    monkeypatch.setattr(security, 'web_session_account_id_from_cookie_header',
                        lambda cookie: (7, 0) if 'test-web-session' in cookie else (0, 0))
    monkeypatch.setattr(security, 'current_web_session_generation', lambda uid: 0)
    monkeypatch.setattr(security, 'resolve_web_session_uid', lambda uid: 900000000007)
    seen = []
    app = FastAPI()

    async def capture(request: Request):
        payload = await request.json()
        seen.append(payload)
        return {'ok': True}

    for route in ('generate', 'draft', 'grid-projects/reference', 'video-editor/render'):
        app.add_api_route('/api/public/prostudio/' + route, capture, methods=['POST'])

    @app.get('/api/public/prostudio/gallery')
    async def gallery():
        return {'items': [{'media_url': OLD, 'media_urls': [OLD], 'preview_url': OLD}]}

    @app.get('/api/public/storage/{key:path}')
    async def get_image(key: str):
        return Response(b'synthetic original image' if key == KEY else b'',
                        status_code=200 if key == KEY else 404, media_type='image/jpeg')

    app.add_middleware(security.SecurityMiddleware)
    return app, db, seen


def seed_message(db, owner, url=OLD, **extra):
    db.query('INSERT INTO prostudio_messages(telegram_id,image_url,images_json,response_json,metadata_json) '
             'VALUES(%s,%s,%s::jsonb,%s::jsonb,%s::jsonb)',
             (owner, url, json.dumps([url] if url else []), json.dumps(extra.get('response', {})),
              json.dumps(extra.get('metadata', {}))))


@pytest.mark.asyncio
@pytest.mark.parametrize('route', ['generate', 'draft', 'grid-projects/reference', 'video-editor/render'])
@pytest.mark.parametrize('surface', ['telegram', 'web'])
@pytest.mark.parametrize('old_url', [OLD, OLD_DIRECT], ids=['proxy', 'expired-R2'])
async def test_old_own_image_is_renewed_for_every_shared_reference_route(history_app, route, surface, old_url):
    app, db, seen = history_app
    owner = 101 if surface == 'telegram' else 900000000007
    seed_message(db, owner, old_url)
    headers = telegram_headers() if surface == 'telegram' else {
        'Cookie': 'test-web-session=1', 'Origin': 'https://site.test'}
    payload = {'mode': 'image', 'prompt': 'same prompt', 'client_request_id': 'one-request',
               'image_options': {'referenceImageUrls': [old_url], 'referenceImages': [old_url]},
               'video_options': {'start_image': old_url}, 'attachment': {'url': old_url}}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/' + route, headers=headers, json=payload)
        assert response.status_code == 200, response.text
        fresh = seen[0]['image_options']['referenceImageUrls'][0]
        image = await client.get(fresh)
    assert fresh != old_url and media_access.valid_media_url(fresh)
    assert image.status_code == 200 and image.content == b'synthetic original image'
    assert seen[0]['image_options']['referenceImages'] == [fresh]
    assert seen[0]['video_options']['start_image'] == seen[0]['attachment']['url'] == fresh
    assert seen[0]['client_request_id'] == 'one-request' and seen[0]['prompt'] == 'same prompt'
    assert payload['image_options']['referenceImageUrls'] == [old_url]
    assert not media_access.valid_media_url(old_url)


@pytest.mark.asyncio
async def test_expired_R2_signature_is_replaced_before_the_reference_reaches_dispatch(history_app, monkeypatch):
    app, db, seen = history_app
    seed_message(db, 101, OLD_DIRECT)
    presigned = []
    def fresh_object_url(key, expires_in):
        presigned.append((key, expires_in))
        return 'https://r2.test/bucket/' + key + '?X-Amz-Signature=synthetic-fresh'
    monkeypatch.setattr(storage, 'presigned_get_url', fresh_object_url)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [OLD_DIRECT]}})
    assert response.status_code == 200
    fresh = seen[0]['image_options']['referenceImageUrls'][0]
    assert media_access.valid_media_url(fresh) and 'X-Amz-Signature=synthetic-fresh' in fresh
    assert 'media_sig=expired' not in fresh and 'X-Amz-Signature=expired' not in fresh
    assert len(presigned) == 1 and presigned[0][0] == KEY


@pytest.mark.asyncio
async def test_live_capability_refreshes_R2_without_extending_access_or_requiring_history(history_app, monkeypatch):
    app, db, seen = history_app
    live = media_access.sign_media_url(OLD)
    capability = urlsplit(live).query
    cached = OLD_DIRECT.split('#')[0] + '#' + capability
    lifetimes = []
    def current_object_url(key, expires_in):
        assert key == KEY
        lifetimes.append(expires_in)
        return 'https://r2.test/bucket/' + key + '?X-Amz-Signature=synthetic-fresh'
    def no_history(*a): raise AssertionError('Current capability authorizes this existing key')
    monkeypatch.setattr(history_media, 'owned_output_keys', no_history)
    monkeypatch.setattr(storage, 'presigned_get_url', current_object_url)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [cached]}})
    assert response.status_code == 200
    refreshed = seen[0]['image_options']['referenceImageUrls'][0]
    assert media_access.valid_media_url(refreshed)
    assert urlsplit(refreshed).fragment == capability
    assert 'X-Amz-Signature=expired' not in refreshed
    expires = int(parse_qs(capability)['media_exp'][0])
    assert len(lifetimes) == 1 and 0 < lifetimes[0] <= expires - int(time.time()) + 1


def test_almost_expired_capability_uses_proxy_to_preserve_its_exact_expiry(history_app, monkeypatch):
    live = media_access.sign_media_url(OLD)
    query = urlsplit(live).query
    expires = int(parse_qs(query)['media_exp'][0])
    monkeypatch.setattr(history_media.time, 'time', lambda: expires - 10)
    def no_extension(*a, **k): raise AssertionError('R2 minimum lifetime would extend access')
    monkeypatch.setattr(storage, 'presigned_get_url', no_extension)
    renewed = history_media.renew_history_references({'url': OLD_DIRECT.split('#')[0] + '#' + query}, 101)
    assert renewed['url'] == live and media_access.valid_media_url(renewed['url'])


@pytest.mark.asyncio
@pytest.mark.parametrize('attack', ['other_owner', 'prompt_only', 'input_only', 'prefix_match', 'active_job'])
async def test_an_old_url_is_not_ownership_and_cannot_authorize_another_file(history_app, attack):
    app, db, seen = history_app
    if attack == 'other_owner': seed_message(db, 202)
    elif attack == 'prompt_only':
        seed_message(db, 101, '')
        db.query('UPDATE prostudio_messages SET prompt=%s', (OLD,))
    elif attack == 'input_only':
        seed_message(db, 101, '', response={'metadata': {'input_images': [OLD]}},
                     metadata={'referenceImageUrls': [OLD]})
    elif attack == 'prefix_match': seed_message(db, 101, OLD.replace('.jpeg', '.jpeg.other'))
    else:
        db.query("INSERT INTO prostudio_generation_jobs(id,telegram_id,status,result_json) "
                 "VALUES('active',101,'processing',%s::jsonb)", (json.dumps({'images': [OLD]}),))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [OLD]}})
    assert response.status_code == 403 and response.json()['error'] == 'media_authorization_required'
    assert seen == []


@pytest.mark.asyncio
async def test_completed_own_job_without_delivered_history_can_be_reused(history_app):
    app, db, seen = history_app
    db.query("INSERT INTO prostudio_generation_jobs(id,telegram_id,status,result_json) "
             "VALUES('done',101,'completed',%s::jsonb)", (json.dumps({'images': [OLD]}),))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [OLD]}})
    assert response.status_code == 200
    assert media_access.valid_media_url(seen[0]['image_options']['referenceImageUrls'][0])


@pytest.mark.asyncio
async def test_recent_capability_needs_no_history_lookup_and_all_gallery_aliases_are_fresh(history_app, monkeypatch):
    app, db, seen = history_app
    def forbidden_lookup(*a): raise AssertionError('A current capability must not trigger a DB ownership lookup')
    monkeypatch.setattr(history_media, 'owned_output_keys', forbidden_lookup)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        gallery = await client.get('/api/public/prostudio/gallery', headers=telegram_headers())
        item = gallery.json()['items'][0]
        assert item['media_url'] == item['media_urls'][0] == item['preview_url']
        assert media_access.valid_media_url(item['media_urls'][0])
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': item['media_urls']}})
    assert response.status_code == 200 and len(seen) == 1


@pytest.mark.asyncio
async def test_anonymous_or_untrusted_origin_cannot_renew_own_history(history_app):
    app, db, seen = history_app
    seed_message(db, 900000000007)
    body = {'image_options': {'referenceImageUrls': [OLD]}}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        anonymous = await client.post('/api/public/prostudio/generate', json=body)
        foreign = await client.post('/api/public/prostudio/generate', json=body,
                                    headers={'Cookie': 'test-web-session=1', 'Origin': 'https://evil.test'})
    assert anonymous.status_code == 401 and foreign.status_code == 403 and seen == []


@pytest.mark.asyncio
async def test_history_database_failure_is_closed_before_dispatch(history_app, monkeypatch):
    app, db, seen = history_app
    def unavailable(*a): raise RuntimeError('synthetic history lookup outage')
    monkeypatch.setattr(history_media, 'owned_output_keys', unavailable)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [OLD]}})
    assert response.status_code == 503 and response.json()['error'] == 'history_media_unavailable'
    assert seen == []


@pytest.mark.asyncio
async def test_blocked_account_cannot_dispatch_or_receive_a_renewed_reference(history_app, monkeypatch):
    app, db, seen = history_app
    seed_message(db, 101)
    checked = []
    def blocked(database_url, owner, *a, **k):
        checked.append(owner)
        raise account_erasure.ErasureError('account_access_blocked', 403)
    monkeypatch.setattr(account_erasure, 'check_subject_access', blocked)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url='https://api.test') as client:
        response = await client.post('/api/public/prostudio/generate', headers=telegram_headers(),
                                     json={'image_options': {'referenceImageUrls': [OLD]}})
    assert response.status_code == 403 and checked == [101] and seen == []
    assert 'media_sig' not in response.text


@pytest.mark.asyncio
@pytest.mark.parametrize('job_owner', [101, 202], ids=['own-committed-R2', 'foreign-job-refused'])
async def test_assistant_history_uses_only_the_owners_committed_storage_result(result_database, monkeypatch, job_owner):
    import main
    db = result_database
    monkeypatch.setenv('WEBAPP_URL', 'https://api.test')
    monkeypatch.setenv('BOT_TOKEN', 'synthetic-test-bot')
    monkeypatch.setattr(storage, 'presigned_get_url', lambda *a, **k: '')
    monkeypatch.setattr(main, 'get_user_state', lambda *a: {'subscription_status': 'active'})
    expired_provider = 'https://provider.example.test/ephemeral.png?expired=1'
    seed_message(db, 101, expired_provider, metadata={'job_id': 'stored-assistant-image'})
    db.query("INSERT INTO prostudio_generation_jobs(id,telegram_id,status,result_json) "
             "VALUES('stored-assistant-image',%s,'completed',%s::jsonb)",
             (job_owner, json.dumps({'type': 'image', 'images': [OLD], 'storage_status': 'completed'})))
    message_id = db.query('SELECT id FROM prostudio_messages')[0][0]
    captured = []
    monkeypatch.setattr(main.assistant_store, 'ensure_assistant_tables', lambda *a: None)
    def create(connect, owner, url, name, mime, size, kind):
        captured.append((owner, url))
        return dict(id='opaque-owned-id',url=url,name=name,mime=mime,size=size,kind=kind)
    monkeypatch.setattr(main.assistant_store, 'create_attachment', create)
    async def body(): return {'message_id': message_id}
    request = SimpleNamespace(state=SimpleNamespace(telegram_id=101), json=body)
    response = await main.web_assistant_attachment_from_history(request)
    assert response['ok'] and captured[0][0] == 101
    url = captured[0][1]
    if job_owner == 101:
        assert media_access.media_key(url) == KEY and media_access.valid_media_url(url)
        assert 'provider.example.test' not in url
    else:
        assert url == expired_provider and not media_access.media_key(url)
