from django.db import models
from django.urls import reverse


class Estatuto(models.Model):
    titulo = models.CharField("Título", max_length=200, default="Estatuto Social")
    versao = models.CharField("Versão", max_length=50, blank=True)
    texto = models.TextField("Texto do estatuto")
    arquivo = models.FileField("Arquivo PDF", upload_to="estatutos/", blank=True)
    publicado_em = models.DateField("Data de publicação", null=True, blank=True)
    atualizado_em = models.DateTimeField("Atualizado em", auto_now=True)
    ativo = models.BooleanField("Publicado", default=True)

    class Meta:
        verbose_name = "estatuto"
        verbose_name_plural = "estatutos"
        ordering = ["-publicado_em", "-atualizado_em"]

    def __str__(self):
        return self.titulo

    def get_absolute_url(self):
        return reverse("estatuto")


class Sinal(models.Model):
    CATEGORIAS = [
        ("Emoções", "Emoções"),
        ("Alimentação", "Alimentação"),
        ("Educação", "Educação"),
        ("Família", "Família"),
        ("Casa", "Casa"),
        ("Saúde", "Saúde"),
        ("Outros", "Outros"),
    ]

    nome = models.CharField("Nome", max_length=100)
    descricao = models.TextField("Descrição", blank=True)
    categoria = models.CharField("Categoria", max_length=30, choices=CATEGORIAS, default="Outros")
    configuracao_mao = models.CharField("Configuração de mão", max_length=150, blank=True)
    imagem = models.ImageField("Imagem", upload_to="sinais/imagens/", blank=True, null=True)
    video = models.FileField("Vídeo", upload_to="sinais/videos/", blank=True, null=True)
    video_url = models.URLField("URL do vídeo", blank=True)
    criado_em = models.DateTimeField("Criado em", auto_now_add=True)

    class Meta:
        verbose_name = "sinal"
        verbose_name_plural = "sinais"
        ordering = ["nome"]

    def __str__(self):
        return self.nome

# Create your models here.
