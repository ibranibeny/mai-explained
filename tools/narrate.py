#!/usr/bin/env python3
"""Synthesize the deck's Bahasa Indonesia narration and the voice samples with MAI-Voice (Azure Speech).

Sign-in is keyless: the GitHub workflow's OIDC token is exchanged for a Microsoft Entra ID token
(workload identity federation) for a managed identity that holds only the
"Cognitive Services Speech User" role on the Microsoft Foundry resource.
No keys are used, stored or printed.

Input : narration/clips.json (built from the deck source; one clip per click step and language + samples)
Output: audio/id/*.mp3, audio/en/*.mp3, audio/samples/*.mp3, audio/manifest.json
Config: MAI_SPEECH (GitHub Actions variable, JSON): client_id, tenant, endpoint, region[, resource_id]
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import re
import sys
import threading
import time
from xml.sax.saxutils import escape

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOB = json.load(open(os.path.join(ROOT, "narration", "clips.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "audio")
MAN = os.path.join(OUT, "manifest.json")
CFG = json.loads(os.environ.get("MAI_SPEECH") or "{}")
CLIENT_ID = CFG.get("client_id", "")
TENANT = CFG.get("tenant") or CFG.get("tenant_id", "")
ENDPOINT = (CFG.get("endpoint") or "").rstrip("/")
REGION = CFG.get("region", "eastus2")
RID = CFG.get("resource_id", "")
FMT = JOB["format"]
PRICE = {"MAI-Voice-2.1": 22.0, "MAI-Voice-2.1-Flash": 15.0}  # USD per 1M billable characters
ONLY = [p for p in (os.environ.get("ONLY") or "").split(",") if p.strip()]
LOCK = threading.Lock()


def log(*a):
    with LOCK:
        print(*a, flush=True)


def ssml(c):
    body = escape(c["text"])
    if c["style"]:
        body = f'<mstts:express-as style="{c["style"]}">{body}</mstts:express-as>'
    return (f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
            f'xmlns:mstts="http://www.w3.org/2001/mstts" xml:lang="{c["lang"]}"><voice name="{c["voice"]}">{body}</voice></speak>')


def billable(x):  # Azure TTS pricing note: all characters except the <speak> and <voice> tags
    return len(re.sub(r"</?speak[^>]*>|</?voice[^>]*>", "", x))


# ---------- keyless sign-in ----------
def gh_oidc():
    url = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=api://AzureADTokenExchange"
    r = requests.get(url, headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]}, timeout=30)
    r.raise_for_status()
    return r.json()["value"]


_tok = {"v": None, "t": 0.0}


def entra_token(force=False):
    with LOCK:
        if _tok["v"] and not force and time.time() - _tok["t"] < 2400:
            return _tok["v"]
    r = requests.post(f"https://login.microsoftonline.com/{TENANT}/oauth2/v2.0/token", timeout=30, data={
        "client_id": CLIENT_ID, "grant_type": "client_credentials",
        "scope": "https://cognitiveservices.azure.com/.default",
        "client_assertion_type": "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        "client_assertion": gh_oidc()})
    if r.status_code != 200:
        try:
            msg = r.json().get("error_description", r.text)
        except ValueError:
            msg = r.text
        sys.exit(f"Microsoft Entra sign-in failed ({r.status_code}): {msg[:500]}")
    with LOCK:
        _tok["v"], _tok["t"] = r.json()["access_token"], time.time()
        return _tok["v"]


# ---------- synthesis methods (first one that works is used) ----------
def _rest(url, auth, x):
    r = requests.post(url, data=x.encode("utf-8"), timeout=180, headers={
        "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": FMT,
        "Authorization": auth, "User-Agent": "mai-explained-narrator"})
    return r.status_code, (r.content if r.status_code == 200 else r.text[:400])


def rest_custom(x):
    return _rest(f"{ENDPOINT}/tts/cognitiveservices/v1", "Bearer " + entra_token(), x)


def rest_regional(x):
    return _rest(f"https://{REGION}.tts.speech.microsoft.com/cognitiveservices/v1", f"Bearer aad#{RID}#{entra_token()}", x)


class SDK:
    def __init__(self):
        import azure.cognitiveservices.speech as speechsdk
        from azure.identity import ClientAssertionCredential
        self.sdk = speechsdk
        cred = ClientAssertionCredential(tenant_id=TENANT, client_id=CLIENT_ID, func=gh_oidc)
        cfg = speechsdk.SpeechConfig(token_credential=cred, endpoint=ENDPOINT + "/")
        cfg.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3)
        self.syn = speechsdk.SpeechSynthesizer(speech_config=cfg, audio_config=None)

    def __call__(self, x):
        res = self.syn.speak_ssml_async(x).get()
        if res.reason == self.sdk.ResultReason.SynthesizingAudioCompleted:
            return 200, bytes(res.audio_data)
        d = res.cancellation_details
        return 400, f"{d.reason} {getattr(d, 'error_code', '')} {d.error_details}"[:400]


def methods():
    yield "REST on the Foundry custom domain + Entra token", rest_custom
    try:
        yield "Speech SDK + Entra token credential", SDK()
    except Exception as e:  # SDK missing or too old
        log(f"  (Speech SDK unavailable: {e!r:.200})")
    if RID:
        yield "Regional REST + aad#resource token", rest_regional


def with_retry(fn, x, name):
    for attempt in range(7):
        try:
            st, body = fn(x)
        except Exception as e:  # network hiccup
            st, body = 0, repr(e)[:300]
        if st == 200 and body:
            return body
        if st == 401 and attempt == 0:
            entra_token(force=True)
            continue
        if st in (0, 408, 429, 500, 502, 503, 504):
            time.sleep(min(30, 2 ** attempt))
            continue
        raise RuntimeError(f"HTTP {st}: {body}")
    raise RuntimeError(f"gave up after retries ({name})")


def main():
    if not (CLIENT_ID and TENANT and ENDPOINT):
        sys.exit("The MAI_SPEECH variable needs client_id, tenant and endpoint.")
    man = json.load(open(MAN, encoding="utf-8")) if os.path.exists(MAN) else {}
    old = man.get("clips", {})
    clips = JOB["clips"]
    if ONLY:
        clips = [c for c in clips if any(c["file"].startswith(p.strip()) for p in ONLY)]
    todo = [c for c in clips if not (old.get(c["file"], {}).get("sha") == c["sha"]
                                     and os.path.exists(os.path.join(OUT, c["file"])))]
    log(f"{len(clips)} clips in scope, {len(todo)} to synthesize")
    done, failed, method = {}, {}, None

    def save(c, audio):
        path = os.path.join(OUT, c["file"])
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as fh:
            fh.write(audio)
        done[c["file"]] = {"sha": c["sha"], "bytes": len(audio), "chars": billable(ssml(c)),
                           "model": c["voice"].split(":", 1)[1]}

    if todo:
        first = todo[0]
        x = ssml(first)
        for name, fn in methods():
            try:
                st, body = fn(x)
            except Exception as e:
                st, body = 0, repr(e)[:300]
            if st == 200 and body:
                method = (name, fn)
                save(first, body)
                break
            log(f"  {name}: HTTP {st} {body if isinstance(body, str) else ''}")
        if not method:
            sys.exit("No sign-in method worked. Check that the managed identity has 'Cognitive Services Speech User' "
                     "on the Foundry resource, that the endpoint is the resource's custom domain, and that the "
                     "voice is available in the region.")
        log(f"Signed in keyless; using: {method[0]}")
        workers = 1 if method[0].startswith("Speech SDK") else 4

        def run(c):
            try:
                save(c, with_retry(method[1], ssml(c), c["file"]))
                log(f"  ok   {c['file']}")
            except Exception as e:
                failed[c["file"]] = str(e)[:300]
                log(f"  FAIL {c['file']}: {e}")

        with cf.ThreadPoolExecutor(workers) as ex:
            list(ex.map(run, todo[1:]))

    clips_out = {k: v for k, v in old.items()}
    clips_out.update(done)
    if not ONLY:  # prune audio that is no longer in the script
        keep = {c["file"] for c in JOB["clips"]}
        for k in list(clips_out):
            if k not in keep:
                clips_out.pop(k)
        for sub in ("id", "en", "samples"):
            d = os.path.join(OUT, sub)
            for f in (os.listdir(d) if os.path.isdir(d) else []):
                if f"{sub}/{f}" not in keep:
                    os.remove(os.path.join(d, f))
    chars = sum(v["chars"] for v in clips_out.values())
    usd = sum(v["chars"] / 1e6 * PRICE.get(v.get("model", "MAI-Voice-2.1"), 22.0) for v in clips_out.values())
    man = {"voices": sorted({c["voice"] for c in JOB["clips"]}), "format": FMT,
           "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "auth": method[0] if method else man.get("auth", ""),
           "totals": {"clips": len(clips_out), "billable_chars": chars, "list_price_usd": round(usd, 4),
                      "bytes": sum(v["bytes"] for v in clips_out.values())},
           "failed": failed, "clips": dict(sorted(clips_out.items()))}
    os.makedirs(OUT, exist_ok=True)
    with open(MAN, "w", encoding="utf-8") as fh:
        json.dump(man, fh, indent=1, ensure_ascii=False)
    log(f"Done: {len(done)} new, {len(failed)} failed; {len(clips_out)} clips, {chars:,} billable characters "
        f"≈ ${usd:.2f} at list price")
    if any(f.startswith(("id/", "en/")) for f in failed):
        sys.exit("Some narration clips failed — see the log above.")


if __name__ == "__main__":
    main()
