from django.shortcuts import render

from .models import Estatuto, Sinal


def home(request):
    sinais = Sinal.objects.all()
    busca = request.GET.get("q", "").strip()
    letra = request.GET.get("letra", "").strip()
    categoria = request.GET.get("categoria", "").strip()

    if busca:
        sinais = sinais.filter(nome__icontains=busca) | sinais.filter(descricao__icontains=busca)
    if letra:
        sinais = sinais.filter(nome__istartswith=letra)
    if categoria:
        sinais = sinais.filter(categoria=categoria)

    return render(request, "core/home.html", {
        "sinais": sinais,
        "busca": busca,
        "letra_atual": letra,
        "categoria_atual": categoria,
        "categorias": Sinal.CATEGORIAS,
        "total": Sinal.objects.count(),
        "letras": "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    })


def estatuto(request):
    documento = Estatuto.objects.filter(ativo=True).first()
    return render(request, "core/estatuto.html", {"documento": documento})

# Create your views here.
