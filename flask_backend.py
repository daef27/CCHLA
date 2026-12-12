import base64
import binascii
import csv
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import sqlite3
import time
import threading
import unicodedata
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

from flask import Flask, abort, g, jsonify, request, send_file, send_from_directory
from werkzeug.utils import secure_filename


ROOT_DIR = Path(__file__).resolve().parent
DEFAULT_PRESENTER_IMAGE = "/src/assets/images/hero_libras_presenter_1796438831052.jpg"
DEFAULT_BANNER_VIDEO = "/media/videos/amor.mp4"
DEFAULT_SITE_LOGO = "/favicon.ico"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".jfif", ".png", ".webp", ".gif", ".avif"}
VIDEO_EXTENSIONS = {".mp4", ".webm"}
TOKEN_TTL_MS = 12 * 60 * 60 * 1000


def json_body():
    body = request.get_json(silent=True)
    return body if isinstance(body, dict) else {}


def extract_initial_letter(name):
    normalized = unicodedata.normalize("NFD", name.strip())
    normalized = "".join(char for char in normalized if unicodedata.category(char) != "Mn").upper()
    match = re.search(r"[A-Z]", normalized)
    return match.group(0) if match else "A"


def extract_handshapes(value):
    if not value:
        return []
    raw = value.strip()
    found = set()

    direct = re.match(r"^(?:CM[\s:-]*)?([A-Z])$", raw)
    if direct:
        found.add(direct.group(1))

    context = re.compile(
        r"(?:[Ee]m|[Cc]onfigura[çc][ãa]o(?:\s+em)?|[Ll]etra|CM)\s+([A-Z])(?![a-zA-ZÀ-ÿ])"
    )
    found.update(match.group(1) for match in context.finditer(raw))

    spelling = re.compile(r"\b([A-Z](?:-[A-Z])+)\b")
    for match in spelling.finditer(raw):
        found.update(part for part in match.group(1).split("-") if re.fullmatch(r"[A-Z]", part))

    if re.search(r"m[ãa]os?\s+(?:planas?|abertas?)|configura[çc][ãa]o\s+5|\bem\s+5\b", raw, re.I):
        found.add("Aberta")
    elif not found and re.search(r"palma\s+aberta", raw, re.I):
        found.add("Aberta")
    if re.search(r"\bgarra\b", raw, re.I):
        found.add("Garra")
    if re.search(r"\bpin[çc]a\b", raw, re.I):
        found.add("Pinça")
    if re.search(r"\bdedo\s+m[ée]dio\b", raw, re.I):
        found.add("Dedo Médio")
    return list(found)


def create_app(database_path=None, data_dir=None, initialize=True):
    app = Flask(__name__)
    root = Path(data_dir or os.environ.get("APP_DATA_DIR") or ROOT_DIR).resolve()
    root.mkdir(parents=True, exist_ok=True)
    database = Path(database_path).resolve() if database_path else root / "db.sqlite3"
    database.parent.mkdir(parents=True, exist_ok=True)
    app.config.update(
        DATABASE=str(database),
        DATA_DIR=str(root),
        MEDIA_IMAGES_DIR=str(root / "media" / "images"),
        MEDIA_VIDEOS_DIR=str(root / "media" / "videos"),
        MAX_CONTENT_LENGTH=50 * 1024 * 1024,
        JSON_AS_ASCII=False,
    )
    Path(app.config["MEDIA_IMAGES_DIR"]).mkdir(parents=True, exist_ok=True)
    Path(app.config["MEDIA_VIDEOS_DIR"]).mkdir(parents=True, exist_ok=True)

    def connect_db():
        connection = sqlite3.connect(app.config["DATABASE"], timeout=15)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def get_db():
        if "db" not in g:
            g.db = connect_db()
        return g.db

    @app.teardown_appcontext
    def close_db(_error=None):
        connection = g.pop("db", None)
        if connection is not None:
            connection.close()

    def init_db():
        db = connect_db()
        db.executescript(
            """
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS sinais (
              id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, letra_inicial TEXT NOT NULL,
              descricao TEXT NOT NULL, categoria TEXT NOT NULL, video_arquivo TEXT, video_url TEXT,
              imagem_thumb TEXT, configuracao_mao TEXT, ponto_articulacao TEXT, movimento TEXT,
              data_cadastro TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_sinais_letra ON sinais(letra_inicial);
            CREATE INDEX IF NOT EXISTS idx_sinais_nome ON sinais(nome);
            CREATE TABLE IF NOT EXISTS admin_config (
              id INTEGER PRIMARY KEY CHECK (id = 1), password_hash TEXT NOT NULL, salt TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS banner_config (
              id INTEGER PRIMARY KEY CHECK (id = 1), presenter_image TEXT, presenter_video TEXT,
              presenter_video_url TEXT, show_presenter INTEGER NOT NULL DEFAULT 1,
              show_emblem INTEGER NOT NULL DEFAULT 1, emblem_title TEXT NOT NULL DEFAULT 'LIBRAS',
              emblem_subtitle TEXT NOT NULL DEFAULT 'Uma língua, uma ponte para inclusão.',
              site_logo TEXT, show_logo INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS avaliacoes (
              id INTEGER PRIMARY KEY AUTOINCREMENT, sinal_id INTEGER NOT NULL,
              autor TEXT NOT NULL DEFAULT 'Visitante', nota INTEGER NOT NULL CHECK(nota BETWEEN 1 AND 5),
              comentario TEXT, data_avaliacao TEXT NOT NULL DEFAULT (datetime('now')),
              FOREIGN KEY (sinal_id) REFERENCES sinais(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_avaliacoes_sinal_id ON avaliacoes(sinal_id);
            CREATE TABLE IF NOT EXISTS visitas (
              id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT NOT NULL,
              estado TEXT NOT NULL DEFAULT 'Não identificado', cidade TEXT,
              pais TEXT NOT NULL DEFAULT 'BR', dispositivo TEXT NOT NULL DEFAULT 'Computador',
              navegador TEXT NOT NULL DEFAULT 'Navegador', sistema TEXT NOT NULL DEFAULT 'Sistema',
              idioma TEXT NOT NULL DEFAULT 'pt-BR', fuso_horario TEXT,
              modo_acesso TEXT NOT NULL DEFAULT 'Site Web', data_acesso TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE TABLE IF NOT EXISTS cm_imagens (
              cm_key TEXT PRIMARY KEY, imagem_path TEXT NOT NULL,
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            CREATE INDEX IF NOT EXISTS idx_visitas_data ON visitas(data_acesso);
            CREATE INDEX IF NOT EXISTS idx_visitas_estado ON visitas(estado);
            CREATE INDEX IF NOT EXISTS idx_visitas_visitor ON visitas(visitor_id);
            """
        )
        original_banner_columns = {row["name"] for row in db.execute("PRAGMA table_info(banner_config)")}
        migrations = {
            "sinais": {"imagem_cm": "TEXT"},
            "admin_config": {"username": "TEXT NOT NULL DEFAULT 'admin'"},
            "visitas": {
                "navegador": "TEXT NOT NULL DEFAULT 'Navegador'",
                "sistema": "TEXT NOT NULL DEFAULT 'Sistema'",
                "idioma": "TEXT NOT NULL DEFAULT 'pt-BR'",
                "fuso_horario": "TEXT",
            },
            "banner_config": {
                "presenter_video": "TEXT",
                "presenter_video_url": "TEXT",
                "site_logo": "TEXT",
                "show_logo": "INTEGER NOT NULL DEFAULT 1",
            },
        }
        for table, columns in migrations.items():
            existing = {row["name"] for row in db.execute(f"PRAGMA table_info({table})")}
            for name, definition in columns.items():
                if name not in existing:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")

        if "presenter_video" not in original_banner_columns:
            db.execute(
                "UPDATE banner_config SET presenter_image=NULL, presenter_video=?, show_presenter=1 WHERE id=1",
                (DEFAULT_BANNER_VIDEO,),
            )
        if "site_logo" not in original_banner_columns:
            db.execute("UPDATE banner_config SET site_logo=?, show_logo=1 WHERE id=1", (DEFAULT_SITE_LOGO,))
        db.execute(
            """INSERT OR IGNORE INTO banner_config
               (id, presenter_image, presenter_video, presenter_video_url, show_presenter,
                show_emblem, emblem_title, emblem_subtitle, site_logo, show_logo)
               VALUES (1, NULL, ?, NULL, 1, 1, 'LIBRAS',
                       'Uma língua, uma ponte para inclusão.', ?, 1)""",
            (DEFAULT_BANNER_VIDEO, DEFAULT_SITE_LOGO),
        )
        seed_database(db)
        db.commit()
        db.close()

    def seed_database(db):
        marker = db.execute("SELECT value FROM app_meta WHERE key='initial_seed_done'").fetchone()
        if marker and marker["value"] == "1":
            return
        if db.execute("SELECT COUNT(*) FROM sinais").fetchone()[0]:
            db.execute("INSERT OR REPLACE INTO app_meta(key,value) VALUES('initial_seed_done','1')")
            return
        csv_path = ROOT_DIR / "dados" / "sinais.csv"
        if csv_path.is_file():
            with csv_path.open(encoding="utf-8-sig", newline="") as source:
                for row in csv.DictReader(source, delimiter=";"):
                    name = (row.get("Nome") or "").strip()
                    if not name:
                        continue
                    db.execute(
                        """INSERT OR IGNORE INTO sinais
                           (id,nome,letra_inicial,categoria,descricao,configuracao_mao,
                            ponto_articulacao,movimento,video_arquivo,video_url,imagem_cm,data_cadastro)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
                        (
                            int(row["ID"]) if row.get("ID", "").isdigit() else None,
                            name,
                            row.get("Letra Inicial") or extract_initial_letter(name),
                            row.get("Categoria") or "",
                            row.get("Descricao") or "",
                            row.get("Configuracao de Mao (CM)") or None,
                            row.get("Ponto de Articulacao") or None,
                            row.get("Movimento") or None,
                            row.get("Video Arquivo") or None,
                            row.get("Video URL") or None,
                            row.get("Imagem CM") or None,
                            row.get("Data Cadastro") or datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                        ),
                    )
        db.execute("INSERT OR REPLACE INTO app_meta(key,value) VALUES('initial_seed_done','1')")

    initialized = False
    init_lock = threading.Lock()

    def ensure_initialized():
        nonlocal initialized
        if initialized:
            return
        with init_lock:
            if not initialized:
                init_db()
                initialized = True

    @app.before_request
    def initialize_database():
        ensure_initialized()

    if initialize:
        ensure_initialized()

    def get_cm_images():
        return {
            row["cm_key"]: row["imagem_path"]
            for row in get_db().execute("SELECT cm_key, imagem_path FROM cm_imagens")
        }

    def ensure_banner():
        row = get_db().execute("SELECT * FROM banner_config WHERE id=1").fetchone()
        if row is None:
            get_db().execute(
                """INSERT INTO banner_config
                   (id,presenter_video,site_logo) VALUES (1,?,?)""",
                (DEFAULT_BANNER_VIDEO, DEFAULT_SITE_LOGO),
            )
            get_db().commit()
            row = get_db().execute("SELECT * FROM banner_config WHERE id=1").fetchone()
        return dict(row)

    def banner_payload(row):
        return {
            "presenter_video": row["presenter_video"],
            "presenter_video_url": row["presenter_video_url"],
            "show_presenter": bool(row["show_presenter"]),
            "show_emblem": bool(row["show_emblem"]),
            "emblem_title": row["emblem_title"],
            "emblem_subtitle": row["emblem_subtitle"],
            "site_logo": row["site_logo"],
            "show_logo": bool(row["show_logo"]),
        }

    def validate_http_url(value):
        if not isinstance(value, str):
            return None
        value = value.strip()
        parsed = urlparse(value)
        return value if parsed.scheme in {"http", "https"} and parsed.netloc else None

    def validate_video_path(value):
        if not isinstance(value, str) or not value.startswith("/media/videos/"):
            return None
        filename = Path(value).name
        if not re.fullmatch(r"[A-Za-z0-9._-]+\.(?:mp4|webm)", filename, re.I):
            return None
        return f"/media/videos/{filename}"

    def validate_image_path(value):
        if value is None:
            return None
        if not isinstance(value, str) or not value.strip():
            return None
        value = value.strip()
        if value in {DEFAULT_PRESENTER_IMAGE, DEFAULT_SITE_LOGO}:
            return value
        if value.startswith("/media/images/"):
            filename = Path(value).name
            if re.fullmatch(r"[A-Za-z0-9._-]+\.(?:jpg|jpeg|jfif|png|webp|gif|avif)", filename, re.I):
                return f"/media/images/{filename}"
            return None
        return validate_http_url(value)

    def delete_owned_video(path):
        valid = validate_video_path(path)
        if not valid:
            return
        db = get_db()
        used = db.execute("SELECT COUNT(*) FROM sinais WHERE video_arquivo=?", (valid,)).fetchone()[0]
        banner = db.execute("SELECT presenter_video FROM banner_config WHERE id=1").fetchone()
        if used == 0 and (banner is None or banner["presenter_video"] != valid):
            (Path(app.config["MEDIA_VIDEOS_DIR"]) / Path(valid).name).unlink(missing_ok=True)

    def delete_owned_image(path):
        if not isinstance(path, str) or not path.startswith("/media/images/"):
            return
        db = get_db()
        used = db.execute("SELECT COUNT(*) FROM sinais WHERE imagem_cm=?", (path,)).fetchone()[0]
        used += db.execute("SELECT COUNT(*) FROM cm_imagens WHERE imagem_path=?", (path,)).fetchone()[0]
        used += db.execute(
            "SELECT COUNT(*) FROM banner_config WHERE site_logo=? OR presenter_image=?", (path, path)
        ).fetchone()[0]
        if not used:
            (Path(app.config["MEDIA_IMAGES_DIR"]) / Path(path).name).unlink(missing_ok=True)

    def token_secret():
        configured = os.environ.get("ADMIN_SESSION_SECRET", "")
        if configured:
            return configured.encode()
        secret_file = Path(app.config["DATA_DIR"]) / ".admin_session_secret"
        if not secret_file.exists():
            secret_file.write_text(secrets.token_hex(32), encoding="utf-8")
            secret_file.chmod(0o600)
        return secret_file.read_bytes().strip()

    def saved_admin_config():
        return get_db().execute(
            "SELECT id, username, password_hash, salt FROM admin_config WHERE id=1"
        ).fetchone()

    def admin_status():
        env_password = os.environ.get("ADMIN_PASSCODE", "").strip()
        return bool(env_password or saved_admin_config()), bool(env_password)

    def issue_admin_token():
        payload = {
            "role": "admin",
            "exp": int(time.time() * 1000) + TOKEN_TTL_MS,
            "nonce": secrets.token_hex(8),
        }
        encoded = base64.urlsafe_b64encode(
            json.dumps(payload, separators=(",", ":")).encode()
        ).decode().rstrip("=")
        signature = hmac.new(token_secret(), encoded.encode(), hashlib.sha256).digest()
        return encoded + "." + base64.urlsafe_b64encode(signature).decode().rstrip("=")

    def verify_admin_token():
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return False
        try:
            encoded, signature = header[7:].strip().split(".", 1)
            expected = hmac.new(token_secret(), encoded.encode(), hashlib.sha256).digest()
            supplied = base64.urlsafe_b64decode(signature + "=" * (-len(signature) % 4))
            if not hmac.compare_digest(supplied, expected):
                return False
            payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
            return payload.get("role") == "admin" and payload.get("exp", 0) > int(time.time() * 1000)
        except (ValueError, TypeError, json.JSONDecodeError, binascii.Error):
            return False

    def require_admin():
        if not verify_admin_token():
            return jsonify({"error": "Acesso administrativo não autorizado. Faça login para continuar."}), 401
        return None

    def verify_admin_credentials(username, password):
        env_password = os.environ.get("ADMIN_PASSCODE", "").strip()
        normalized = username.strip().lower()
        if env_password:
            configured_username = os.environ.get("ADMIN_USERNAME", "admin").strip().lower() or "admin"
            return normalized == configured_username and hmac.compare_digest(password, env_password)
        saved = saved_admin_config()
        if not saved or normalized != saved["username"]:
            return False
        candidate = hashlib.scrypt(
            password.encode(), salt=saved["salt"].encode(), n=16384, r=8, p=1, dklen=64
        ).hex()
        return hmac.compare_digest(candidate, saved["password_hash"])

    def with_sign_rating(row):
        return dict(row)

    @app.get("/healthz")
    def health():
        return jsonify({"status": "ok"})

    @app.get("/")
    def index():
        frontend = Path(ROOT_DIR / "dist" / "client")
        if (frontend / "index.html").is_file():
            return send_from_directory(frontend, "index.html")
        return jsonify({"status": "ok", "service": "CCHLA Flask API"})

    @app.get("/api/cm-imagens")
    def list_cm_images():
        return jsonify({"cmImages": get_cm_images()})

    @app.put("/api/cm-imagens/<path:cm_key>")
    def update_cm_image(cm_key):
        denied = require_admin()
        if denied:
            return denied
        key = unquote(cm_key).strip()
        if not key or len(key) > 30 or not re.fullmatch(r"[a-zA-Z0-9À-ÿ _-]+", key):
            return jsonify({"error": "Identificador de Configuração de Mão (CM) inválido."}), 400
        image_path = validate_image_path(json_body().get("imagem_path"))
        if not image_path:
            return jsonify({"error": "Imagem de CM inválida. Envie uma imagem ou informe URL válida."}), 400
        db = get_db()
        previous = db.execute("SELECT imagem_path FROM cm_imagens WHERE cm_key=?", (key,)).fetchone()
        db.execute(
            """INSERT INTO cm_imagens(cm_key,imagem_path,updated_at) VALUES(?,?,datetime('now'))
               ON CONFLICT(cm_key) DO UPDATE SET imagem_path=excluded.imagem_path,updated_at=datetime('now')""",
            (key, image_path),
        )
        db.commit()
        if previous and previous["imagem_path"] != image_path:
            delete_owned_image(previous["imagem_path"])
        return jsonify({"cmImages": get_cm_images()})

    @app.delete("/api/cm-imagens/<path:cm_key>")
    def delete_cm_image(cm_key):
        denied = require_admin()
        if denied:
            return denied
        key = unquote(cm_key).strip()
        db = get_db()
        previous = db.execute("SELECT imagem_path FROM cm_imagens WHERE cm_key=?", (key,)).fetchone()
        db.execute("DELETE FROM cm_imagens WHERE cm_key=?", (key,))
        db.commit()
        if previous:
            delete_owned_image(previous["imagem_path"])
        return jsonify({"cmImages": get_cm_images()})

    @app.get("/api/banner")
    def get_banner():
        return jsonify({"banner": banner_payload(ensure_banner())})

    @app.put("/api/banner")
    def update_banner():
        denied = require_admin()
        if denied:
            return denied
        body = json_body()
        current = ensure_banner()
        video = current["presenter_video"]
        if "presenter_video" in body:
            video = validate_video_path(body["presenter_video"]) if body["presenter_video"] else None
            if body["presenter_video"] and not video:
                return jsonify({"error": "Caminho do vídeo do banner inválido."}), 400
        video_url = current["presenter_video_url"]
        if "presenter_video_url" in body:
            raw_url = body["presenter_video_url"].strip() if isinstance(body["presenter_video_url"], str) else ""
            video_url = validate_http_url(raw_url) if raw_url else None
            if raw_url and not video_url:
                return jsonify({"error": "O link do vídeo do banner deve começar com http:// ou https://."}), 400
        logo = current["site_logo"]
        if "site_logo" in body:
            logo = validate_image_path(body["site_logo"]) if body["site_logo"] else None
            if body["site_logo"] and not logo:
                return jsonify({"error": "Caminho ou URL do logotipo inválido."}), 400
        show_presenter = int(body["show_presenter"]) if isinstance(body.get("show_presenter"), bool) else current["show_presenter"]
        show_emblem = int(body["show_emblem"]) if isinstance(body.get("show_emblem"), bool) else current["show_emblem"]
        show_logo = int(body["show_logo"]) if isinstance(body.get("show_logo"), bool) else current["show_logo"]
        title = body.get("emblem_title", current["emblem_title"])
        subtitle = body.get("emblem_subtitle", current["emblem_subtitle"])
        title = title.strip()[:60] or "LIBRAS" if isinstance(title, str) else current["emblem_title"]
        subtitle = subtitle.strip()[:160] if isinstance(subtitle, str) else current["emblem_subtitle"]
        db = get_db()
        db.execute(
            """UPDATE banner_config SET presenter_image=NULL,presenter_video=?,presenter_video_url=?,
               show_presenter=?,show_emblem=?,emblem_title=?,emblem_subtitle=?,site_logo=?,show_logo=? WHERE id=1""",
            (video, video_url, show_presenter, show_emblem, title, subtitle, logo, show_logo),
        )
        db.commit()
        if current["presenter_video"] and current["presenter_video"] != video:
            delete_owned_video(current["presenter_video"])
        if current["presenter_image"]:
            delete_owned_image(current["presenter_image"])
        if current["site_logo"] and current["site_logo"] != logo:
            delete_owned_image(current["site_logo"])
        return jsonify({"banner": banner_payload(ensure_banner())})

    @app.get("/api/sinais")
    def list_signs():
        letter = request.args.get("letra", "").strip().upper()
        query = request.args.get("q", "").strip()
        category = request.args.get("categoria", "").strip()
        cm = request.args.get("cm", "").strip()
        clauses, params = [], []
        if re.fullmatch(r"[A-Z]", letter):
            clauses.append("s.letra_inicial=?")
            params.append(letter)
        if query:
            clauses.append(
                "(LOWER(s.nome) LIKE LOWER(?) OR LOWER(s.descricao) LIKE LOWER(?) "
                "OR LOWER(COALESCE(s.configuracao_mao,'')) LIKE LOWER(?))"
            )
            params.extend([f"%{query}%"] * 3)
        if category and category != "Todas":
            clauses.append("s.categoria=?")
            params.append(category)
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        rows = get_db().execute(
            f"""SELECT s.*,ROUND(AVG(a.nota),1) AS media_nota,COUNT(a.id) AS total_avaliacoes
                FROM sinais s LEFT JOIN avaliacoes a ON a.sinal_id=s.id{where}
                GROUP BY s.id ORDER BY s.id ASC""",
            params,
        ).fetchall()
        if cm:
            cm_images = get_cm_images()
            mapped_image = next((image for key, image in cm_images.items() if key.lower() == cm.lower()), None)
            rows = [
                row for row in rows
                if (mapped_image and row["imagem_cm"] == mapped_image)
                or any(code.lower() == cm.lower() for code in extract_handshapes(row["configuracao_mao"]))
                or (len(cm) > 1 and row["configuracao_mao"] and cm.lower() in row["configuracao_mao"].lower())
            ]
        return jsonify({"sinais": [with_sign_rating(row) for row in rows]})

    @app.get("/api/stats")
    def get_stats():
        db = get_db()
        letters = db.execute("SELECT letra_inicial,COUNT(*) AS total FROM sinais GROUP BY letra_inicial")
        categories = db.execute("SELECT categoria,COUNT(*) AS total FROM sinais GROUP BY categoria ORDER BY categoria")
        image_map = get_cm_images()
        image_keys = {}
        for key, image in image_map.items():
            image_keys.setdefault(image, []).append(key)
        cm_counts = {}
        for row in db.execute("SELECT configuracao_mao,imagem_cm FROM sinais"):
            codes = set(extract_handshapes(row["configuracao_mao"]))
            codes.update(image_keys.get(row["imagem_cm"], []))
            for code in codes:
                cm_counts[code] = cm_counts.get(code, 0) + 1
        return jsonify(
            {
                "total": db.execute("SELECT COUNT(*) FROM sinais").fetchone()[0],
                "letterCounts": {row["letra_inicial"]: row["total"] for row in letters},
                "cmCounts": cm_counts,
                "cmImages": image_map,
                "categories": [dict(row) for row in categories],
            }
        )

    @app.get("/api/sinais/<int:sinal_id>")
    def get_sign(sinal_id):
        row = get_db().execute(
            """SELECT s.*,ROUND(AVG(a.nota),1) AS media_nota,COUNT(a.id) AS total_avaliacoes
               FROM sinais s LEFT JOIN avaliacoes a ON a.sinal_id=s.id
               WHERE s.id=? GROUP BY s.id""",
            (sinal_id,),
        ).fetchone()
        if not row:
            return jsonify({"error": "Sinal não encontrado."}), 404
        return jsonify({"sinal": with_sign_rating(row)})

    @app.get("/api/sinais/<int:sinal_id>/avaliacoes")
    def list_reviews(sinal_id):
        db = get_db()
        summary = db.execute(
            "SELECT ROUND(AVG(nota),1) AS media_nota,COUNT(id) AS total_avaliacoes FROM avaliacoes WHERE sinal_id=?",
            (sinal_id,),
        ).fetchone()
        reviews = db.execute(
            """SELECT id,sinal_id,autor,nota,comentario,data_avaliacao FROM avaliacoes
               WHERE sinal_id=? ORDER BY id DESC LIMIT 100""",
            (sinal_id,),
        ).fetchall()
        return jsonify(
            {
                "media_nota": summary["media_nota"],
                "total_avaliacoes": summary["total_avaliacoes"],
                "avaliacoes": [dict(row) for row in reviews],
            }
        )

    @app.post("/api/sinais/<int:sinal_id>/avaliacoes")
    def create_review(sinal_id):
        db = get_db()
        if not db.execute("SELECT id FROM sinais WHERE id=?", (sinal_id,)).fetchone():
            return jsonify({"error": "Sinal não encontrado."}), 404
        body = json_body()
        try:
            rating = int(body.get("nota"))
        except (TypeError, ValueError):
            rating = 0
        if rating < 1 or rating > 5 or str(body.get("nota")) != str(rating):
            return jsonify({"error": "Escolha uma nota de 1 a 5 estrelas."}), 400
        author = body.get("autor", "").strip()[:60] if isinstance(body.get("autor"), str) else ""
        comment = body.get("comentario", "").strip()[:500] if isinstance(body.get("comentario"), str) else ""
        cursor = db.execute(
            "INSERT INTO avaliacoes(sinal_id,autor,nota,comentario) VALUES(?,?,?,?)",
            (sinal_id, author or "Visitante", rating, comment or None),
        )
        db.commit()
        inserted = db.execute(
            "SELECT id,sinal_id,autor,nota,comentario,data_avaliacao FROM avaliacoes WHERE id=?",
            (cursor.lastrowid,),
        ).fetchone()
        summary = db.execute(
            "SELECT ROUND(AVG(nota),1) AS media_nota,COUNT(id) AS total_avaliacoes FROM avaliacoes WHERE sinal_id=?",
            (sinal_id,),
        ).fetchone()
        return jsonify(
            {
                "avaliacao": dict(inserted),
                "media_nota": summary["media_nota"],
                "total_avaliacoes": summary["total_avaliacoes"],
            }
        ), 201

    @app.get("/api/avaliacoes")
    def admin_reviews():
        denied = require_admin()
        if denied:
            return denied
        rows = get_db().execute(
            """SELECT a.id,a.sinal_id,s.nome AS sinal_nome,a.autor,a.nota,a.comentario,a.data_avaliacao
               FROM avaliacoes a JOIN sinais s ON s.id=a.sinal_id ORDER BY a.id DESC LIMIT 200"""
        )
        return jsonify({"avaliacoes": [dict(row) for row in rows]})

    @app.delete("/api/avaliacoes/<int:review_id>")
    def delete_review(review_id):
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        if not db.execute("SELECT id FROM avaliacoes WHERE id=?", (review_id,)).fetchone():
            return jsonify({"error": "Avaliação não encontrada."}), 404
        db.execute("DELETE FROM avaliacoes WHERE id=?", (review_id,))
        db.commit()
        return jsonify({"deleted": True, "id": review_id})

    @app.post("/api/visitas")
    def record_visit():
        body = json_body()
        raw_id = body.get("visitor_id", "").strip() if isinstance(body.get("visitor_id"), str) else ""
        visitor_id = raw_id if re.fullmatch(r"[a-zA-Z0-9_-]{8,64}", raw_id) else f"anon-{secrets.token_hex(6)}"
        headers = request.headers
        region = headers.get("X-Appengine-Region") or headers.get("X-Vercel-Ip-Country-Region") or headers.get("Cf-Region-Code", "")
        city_header = headers.get("X-Appengine-City") or headers.get("X-Vercel-Ip-City", "")
        country = headers.get("X-Appengine-Country") or headers.get("Cf-Ipcountry") or headers.get("X-Vercel-Ip-Country", "BR")
        timezone_value = body.get("timezone", "").strip()[:64] if isinstance(body.get("timezone"), str) else ""
        city = unquote(city_header).strip()[:60] or None
        country = country.strip().upper()[:8] or "BR"
        region = region.strip().upper()[:32]
        rn_cities = {
            "natal", "mossoro", "mossoró", "parnamirim", "caico", "caicó",
            "macaiba", "macaíba", "ceara-mirim", "currais novos", "assu", "açu",
        }
        state = "Não identificado"
        if re.fullmatch(r"[A-Z]{2}", region):
            state = region
        elif city and city.lower() in rn_cities:
            state = "RN"
        elif timezone_value == "America/Fortaleza":
            state = "RN / Nordeste"
        elif country == "BR":
            state = "Brasil (outro estado)"
        ua = headers.get("User-Agent", "").lower()
        device = body.get("dispositivo", "")
        if device not in {"Celular", "Tablet", "Computador"}:
            device = "Tablet" if re.search(r"ipad|tablet", ua) else "Celular" if re.search(r"mobile|iphone|android", ua) else "Computador"
        browser = "Outro"
        if "edg/" in ua:
            browser = "Edge"
        elif "opr/" in ua or "opera" in ua:
            browser = "Opera"
        elif "chrome/" in ua:
            browser = "Chrome"
        elif "firefox/" in ua:
            browser = "Firefox"
        elif "safari/" in ua:
            browser = "Safari"
        system = "Outro"
        for pattern, name in (
            ("android", "Android"), (r"iphone|ipad|ipod", "iOS"), ("windows", "Windows"),
            (r"mac os|macintosh", "macOS"), ("linux", "Linux"),
        ):
            if re.search(pattern, ua):
                system = name
                break
        language = body.get("idioma", "").strip()[:16] if isinstance(body.get("idioma"), str) else ""
        language = language or headers.get("Accept-Language", "pt-BR").split(",")[0].strip()[:16] or "pt-BR"
        mode = "App (PWA)" if body.get("modo_acesso") == "App (PWA)" else "Site Web"
        get_db().execute(
            """INSERT INTO visitas(visitor_id,estado,cidade,pais,dispositivo,navegador,sistema,idioma,
               fuso_horario,modo_acesso) VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (visitor_id, state, city, country, device, browser, system, language, timezone_value or None, mode),
        )
        get_db().commit()
        return jsonify({"ok": True}), 201

    @app.get("/api/visitas/resumo")
    def visits_summary():
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        totals = db.execute(
            """SELECT COUNT(*) AS total_acessos,COUNT(DISTINCT visitor_id) AS pessoas_unicas,
               SUM(CASE WHEN date(data_acesso)=date('now') THEN 1 ELSE 0 END) AS acessos_hoje,
               SUM(CASE WHEN UPPER(estado)='RN' OR estado LIKE 'RN%' THEN 1 ELSE 0 END) AS acessos_rn,
               COUNT(DISTINCT CASE WHEN UPPER(estado)='RN' OR estado LIKE 'RN%' THEN visitor_id END) AS pessoas_rn,
               SUM(CASE WHEN modo_acesso='App (PWA)' THEN 1 ELSE 0 END) AS acessos_app FROM visitas"""
        ).fetchone()
        states = db.execute(
            "SELECT estado,COUNT(*) AS acessos,COUNT(DISTINCT visitor_id) AS pessoas FROM visitas GROUP BY estado ORDER BY acessos DESC LIMIT 20"
        )
        devices = db.execute(
            "SELECT dispositivo,COUNT(*) AS acessos FROM visitas GROUP BY dispositivo ORDER BY acessos DESC"
        )
        visitors = db.execute(
            """SELECT v.visitor_id,COUNT(*) AS total_entradas,MAX(v.data_acesso) AS ultimo_acesso,
               MIN(v.data_acesso) AS primeiro_acesso,
               (SELECT estado FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS estado,
               (SELECT cidade FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS cidade,
               (SELECT dispositivo FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS dispositivo,
               (SELECT navegador FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS navegador,
               (SELECT sistema FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS sistema,
               (SELECT idioma FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS idioma,
               (SELECT modo_acesso FROM visitas WHERE visitor_id=v.visitor_id ORDER BY id DESC LIMIT 1) AS modo_acesso
               FROM visitas v GROUP BY v.visitor_id ORDER BY MAX(v.id) DESC LIMIT 50"""
        )
        recent = db.execute(
            """SELECT id,visitor_id,estado,cidade,pais,dispositivo,navegador,sistema,idioma,
               fuso_horario,modo_acesso,data_acesso FROM visitas ORDER BY id DESC LIMIT 30"""
        )
        summary = {key: totals[key] or 0 for key in totals.keys()}
        summary["por_estado"] = [dict(row) for row in states]
        summary["por_dispositivo"] = [dict(row) for row in devices]
        summary["pessoas"] = [{**dict(row), "visitor_id": row["visitor_id"][:10]} for row in visitors]
        summary["recentes"] = [{**dict(row), "visitor_id": row["visitor_id"][:10]} for row in recent]
        return jsonify({"resumo": summary})

    @app.delete("/api/visitas")
    def clear_visits():
        denied = require_admin()
        if denied:
            return denied
        get_db().execute("DELETE FROM visitas")
        get_db().commit()
        return jsonify({"cleared": True})

    @app.get("/api/admin/status")
    def get_admin_status():
        configured, managed = admin_status()
        return jsonify({"configured": configured, "envManaged": managed, "authenticated": verify_admin_token()})

    @app.post("/api/admin/bootstrap")
    def bootstrap_admin():
        if os.environ.get("ADMIN_PASSCODE", "").strip():
            return jsonify({"error": "O acesso administrativo é gerenciado pelas configurações do servidor."}), 409
        body = json_body()
        username = body.get("username", "").strip().lower() if isinstance(body.get("username"), str) else ""
        password = body.get("password", "")
        if not username or len(username) > 50:
            return jsonify({"error": "Informe um nome de usuário com até 50 caracteres."}), 400
        if not isinstance(password, str) or len(password) < 6:
            return jsonify({"error": "Defina uma senha administrativa com pelo menos 6 caracteres."}), 400
        salt = secrets.token_hex(16)
        password_hash = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=64).hex()
        try:
            get_db().execute(
                "INSERT INTO admin_config(id,username,password_hash,salt) VALUES(1,?,?,?)",
                (username, password_hash, salt),
            )
            get_db().commit()
        except sqlite3.IntegrityError:
            return jsonify({"error": "A senha administrativa já foi configurada. Utilize o login."}), 409
        return jsonify({"token": issue_admin_token()}), 201

    @app.post("/api/admin/login")
    def login_admin():
        configured, _managed = admin_status()
        if not configured:
            return jsonify({"error": "Nenhuma senha administrativa configurada ainda."}), 400
        body = json_body()
        username = body.get("username", "") if isinstance(body.get("username"), str) else ""
        password = body.get("password", "") if isinstance(body.get("password"), str) else ""
        if not username or not password or not verify_admin_credentials(username, password):
            return jsonify({"error": "Nome de usuário ou senha incorretos."}), 401
        return jsonify({"token": issue_admin_token()})

    def save_upload(field_name, folder, allowed_extensions, max_size, prefix):
        file = request.files.get(field_name)
        if file is None or not file.filename:
            return None, (jsonify({"error": "Nenhum arquivo selecionado."}), 400)
        extension = Path(file.filename).suffix.lower()
        if extension not in allowed_extensions:
            return None, (jsonify({"error": "Formato de arquivo inválido."}), 400)
        if prefix == "cm" and not (
            file.mimetype.lower().startswith("image/") or file.mimetype == "application/octet-stream"
        ):
            return None, (jsonify({"error": "Formato inválido. Envie apenas fotos JPG, PNG, WebP, GIF ou AVIF."}), 400)
        if prefix == "video" and file.mimetype not in {"video/mp4", "video/webm"}:
            return None, (jsonify({"error": "Formato inválido. Envie apenas arquivos de vídeo MP4 ou WebM."}), 400)
        file.stream.seek(0, io.SEEK_END)
        size = file.stream.tell()
        file.stream.seek(0)
        if size > max_size:
            return None, (jsonify({"error": "O arquivo excede o limite permitido."}), 400)
        original = unicodedata.normalize("NFD", Path(file.filename).stem)
        original = "".join(char for char in original if unicodedata.category(char) != "Mn")
        base = re.sub(r"[^a-z0-9]+", "-", original.lower()).strip("-")[:32] or "sinal"
        suffix = secrets.token_hex(4)
        filename = f"{prefix}-{base}-{int(time.time() * 1000)}-{suffix}{extension}" if prefix == "video" else f"cm-{int(time.time() * 1000)}-{suffix}{extension}"
        destination = Path(folder) / secure_filename(filename)
        file.save(destination)
        return (f"/media/{'videos' if prefix == 'video' else 'images'}/{destination.name}", destination.stat().st_size), None

    @app.post("/api/upload-video")
    def upload_video():
        denied = require_admin()
        if denied:
            return denied
        result, error = save_upload("video", app.config["MEDIA_VIDEOS_DIR"], VIDEO_EXTENSIONS, 50 * 1024 * 1024, "video")
        if error:
            return error
        path, size = result
        return jsonify({"video_arquivo": path, "filename": Path(path).name, "size": size}), 201

    @app.post("/api/upload-image")
    def upload_image():
        denied = require_admin()
        if denied:
            return denied
        result, error = save_upload("image", app.config["MEDIA_IMAGES_DIR"], IMAGE_EXTENSIONS, 10 * 1024 * 1024, "cm")
        if error:
            return error
        path, _size = result
        return jsonify({"image_path": path}), 201

    def read_sign(sinal_id):
        return get_db().execute("SELECT * FROM sinais WHERE id=?", (sinal_id,)).fetchone()

    @app.post("/api/sinais")
    def create_sign():
        denied = require_admin()
        if denied:
            return denied
        body = json_body()
        name = body.get("nome", "").strip().upper() if isinstance(body.get("nome"), str) else ""
        description = body.get("descricao", "").strip() if isinstance(body.get("descricao"), str) else ""
        category = body.get("categoria", "").strip() if isinstance(body.get("categoria"), str) else ""
        if len(name) < 2:
            return jsonify({"error": "Informe o nome do sinal (mínimo de 2 caracteres)."}), 400
        if len(description) < 4:
            return jsonify({"error": "Informe uma descrição clara do sinal."}), 400
        if not category:
            return jsonify({"error": "Selecione ou informe a categoria do sinal."}), 400
        raw_video_url = body.get("video_url", "").strip() if isinstance(body.get("video_url"), str) else ""
        video_url = validate_http_url(raw_video_url) if raw_video_url else None
        if raw_video_url and not video_url:
            return jsonify({"error": "O link externo do vídeo deve começar com http:// ou https://."}), 400
        video_path = validate_video_path(body.get("video_arquivo")) if body.get("video_arquivo") else None
        if body.get("video_arquivo") and not video_path:
            return jsonify({"error": "Caminho do vídeo local inválido."}), 400
        image = validate_image_path(body.get("imagem_cm")) if body.get("imagem_cm") else None
        if body.get("imagem_cm") and not image:
            return jsonify({"error": "Caminho ou URL da imagem de CM inválido."}), 400
        def optional_text(key):
            value = body.get(key)
            return value.strip() or None if isinstance(value, str) else None
        db = get_db()
        cursor = db.execute(
            """INSERT INTO sinais(nome,letra_inicial,descricao,categoria,video_arquivo,video_url,
               imagem_cm,configuracao_mao,ponto_articulacao,movimento) VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (name, extract_initial_letter(name), description, category, video_path, video_url, image,
             optional_text("configuracao_mao"), optional_text("ponto_articulacao"), optional_text("movimento")),
        )
        db.commit()
        return jsonify({"sinal": dict(read_sign(cursor.lastrowid))}), 201

    @app.put("/api/sinais/<int:sinal_id>")
    def update_sign(sinal_id):
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        existing = read_sign(sinal_id)
        if not existing:
            return jsonify({"error": "Sinal não encontrado."}), 404
        body = json_body()
        name = body.get("nome", existing["nome"])
        name = name.strip().upper() if isinstance(name, str) else existing["nome"]
        description = body.get("descricao", existing["descricao"])
        description = description.strip() if isinstance(description, str) else existing["descricao"]
        category = body.get("categoria", existing["categoria"])
        category = category.strip() if isinstance(category, str) else existing["categoria"]
        if len(name) < 2 or not description or not category:
            return jsonify({"error": "Nome, descrição e categoria são obrigatórios."}), 400
        video_path = existing["video_arquivo"]
        if "video_arquivo" in body:
            video_path = validate_video_path(body["video_arquivo"]) if body["video_arquivo"] else None
            if body["video_arquivo"] and not video_path:
                return jsonify({"error": "Caminho do vídeo local inválido."}), 400
        video_url = existing["video_url"]
        if "video_url" in body:
            raw = body["video_url"].strip() if isinstance(body["video_url"], str) else ""
            video_url = validate_http_url(raw) if raw else None
            if raw and not video_url:
                return jsonify({"error": "O link externo do vídeo deve começar com http:// ou https://."}), 400
        image = existing["imagem_cm"]
        if "imagem_cm" in body:
            image = validate_image_path(body["imagem_cm"]) if body["imagem_cm"] else None
            if body["imagem_cm"] and not image:
                return jsonify({"error": "Caminho ou URL da imagem de CM inválido."}), 400
        def optional_update(key):
            if key not in body:
                return existing[key]
            value = body[key]
            return value.strip() or None if isinstance(value, str) else None
        db.execute(
            """UPDATE sinais SET nome=?,letra_inicial=?,descricao=?,categoria=?,video_arquivo=?,
               video_url=?,imagem_cm=?,configuracao_mao=?,ponto_articulacao=?,movimento=? WHERE id=?""",
            (name, extract_initial_letter(name), description, category, video_path, video_url, image,
             optional_update("configuracao_mao"), optional_update("ponto_articulacao"), optional_update("movimento"), sinal_id),
        )
        db.commit()
        if existing["video_arquivo"] and existing["video_arquivo"] != video_path:
            delete_owned_video(existing["video_arquivo"])
        if existing["imagem_cm"] and existing["imagem_cm"] != image:
            delete_owned_image(existing["imagem_cm"])
        return jsonify({"sinal": dict(read_sign(sinal_id))})

    @app.delete("/api/sinais/<int:sinal_id>")
    def delete_sign(sinal_id):
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        existing = read_sign(sinal_id)
        if not existing:
            return jsonify({"error": "Sinal não encontrado."}), 404
        db.execute("DELETE FROM sinais WHERE id=?", (sinal_id,))
        db.commit()
        delete_owned_video(existing["video_arquivo"])
        delete_owned_image(existing["imagem_cm"])
        return jsonify({"deleted": True, "id": sinal_id})

    @app.delete("/api/sinais")
    def clear_signs():
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        videos = [row["video_arquivo"] for row in db.execute("SELECT video_arquivo FROM sinais WHERE video_arquivo IS NOT NULL")]
        banner = db.execute("SELECT presenter_video FROM banner_config WHERE id=1").fetchone()
        active_video = banner["presenter_video"] if banner else None
        db.execute("INSERT OR REPLACE INTO app_meta(key,value) VALUES('initial_seed_done','1')")
        db.execute("DELETE FROM sinais")
        db.commit()
        for video in videos:
            if video and video != active_video:
                delete_owned_video(video)
        return jsonify({"cleared": True})

    @app.get("/api/admin/export-zip")
    def export_zip():
        denied = require_admin()
        if denied:
            return denied
        db = get_db()
        signs = [dict(row) for row in db.execute("SELECT * FROM sinais ORDER BY id")]
        reviews = [dict(row) for row in db.execute("SELECT * FROM avaliacoes ORDER BY id")]
        banner = ensure_banner()
        image_map = get_cm_images()
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("dados/sinais.json", json.dumps(signs, ensure_ascii=False, indent=2))
            archive.writestr("dados/cm-imagens.json", json.dumps(image_map, ensure_ascii=False, indent=2))
            archive.writestr("dados/banner.json", json.dumps(banner, ensure_ascii=False, indent=2))
            archive.writestr("dados/avaliacoes.json", json.dumps(reviews, ensure_ascii=False, indent=2))
            header = ["ID", "Nome", "Letra Inicial", "Categoria", "Descricao", "Configuracao de Mao (CM)",
                      "Ponto de Articulacao", "Movimento", "Video Arquivo", "Video URL", "Imagem CM", "Data Cadastro"]
            csv_output = io.StringIO(newline="")
            writer = csv.writer(csv_output, delimiter=";", quoting=csv.QUOTE_ALL)
            writer.writerow(header)
            for sign in signs:
                writer.writerow([sign.get(key) or "" for key in (
                    "id", "nome", "letra_inicial", "categoria", "descricao", "configuracao_mao",
                    "ponto_articulacao", "movimento", "video_arquivo", "video_url", "imagem_cm", "data_cadastro"
                )])
            archive.writestr("dados/sinais.csv", "\ufeff" + csv_output.getvalue())
            database = Path(app.config["DATABASE"])
            if database.is_file():
                try:
                    db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
                except sqlite3.Error as error:
                    app.logger.warning("SQLite WAL checkpoint failed during export: %s", error)
                archive.write(database, "db.sqlite3")
            for folder in ("images", "videos"):
                media = Path(app.config[f"MEDIA_{folder.upper()}_DIR"])
                for file in media.iterdir():
                    if file.is_file():
                        archive.write(file, f"media/{folder}/{file.name}")
            skipped_parts = {
                ".git", ".wrangler", ".venv", "venv", "__pycache__", "node_modules",
                "dist", "dev-dist", "media", ".aistudio",
            }
            generated_backup_files = {
                "dados/sinais.json",
                "dados/cm-imagens.json",
                "dados/banner.json",
                "dados/avaliacoes.json",
                "dados/sinais.csv",
            }
            for source in ROOT_DIR.rglob("*"):
                relative = source.relative_to(ROOT_DIR)
                if not source.is_file() or any(part in skipped_parts for part in relative.parts):
                    continue
                if relative.as_posix() in generated_backup_files:
                    continue
                if source.name.startswith((".env", ".dev.vars", ".admin_session_secret")):
                    continue
                if source.name in {"db.sqlite3", "db.sqlite3-wal", "db.sqlite3-shm"} or ".backup" in source.name:
                    continue
                archive.write(source, relative.as_posix())
        output.seek(0)
        stamp = datetime.now(timezone.utc).date().isoformat()
        return send_file(
            output,
            mimetype="application/zip",
            as_attachment=True,
            download_name=f"dicionario-libras-arquivos-{stamp}.zip",
        )

    @app.get("/media/videos/<path:filename>")
    def media_video(filename):
        if Path(filename).name != filename or filename.startswith("."):
            abort(404)
        return send_from_directory(app.config["MEDIA_VIDEOS_DIR"], filename, conditional=True)

    @app.get("/media/images/<path:filename>")
    def media_image(filename):
        if Path(filename).name != filename or filename.startswith("."):
            abort(404)
        return send_from_directory(app.config["MEDIA_IMAGES_DIR"], filename, conditional=True)

    @app.get("/<path:asset_path>")
    def frontend_asset(asset_path):
        if asset_path.startswith(("api/", "media/")):
            abort(404)
        if asset_path.startswith("src/assets/"):
            bundled_source_assets = ROOT_DIR / "dist"
            source_asset = bundled_source_assets / asset_path
            if source_asset.is_file():
                return send_from_directory(bundled_source_assets, asset_path)
        frontend = ROOT_DIR / "dist" / "client"
        target = frontend / asset_path
        if target.is_file():
            return send_from_directory(frontend, asset_path)
        if (frontend / "index.html").is_file():
            return send_from_directory(frontend, "index.html")
        abort(404)

    @app.errorhandler(413)
    def request_too_large(_error):
        return jsonify({"error": "O arquivo excede o limite permitido."}), 413

    return app


app = create_app(initialize=False)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    app.run(host="0.0.0.0", port=port, debug=False)
