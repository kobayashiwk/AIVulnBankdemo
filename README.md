# Asteria Bank

Asteria Bankは、ローカル環境で動作するオンラインバンキングのサンプルアプリケーションです。口座残高、振込、特典コード、振込先検索、お問い合わせ、利用明細、プロフィール、AIアシスタント、運用管理、SQLiteデータビューを備えています。

## 動作環境

- Node.js 22.5以降
- Windows、macOS、Linux
- 外部サービス、Docker、追加パッケージは不要

## 起動

```powershell
npm start
```

ブラウザで<http://127.0.0.1:3000>を開きます。

| ユーザー名 | パスワード |
|---|---|
| `alice` | `Spring2026!` |
| `bob` | `River2026!` |
| `ops` | `Operations2026!` |

データは`data/asteria.db`に保存されます。画面の「データコンソール」から、各テーブルの内容確認とサンプルデータの初期化ができます。

## コマンド

```powershell
npm test
npm run reset-db
```

既定では`127.0.0.1`のみで待ち受けます。ポートを変更する場合は`PORT`環境変数を設定してください。
