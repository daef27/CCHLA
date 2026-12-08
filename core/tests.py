from django.test import TestCase
from django.urls import reverse

from .models import Estatuto


class EstatutoTests(TestCase):
    def test_public_pages_load_without_document(self):
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Dicionário de Libras")

        response = self.client.get(reverse("estatuto"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Nenhum estatuto publicado")

    def test_published_document_is_visible(self):
        Estatuto.objects.create(
            titulo="Estatuto Social CCHLA",
            versao="2026",
            texto="CAPÍTULO I\nDa instituição.",
            ativo=True,
        )

        response = self.client.get(reverse("estatuto"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Estatuto Social CCHLA")
        self.assertContains(response, "Da instituição.")

# Create your tests here.
