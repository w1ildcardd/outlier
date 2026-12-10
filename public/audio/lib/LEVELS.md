# OUTLIER audio library picks: measured levels

Measured, not heard: every file was chosen from pack/folder/file names, pack metadata and measured numbers only. Someone must listen before shipping.
Measurements are of the shipped .ogg files (decoded, ffmpeg astats over the whole file, 44.1 kHz). Peak = sample peak dBFS, RMS = whole-file RMS dBFS (very short clicks read louder than they sound).
Processing (ffmpeg): leading/trailing silence below -60 dBFS removed (not for music or loops), dive_whoosh cut to length with a 0.35 s fade, linear gain to a -2 dBFS peak (music -1.5), resampled to 44.1 kHz, ogg vorbis q4 (music q3), music and wide cues stereo, the rest mono. Music files are the whole original loop, uncut.
gainDb in manifest.json = target RMS minus measured RMS, clamped to 0 (Howler volume cannot boost). Targets: music -20, menu/UI -27 to -33 (5-13 dB under music), dive/impacts -14 to -20 (at or above music). altGainDb is the same for the alt file.

| file | dur s | peak dBFS | RMS dBFS | gainDb | source | why |
|---|---|---|---|---|---|---|
| music_menu.ogg | 48.00 | -1.8 | -14.8 | -5 | Abstraction (Tallbeard) Music Loop Bundle: Week 11 - Lost in Space.ogg | Abstraction loop pack metadata: no tag / ambient, energy 1-2, brightness 2 (calm, dark); file length is a whole loop (48.00 s / 102.4 s). |
| music_menu_alt.ogg | 102.40 | -1.4 | -17.3 | -2.5 | Abstraction (Tallbeard) Music Loop Bundle: Sketchbook 2024-11-13.ogg | (alternate) |
| music_game.ogg | 65.45 | -1.5 | -14.4 | -5.5 | Abstraction (Tallbeard) Music Loop Bundle: Sketchbook 2024-08-21.ogg | Abstraction metadata tag "electronic", energy 3, brightness 2 (more drive, still dark); whole-loop files (65.45 s / 132.4 s). |
| music_game_alt.ogg | 132.43 | -1.1 | -17.1 | -3 | Abstraction (Tallbeard) Music Loop Bundle: Ludum Dare 28 03.ogg | (alternate) |
| ui_tap.ogg | 0.01 | -1.8 | -17.3 | -10.5 | Kenney: click_002.ogg | Kenney interface "click" / "select": tiny, under 0.05 s. |
| ui_tap_alt.ogg | 0.04 | -2.1 | -18.2 | -10 | Kenney: select_001.ogg | (alternate) |
| ui_hover.ogg | 0.05 | -1.3 | -23.5 | -8.5 | Kenney: rollover2.ogg | Kenney "rollover" (0.05 s); alt JDSherbert "Cursor" (silence padding trimmed). |
| ui_hover_alt.ogg | 0.07 | -1.8 | -17.8 | -14 | JDSherbert Ultimate UI SFX Pack (free): JDSherbert - Ultimate UI SFX Pack - Cursor - 2.ogg | (alternate) |
| ui_open.ogg | 0.46 | -2.0 | -14.8 | -13 | JDSherbert Ultimate UI SFX Pack (free): JDSherbert - Ultimate UI SFX Pack - Swipe - 1.ogg | JDSherbert "Swipe" = drawer swish (0.46 s after trim); alt Kenney "maximize". |
| ui_open_alt.ogg | 0.37 | -2.1 | -15.2 | -13 | Kenney: maximize_006.ogg | (alternate) |
| ui_back.ogg | 0.07 | -1.6 | -16.4 | -11.5 | Kenney: back_002.ogg | Kenney "back"; alt JDSherbert "Cancel". |
| ui_back_alt.ogg | 0.37 | -1.5 | -16.7 | -11.5 | JDSherbert Ultimate UI SFX Pack (free): JDSherbert - Ultimate UI SFX Pack - Cancel - 1.ogg | (alternate) |
| key.ogg | 0.21 | -2.0 | -20.7 | -12.5 | Shapeforms Audio Free Sound Effects: Laptop_Keystroke_82.wav | Shapeforms real laptop keystroke (soft, 0.21 s); alt Kenney "tick" (10 ms). |
| key_alt.ogg | 0.01 | -1.8 | -18.2 | -15 | Kenney: tick_001.ogg | (alternate) |
| submit.ogg | 0.35 | -3.0 | -17.4 | -7.5 | Chequered Ink 400+ Sounds Pack: whoosh_2.wav | 400 Sounds "whoosh_2"; alt Kronbits "Swooosh" (launch). |
| submit_alt.ogg | 0.29 | -1.7 | -17.6 | -7.5 | Kronbits 200 Free SFX: Retro Swooosh 07.wav | (alternate) |
| invalid.ogg | 0.26 | -1.7 | -16.3 | -10.5 | Shapeforms Audio Free Sound Effects: Error Triplet-5.wav | Shapeforms Future UI "Error Triplet" (soft, sleek); alt Kenney "error_004" (0.1 s). |
| invalid_alt.ogg | 0.10 | -1.9 | -17.0 | -10 | Kenney: error_004.ogg | (alternate) |
| suggest.ogg | 0.49 | -2.1 | -12.8 | -14 | Kenney: question_001.ogg | Kenney interface "question" = the "hm?" cue. |
| suggest_alt.ogg | 0.33 | -2.0 | -11.0 | -16 | Kenney: question_002.ogg | (alternate) |
| tick.ogg | 0.02 | -2.4 | -17.9 | -10 | Kenney: tick_002.ogg | Kenney interface "tick" (20-60 ms). |
| tick_alt.ogg | 0.06 | -2.6 | -17.6 | -10.5 | Kenney: tick_004.ogg | (alternate) |
| timeup.ogg | 0.91 | -2.0 | -11.9 | -11 | Kenney: lowThreeTone.ogg | Kenney digital "lowThreeTone" (descending, 0.9 s); alt 400 Sounds "synth_shut_down". |
| timeup_alt.ogg | 1.68 | -2.0 | -17.3 | -5.5 | Chequered Ink 400+ Sounds Pack: synth_shut_down.wav | (alternate) |
| dive_whoosh.ogg | 1.06 | -3.1 | -20.0 | 0 | Helton Yan FREE Pixel Combat SFX: WHSH_MOVEMENT-Windy Passby_HY_PC-001.wav | Helton Yan "Windy Passby" (falling air, 1.06 s after silence trim); alt Shapeforms "SUB_DROP_DEEP" cut to 2.4 s with fade. |
| dive_whoosh_alt.ogg | 2.40 | -1.9 | -12.7 | -7.5 | Shapeforms Audio Free Sound Effects: SUB_DROP_DEEP.wav | (alternate) |
| rumble.ogg | 13.55 | -1.8 | -17.1 | -7 | FilmCow Royalty Free SFX Library: rumbling 4.wav | FilmCow recorded "rumbling" takes 4 and 6: the two with the lowest crest factor (steadiest), 12-14 s long one-shots. |
| rumble_alt.ogg | 12.20 | -1.8 | -21.3 | -2.5 | FilmCow Royalty Free SFX Library: rumbling 6.wav | (alternate) |
| crack.ogg | 0.99 | -2.0 | -19.7 | 0 | FilmCow Royalty Free SFX Library: crashing through debris 2.wav | FilmCow "crashing through debris" = breaking through a layer, about 1 s. |
| crack_alt.ogg | 1.07 | -2.1 | -20.7 | 0 | FilmCow Royalty Free SFX Library: crashing through debris 5.wav | (alternate) |
| impact_small.ogg | 0.71 | -2.0 | -17.5 | -1.5 | FilmCow Royalty Free SFX Library: rock 1 low.wav | FilmCow "rock 1 low" (rock hit); alt Kenney "impactMining". |
| impact_small_alt.ogg | 0.84 | -2.0 | -23.6 | 0 | Kenney: impactMining_003.ogg | (alternate) |
| impact_big.ogg | 2.59 | -2.0 | -12.1 | -2 | FilmCow Royalty Free SFX Library: body fall with lots of bass 2.wav | FilmCow "body fall with lots of bass" (heavy slam, loudest RMS of the candidates); alt Kenney "lowFrequency_explosion". |
| impact_big_alt.ogg | 2.00 | -1.9 | -19.0 | 0 | Kenney: lowFrequency_explosion_000.ogg | (alternate) |
| lava.ogg | 1.62 | -2.4 | -17.9 | 0 | Helton Yan FREE Pixel Combat SFX: DSGNImpt_EXPLOSION-Eruption_HY_PC-001.wav | Helton Yan "EXPLOSION-Eruption" (fire burst); alt 400 Sounds "water_boiling_loop" (bubbling bed, loopable 10 s). |
| lava_alt.ogg | 10.01 | -2.1 | -26.3 | 0 | Chequered Ink 400+ Sounds Pack: water_boiling_loop.wav | (alternate) |
| sparkle.ogg | 1.72 | -2.1 | -18.5 | -1.5 | Helton Yan FREE Pixel Combat SFX: DSGNTonl_SKILL IMPACT-Magic Sparkles_HY_PC-001.wav | Helton Yan "Magic Sparkles"; alt Shapeforms Arcane "Glyph Activation Light". |
| sparkle_alt.ogg | 3.08 | -2.1 | -21.2 | 0 | Shapeforms Audio Free Sound Effects: Glyph Activation Light 01.wav | (alternate) |
| reward.ogg | 1.37 | -2.0 | -16.3 | -3.5 | Chequered Ink 400+ Sounds Pack: vibraphone_chime_positive.wav | 400 Sounds "vibraphone_chime_positive" (cool vibraphone fits the neon mood); alt Kronbits "Success Melody - electric piano". |
| reward_alt.ogg | 1.83 | -2.0 | -12.2 | -8 | Kronbits 200 Free SFX: Retro Success Melody 04 - electric piano 2.wav | (alternate) |
| fanfare.ogg | 3.93 | -2.0 | -15.4 | -2.5 | Chequered Ink 400+ Sounds Pack: vibraphone_level_complete.wav | 400 Sounds "vibraphone_level_complete" (3.9 s, same voice as reward but bigger); alt "vibraphone_positive_long". |
| fanfare_alt.ogg | 2.17 | -1.9 | -14.7 | -3.5 | Chequered Ink 400+ Sounds Pack: vibraphone_positive_long.wav | (alternate) |
| count.ogg | 0.10 | -2.2 | -10.3 | -18.5 | Chequered Ink 400+ Sounds Pack: menu_blip.wav | 400 Sounds "menu_blip" (0.1 s); alt Kenney "pluck". |
| count_alt.ogg | 0.10 | -2.4 | -21.7 | -7.5 | Kenney: pluck_001.ogg | (alternate) |
| mp_join.ogg | 0.59 | -2.2 | -19.0 | -7 | Shapeforms Audio Free Sound Effects: FUI Ping Triplet Echo.wav | Shapeforms Future UI "Ping Triplet Echo"; alt Kenney "confirmation". |
| mp_join_alt.ogg | 0.29 | -1.8 | -12.3 | -13.5 | Kenney: confirmation_001.ogg | (alternate) |
| potato_tick.ogg | 0.94 | -1.9 | -27.5 | 0 | Chequered Ink 400+ Sounds Pack: clock_tick_only.wav | 400 Sounds "clock_tick_only" (different voice from the timer tick); alt Kronbits "Beeep" (very loud square beep, big cut). |
| potato_tick_alt.ogg | 0.08 | -2.2 | -7.6 | -18.5 | Kronbits 200 Free SFX: Retro Beeep 06.wav | (alternate) |
| potato_boom.ogg | 1.00 | -2.0 | -16.7 | -0.5 | Kenney: lowFrequency_explosion_001.ogg | Kenney "lowFrequency_explosion" (low, not crunchy = less harsh); alt Kenney "explosionCrunch". |
| potato_boom_alt.ogg | 0.78 | -2.1 | -14.8 | -2 | Kenney: explosionCrunch_000.ogg | (alternate) |
| win.ogg | 3.17 | -2.0 | -18.8 | 0 | Chequered Ink 400+ Sounds Pack: synth_bass_level_complete.wav | 400 Sounds "synth_bass_level_complete" (synth jingle, differs from the vibraphone fanfare); alt Kronbits "Success Melody - sawtooth lead". |
| win_alt.ogg | 1.34 | -2.0 | -12.8 | -5 | Kronbits 200 Free SFX: Retro Success Melody 01 - sawtooth lead 1.wav | (alternate) |

Total size of the .ogg files: 4.88 MB.

Credits the game must show (credits screen): "Sound effects by Helton Yan (CC BY 4.0)" (dive_whoosh, lava, sparkle) and "Sounds by JDSherbert - https://jdsherbert.itch.io" (ui_open; ui_hover/ui_back alts). Optional: "Music by Abstraction".
Risks: no vocals expected (Abstraction loops are instrumental; the one track with a vocal take in the pack is labelled), but nobody has listened. Older Safari cannot decode .ogg; add .mp3 copies if iOS 16 or older matters.

## 2026-12-10 lead change
JDSherbert files removed (its terms forbid redistributing raw files, and a web game serves raw files). ui_open now uses the Kenney alt; ui_hover and ui_back have no alt.
