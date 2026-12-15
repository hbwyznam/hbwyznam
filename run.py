#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""启动班主任工作台（Python 版）。

    python run.py                # http://127.0.0.1:8770
    python run.py --lan          # 局域网可访问
    python run.py --port 9000    # 换端口
    python run.py --no-browser   # 不自动开浏览器
"""
from __future__ import annotations

import argparse
import socket
import threading
import webbrowser

import uvicorn


def lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main() -> None:
    ap = argparse.ArgumentParser(description="班主任工作台 · Python 版")
    ap.add_argument("--port", type=int, default=8770)
    ap.add_argument("--lan", action="store_true", help="允许局域网访问")
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--reload", action="store_true", help="改代码自动重启（开发用）")
    args = ap.parse_args()

    host = "0.0.0.0" if args.lan else "127.0.0.1"
    url = f"http://127.0.0.1:{args.port}/"

    print("=" * 58)
    print(" 班主任工作台 · Python 版已启动")
    print("=" * 58)
    print(f" 本机访问 : {url}")
    if args.lan:
        print(f" 局域网   : http://{lan_ip()}:{args.port}/")
        print(" 提示     : 局域网模式没有密码，只在可信网络里用")
    print(" 数据文件 : data/workstation.db")
    print(" 关闭服务 : Ctrl + C")
    print("-" * 58)

    if not args.no_browser:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()

    uvicorn.run("app.main:app", host=host, port=args.port, reload=args.reload, log_level="info")


if __name__ == "__main__":
    main()
