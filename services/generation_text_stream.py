"""Public text deltas for the existing durable generation job (no billing)."""
from contextlib import contextmanager
from contextvars import ContextVar
import json
import time

_sink = ContextVar('generation_text_sink', default=None)


@contextmanager
def reporting(callback):
    token = _sink.set(callback)
    try:
        yield
    finally:
        _sink.reset(token)


def enabled():
    return _sink.get() is not None


def events(response):
    """Parse SSE data fields, including multiline frames and UTF-8 bytes."""
    frame = []
    for line in response.iter_lines(chunk_size=1):
        if isinstance(line, bytes):
            line = line.decode('utf-8')
        if not line:
            if frame:
                value = '\n'.join(frame); frame = []
                yield value
        elif line.startswith('data:'):
            frame.append(line[5:].lstrip(' '))
    if frame:
        yield '\n'.join(frame)


def consume(response, protocol):
    """Preserve final usage; never expose reasoning or finalize a partial answer.

    An accepted stream without a terminal event is an unknown provider
    outcome, not permission to refund/re-submit the paid request.
    """
    text = ''
    metadata = {}
    finished = False
    last_publish = -float('inf')
    callback = _sink.get()

    def publish(force=False):
        nonlocal last_publish
        now = time.monotonic()
        if callback and (force or now - last_publish >= 1):
            try:
                callback(text, {'response_id': str(metadata.get('id') or ''), 'state': 'completed' if finished else 'streaming'})
            except Exception:
                # Progress is optional; the final result must still reach
                # the existing completion checkpoint after a DB outage.
                pass
            last_publish = now

    try:
        for raw in events(response):
            if raw == '[DONE]':
                # A final marker alone does not prove an answer completed.
                break
            data = json.loads(raw)
            if not isinstance(data, dict):
                continue
            if data.get('error') or data.get('type') in {'error', 'response.failed', 'response.incomplete'}:
                finished = False
                break
            delta = ''
            if protocol == 'chat':
                for key in ('id', 'model', 'created', 'usage'):
                    if data.get(key) is not None:
                        metadata[key] = data[key]
                # The request uses one answer. Ignore reasoning_content,
                # tools and alternative candidates.
                choice = next((c for c in data.get('choices', []) if c.get('index', 0) == 0), {})
                delta = (choice.get('delta') or {}).get('content') or ''
                reason = choice.get('finish_reason')
                if reason in {'stop', 'length'}:
                    finished = True
                    metadata['finish_reason'] = reason
            elif protocol == 'responses':
                if isinstance(data.get('response'), dict):
                    metadata.update(data['response'])
                if data.get('type') == 'response.output_text.delta':
                    delta = data.get('delta') or ''
                if data.get('type') == 'response.completed':
                    finished = True
            elif protocol == 'gemini':
                for key in ('responseId', 'modelVersion', 'usageMetadata', 'promptFeedback'):
                    if data.get(key) is not None:
                        metadata[key] = data[key]
                metadata['id'] = metadata.get('responseId') or ''
                candidate = next((c for c in data.get('candidates', []) if c.get('index', 0) == 0), {})
                delta = ''.join(str(p.get('text') or '') for p in (candidate.get('content') or {}).get('parts', []) if not p.get('thought'))
                if candidate.get('finishReason') in {'STOP', 'MAX_TOKENS'}:
                    finished = True
                    metadata['finish_reason'] = candidate['finishReason']
            if isinstance(delta, str) and delta:
                text += delta
                publish()
        publish(force=True)
    except Exception:
        # The provider accepted this call. Do not surface a transport error
        # to the dispatch retry policy, which could create a second answer.
        try:
            publish(force=True)
        except Exception:
            pass
    finally:
        try:
            response.close()
        except Exception:
            pass
    if not finished or not text:
        return False, '', {**metadata, 'reconciliation_required': True, 'partial_text': text}
    if protocol == 'chat':
        metadata['choices'] = [{'index': 0, 'message': {'role': 'assistant', 'content': text}, 'finish_reason': metadata.get('finish_reason')}]
    return True, text, metadata
