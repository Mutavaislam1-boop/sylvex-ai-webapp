"""Targeted generation readiness/delivery regressions; no HTTP or database access."""
import asyncio
from contextlib import contextmanager
from contextvars import ContextVar
from types import SimpleNamespace
import time
import unittest
from generation_wait_support import functions, BASE_HELPERS

class Completion(unittest.TestCase):

    def test_text_ready_without_media_storage(self):
        for role in ('current',):
            env = functions(role, BASE_HELPERS)
            for mode in ('text', 'chat', 'pro', 'lite'):
                for state in ('pending', 'processing', 'failed', ''):
                    with self.subTest(role=role, mode=mode, state=state):
                        source = dict(ok=True, text='A complete answer', storage_status=state, cost_credits=7, charged=True)
                        result = env['normalize_completed_text_storage'](source, mode)
                        self.assertEqual(result, dict(source, storage_status='completed'))
                        self.assertEqual(source['storage_status'], state)

    def test_media_and_unfinished_text_not_promoted(self):
        for role in ('current',):
            env = functions(role, BASE_HELPERS)
            for (mode, result) in [('text', {'ok': True, 'text': ''}), ('text', {'ok': False, 'text': 'partial'}), ('image', {'ok': True, 'text': 'caption', 'image_url': '/image.png'}), ('video', {'ok': True, 'video_url': '/video.mp4'})]:
                source = dict(result, storage_status='pending')
                self.assertIs(env['normalize_completed_text_storage'](source, mode), source)

    def test_text_attachments_keep_the_existing_r2_outbox(self):
        for role in ('current',):
            env = functions(role, BASE_HELPERS)
            result = {'ok': True, 'text': 'answer', 'file_url': '/webapp/generated/report.pdf', 'files': ['/webapp/generated/report.pdf'], 'storage_status': 'pending'}
            self.assertIs(env['normalize_completed_text_storage'](result, 'text'), result)
            self.assertTrue(env['generation_storage'].media_plan('job', result, 'text'))

    def test_public_completed_text_and_media_storage_gate(self):

        class Cursor:

            def execute(self, *args):
                pass

            def fetchone(self):
                return row

            def close(self):
                pass

        @contextmanager
        def connection(*args):
            yield SimpleNamespace(cursor=Cursor)
        for role in ('current',):
            env = functions(role, BASE_HELPERS + ['public_prostudio_job'], DATABASE_URL='synthetic', db_connection=connection, ensure_prostudio_table=lambda : None, actor_id=ContextVar('actor', default=900000000001), grid_projects_service=SimpleNamespace(refresh_media=lambda v: v), _public_error_json=lambda v: v, user_generation_error_text=str, prostudio_job_progress=lambda status, *args: {'status': status}, JSONResponse=lambda data, status_code: dict(data, http_status=status_code))
            for (mode, stored, expected) in [('text', 'pending', 'completed'), ('text', 'processing', 'completed'), ('text', 'failed', 'completed'), ('image', 'pending', 'provider_processing'), ('image', 'failed', 'failed')]:
                with self.subTest(role=role, mode=mode, stored=stored):
                    row = ('completed', dict(ok=True, text='answer', image_url='/image.png', storage_status=stored), {}, 'conversation', mode, {}, 10, 20, 30)
                    result = asyncio.run(env['public_prostudio_job']('synthetic-job'))
                    self.assertEqual(result.get('status'), expected, result)

    def test_actual_delivery_keeps_telegram_and_web_identity_boundary(self):
        for role in ('current',):
            calls = []

            async def send(*args):
                calls.append(args)
                return True
            env = functions(role, ['deliver_completed_prostudio_job'], time=time, STORAGE_ID_FLOOR=900000000000, video_editor_request=lambda *args: False, sync_completed_generation_to_telegram=send)
            for owner in (123, 900000000001):
                self.assertTrue(asyncio.run(env['deliver_completed_prostudio_job']('synthetic', owner, 'text', 'Question', {}, {'ok': True, 'text': 'Answer', 'history_saved': True})))
            self.assertEqual(len(calls), 1)
            self.assertEqual(calls[0][0], 123)

if __name__ == '__main__': unittest.main(verbosity=2)
