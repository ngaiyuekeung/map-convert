#!/usr/bin/env python3
"""產生並簽署 iPhone 捷徑（只能在 macOS 執行，簽署時會連接 Apple）。
用法：python3 scripts/build-shortcut.py https://你的網址
"""
import plistlib, subprocess, sys, tempfile
from pathlib import Path

origin = sys.argv[1].rstrip("/")
OBJ = "\ufffc"  # 變數的佔位字元


def output(uuid, name):
    return {"Type": "ActionOutput", "OutputUUID": uuid, "OutputName": name}


# 欄位格式要與動作吻合，否則匯入 iPhone 後該欄會變成空白：
# 「取得 URL」「URL 編碼」「取得 URL 內容」「打開 URL」用 text()，「取得文字」用 variable()。
def text(prefix, variable):
    return {
        "WFSerializationType": "WFTextTokenString",
        "Value": {"string": prefix + OBJ, "attachmentsByRange": {f"{{{len(prefix)}, 1}}": variable}},
    }


def variable(value):
    return {"WFSerializationType": "WFTextTokenAttachment", "Value": value}


def action(name, uuid=None, **params):
    if uuid:
        params["UUID"] = uuid
    return {"WFWorkflowActionIdentifier": f"is.workflow.actions.{name}", "WFWorkflowActionParameters": params}


LINKS, ENCODED, FETCHED, TEXT = (f"6B1D0C5E-3A52-4E0B-9C1F-00000000000{i}" for i in range(1, 5))
workflow = {
    "WFWorkflowClientVersion": "2605.0.5",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 4292093695, "WFWorkflowIconGlyphNumber": 59511},
    "WFWorkflowTypes": ["ActionExtension"],
    "WFWorkflowInputContentItemClasses": ["WFURLContentItem", "WFStringContentItem"],
    "WFWorkflowOutputContentItemClasses": [],
    "WFWorkflowHasShortcutInputVariables": True,
    "WFWorkflowHasOutputFallback": False,
    "WFWorkflowNoInputBehavior": {"Name": "WFWorkflowNoInputBehaviorGetClipboard", "Parameters": {}},
    "WFWorkflowImportQuestions": [],
    "WFWorkflowActions": [
        # 先抽出網址。直接把分享內容當文字用，iOS 可能會改為讀取整個網頁的文字。
        action("detect.link", LINKS, WFInput=text("", {"Type": "ExtensionInput"})),
        action("urlencode", ENCODED, WFEncodeMode="Encode", WFInput=text("", output(LINKS, "URLs"))),
        action("downloadurl", FETCHED, WFHTTPMethod="GET",
               WFURL=text(f"{origin}/link?text=", output(ENCODED, "URL Encoded Text"))),
        action("detect.text", TEXT, WFInput=variable(output(FETCHED, "Contents of URL"))),
        action("openurl", WFInput=text("", output(TEXT, "Text"))),
    ],
}

target = Path(__file__).resolve().parent.parent / "public" / "convert-map.shortcut"
with tempfile.TemporaryDirectory() as tmp:
    source = Path(tmp) / "轉換地圖.shortcut"
    source.write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
    subprocess.run(["shortcuts", "sign", "--mode", "anyone", "--input", source, "--output", target], check=True, timeout=45)
print(f"已產生 {target}（{target.stat().st_size} bytes）")
