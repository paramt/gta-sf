"""Produce the Bay FM masters. Only --generate contacts ElevenLabs."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
STATION = ROOT / "public" / "radio"
RATE = 44100

# Repertory cast. All are stock voices, including the guests in the parodies.
VOICES = {
    "anchor": "EXAVITQu4vr4xnSDxMaL",    # Sarah
    "host": "CwhRBWXzGAHq8TQ4Fs17",      # Roger
    "founder": "bIHbv24MWmeRgasZH58o",   # Will
    "traffic": "XrExE9yKIg1WjnnlVkGX",   # Matilda
    "booth": "nPczCjzI2devNBz1zQrb",     # Brian
    "sponsor": "cgSgspJ2msm6clMCkdW9",   # Jessica
    "caller": "N2lVS1w4EtoT3dr4eOWO",    # Callum
    "clerk": "SAz9YHcvj6GT2YYXdXww",     # River
    "dad": "pqHfZKP75CvOlQylNhV4",       # Bill
    "valley": "FGY2WhTYpPnrIDTdsKH5",    # Laura
    "pitch": "TX3LPaxmHKxFdv7VOQHJ",     # Liam
    "luxury": "pFZP5JQG7iQjIQuC4Bku",    # Lily
    "markets": "onwK4e9ZLuTAKqWW03F9",   # Daniel
    "driver": "iP95p4xoKVk53GoZ742B",    # Chris
}

# Music and location cues shared by different shows.
MUSIC = {
    "ident": (6, 'A six second American FM radio station identification jingle. Sing these exact words once, '
              '"Ninety eight point three, Bay F M!" in exuberant tight stacked female and male soul harmonies, '
              'bright California 1980s yacht rock, splashy brass and punchy drums, big button ending. No other lyrics.'),
    "news": (21, 'Local network breaking news underscore. Open with an instantly urgent brassy three-note '
             'sting then settle into a steady urgent ticking electronic pulse with crisp drums and string ostinato. '
             'Dramatically over-serious 1990s California television news theme, room for speech.'),
    "drive": (27, 'Instrumental San Francisco drive time radio bumper. Infectious bass-led West Coast funk, '
              'tight live drums, wah rhythm guitar, glossy electric piano, little bright horn jabs. '
              'Instant groove at 102 bpm, gets sparse for the DJ, then a flamboyant fill.'),
    "spot": (23, 'Sickeningly cheerful local radio advert instrumental bed. Bouncy 1960s lounge pop, '
             'plucked upright bass, marimba and brushed kit, muted trumpet accents. Brisk catchy and sweet.'),
    "money": (24, 'Slick business news instrumental underscore with a bright opening bell, rippling sequenced '
              'synths, a taut bass groove, polished 1980s gated drums and cool expensive muted guitar.'),
    "spa": (24, 'Overly elegant luxury condo advertisement underscore. Serene breathy jazz flute, '
            'lush vintage electric piano chords, gentle congas and bass. Sultry and ludicrously expensive.'),
}
EFFECTS = {
    "seal": (3, "Close-up loud hoarse California sea lion barking three times at a marina. Isolated animal, no people."),
    "fog": (4, "One long low mournful deep maritime foghorn blast drifting across San Francisco Bay. Soft seagulls."),
    "heli": (9, "Traffic helicopter flying overhead, steady loud rhythmic rotor blades whipping the air, no voices."),
    "chime": (1.5, "Two-note public announcement chime at a subway station. Clean and clear then silence."),
    "applause": (4, "Small group in a corporate conference room erupts into enthusiastic clapping, then awkwardly stops."),
    "phone": (1.5, "Classic American landline telephone ringing, one isolated ring then the receiver picks up."),
    "bell": (2.5, "Close sharp metallic double ding ding of San Francisco cable car bell. Clear resonant ring out."),
}


def takes():
    for name, (seconds, prompt) in MUSIC.items():
        yield name, "music", dict(prompt=prompt, model_id="music_v2_5",
                                  music_length_ms=seconds * 1000, force_instrumental=name != "ident")
    for name, (seconds, prompt) in EFFECTS.items():
        yield name, "text_to_sound_effects", dict(text=prompt, duration_seconds=seconds,
                                                  model_id="eleven_text_to_sound_v3")
    for name, lines in COPY.items():
        turns = [dict(voice_id=VOICES[role], text=text) for role, text in lines]
        if len(turns) == 1:
            yield name, "text_to_speech", dict(**turns[0], model_id="eleven_v4")
        else:
            yield name, "text_to_dialogue", dict(inputs=turns, model_id="eleven_v4")


def record(cache, generate):
    files = {"bubble": cache / "bubble.webm"}
    if not files["bubble"].is_file():
        raise SystemExit(f"Missing Richter Scales recording: {files['bubble']} (see README)")
    client = None
    for name, method, options in takes():
        digest = hashlib.sha256(json.dumps(options, sort_keys=True).encode()).hexdigest()[:12]
        file = cache / f"{name}-{digest}.mp3"
        files[name] = file
        if file.exists():
            continue
        if not generate:
            raise SystemExit(f"Missing take {file}. Use --generate to spend ElevenLabs credits.")
        if client is None:
            from dotenv import load_dotenv
            load_dotenv(ROOT / ".env")
            from elevenlabs import ElevenLabs
            client = ElevenLabs(timeout=180)
            cache.mkdir(exist_ok=True, parents=True)
        print(f"Recording {name}", flush=True)
        service = getattr(client, method)
        request = service.compose if method == "music" else service.convert
        data = b"".join(request(**options))
        if not data:
            raise RuntimeError(f"Empty recording for {name}")
        file.write_bytes(data)
    return files


COPY = {
    "slogan": [
        ("booth", "[confidently] Ninety-eight three, Bay F M. We make it up. You repeat it at dinner."),
    ],
    "soap": [
        ("anchor", "[urgent] Breaking news from our soap opera, The Young and the Vesting. "
         "[serious] Jensen Huang's fifteenth affair hits a snag when his A I note taker emails the entire board "
         "a recap of a dinner for two in Napa. [dryly] One action item. [short pause] "
         "Jensen to circle back on what we are by the end of Q three."),
    ],
    "instinct": [
        ("host", "[upbeat] It's Founder Fan Fiction! Today's imaginary guest is Noah Shinn from Instinct. "
         "Fifty billion dollars at a five hundred billion dollar valuation. Noah, where's that money going?"),
        ("founder", "[earnest] Yeah, so, first of all, we need to acquire more compute."),
        ("host", "To do what?"),
        ("founder", "Uh, the big unsolved problem for us is teaching the model when a conversation's over."),
        ("host", "And how's that coming?"),
        ("founder", "[confidently] We actually solved it."),
        ("host", "[cheerful] Well, thanks for coming in!"),
        ("founder", "Thanks for having me. [short pause] So, just to give you a little bit of background on that..."),
        ("host", "[firmly] Noah, we're done."),
        ("founder", "[enthusiastic] Absolutely. And I think the other thing people really don't understand about intelligence is, if you go back to the invention of language, there's this whole..."),
    ],
    "piper": [
        ("markets", "[formal] Pied Piper is gearing up to I P O. In a remarkable demonstration of its compression "
         "software, the company has reduced nine hundred pages of financial risk disclosures to a single word. "
         "[pause] Yikes."),
        ("anchor", "[dryly] Is that with or without the exclamation point?"),
        ("markets", "[serious] You need the paid version to decompress the punctuation."),
    ],
    "bricks": [
        ("anchor", "[announcing] Databricks has announced its Series A K. After Series Z, the company switched "
         "to naming rounds after the columns in an Excel spreadsheet. [warmly] We caught up with one employee "
         "who joined just six months before the expected I P O."),
    ],
    "bricks-dad": [
        ("dad", "[tenderly] You see that little guy on the swing? That's my grandson. [pause] He just vested."),
    ],
    "frontier": [
        ("host", "[wryly] Turns out Google's been ahead of the A I game all along. They say the strategy, "
         "from the very beginning, was to quote, pace the frontier."),
        ("traffic", "[curious] Vic, didn't you get fired from the traffic desk for that?"),
        ("host", "[defensive] I was pacing the ambulance, Denise. I was giving it room."),
        ("traffic", "[incredulous] You were in front of it."),
    ],
    "offshore": [
        ("anchor", "[serious] Governor Gavin Newsom has announced plans to build a new state just off the coast "
         "of California and, in his words, try again. Our own Denise Park is over the site now. Denise?"),
    ],
    "ocean": [
        ("traffic", "[projecting] Carol, it's beautiful. There's no traffic, no crime, and I can actually see dolphins! "
         "[short pause] Oh, hang on. [disappointed] A man in Marin just filed an appeal. He says the new state "
         "would block his view of where the new state isn't."),
    ],
    "waymo": [
        ("traffic", "[brightly] Denise Park, above the Mission. Four Waymos have arrived at the same four-way "
         "stop at exactly the same time. Each is politely waving the others through. [pause] It's been eleven hours. "
         "[warmly] Neighbors have started putting little bowls of electricity out for them."),
    ],
    "dad-ad": [
        ("sponsor", "[selling] Sold your startup? Can't tell if your friends still like you? Try Normal Dad. "
         "A real dad from Fresno who couldn't give a shit!"),
        ("pitch", "[excited] Dad! We just sold for eighty million dollars!"),
        ("dad", "[distracted] Huh. [pause] Hey, guess who I saw at the hardware store."),
        ("pitch", "Who?"),
        ("dad", "[impressed] Kevin. [pause] He's a dentist now."),
        ("sponsor", "[brightly] Normal Dad. Now available in the parking lot of any Home Depot."),
    ],
    "pier": [
        ("host", "[announcing] You're on Pitch or Swim! You've got ten seconds to convince a partner at Pier "
         "Thirty-Nine Ventures to invest in your company. Go."),
    ],
    "pier-pitch": [
        ("valley", "[rushed] Okay so, it's basically DoorDash, but for, like, if you've left your vape at "
         "somebody's house and you don't want them to think you're still into them?"),
    ],
    "pier-verdict": [
        ("host", "[excited] That's two barks! You're getting six million dollars!"),
        ("valley", "[surprised] Oh my God! Wait. Is he eating the check?"),
        ("host", "[matter-of-fact] He likes you. He ate the last guy."),
    ],
    "muni": [
        ("clerk", "[formal] Attention, inbound passengers. This train is being held at Embarcadero while a man "
         "in the doorway announces he's leaving San Francisco for Austin. [short pause] He has been announcing "
         "this since March of twenty twenty. [weary] Sir, please. Go."),
    ],
    "fog-ad": [
        ("luxury", "[seductively] Imagine waking up every morning to a breathtaking view of the Pacific."),
    ],
    "fog-paywall": [
        ("luxury", "[whispers] Now imagine paying to keep it. [smoothly] Introducing Fog Plus. For just eight "
         "ninety-nine a day, we'll open a small, private hole in the fog, directly in front of your face."),
        ("booth", "[rushed] Price per eye. View may contain Oakland."),
    ],
    "bots": [
        ("anchor", "[serious] A meeting in SoMa attended entirely by A I note takers has entered its sixth week. "
         "The bots have developed a language, a system of government, and a small but thriving arts scene. "
         "[short pause] We asked one what the original meeting was about."),
    ],
    "summary": [
        ("clerk", "[cheerful] Great question! [pause] Let's get something on the calendar to discuss."),
    ],
    "lease": [
        ("host", "[warmly] Bay F M after dark. You're on with Vic. What's on your mind, sweetheart?"),
    ],
    "lease-call": [
        ("caller", "[nervous] So I've been seeing this girl in the Haight, and last night she told me "
         "she wants to take things to the next level."),
    ],
    "lease-vic": [
        ("host", "[teasing] Oh yeah? She give you a key?"),
    ],
    "lease-reply": [
        ("caller", "[quietly] She put me on the rent-controlled lease. [pause] Vic, I have a wife."),
    ],
    "lease-end": [
        ("host", "[concerned] Does your wife know?"),
    ],
    "lease-last": [
        ("caller", "[sighs] It was her idea."),
    ],
    "update": [
        ("traffic", "[urgent] Update on that four-way stop. A fifth Waymo has arrived to investigate. "
         "[short pause] It's double parked. [flatly] People are going around it through a Safeway."),
    ],
    "dog": [
        ("sponsor", "[cheery] Hi, I'm Brittany. My rescue doodle was getting so anxious whenever I left "
         "the apartment for work. That's why I signed up for Stay."),
        ("driver", "[matter-of-fact] I'm Kyle. Brittany's employer pays me to go into the office wearing "
         "her badge and a little brown wig."),
        ("sponsor", "[giggling] My dog is so much happier!"),
        ("driver", "[quietly] I've been promoted twice. [pause] She doesn't know."),
    ],
    "surf": [
        ("host", "[excited] You're caller nine! What did we say to do when you heard the cable car bell?"),
        ("driver", "[shouts] Quit my job!"),
        ("host", "[shocked] No! [pause] Call us. [incredulous] We said call us."),
        ("driver", "[stunned] Oh."),
        ("host", "[uncomfortably cheerful] Well, you and a friend are going to the Exploratorium!"),
    ],
    "california-ad": [
        ("booth", "[selling] California Two is now leasing! Be the first to live on the ocean, in the state's "
         "first mixed-use development. Retail downstairs. Luxury condos upstairs. [building excitement] And "
         "underneath it all..."),
    ],
    "california-end": [
        ("booth", "[deadpan] Forty thousand feet of absolutely nothing. [rushed] No pets. No anchors. No refunds."),
    ],
    "demo": [
        ("anchor", "[grave] A startup in the Presidio says its new brain implant can translate a human being's "
         "innermost thoughts directly into speech. Here's the first live test on a member of the audience at demo day."),
    ],
    "mind": [
        ("driver", "[anxious] Is there food after this? [pause] I thought there was gonna be food. [pause] "
         "Oh, shit, that's coming out of the speakers."),
    ],
    "id": [
        ("booth", "[announcing] From the top of Sutro Tower to a guy in a vest explaining Sutro Tower to his date. "
         "Ninety-eight point three. Bay F M."),
    ],
    "last": [
        ("host", "[weary] It's been a long shift, San Francisco. I want to thank our guests, our sponsors, "
         "and especially you, for listening. [softly] Good night."),
        ("founder", "[earnestly] And just to build on that, Vic, I think if you look at compute per capita..."),
        ("host", "[exasperated] Oh, for fuck's sake. [shouts] Who let Noah back in?"),
        ("founder", "[confused] I never left."),
    ],
    "correction": [
        ("anchor", "[formal] A correction. Earlier we said ten thousand people had lost their jobs to artificial "
         "intelligence. In fact ten thousand people have been hired to pretend to be artificial intelligence. "
         "[pause] We regret the error."),
        ("driver", "[hesitant] Uh, Carol, am I supposed to read the part in brackets that says apologetic pause?"),
        ("anchor", "[hushed] You're supposed to be the pause, Dennis."),
    ],
}


# A string plays a take in full. A bed starts now and the following take
# comes in after the lead, with the bed ducked beneath it. Times in seconds.
def bed(name, length, lead=0.6, offset=0, level=-15):
    return name, length, lead, offset, level


PROGRAM = [
    ("The Young and the Vesting", bed("news", 18.5, offset=1.6), "slogan", "soap"),
    ("Mission Traffic", bed("heli", 9, 0.5, level=-18), "waymo"),
    ("Instinct • Noah Shinn", bed("drive", 11, 1.2), "instinct", "ident"),
    ("Normal Dad", bed("spot", 22.5, 0.5), "dad-ad"),
    ("Databricks • Series AK", bed("money", 14, 0.8), "bricks", "bricks-dad"),
    ("Pitch or Swim", bed("drive", 8, 0.6, 11), "pier", "pier-pitch", "seal", "pier-verdict"),
    ("Muni Bulletin", bed("chime", 1.45, 1.1), "muni"),
    ("Google • The Frontier", bed("money", 10, 0.5, 13), "frontier", bed("drive", 8, 0.4, 6), "id"),
    ("Fog Plus", bed("spa", 22.5, 0.9), "fog-ad", bed("fog", 3.8, 1.55, level=-11), "fog-paywall"),
    ("Newsom • Try Again", bed("news", 12, 0.7, 2.4), "offshore", bed("heli", 9, 0.45, level=-18), "ocean"),
    ("Bay FM After Dark", bed("spa", 18, 0.1, 5), bed("phone", 1.45, 0.95), "lease", "lease-call",
     "lease-vic", "lease-reply", "lease-end", "lease-last"),
    ("Pied Piper • IPO", bed("money", 19.8, 0.8, 3), "piper"),
    ("Here Comes Another Bubble", "bubble"),
    ("Stay", bed("spot", 19, 0.5, 3), "dog"),
    ("Traffic Update", bed("heli", 8, 0.55, 1, -18), "update", "ident"),
    ("Demo Day", bed("news", 9, 0.35, 9), "demo", "mind", "applause"),
    ("California Two", bed("spa", 14, 0.6, 9), "california-ad", bed("fog", 4, 1.65), "california-end"),
    ("Caller Nine", bed("drive", 17, 0.25, 9), bed("bell", 2.4, 1.1), "surf"),
    ("The All-Hands", bed("news", 14.5, 0.7, 5), "bots", bed("chime", 1.45, 0.6), "summary"),
    ("Corrections", "correction"),
    ("Good Night, SF", bed("drive", 10, 1.1, 16), "last", "ident"),
]

FFMPEG = ["ffmpeg", "-v", "error"]
PCM = ["-ar", str(RATE), "-ac", "2", "-f", "f32le"]


def samples(seconds):
    return round(RATE * seconds)


def read_take(name, file):
    filters = ["highpass=f=45"]
    if name == "fog":
        # Add upper harmonics so the horn carries on small speakers.
        filters += ["volume=16", "asoftclip=type=tanh", "highpass=f=220"]
    if name == "seal":
        filters += ["asetrate=36000"]
    if name in COPY:
        filters = ["highpass=f=85", "atempo=1.055",
                   "acompressor=threshold=0.08:ratio=3:attack=3:release=95"]
        if name in {"lease-call", "lease-reply", "lease-last", "pier-pitch", "muni"}:
            filters += ["highpass=f=360", "lowpass=f=3400"]
        if name == "muni":
            filters += ["aecho=0.9:0.9:51|87:0.24|0.14"]
    cmd = FFMPEG + ["-i", str(file), "-af", ",".join(filters)] + PCM + ["-"]
    audio = np.frombuffer(subprocess.check_output(cmd), dtype="<f4").reshape(-1, 2)
    # Match the active sections so a pause before the punchline stays quiet.
    active = np.flatnonzero(np.max(abs(audio), axis=1) > 0.012)
    start = max(0, active[0] - samples(0.05)) if name in COPY else 0
    audio = audio[start:active[-1] + samples(0.15)]
    blocks = audio[:len(audio) // 4410 * 4410].reshape(-1, 8820)
    rms = np.sqrt(np.mean(blocks**2, axis=1))
    return audio * (0.16 / np.percentile(rms, 80))


def mix(cues, files):
    cursor = 0
    layers = []
    for cue in cues:
        name = cue if isinstance(cue, str) else cue[0]
        audio = read_take(name, files[name])
        if isinstance(cue, str):
            # Two barks for the investment decision. Cut Noah off with the jingle.
            if name == "seal":
                audio = audio[:samples(1.7)]
            if name == "instinct":
                audio = audio[:-samples(3.4)]
            if name == "applause":
                audio = audio[:samples(2.1)]
            advance = len(audio) + samples(0.12)
            fade = 0.02 if name in COPY else 0.3
        else:
            _, length, lead, offset, level = cue
            audio = audio[samples(offset):samples(offset + length)]
            advance = samples(lead)
            ramp = np.linspace(1, 10**(level / 20), advance, dtype="f")
            audio[:advance] *= ramp[:, None]
            audio[advance:] *= ramp[-1]
            fade = min(length / 4, 0.85)
        tail = min(samples(fade), len(audio))
        audio[-tail:] *= np.linspace(1, 0, tail)[:, None]
        layers.append((cursor, audio))
        cursor += advance
    result = np.zeros((max(cursor, *(t + len(a) for t, a in layers)), 2), dtype="<f4")
    for t, audio in layers:
        result[t:t + len(audio)] += audio
    return result


def produce(files):
    STATION.mkdir(parents=True, exist_ok=True)
    output = STATION / "bay-fm.mp3"
    chapters = []
    cursor = 0
    cmd = FFMPEG + ["-y"] + PCM + [
        "-i", "-", "-af", "alimiter=limit=0.79:level=0:latency=1",
        "-metadata", "title=98.3 Bay FM", "-metadata", "artist=Bayline San Francisco",
        "-metadata", "genre=Comedy", "-b:a", "96k", str(output),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for title, *cues in PROGRAM:
            track = mix(cues, files)
            chapters.append({"title": title, "start": round(cursor / RATE, 3)})
            encoder.stdin.write(track.tobytes())
            cursor += len(track)
        encoder.stdin.close()
        if encoder.wait():
            raise SystemExit("Unable to encode Bay FM")
    (ROOT / "src" / "radio.json").write_text(json.dumps(chapters, ensure_ascii=False, indent=2) + "\n")
    print(f"{len(chapters)} segments, {cursor / RATE:.1f} seconds, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="directory for raw recordings, outside the public assets")
    parser.add_argument("--generate", action="store_true", help="spend credits on new or edited takes")
    args = parser.parse_args()
    produce(record(args.cache, args.generate))
