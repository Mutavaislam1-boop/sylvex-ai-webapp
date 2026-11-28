"""Execute actual generation functions without app startup, credentials or providers."""
import ast
import asyncio
import hashlib
import json
import os
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
BASE_HELPERS=['generation_result_urls','generation_has_completed_result','completed_text_result','normalize_completed_text_storage']
def functions(role,names,**extra):
    tree=ast.parse((ROOT/'main.py').read_text())
    nodes=[n for n in tree.body if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef)) and n.name in names]
    assert len(nodes)==len(names),(names,[n.name for n in nodes])
    for n in nodes: n.decorator_list=[]
    module=ast.Module(body=[ast.ImportFrom(module='__future__',names=[ast.alias(name='annotations')],level=0)]+nodes,type_ignores=[])
    storage_path=Path(os.environ.get('SYLVEX_GENERATION_STORAGE_SOURCE', str(ROOT/'services/generation_storage.py')))
    st=ast.parse(storage_path.read_text())
    selected=[n for n in st.body if (isinstance(n,ast.FunctionDef) and n.name=='media_plan') or (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'SCALAR_FIELDS','LIST_FIELDS'} for t in n.targets))]
    se=dict(hashlib=hashlib,Path=Path,urlsplit=urlsplit)
    exec(compile(ast.Module(body=selected,type_ignores=[]),str(storage_path),'exec'),se)
    env=dict(json=json,asyncio=asyncio,print=lambda *a,**k:None,
        generation_storage=SimpleNamespace(media_plan=se['media_plan']),_safe_json_dumps=json.dumps,
        prostudio_debug=lambda *a,**k:None,prostudio_error=lambda *a,**k:None,
        _json_obj=lambda v:json.loads(v) if isinstance(v,str) else (v or {}),
        _json_list=lambda v:json.loads(v) if isinstance(v,str) else (v or []),_sql_text=lambda v,*args:str(v or ''),**extra)
    exec(compile(ast.fix_missing_locations(module),str(ROOT/'main.py'),'exec'),env)
    return env
