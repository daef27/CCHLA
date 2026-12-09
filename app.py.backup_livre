from flask import Flask, jsonify, render_template_string, request
import sqlite3
import os
import hashlib
import hmac
import secrets
import json
import base64
import time


app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "db.sqlite3")

HTML = """
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Dicionário de Libras - UFRN</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            background: #f2f5f9;
            color: #17345c;
        }
        header {
            background: #004494;
            color: white;
            padding: 25px;
            text-align: center;
        }
        main {
            max-width: 1000px;
            margin: 25px auto;
            padding: 15px;
        }
        input {
            width: 100%;
            padding: 14px;
            box-sizing: border-box;
            font-size: 17px;
            border: 1px solid #aaa;
            border-radius: 8px;
        }
        .sinal {
            background: white;
            padding: 18px;
            margin: 12px 0;
            border-radius: 8px;
            box-shadow: 0 2px 6px #ddd;
        }
    </style>
</head>
<body>
<header>
    <h1>Dicionário de Libras - UFRN</h1>
    <p>Consulta de sinais em Língua Brasileira de Sinais</p>
</header>
<main>
    <h2>Pesquisar sinais</h2>
    <input id="busca" placeholder="Digite o nome do sinal...">
    <div id="lista">Carregando sinais...</div>
</main>
<script>
let sinais = [];

async function carregar() {
    const resposta = await fetch('/api/sinais');
    sinais = await resposta.json();
    mostrar(sinais);
}

function mostrar(lista) {
    const area = document.getElementById('lista');
    area.innerHTML = '';

    if (!lista.length) {
        area.textContent = 'Nenhum sinal cadastrado.';
        return;
    }

    lista.forEach(s => {
        const item = document.createElement('div');
        item.className = 'sinal';

        const nome = document.createElement('h3');
        nome.textContent = s.nome || '';

        const descricao = document.createElement('p');
        descricao.textContent = s.descricao || '';

        const categoria = document.createElement('p');
        categoria.textContent = 'Categoria: ' + (s.categoria || 'Não informada');

        item.append(nome, descricao, categoria);
        area.appendChild(item);
    });
}

document.getElementById('busca').addEventListener('input', e => {
    const termo = e.target.value.toLowerCase();
    mostrar(sinais.filter(s => (s.nome || '').toLowerCase().includes(termo)));
});

carregar().catch(() => {
    document.getElementById('lista').textContent =
        'Erro ao carregar os sinais.';
});
</script>
</body>
</html>
"""

@app.route("/")
def inicio():
    return render_template_string(HTML)

@app.route("/api/sinais")
def listar_sinais():
    conexao = sqlite3.connect(DB_PATH)
    conexao.row_factory = sqlite3.Row
    sinais = conexao.execute(
        "SELECT * FROM sinais ORDER BY nome"
    ).fetchall()
    conexao.close()
    return jsonify([dict(s) for s in sinais])



# ===== AUTENTICACAO ADMINISTRATIVA =====

TOKEN_SECRET_FILE = os.path.join(BASE_DIR, ".admin_session_secret")

def get_token_secret():
    if not os.path.exists(TOKEN_SECRET_FILE):
        with open(TOKEN_SECRET_FILE, "w") as f:
            f.write(secrets.token_hex(32))
        os.chmod(TOKEN_SECRET_FILE, 0o600)
    with open(TOKEN_SECRET_FILE) as f:
        return f.read().strip()

def admin_db():
    con = sqlite3.connect(DB_PATH, timeout=15)
    con.execute("""
        CREATE TABLE IF NOT EXISTS admin_config (
            id INTEGER PRIMARY KEY,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL
        )
    """)
    return con

def admin_configured():
    if os.environ.get("ADMIN_PASSCODE", "").strip():
        return True, True
    con = admin_db()
    row = con.execute(
        "SELECT id FROM admin_config WHERE id=1"
    ).fetchone()
    con.close()
    return bool(row), False

def verify_admin_password(password):
    env_password = os.environ.get("ADMIN_PASSCODE", "").strip()
    if env_password:
        return hmac.compare_digest(password, env_password)

    con = admin_db()
    row = con.execute(
        "SELECT password_hash, salt FROM admin_config WHERE id=1"
    ).fetchone()
    con.close()

    if not row:
        return False

    candidate = hashlib.scrypt(
        password.encode("utf-8"),
        salt=row[1].encode("utf-8"),
        n=16384, r=8, p=1, dklen=64
    ).hex()

    return hmac.compare_digest(candidate, row[0])

def issue_admin_token():
    payload = {
        "role": "admin",
        "exp": int(time.time() * 1000) + 12 * 60 * 60 * 1000,
        "nonce": secrets.token_hex(8)
    }
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()
    ).decode().rstrip("=")

    signature = hmac.new(
        get_token_secret().encode(),
        encoded.encode(),
        hashlib.sha256
    ).digest()

    sig = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return encoded + "." + sig

def verify_admin_token():
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return False

    try:
        encoded, signature = header[7:].strip().split(".", 1)
        expected = hmac.new(
            get_token_secret().encode(),
            encoded.encode(),
            hashlib.sha256
        ).digest()
        expected_sig = base64.urlsafe_b64encode(expected).decode().rstrip("=")

        if not hmac.compare_digest(signature, expected_sig):
            return False

        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
        return payload.get("role") == "admin" and payload.get("exp", 0) > int(time.time() * 1000)
    except Exception:
        return False

@app.get("/api/admin/status")
def admin_status():
    configured, env_managed = admin_configured()
    return jsonify({
        "configured": configured,
        "envManaged": env_managed,
        "authenticated": verify_admin_token()
    })

@app.post("/api/admin/bootstrap")
def admin_bootstrap():
    if os.environ.get("ADMIN_PASSCODE", "").strip():
        return jsonify({"error": "A senha é gerenciada pelas configurações do servidor."}), 409

    data = request.get_json(silent=True) or {}
    password = data.get("password", "")

    if not isinstance(password, str) or len(password) < 6:
        return jsonify({"error": "Defina uma senha administrativa com pelo menos 6 caracteres."}), 400

    con = admin_db()
    salt = secrets.token_hex(16)
    password_hash = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384, r=8, p=1, dklen=64
    ).hex()

    try:
        con.execute(
            "INSERT INTO admin_config (id, password_hash, salt) VALUES (1, ?, ?)",
            (password_hash, salt)
        )
        con.commit()
    except sqlite3.IntegrityError:
        con.close()
        return jsonify({"error": "A senha administrativa já foi configurada. Utilize o login."}), 409

    con.close()
    return jsonify({"token": issue_admin_token()}), 201

@app.post("/api/admin/login")
def admin_login():
    configured, _ = admin_configured()
    if not configured:
        return jsonify({"error": "Nenhuma senha administrativa configurada ainda."}), 400

    data = request.get_json(silent=True) or {}
    password = data.get("password", "")

    if not isinstance(password, str) or not verify_admin_password(password):
        return jsonify({"error": "Senha administrativa incorreta."}), 401

    return jsonify({"token": issue_admin_token()})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080, debug=False)
