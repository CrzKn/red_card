# -*- coding: utf-8 -*-
"""打包干净模板 + 生成带风格名的重命名副本，方便直接使用。"""
import os
import zipfile
from PIL import Image

ROOT = r"D:\DSH\DSH_workspace\RedBook_Card"
CLN = os.path.join(ROOT, "output", "clean_templates")
NAMED = os.path.join(ROOT, "output", "clean_templates_named")
os.makedirs(NAMED, exist_ok=True)

# 风格名映射（按标签文字）
NAMES = {
    "user-mwufyd68-alf85.png": "02-单色渐层-MonochromeFade.png",
    "user-mwufypra-ti0zx.png": "03-报纸拼贴-Newsprint.png",
    "user-mwufz5qu-qlg2n.png": "04-胶片笔记-FilmNote.png",
    "user-mwufzquc-4tfrh.png": "06-磨砂玻璃-FrostedGlass.png",
    "user-mwug0fb0-lvwtn.png": "09-奶油手账-CreamJournal.png",
    "user-mwug0sat-rffai.png": "10-植物苔绿-BotanicalSage.png",
    "user-mwugizrb-xxvby.png": "02-莫兰迪-Morandi.png",
}

for src, dst in NAMES.items():
    im = Image.open(os.path.join(CLN, src)).convert("RGB")
    im.save(os.path.join(NAMED, dst), "PNG")
    print("named:", dst, im.size)

zip_path = os.path.join(ROOT, "output", "小红书模板-去水印7张.zip")
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for dst in NAMES.values():
        z.write(os.path.join(NAMED, dst), dst)
print("ZIP:", zip_path)
