"""Disposable real PostgreSQL database, isolated even from schema-wide triggers."""
import os
from uuid import uuid4
from urllib.parse import urlsplit
import psycopg2
from psycopg2 import sql


def validate_test_database_url(url):
    parsed = urlsplit(url)
    if (parsed.scheme not in ('postgres', 'postgresql')
            or parsed.hostname not in ('127.0.0.1', 'localhost', '::1', 'sx001c3-postgres')
            or not parsed.path.startswith('/policy_erasure_test_')
            or parsed.query or parsed.fragment):
        raise ValueError('An explicit disposable local test database is required')
    return url


class Database:
    def __init__(self):
        self.url = validate_test_database_url(os.environ['SYLVEX_TEST_DATABASE_URL'])
        self.name = 'policy_erasure_test_' + uuid4().hex
        self.connections = []
        connection = psycopg2.connect(self.url)
        try:
            connection.autocommit = True
            with connection.cursor() as cur:
                cur.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(self.name)))
        finally:
            connection.close()

    def connect(self, *args, **kwargs):
        connection = psycopg2.connect(self.url, dbname=self.name)
        self.connections.append(connection)
        return connection

    def close(self):
        for connection in self.connections:
            connection.close()
        connection = psycopg2.connect(self.url)
        try:
            connection.autocommit = True
            with connection.cursor() as cur:
                cur.execute(sql.SQL('DROP DATABASE {}').format(sql.Identifier(self.name)))
        finally:
            connection.close()
