import sqlite3
import os
import hashlib
import secrets
import getpass

DB_PATH = os.path.join(os.path.dirname(__file__), "db.sqlite3")

senha = getpass.getpass("Digite a primeira senha (mínimo 6 caracteres): ")
if len(senha) < 6:
    print("ERRO: a senha precisa ter pelo menos 6 caracteres.")
    raise SystemExit(1)

confirmacao = getpass.getpass("Confirme a senha: ")
if senha != confirmacao:
    print("ERRO: as senhas não conferem.")
    raise SystemExit(1)

con = sqlite3.connect(DB_PATH)
try:
    con.execute("""
        CREATE TABLE IF NOT EXISTS admin_config (
            id INTEGER PRIMARY KEY,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL
        )
    """)

    existente = con.execute(
        "SELECT id FROM admin_config WHERE id = 1"
    ).fetchone()

    if existente:
        print("A senha administrativa já foi configurada.")
        print("Use a opção de login do painel.")
    else:
        salt = secrets.token_hex(16)
        password_hash = hashlib.scrypt(
            senha.encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64
        ).hex()

        con.execute(
            "INSERT INTO admin_config (id, password_hash, salt) VALUES (1, ?, ?)",
            (password_hash, salt)
        )
        con.commit()
        print("Primeira senha administrativa cadastrada com sucesso!")
finally:
    con.close()
