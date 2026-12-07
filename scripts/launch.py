"""Launch only trusted dev servers; never execute user Assembly on the host."""
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT=Path(__file__).resolve().parents[1]
URL='http://127.0.0.1:5173'

def occupied(port):
    with socket.socket() as sock:
        sock.settimeout(.3)
        return sock.connect_ex(('127.0.0.1',port))==0

def main():
    if occupied(8000) or occupied(5173):
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=2) as response:
                healthy=json.load(response).get('ok')
            with urllib.request.urlopen(URL,timeout=2) as response:
                frontend='Assembly Studio' in response.read().decode()
            if healthy and frontend:
                print('Assembly Studio is already running: '+URL)
                if '--no-browser' not in sys.argv:webbrowser.open(URL)
                return 0
        except Exception:
            pass
        print('Port 8000 or 5173 is in use. Close the conflicting program and retry.')
        return 1
    logs=ROOT/'.runtime'
    logs.mkdir(exist_ok=True)
    python=ROOT/'.venv'/'Scripts'/'python.exe' if os.name=='nt' else ROOT/'.venv'/'bin'/'python'
    npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
    if not npm:
        print('npm was not found. Install Node.js and run setup.bat.')
        return 1
    children=[]
    streams=[]
    try:
        commands=[([str(python),'-m','uvicorn','backend.app.main:app','--host','127.0.0.1','--port','8000'],ROOT),
                  ((['cmd.exe','/c',npm,'run','dev'] if os.name=='nt' else [npm,'run','dev']),ROOT/'frontend')]
        for name,(cmd,cwd) in zip(('backend','frontend'),commands):
            stream=(logs/(name+'.log')).open('w',encoding='utf-8')
            streams.append(stream)
            children.append(subprocess.Popen(cmd,cwd=cwd,stdout=stream,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0))
        for _ in range(120):
            if any(p.poll() is not None for p in children):
                raise RuntimeError('A server exited. Read .runtime/backend.log and frontend.log.')
            if occupied(8000) and occupied(5173):break
            time.sleep(.5)
        else:raise RuntimeError('Server startup timed out. Read .runtime logs.')
        print('\nAssembly Studio — Write. Execute. Debug. Visualize.')
        print('Workspace: '+URL+'\nAPI docs: http://127.0.0.1:8000/docs')
        print('Both servers listen only on 127.0.0.1. Press Ctrl+C here to stop.\n')
        if '--check' in sys.argv:
            with urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=5) as response:
                assert json.load(response)['ok']
            with urllib.request.urlopen(URL,timeout=5) as response:
                assert 'Assembly Studio' in response.read().decode()
            print('Launcher smoke check passed.')
            return 0
        if '--no-browser' not in sys.argv:webbrowser.open(URL)
        while all(p.poll() is None for p in children):time.sleep(.5)
        return 0
    except KeyboardInterrupt:
        print('\nStopping Assembly Studio...')
        return 0
    except Exception as exc:
        print(str(exc))
        return 1
    finally:
        for process in children:
            if process.poll() is None:
                if os.name=='nt':subprocess.run(['taskkill','/PID',str(process.pid),'/T','/F'],capture_output=True)
                else:process.send_signal(signal.SIGTERM)
        for stream in streams:stream.close()

if __name__=='__main__':raise SystemExit(main())
