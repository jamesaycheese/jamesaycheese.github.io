# 安裝步驟（廣東話）

分兩個階段：

- **第一階段：喺你部 Mac 行。** 用嚟學、測試同埋喺公司 demo，全部免費。
- **第二階段：搬去 Oracle 免費雲伺服器。** 24 小時開住，網站訪客隨時用得。

---

## 第一階段：喺 Mac 行

### 1. 安裝 Ollama 同模型

1. 去 ollama.com 下載 Ollama，安裝後打開一次。
2. 打開「終端機」(Terminal)，逐行輸入：
   ```bash
   ollama pull llama3.2:3b
   ollama pull nomic-embed-text
   ```
   第一個係答問題嘅 AI（約 2 GB），第二個係將文字轉做向量嘅模型（約 270 MB）。

### 2. 攞代碼，起動聊天伺服器

逐行貼入終端機：

```bash
cd ~/Documents
git clone https://github.com/jamesaycheese/jamesaycheese.github.io.git site-chatbot
cd site-chatbot
git checkout offline-rag-chatbot     # PR merge 咗之後就唔使呢行
cd chatbot-server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
sed -i '' "s/change-me/$(openssl rand -hex 24)/" .env    # 自動整一個亂碼 ADMIN_TOKEN
uvicorn app.main:app --port 8001
```

（用 8001 係因為 8000 好多時俾其他程式佔咗。）

第一次起動會自動讀晒你網站、建立知識庫，大約 1 至 2 分鐘。見到 `re-index: {'status': 'ok', ...}` 就得。

### 3. 試吓

開另一個終端機視窗：

```bash
curl -N -X POST http://localhost:8001/chat \
  -H "Content-Type: application/json" -H "Origin: http://localhost:8080" \
  -d '{"message": "What projects has James built?"}'
```

見到答案逐行出就成功。

### 3b. 喺網站入面試聊天框

伺服器保持開住，再開多個終端機視窗：

```bash
cd ~/Documents/site-chatbot
python3 -m http.server 8080
```

然後用瀏覽器開 `http://localhost:8080/?chatbot=http://localhost:8001`（數字要同伺服器嘅 port 一樣）。右下角會見到「Ask」掣。

### 4. （可選）臨時俾外面嘅人用

```bash
brew install cloudflared
cloudflared tunnel --url http://localhost:8001
```

佢會俾你一條 `https://xxxx.trycloudflare.com` 網址，唔使註冊。注意：每次重開網址都會變，而且你部 Mac 要開住。所以呢個方法只適合 demo。

---

## 第二階段：Oracle 免費雲伺服器（24 小時）

### 5. 開 Oracle 帳戶同伺服器

1. 去 oracle.com/cloud/free 註冊。佢會要信用卡做身份驗證，但 Always Free 資源唔會收錢。
2. 開一部 VM：Image 揀 **Ubuntu**，Shape 揀 **Ampere A1**，設定 **2 OCPU、12 GB RAM**（免費上限）。
3. 喺 Networking 開放 port **80** 同 **443**。

### 6. 設定網址

喺 Spaceship 嘅 DNS 加一條紀錄：

- 類型 `A`
- 名稱 `chat`
- 數值：Oracle 伺服器嘅 Public IP

之後你個聊天伺服器就係 `https://chat.jamesquantai.com`。

### 7. 伺服器上面安裝（一個 script 搞掂）

喺 Oracle 個 VM 頁面撳「Connect」或者用 `ssh ubuntu@<Public IP>` 登入，然後貼：

```bash
curl -fsSL https://raw.githubusercontent.com/jamesaycheese/jamesaycheese.github.io/offline-rag-chatbot/chatbot-server/deploy/setup-server.sh -o setup.sh
bash setup.sh chat.jamesquantai.com
```

佢會自動做晒以下嘢，大約 10 至 15 分鐘：
- 裝 Ollama 同模型（`llama3.2:1b`，因為伺服器得 2 核 CPU）
- 裝聊天伺服器，設定好開機自動行
- 用 Caddy 整 HTTPS
- 打開伺服器防火牆嘅 80 同 443 port

最後佢會印出你嘅 `ADMIN_TOKEN`，抄低佢，第 8 步要用。

### 8. 連接網站同自動更新

1. 喺 `js/chatbot.js` 將 `DEFAULT_ENDPOINT` 改做 `https://chat.jamesquantai.com`。
2. 去 GitHub repo，揀 Settings → Secrets and variables → Actions，加兩個 secret：
   - `CHATBOT_URL` = `https://chat.jamesquantai.com`
   - `CHATBOT_ADMIN_TOKEN` = 你 `.env` 入面嘅 `ADMIN_TOKEN`

之後你每次更新網站，聊天機械人都會喺幾分鐘內學識新內容。

---

## 要老實知道嘅嘢

- **速度：** Mac 每個答案大約幾秒；Oracle 免費機（2 核 CPU）大約要 15 至 30 秒先答完。
- **Oracle 收機：** 如果部機連續 7 日好閒（CPU、網絡、記憶體都低過 20%），Oracle 有權收返。要留意佢嘅電郵通知。
- **答錯：** 細模型有時會答得唔準確，所以聊天框下面已經寫咗「may be imperfect」。
