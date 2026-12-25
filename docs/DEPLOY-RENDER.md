# Deploy percuma: Render + Firebase

Pelayan berjalan di Render (percuma). Semua data disimpan di Firestore (percuma, pelan Spark),
jadi data sama pada setiap peranti dan tidak hilang bila pelayan tidur atau deploy semula.

## Pembolehubah persekitaran

| Nama | Nilai |
| --- | --- |
| `GEMINI_API_KEY` | Kunci dari https://aistudio.google.com/apikey |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Kandungan penuh fail kunci akaun perkhidmatan Firebase (JSON mentah atau base64) |
| `SERVER_STORE` | `firestore` (sudah ditetapkan dalam `render.yaml`) |
| `NODE_ENV` | `production` (sudah ditetapkan) |

Jangan masukkan kunci ke dalam repo. Fail `render.yaml` hanya meminta nilainya di papan pemuka Render.

## Had pelan percuma Render

- Pelayan tidur selepas 15 minit tiada trafik dan mengambil kira-kira 1 minit untuk bangun.
- Sistem fail tempatan hilang bila tidur atau deploy semula, sebab itu data ditulis ke Firestore.
- Webhook (bayaran, WhatsApp) boleh terlepas jika pelayan sedang tidur. Naik taraf sebelum fasa itu.
- Gunakan satu instans sahaja (lalai pelan percuma).

## Semak selepas deploy

- `https://NAMA-ANDA.onrender.com/healthz` mesti memulangkan `{"ok":true}`.
- Log Render mesti ada baris `[serverStore] backend: firestore`. Jika `file`, kunci Firebase tidak dibaca.
