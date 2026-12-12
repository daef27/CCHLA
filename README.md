# CCHLA

Aplicação web do Dicionário de Libras da UFRN, com painel administrativo.

## Executar localmente

Requer Node.js, npm e Python 3.10+.

```bash
npm install
python -m pip install -r requirements.txt
```

Inicie o backend Flask em um terminal:

```bash
python app.py
```

Em outro terminal, compile os arquivos do frontend e inicie o Worker:

```bash
npm run build
npm run dev
```

O Worker serve o frontend na porta `8080` e encaminha `/api/*` e `/media/*` para o Flask em `http://127.0.0.1:8081`.
Crie `.dev.vars` a partir do exemplo se o proxy local ainda não estiver configurado:

```bash
cp .dev.vars.example .dev.vars
```

## Acessar a aplicação

- No Codespaces, abra a URL encaminhada para a porta `8080` na aba **Ports**. Ela terá o formato `https://<codespace>-8080.app.github.dev/`.
- Fora do Codespaces, acesse http://localhost:8080/.
- API Flask interna: http://localhost:8081/

Para produção no Cloudflare, configure o secret `BACKEND_URL` com a URL pública do serviço Flask:

```bash
npx wrangler secret put BACKEND_URL
```
