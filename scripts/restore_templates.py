# -*- coding: utf-8 -*-
"""备份 templates 原图 -> 用去水印版覆盖回原目录 -> 校验哈希。"""
import os
import shutil
import hashlib

ROOT = r"D:\DSH\DSH_workspace\RedBook_Card"
CLEAN = os.path.join(ROOT, "output", "clean_templates")
DST = r"D:\DSH\dsh-home\redbook-card\templates"
BACKUP = os.path.join(ROOT, "output", "templates_backup_before_clean")
os.makedirs(BACKUP, exist_ok=True)

FILES = [
    "user-mwufyd68-alf85.png",
    "user-mwufypra-ti0zx.png",
    "user-mwufz5qu-qlg2n.png",
    "user-mwufzquc-4tfrh.png",
    "user-mwug0fb0-lvwtn.png",
    "user-mwug0sat-rffai.png",
    "user-mwugizrb-xxvby.png",
]

def md5(p):
    h = hashlib.md5()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

# 1. 存在性检查
for fn in FILES:
    assert os.path.isfile(os.path.join(CLEAN, fn)), "missing clean: " + fn
    assert os.path.isfile(os.path.join(DST, fn)), "missing original: " + fn
print("PRECHECK OK: 7 clean + 7 original all exist")

# 2. 备份原图
for fn in FILES:
    shutil.copy2(os.path.join(DST, fn), os.path.join(BACKUP, fn))
print("BACKUP ->", BACKUP)

# 3. 覆盖
for fn in FILES:
    shutil.copy2(os.path.join(CLEAN, fn), os.path.join(DST, fn))

# 4. 校验
for fn in FILES:
    a = md5(os.path.join(CLEAN, fn))
    b = md5(os.path.join(DST, fn))
    ok = a == b
    print(f"{fn}: {'OK' if ok else 'MISMATCH'}  {b[:12]}")
    assert ok
print("RESTORED OK ->", DST)
