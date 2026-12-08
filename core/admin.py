from django.contrib import admin

from .models import Estatuto, Sinal


@admin.register(Estatuto)
class EstatutoAdmin(admin.ModelAdmin):
    list_display = ("titulo", "versao", "ativo", "publicado_em", "atualizado_em")
    list_filter = ("ativo", "publicado_em")
    search_fields = ("titulo", "versao", "texto")
    readonly_fields = ("atualizado_em",)
    list_per_page = 25
    date_hierarchy = "publicado_em"
    fieldsets = (
        ("Informações principais", {
            "fields": ("titulo", "versao", "ativo", "publicado_em"),
        }),
        ("Conteúdo", {
            "fields": ("texto", "arquivo"),
        }),
        ("Registro", {
            "fields": ("atualizado_em",),
        }),
    )


@admin.register(Sinal)
class SinalAdmin(admin.ModelAdmin):
    list_display = ("nome", "categoria", "configuracao_mao")
    list_filter = ("categoria",)
    search_fields = ("nome", "descricao", "configuracao_mao")
    list_per_page = 25

# Register your models here.
