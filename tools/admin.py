#!/usr/bin/env python3
"""관리자 요청 도구: .admin-secret 파일의 비밀번호를 읽어 Apps Script에 요청을 보낸다.

비밀번호는 이 컴퓨터의 .admin-secret(gitignore 대상)에서만 읽고, 출력하지 않는다.
사용: echo '{"action":"updatePlace","place_id":"samdasu","fields":{"hours_open":"09:30"}}' | python3 tools/admin.py
여러 요청은 JSON 배열로 한 번에 보낼 수 있다(앞에서 실패하면 멈춤).
"""
import json, re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def load_secret():
    f = ROOT / '.admin-secret'
    if not f.exists():
        sys.exit('.admin-secret 파일이 없습니다.')
    s = f.read_text(encoding='utf-8').strip()
    if not s:
        sys.exit('.admin-secret 파일이 비어 있습니다.')
    return s

def load_url():
    m = re.search(r"APPS_SCRIPT_URL:\s*'([^']+)'", (ROOT / 'js' / 'config.js').read_text(encoding='utf-8'))
    if not m:
        sys.exit('js/config.js에서 APPS_SCRIPT_URL을 찾지 못했습니다.')
    return m.group(1)

def call(url, secret, body):
    payload = dict(body, secret=secret)
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'),
                                 headers={'Content-Type': 'text/plain;charset=utf-8'}, method='POST')
    with urllib.request.urlopen(req, timeout=60) as r:  # Apps Script는 302로 결과 주소를 알려 주고, urllib가 따라감
        return json.load(r)

def main():
    req = json.load(sys.stdin)
    reqs = req if isinstance(req, list) else [req]
    url, secret = load_url(), load_secret()
    for i, body in enumerate(reqs, 1):
        res = call(url, secret, body)
        label = f"{body.get('action')} {body.get('place_id') or body.get('trip_id') or body.get('user_name') or ''}".strip()
        if res.get('ok'):
            print(f"[{i}/{len(reqs)}] ok  {label}  {json.dumps(res.get('result'), ensure_ascii=False)}")
        else:
            print(f"[{i}/{len(reqs)}] ERR {label}  {res.get('error')}")
            sys.exit(1)

if __name__ == '__main__':
    main()
