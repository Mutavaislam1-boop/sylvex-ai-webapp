"""Read-only restore contracts: confirmed stage timestamps must survive page bootstrap."""
import ast
import asyncio
from contextlib import contextmanager
import datetime
from decimal import Decimal
import json
from pathlib import Path
from types import SimpleNamespace
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'main.py'
NAMES = {'public_prostudio_generation_jobs', 'public_prostudio_sync', 'prostudio_job_progress'}


class SnapshotContract(unittest.TestCase):
    def environment(self, status='provider_processing'):
        statements = []
        recorded = {'sent': 1795971864.156462, 'accepted': 1795971868.749341}
        result = {'ok': True, 'video_url': 'https://example.invalid/synthetic.mp4', 'storage_status': 'completed'}
        row = ('synthetic-job', 'synthetic-conversation', 'video', 'luma_ray_v3_2', 'luma',
               'Synthetic scene', status, 30, json.dumps(result), '{}',
               datetime.datetime(2026, 11, 29, 17, 4, 24), datetime.datetime(2026, 11, 29, 17, 4, 50),
               datetime.datetime(2026, 11, 29, 17, 5, 15) if status == 'completed' else None,
               'video:same-model', json.dumps(recorded), Decimal('1795971864.107725'),
               Decimal('1795971915.951472') if status == 'completed' else None, Decimal('1795971890.307725'))

        class Cursor:
            def execute(self, query, params=None):
                assert query.lstrip().upper().startswith('SELECT'), 'Restore snapshot must not write'
                self.query = query
                statements.append(query)

            def fetchall(self):
                return [row] if 'FROM prostudio_generation_jobs' in self.query else []

            def close(self):
                pass

        @contextmanager
        def connection(_):
            yield SimpleNamespace(cursor=Cursor)

        env = dict(asyncio=asyncio, DATABASE_URL='synthetic', db_connection=connection,
                   ensure_prostudio_table=lambda: None, load_prostudio_resources=lambda _: {},
                   load_prostudio_drafts=lambda _: {}, _json_obj=lambda value: json.loads(value) if isinstance(value, str) else value or {},
                   _public_error_json=lambda value: value, _to_iso=lambda value: value.isoformat() if value else '',
                   generation_stages=SimpleNamespace(STAGES=('received', 'sent', 'accepted', 'processing', 'ready')))
        tree = ast.parse(SOURCE.read_text())
        nodes = [node for node in tree.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name in NAMES]
        for node in nodes:
            node.decorator_list = []
        exec(compile(ast.Module(body=nodes, type_ignores=[]), str(SOURCE), 'exec'), env)
        return env, statements, recorded

    def check(self, endpoint, result_key, status='provider_processing'):
        env, statements, recorded = self.environment(status)
        data = asyncio.run(env[endpoint](telegram_id=123, limit=10))
        query = next(query for query in statements if 'FROM prostudio_generation_jobs' in query)
        self.assertIn('stage_json', query)
        self.assertIn('EXTRACT(EPOCH FROM NOW())', query)
        job = data[result_key][0]
        self.assertEqual(job['progress']['stages']['sent'], recorded['sent'])
        self.assertEqual(job['progress']['stages']['accepted'], recorded['accepted'])
        self.assertAlmostEqual(job['progress']['stages']['received'], 1795971864.107725)
        self.assertNotIn('processing', job['progress']['stages'], 'Do not invent provider stages')
        self.assertIsInstance(job['progress']['server_time'], float)
        json.dumps(data)
        return job

    def test_job_list_restores_recorded_stages_and_server_clock(self):
        self.check('public_prostudio_generation_jobs', 'jobs')

    def test_sync_has_same_progress_contract(self):
        self.check('public_prostudio_sync', 'generation_jobs')

    def test_completed_job_uses_actual_completed_timestamp(self):
        job = self.check('public_prostudio_generation_jobs', 'jobs', 'completed')
        self.assertAlmostEqual(job['progress']['stages']['ready'], 1795971915.951472)


if __name__ == '__main__':
    unittest.main(verbosity=2)
