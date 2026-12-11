#!/usr/bin/env bash
# One-shot setup for an Ubuntu server (e.g. the Oracle Always Free VM).
# Installs Ollama + models, the chatbot server, HTTPS (Caddy), and starts
# everything as services that restart on reboot.
#
# Usage, on the server:
#   curl -fsSL https://raw.githubusercontent.com/jamesaycheese/jamesaycheese.github.io/offline-rag-chatbot/chatbot-server/deploy/setup-server.sh -o setup.sh
#   bash setup.sh chat.jamesquantai.com
#
# Safe to run again: it updates the code and keeps your existing .env.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive   # no install prompts

DOMAIN="${1:?Give the chatbot domain, e.g. bash setup.sh chat.jamesquantai.com}"
REPO="https://github.com/jamesaycheese/jamesaycheese.github.io.git"
DIR="$HOME/site-chatbot"
CHAT_MODEL="${CHAT_MODEL:-llama3.2:1b}"   # 1B fits a 2-core CPU; use 3b on bigger machines

echo "==> 1/6 System packages"
sudo apt-get update -y
sudo apt-get install -y git python3-venv curl debian-keyring debian-archive-keyring apt-transport-https gnupg iptables-persistent

echo "==> 2/6 Ollama and models"
if ! command -v ollama >/dev/null; then curl -fsSL https://ollama.com/install.sh | sh; fi
ollama pull "$CHAT_MODEL"
ollama pull nomic-embed-text

echo "==> 3/6 Chatbot code"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone "$REPO" "$DIR"
  # Use the chatbot branch until it is merged into main.
  if git -C "$DIR" ls-remote --exit-code --heads origin offline-rag-chatbot >/dev/null; then
    git -C "$DIR" checkout offline-rag-chatbot
  fi
fi
cd "$DIR/chatbot-server"
python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt

if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s/^ADMIN_TOKEN=.*/ADMIN_TOKEN=$(openssl rand -hex 24)/" .env
  sed -i "s/^CHAT_MODEL=.*/CHAT_MODEL=$CHAT_MODEL/" .env
  sed -i "s/^CLIENT_IP_HEADER=.*/CLIENT_IP_HEADER=X-Forwarded-For/" .env
  echo "TOP_K=4" >> .env   # fewer chunks = shorter prompt = faster answers on a small CPU
fi

echo "==> 4/6 Chatbot service"
sed -e "s#/home/ubuntu#$HOME#g" -e "s#^User=.*#User=$USER#" deploy/chatbot.service | sudo tee /etc/systemd/system/chatbot.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now chatbot
sudo systemctl restart chatbot

echo "==> 5/6 HTTPS with Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y && sudo apt-get install -y caddy
fi
sed "s/chat.jamesquantai.com/$DOMAIN/" deploy/Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl reload caddy || sudo systemctl restart caddy

echo "==> 6/6 Open ports 80 and 443 in the server's own firewall"
# Oracle's Ubuntu images block these by default, even after you open them in the cloud console.
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p tcp --dport "$port" -j ACCEPT
done
sudo netfilter-persistent save

echo
echo "Done. The first index build runs in the background (a few minutes on a small CPU)."
echo "Check:   curl https://$DOMAIN/health"
echo "Your ADMIN_TOKEN (needed for the GitHub secret CHATBOT_ADMIN_TOKEN):"
grep '^ADMIN_TOKEN=' .env | cut -d= -f2
