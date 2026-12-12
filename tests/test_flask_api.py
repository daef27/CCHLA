import io
import tempfile
import unittest
import zipfile
from pathlib import Path

from flask_backend import create_app


class FlaskApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        root = Path(self.temporary_directory.name)
        self.app = create_app(database_path=root / "test.sqlite3", data_dir=root)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        response = self.client.post(
            "/api/admin/bootstrap",
            json={"username": "reviewer", "password": "secure-test-password"},
        )
        self.assertEqual(response.status_code, 201)
        self.auth = {"Authorization": f"Bearer {response.json['token']}"}

    def tearDown(self):
        self.temporary_directory.cleanup()

    def test_api_contract_for_signs_reviews_visits_and_admin(self):
        sign_response = self.client.post(
            "/api/sinais",
            headers=self.auth,
            json={
                "nome": "TESTE MIGRACAO",
                "descricao": "Sinal de teste para validar o backend Flask.",
                "categoria": "Testes",
                "configuracao_mao": "CM L",
            },
        )
        self.assertEqual(sign_response.status_code, 201)
        sign_id = sign_response.json["sinal"]["id"]

        listing = self.client.get("/api/sinais?q=TESTE%20MIGRACAO")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.json["sinais"][0]["id"], sign_id)
        self.assertEqual(self.client.get("/api/stats").status_code, 200)

        review = self.client.post(
            f"/api/sinais/{sign_id}/avaliacoes",
            json={"nota": 5, "autor": "Teste", "comentario": "Funcionou"},
        )
        self.assertEqual(review.status_code, 201)
        review_id = review.json["avaliacao"]["id"]
        self.assertEqual(
            self.client.get(f"/api/sinais/{sign_id}/avaliacoes").json["total_avaliacoes"],
            1,
        )
        admin_reviews = self.client.get("/api/avaliacoes", headers=self.auth)
        self.assertEqual(admin_reviews.status_code, 200)
        self.assertEqual(self.client.delete(f"/api/avaliacoes/{review_id}", headers=self.auth).status_code, 200)

        visit = self.client.post(
            "/api/visitas",
            json={"visitor_id": "visitor-test-01", "modo_acesso": "App (PWA)"},
        )
        self.assertEqual(visit.status_code, 201)
        summary = self.client.get("/api/visitas/resumo", headers=self.auth)
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.json["resumo"]["total_acessos"], 1)

        self.assertEqual(self.client.get("/api/admin/status", headers=self.auth).json["authenticated"], True)
        self.assertEqual(self.client.get("/api/banner").status_code, 200)
        self.assertEqual(self.client.get("/api/cm-imagens").status_code, 200)

        updated = self.client.put(
            f"/api/sinais/{sign_id}",
            headers=self.auth,
            json={"descricao": "Descrição atualizada para o teste."},
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(
            self.client.delete(f"/api/sinais/{sign_id}", headers=self.auth).status_code,
            200,
        )

    def test_uploads_and_export_are_admin_only(self):
        self.assertEqual(self.client.post("/api/upload-image").status_code, 401)
        image = self.client.post(
            "/api/upload-image",
            headers=self.auth,
            data={"image": (io.BytesIO(b"png test data"), "test.png", "image/png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(image.status_code, 201)
        image_path = image.json["image_path"]
        image_response = self.client.get(image_path)
        self.assertEqual(image_response.status_code, 200)
        image_response.close()

        self.assertEqual(
            self.client.put(
                "/api/cm-imagens/CM%20L",
                headers=self.auth,
                json={"imagem_path": image_path},
            ).status_code,
            200,
        )
        response = self.client.get("/api/admin/export-zip", headers=self.auth)
        self.assertEqual(response.status_code, 200)
        with zipfile.ZipFile(io.BytesIO(response.data)) as archive:
            names = archive.namelist()
            self.assertIn("dados/sinais.json", names)
            self.assertIn(f"media/images/{Path(image_path).name}", names)
            self.assertEqual(len(names), len(set(names)))


if __name__ == "__main__":
    unittest.main()
