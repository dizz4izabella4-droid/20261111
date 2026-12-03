# 02 第1話「ギターをはじめよう」（縦の一本：設計の基準例）

この話は、アプリ全体の設計を確かめるための基準例。最初の授業から、先輩 C（Sota）の再登場までを一本の流れで書く。
機械で読める形は `sample/episode_guitar.json`、形式は `sample/schema.json`、検査は `sample/validate_episode.py` で行う。

> 注意：仕様書 `english_app_research_v2.md` が見つからなかったため、この話の作りは作業指示文の制約だけで決めた。
> 詳しくは `ASSUMPTIONS.md` の A-0 を参照。

## 1. 登場人物

| 記号 | 名前 | 役割 | 話し方の目安 |
|---|---|---|---|
| A | 利用者（主人公、名前はハル） | 選択肢を選ぶ。英語の発話も選択肢の文 | 短い文。英語の選択肢が正解・不正解で変わらない（どれを選んでも話が進む） |
| T | 担任の先生 | 最初の授業で表現を導入する | 教室の英語。ゆっくり |
| B | Mio（同級生の友だち） | 話の中心の相手。選択肢の直後に **小窓** で反応する | 親しい同級生の言葉。恋愛の気配は出さない |
| C | Sota（ギター部の先輩） | 途中で初登場し、後半で再登場する | 先輩らしい、少し明るい言葉 |

- **B は同級生の友だちで、恋愛の関係ではない。** 「好き」「デート」などの言い回しは使わない。B の反応は、いっしょに練習する仲間としての言葉だけにする。
- 「仲良し度」は **B との仲の良さ** を表す数値。0〜10。開始は 0。

## 2. 学ぶ表現（この話で導入するもの）

「既習」は、この話の前に学んだもの（`prior_known`）。「導入」は、この話の中で初めて出てくるもの。

| ID | 英語 | 種類 | 導入する場面 | 扱い |
|---|---|---|---|---|
| yes / no / okay / thank-you | Yes / No / Okay / Thank you | 単語・短い句 | 既習 | 既習 |
| nice-to-meet-you | Nice to meet you | セット表現 | 既習 | 既習 |
| i-like | I like ... | 型 | 既習 | 既習 |
| play-the-guitar | play the guitar | セット表現 | s1 授業（最初の行） | 導入 → セットで練習 |
| do-you-play | Do you play ...? | 型 | s1 授業 | 導入 |
| i-can | I can ... | 型 | s1 授業 | 導入 |
| i-cannot | I can't ... | 型 | s1 授業 | 導入 |
| can-you | Can you ...? | 型 | s2 練習 | 導入 |
| teach | teach (you / me) | 句 | s2 練習 | 導入 |
| how-about | How about ...? | 型 | s3 廊下（C） | 導入 |
| i-want-to | I want to ... | 型 | s3 廊下（C） | 導入 |
| lets-try | Let's try. | 句 | s4 練習 | 導入 |
| sounds-good | That sounds good. | セット表現 | s4 練習 | 導入 → セットで練習 |
| good-luck | Good luck! | セット表現 | s5 再登場（C） | 導入 |

ルール：
- 既習の表現は、導入より前の行では使わない（検査 C19）。
- 「既習（known）」の行は、導入されたものだけを使う。導入の行（new）で使ったものは、同じ行の中で使ってよい。
- 導入した表現は、同じ話の中で二度導入しない（検査 C19）。

## 3. 行の印（タグ）

| タグ | 意味 | 必須の決まり |
|---|---|---|
| new | この行で新しい表現を導入する | 導入する表現（introduces）が 1 つ以上ある |
| known | 導入済みの表現だけを使う | 導入（introduces）は無い |
| set | セット表現を練習する（ひとまとまりで言う） | 使う表現に、種類が「セット表現」のものが 1 つ以上ある |

## 4. 話の流れ（分岐図）

```
s1 教室（最初の授業）
 ├─ [A] Yes, I can play the guitar.   仲良し度 +1  小窓(B) → s2
 └─ [A] No, I can't play the guitar.  仲良し度  0  小窓(B) → s2
          │
s2 音楽室（練習）
 ├─ [A] Can you teach me?             仲良し度 +2  小窓(B) → s3
 └─ [A] No, thank you.                仲良し度  0  小窓(B) → s3
          │
s3 廊下（先輩 C が初登場）
 ├─ [A] I want to try.                仲良し度 +1  小窓(B) → s4
 └─ [A] No, thank you.                仲良し度  0  小窓(B) → s4
          │
s4 練習室（B と曲づくり）
 ├─ [A] That sounds good.             仲良し度 +2  小窓(B) → s5
 └─ [A] I want to practice alone.     仲良し度 -1（下限 0）  小窓(B) → s5
          │
s5 文化祭（C が再登場）
 ├─ [A] Thank you! I want to play with you.  仲良し度 +2  小窓(B) → 結末A
 └─ [A] Thank you. I'll watch first.         仲良し度  0  小窓(B) → 結末B
          │
結末A「いっしょに演奏」（C・B の一言で終わる）
結末B「客席で見守る」（C の一言で終わる）
```

- 分岐は全部で 5 か所。道すじは 2 の 5 乗 = **32 通り**。どの道すじも、結末A か結末B のどちらかで終わる（検査 C17）。
- 分岐の後で話は合流するので、どの道すじでも後の場面は同じ。違いは仲良し度と、小窓の B のひとことだけ。

## 5. 台詞（全文）

表の見方：ID は JSON の `segment_id` と同じ。tag は new / known / set。「表現」は使う表現の ID。

### s1 教室（最初の授業）　画像：`bg_classroom.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s1-l01 | T | Today's phrase is 'play the guitar'. | 今日のフレーズは「play the guitar」です。 | set（導入） | play-the-guitar |
| s1-l02 | T | Repeat after me: play the guitar. | まねして言いましょう：play the guitar。 | set | play-the-guitar |
| s1-l03 | T | Do you play the guitar? | ギターを弾けますか？ | new（導入） | do-you-play, play-the-guitar |
| s1-l04 | T | I can play the guitar. | 私はギターを弾けます。 | new（導入） | i-can, play-the-guitar |
| s1-l05 | T | I can't play the guitar. | 私はギターを弾けません。 | new（導入） | i-cannot, play-the-guitar |
| s1-l06 | B | Haru, do you play the guitar? | ハル、ギター弾けるの？ | known | do-you-play, play-the-guitar |

選択肢（A）と、小窓の B の反応：

| ID | 話者 | English | 日本語 | tag | 表現 | 仲良し度 | 小窓（B）のひとこと | 次 |
|---|---|---|---|---|---|---|---|---|
| s1-c1 | A | Yes, I can play the guitar. | はい、ギターを弾けます。 | known | yes, i-can, play-the-guitar | +1 | Really? I like that! / 本当？いいね！ | s2 |
| s1-c2 | A | No, I can't play the guitar. | いいえ、ギターは弾けません。 | known | no, i-cannot, play-the-guitar | 0 | Okay. That's fine. I like music. / そっか、いいよ。音楽っていいよね。 | s2 |

### s2 音楽室（練習）　画像：`bg_music_room.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s2-p01 | B | I can teach you the chords. | コードを教えられるよ。 | new（導入） | i-can, teach |
| s2-p02 | B | Can you hold the pick like this? | ピックをこんなふうに持てる？ | new（導入） | can-you |
| s2-p03 | B | Okay. I will teach you slowly. | うん。ゆっくり教えるね。 | known | okay, teach |

| ID | 話者 | English | 日本語 | tag | 表現 | 仲良し度 | 小窓（B）のひとこと | 次 |
|---|---|---|---|---|---|---|---|---|
| s2-c1 | A | Can you teach me? | 教えてくれる？ | known | can-you, teach | +2 | Sure! Okay, let's start. / もちろん！よし、始めよう。 | s3 |
| s2-c2 | A | No, thank you. | いいえ、けっこうです。 | known | no, thank-you | 0 | Oh... Okay. Maybe next time. / そっか…。じゃあ、また今度ね。 | s3 |

### s3 校舎の廊下（先輩 C の初登場）　画像：`bg_school_hall.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s3-h01 | C | Hi! Nice to meet you. I'm Sota from the guitar club. | やあ！はじめまして。ギター部のSotaです。 | known | nice-to-meet-you |
| s3-h02 | C | Mio says you play the guitar. How about joining our club? | Mioが、君はギターを弾けるって言ってたよ。部活に入らない？ | new（導入） | how-about, play-the-guitar |
| s3-h03 | C | I want to hear you play. | 演奏を聞いてみたいな。 | new（導入） | i-want-to |

| ID | 話者 | English | 日本語 | tag | 表現 | 仲良し度 | 小窓（B）のひとこと | 次 |
|---|---|---|---|---|---|---|---|---|
| s3-c1 | A | I want to try. | やってみたいです。 | known | i-want-to | +1 | Okay! Go for it, Haru. / いいね！がんばって、ハル。 | s4 |
| s3-c2 | A | No, thank you. | いいえ、けっこうです。 | known | no, thank-you | 0 | Okay. That's fine. / そっか、いいよ。 | s4 |

### s4 練習室（B と曲づくり）　画像：`bg_practice_room.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s4-q01 | B | Let's try this song together. | この曲をいっしょにやってみよう。 | new（導入） | lets-try |
| s4-q02 | B | Play the first chord. That sounds good. | 最初のコードを弾いて。いい感じだね。 | set（導入） | sounds-good |
| s4-q03 | B | Now, one more time. I want to hear it. | もう一回。聞いてみたいな。 | known | i-want-to |

| ID | 話者 | English | 日本語 | tag | 表現 | 仲良し度 | 小窓（B）のひとこと | 次 |
|---|---|---|---|---|---|---|---|---|
| s4-c1 | A | That sounds good. | いい感じだね。 | known | sounds-good | +2 | Yes! Let's try it again. / うん！もう一回やってみよう。 | s5 |
| s4-c2 | A | I want to practice alone. | ひとりで練習したいな。 | known | i-want-to | -1（下限 0） | Okay. Let me know when you're ready. / わかった。準備できたら教えてね。 | s5 |

### s5 文化祭（C の再登場）　画像：`bg_school_festival.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s5-f01 | C | Hey! You're the guitar player! Good luck! | おっ！ギターの人だ！がんばってね！ | new（導入） | good-luck |
| s5-f02 | C | Remember? How about joining our club? | 覚えてる？部活、どう？ | known | how-about |
| s5-f03 | B | Haru, I can play the guitar with you! | ハル、いっしょにギターを弾けるね！ | known | i-can, play-the-guitar |

| ID | 話者 | English | 日本語 | tag | 表現 | 仲良し度 | 小窓（B）のひとこと | 次 |
|---|---|---|---|---|---|---|---|---|
| s5-c1 | A | Thank you! I want to play with you. | ありがとう！いっしょに弾きたい。 | known | thank-you, i-want-to | +2 | Okay! See you on stage. / うん！ステージで会おう。 | 結末A |
| s5-c2 | A | Thank you. I'll watch first. | ありがとう。まずは見てるね。 | known | thank-you | 0 | Okay. I'll be right here. / うん。ここにいるね。 | 結末B |

### 結末A（いっしょに演奏）／結末B（客席で見守る）　画像：`bg_school_festival.png`

| ID | 話者 | English | 日本語 | tag | 表現 |
|---|---|---|---|---|---|
| s6a-e01 | C | Great! Good luck, you two! | いいね！ふたりともがんばって！ | known | good-luck |
| s6a-e02 | B | Thank you, Sota. Let's go! | ありがとう、Sota。行こう！ | known | thank-you |
| s6b-e01 | C | Okay. Enjoy the show! | わかった。ステージを楽しんでね！ | known | okay |

## 6. 仲良し度の動き

- 開始 0。選択肢を選ぶたびに加減する（最小 0、最大 10 に収める）。
- 最大値は 1 + 2 + 1 + 2 + 2 = **8**。最小は 0（s4 の -1 は下限で止まる）。
- v1 では、仲良し度は **結末の画面に数値で出すだけ** で、話の筋は変えない（ASSUMPTIONS A-3-10）。
- 仲良し度の名前は必ず「仲良し度」。英語の名前は使わない（画面にも `metric.name` にも同じ文字を使う）。

## 7. 小窓の B（反応の役割）

- 選択肢を選ぶと、本文の前に **小窓** に B のひとことが出る。小窓は、画面の隅に小さく出る枠。
- 小窓の台詞は、選んだ選択肢によって変わる。全部で 10 種類（分岐 5 か所 × 2）。
- 小窓の台詞も、本文と同じ決まりを守る（話者・日本語・タグ・音声 ID）。検査も同じ。
- B の小窓の言葉は、励まし・同意・少し残念、の 3 つの調子に限る。

## 8. 検査で確かめたこと（この話の結果）

`python3 design/sample/validate_episode.py` の結果（詳細は 03 と ASSUMPTIONS 参照）：

- 6 つの検査（C16・C17・C18・C19・C20・LINT）：すべて PASS。
- 道すじ 32 通り、すべて結末に届く。
- 壊した JSON 12 個（`sample/broken/`）は、それぞれ狙いの検査で FAIL する。

**ここでは確かめていないこと**：英語の自然さ、音声の長さや速さ、絵の中身。これらは人が聞いて・見て確かめる（04 の作業）。

## 9. 未決の点

- 結末で仲良し度の高さによって台詞を変えるかどうか（v1 では変えない）。
- 小窓の大きさと表示の時間（UI の作業で決める）。
- C（Sota）の口調を、先輩らしく見せるかどうか。
