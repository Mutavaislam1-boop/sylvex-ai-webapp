"""Provider streams are fixtures. No keys, HTTP, paid requests or production."""
import asyncio
from contextlib import asynccontextmanager
import importlib.util
import json
from pathlib import Path
import re
from types import SimpleNamespace
import unittest
from generation_wait_support import functions, ROOT


def module(role):
    spec = importlib.util.spec_from_file_location('generation_text_stream_'+role, ROOT/'services/generation_text_stream.py')
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value)
    return value


class Response:
    def __init__(self, frames, error=None):
        self.frames=frames; self.error=error; self.status_code=200; self.closed=False
        self.content=b'{}'; self.text=''; self.headers={'Content-Type':'text/event-stream'}
    def iter_lines(self, **kwargs):
        for frame in self.frames:
            if isinstance(frame, dict): frame=json.dumps(frame, ensure_ascii=False)
            yield ('data: '+frame).encode(); yield b''
        if self.error: raise self.error
    def close(self): self.closed=True
    def json(self): return {'choices':[{'message':{'content':'non-stream'}}]}


class Streaming(unittest.TestCase):
    def test_chat_public_deltas_final_usage_and_no_reasoning(self):
        for role in ('current',):
            stream=module(role); updates=[]
            frames=[{'id':'fake-response','choices':[{'index':0,'delta':{'reasoning_content':'private reasoning','content':'Hello '}}]},
                    {'choices':[{'index':0,'delta':{'content':'мир'},'finish_reason':'stop'}]},
                    {'choices':[],'usage':{'prompt_tokens':4,'completion_tokens':2}}, '[DONE]']
            response=Response(frames)
            with stream.reporting(lambda text, meta: updates.append((text,meta))): ok,text,meta=stream.consume(response,'chat')
            self.assertTrue(ok); self.assertEqual(text,'Hello мир'); self.assertTrue(response.closed)
            self.assertEqual(meta['usage'],{'prompt_tokens':4,'completion_tokens':2})
            self.assertEqual(updates[0][0],'Hello '); self.assertEqual(updates[-1][0],text)
            self.assertNotIn('private reasoning',json.dumps((updates,meta)))

    def test_responses_and_gemini_protocols(self):
        for role in ('current',):
            for protocol,frames,usage in [
                ('responses',[{'type':'response.created','response':{'id':'resp_test'}}, {'type':'response.reasoning_summary_text.delta','delta':'not public output'}, {'type':'response.output_text.delta','delta':'Answer'}, {'type':'response.completed','response':{'id':'resp_test','usage':{'input_tokens':2,'output_tokens':1},'status':'completed'}}], 'usage'),
                ('gemini',[{'responseId':'gemini_test','candidates':[{'content':{'parts':[{'text':'hidden','thought':True},{'text':'Answer'}]}}]}, {'usageMetadata':{'promptTokenCount':2,'candidatesTokenCount':1},'candidates':[{'finishReason':'STOP'}]}], 'usageMetadata')]:
                with self.subTest(role=role,protocol=protocol):
                    stream=module(role); updates=[]
                    with stream.reporting(lambda text,meta: updates.append(text)): ok,text,meta=stream.consume(Response(frames),protocol)
                    self.assertTrue(ok); self.assertEqual(text,'Answer'); self.assertIn(usage,meta)
                    self.assertTrue(updates); self.assertNotIn('hidden',text)

    def test_incomplete_accepted_stream_is_not_a_retry_or_complete_answer(self):
        for protocol,frame in [('chat',{'id':'fake','choices':[{'delta':{'content':'partial'}}]}), ('responses',{'type':'response.output_text.delta','delta':'partial'}), ('gemini',{'candidates':[{'content':{'parts':[{'text':'partial'}]}}]})]:
            for error in (None, RuntimeError('connection_lost')):
                stream=module('api')
                with stream.reporting(lambda *args: None): ok,text,meta=stream.consume(Response([frame],error),'%s'%protocol)
                self.assertFalse(ok); self.assertEqual(text,''); self.assertTrue(meta['reconciliation_required']); self.assertEqual(meta['partial_text'],'partial')

    def test_done_without_finish_reason_is_unconfirmed(self):
        stream=module('api')
        with stream.reporting(lambda *args: None): ok,text,meta=stream.consume(Response(['[DONE]']),'chat')
        self.assertFalse(ok); self.assertTrue(meta['reconciliation_required'])

    def test_progress_failure_does_not_discard_final_answer(self):
        stream=module('api')
        def fail(*args): raise RuntimeError('synthetic_progress_db_outage')
        with stream.reporting(fail): ok,text,meta=stream.consume(Response([{'choices':[{'delta':{'content':'Answer'},'finish_reason':'stop'}]},'[DONE]']),'chat')
        self.assertTrue(ok); self.assertEqual(text,'Answer')

    def test_known_terminal_answer_survives_connection_close_after_completion(self):
        stream=module('api')
        frames=[{'choices':[{'delta':{'content':'Complete answer'},'finish_reason':'stop'}]},{'choices':[],'usage':{'prompt_tokens':2,'completion_tokens':2}}]
        with stream.reporting(lambda *args: None): ok,text,meta=stream.consume(Response(frames,RuntimeError('tail_closed')),'chat')
        self.assertTrue(ok);self.assertEqual(text,'Complete answer');self.assertEqual(meta['usage']['completion_tokens'],2)

    def test_context_is_request_scoped_and_resets(self):
        stream=module('api'); seen={1:[],2:[]}
        async def one(number):
            with stream.reporting(lambda text,meta: seen[number].append(text)):
                await asyncio.sleep(0)
                await asyncio.to_thread(stream.consume,Response([{'choices':[{'delta':{'content':str(number)},'finish_reason':'stop'}]},'[DONE]']),'chat')
        async def both(): await asyncio.gather(one(1),one(2))
        asyncio.run(both())
        self.assertEqual(seen,{1:['1','1'],2:['2','2']}); self.assertFalse(stream.enabled())

    def test_existing_adapters_enable_stream_only_for_queued_public_text(self):
        for role in ('current',):
            for name,protocol,frames in [('openai_compatible_text_request','chat',[{'choices':[{'delta':{'content':'Answer'},'finish_reason':'stop'}]},{'choices':[],'usage':{'prompt_tokens':2,'completion_tokens':1}},'[DONE]']), ('openai_responses_text_request','responses',[{'type':'response.output_text.delta','delta':'Answer'},{'type':'response.completed','response':{'status':'completed','usage':{'input_tokens':2,'output_tokens':1}}}]), ('gemini_text_request','gemini',[{'candidates':[{'content':{'parts':[{'text':'Answer'}]},'finishReason':'STOP'}],'usageMetadata':{'promptTokenCount':2,'candidatesTokenCount':1}}])]:
                with self.subTest(role=role,name=name):
                    stream=module(role); calls=[]
                    def post(url,**kwargs): calls.append((url,kwargs)); return Response(frames)
                    env=functions(role,[name],generation_text_stream=stream,require_billing_scope=lambda *args: None,requests=SimpleNamespace(post=post),re=re,
                        generation_stages=SimpleNamespace(report=lambda *args: None),
                        env_value=lambda *args,**kwargs: kwargs.get('default') or 'synthetic-key',OPENAI_API_KEY='synthetic-key',OPENAI_API_BASE='https://not-contacted.invalid/v1', raw_error_text=str)
                    args=('grok','https://not-contacted.invalid/v1','synthetic-key','same-model',[]) if name=='openai_compatible_text_request' else ('same-model',[])
                    with stream.reporting(lambda *args: None): ok,text,meta=env[name](*args)
                    self.assertTrue(ok); self.assertEqual(text,'Answer'); self.assertEqual(len(calls),1)
                    self.assertTrue(calls[0][1]['stream'])
                    body=json.loads(calls[0][1]['data'])
                    if protocol!='gemini': self.assertTrue(body['stream'])
                    else: self.assertIn(':streamGenerateContent?alt=sse',calls[0][0])

    def test_transport_outcome_before_headers_is_not_retried_as_a_new_answer(self):
        for role in ('current',):
            stream=module(role)
            def post(*args,**kwargs): raise RuntimeError('synthetic_read_timeout')
            env=functions(role,['openai_compatible_text_request'],generation_text_stream=stream,
                require_billing_scope=lambda *args: None,requests=SimpleNamespace(post=post,RequestException=RuntimeError))
            with stream.reporting(lambda *args: None): ok,text,meta=env['openai_compatible_text_request']('grok','https://not-contacted.invalid','synthetic','same-model',[])
            self.assertFalse(ok);self.assertTrue(meta['reconciliation_required']);self.assertTrue(meta['transport_outcome_unconfirmed'])

    def test_accepted_stream_outcome_uses_existing_hold_without_poll_or_retry(self):
        @asynccontextmanager
        async def slot(*args,**kwargs): yield
        for role in ('current',):
            updates=[]; dispatches=[]
            async def dispatch(*args):
                dispatches.append(args); return {'ok':True,'status':'provider_processing','reconciliation_required':True,'partial_text':'partial'}
            async def retry(job,provider,operation): return await operation()
            env=functions(role,['_run_prostudio_provider_request_billed'],provider_slot=slot,DATABASE_URL='synthetic',generation_stages=SimpleNamespace(report=lambda *args: None),
                generation_text_stream=module(role),publish_prostudio_text_progress=lambda *args: None,
                provider_call_with_retry=retry,dispatch_prostudio_provider_request=dispatch,
                update_prostudio_generation_job=lambda *args,**kwargs: updates.append((args,kwargs)))
            result,status=asyncio.run(env['_run_prostudio_provider_request_billed']('job',{},'text','grok','grok',{'text'},'grok'))
            self.assertEqual(len(dispatches),1); self.assertEqual(status,'provider_processing')
            self.assertEqual(updates[0][0],('job','provider_processing')); self.assertTrue(result['reconciliation_required'])


if __name__ == '__main__': unittest.main(verbosity=2)
