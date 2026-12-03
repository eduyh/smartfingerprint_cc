# SmartFingerprint（出席確認フィンガープリント発行サイト）

スマートフォンから **学籍番号・出席コード・現在地（GPS）・タイムスタンプ・端末識別情報** をまとめた改ざん検知付きコード（`SF1....`）を発行し、メールやフォーム（Google Form / Microsoft Forms / Moodle 等）で提出するための超軽量静的サイトです。

- 外部サーバーやバックエンド DB への通信は一切行いません（GitHub Pages による静的配信のみ）。
- 入力された情報と位置情報はブラウザ内でコード化され、学生本人がメール下書きまたはコピーで提出します。

---

## URL パラメータ仕様

配布するリンクや QR コードに以下のクエリパラメータを付与することで、学生の入力負荷を軽減できます。

| パラメータ | 説明 | 例 |
| :--- | :--- | :--- |
| `to` | メール下書き作成時の宛先メールアドレス | `?to=prof@example.ac.jp` |
| `subj` | 講義科目名（メール下書きの件名およびフィンガープリント内の科目識別に自動反映） | `?subj=IT基礎1-10` |
| `code` | 出席コード欄の初期値 | `?code=1234` |
| `ext` | `ext=1` を指定すると端末特性ハッシュ（追加情報）を自動収集し、プライバシー欄にその旨を明記 | `?ext=1` |
| `lang` | 初期表示言語を指定（`ja` または `en`）。未指定時はブラウザ言語から自動判定 | `?lang=en` |
| `mode` | 認証モードを指定（`gps`: GPSのみ / `both`: 動的コード＋GPS / `otp`: 動的コードのみ・GPS不使用） | `?mode=both` |

組み合わせ例:
```text
https://<user>.github.io/<repo>/?to=prof@example.ac.jp&subj=情報処理出席&code=2026A&mode=both&ext=1&lang=ja
```

---

## ローカル開発・ビルド

```bash
cp .env.example .env.local
# .env.local の VITE_SIGN_SECRET に任意の長いランダム文字列を設定してください
npm install
npm run dev
```

ビルドとチェック:
```bash
npm run typecheck
npm run test
npm run build
```

---

## GitHub Pages 公開手順

1. GitHub リポジトリを作成し、このプロジェクトを `main` ブランチにプッシュします。
2. GitHub リポジトリの **Settings > Secrets and variables > Actions** を開き、**New repository secret** から以下のシークレットを登録します。
   - Name: `SIGN_SECRET`
   - Secret: ローカルの `.env.local` の `VITE_SIGN_SECRET` と**同じ**長いランダム文字列
3. **Settings > Pages** を開き、Build and deployment の Source を **GitHub Actions** に変更します。
4. `main` ブランチへのプッシュ（または Actions タブからの手動実行）で自動的にビルド＆公開されます。
