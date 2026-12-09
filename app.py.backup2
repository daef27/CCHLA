from flask import Flask, jsonify, render_template_string
import sqlite3
import os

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

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080, debug=False)
