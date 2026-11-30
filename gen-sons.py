"""Génère sons/fr.mp3 et sons/zh.mp3 (voix Microsoft, repli Google). Lancé par GitHub Actions."""
import asyncio, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public', 'sons')
os.makedirs(OUT, exist_ok=True)
JOBS = [('fr.mp3', 'Bonjour, ceci est un test du son.', 'fr-FR-DeniseNeural', 'fr'),
        ('zh.mp3', '你好，这是一个测试。', 'zh-CN-XiaoxiaoNeural', 'zh-CN')]
async def main():
    for name, text, voice, glang in JOBS:
        p = os.path.join(OUT, name)
        try:
            import edge_tts
            await edge_tts.Communicate(text, voice).save(p)
            print(name, 'edge-tts OK', os.path.getsize(p), 'octets')
            continue
        except Exception as e:
            print(name, 'edge-tts ÉCHEC :', type(e).__name__, str(e)[:150])
        try:
            from gtts import gTTS
            gTTS(text, lang=glang).save(p)
            print(name, 'gTTS OK', os.path.getsize(p), 'octets')
        except Exception as e:
            print(name, 'gTTS ÉCHEC :', type(e).__name__, str(e)[:150])
asyncio.run(main())
