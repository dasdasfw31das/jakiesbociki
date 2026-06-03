# CloudBot MC — Panel Botów Minecraft

Panel do zarządzania botami AFK Minecraft działający 24/7 w chmurze na Railway.

## Funkcje
- Boty AFK działające 24/7 (nawet po zamknięciu przeglądarki)
- Anti-AFK: losowe ruchy, skakanie, kucanie, obroty głowy
- Auto-reconnect po kicku / rozłączeniu
- Wiadomości powitalne i po zmianie świata
- Chat z botem w czasie rzeczywistym (Socket.IO)
- Konsola z logami wszystkich botów
- Obsługa kont offline i Microsoft (premium)
- Proxy SOCKS5 per bot

---

## Deploy na Railway

### Metoda 1 — GitHub (zalecana)

1. **Wgraj projekt na GitHub:**
   ```bash
   git init
   git add .
   git commit -m "init"
   git remote add origin https://github.com/TWOJ_NICK/cloudbot-mc.git
   git push -u origin main
   ```

2. **Zaloguj się na [railway.app](https://railway.app)** i kliknij **New Project**

3. Wybierz **Deploy from GitHub repo** → wybierz swoje repo

4. Railway automatycznie wykryje Node.js i uruchomi projekt

5. W zakładce **Settings → Networking** kliknij **Generate Domain** aby dostać publiczny URL

6. Gotowe! Panel działa pod wygenerowanym adresem.

### Metoda 2 — Railway CLI

```bash
npm install -g @railway/cli
railway login
railway init
railway up
railway domain
```

---

## Lokalny test przed deploym

```bash
npm install
npm start
# Otwórz http://localhost:3000
```

---

## Uwagi

- Boty offline działają od razu (bez logowania)
- Boty Microsoft wymagają autoryzacji przez Microsoft OAuth — pojawi się link w logach
- Railway Free Tier: 500h/miesiąc — wystarczy na ~2-3 boty 24/7
- Dla większej liczby botów: Railway Hobby Plan ($5/miesiąc)
