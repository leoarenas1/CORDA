#!/usr/bin/env python3
"""CORDA · Crea en Stripe los planes de las academias (2 productos, 16 precios y 16 links de pago).

Cómo se usa (en tu Terminal, dentro de la carpeta del proyecto):
    python3 herramientas/crear_planes_stripe.py --simulacro     # solo muestra lo que crearía, NO llama a Stripe
    python3 herramientas/crear_planes_stripe.py                 # crea todo (te pide la clave sin mostrarla)

Seguridad: la clave secreta (sk_test_… o sk_live_…) se escribe en la Terminal, no se guarda en ningún archivo
ni queda en el historial. Nunca la pegues en un chat. El archivo de salida solo trae links públicos de pago.
Con una clave de PRUEBA crea links de prueba; con la clave REAL, links reales (hay que correrlo una vez con cada una).
"""
import base64, getpass, json, sys, urllib.error, urllib.parse, urllib.request

# Precios que paga la academia (IVA incluido), por mes. El plan anual cobra 10 meses (2 meses gratis).
TRAMOS = [  # (id, etiqueta, Conecta mensual, Progreso mensual)
    ("entrenador", "Entrenador · hasta 10 jugadores", 199, 349),
    ("inicial", "Inicial · 11 a 30 jugadores", 790, 1090),
    ("academia", "Academia · 31 a 80 jugadores", 1990, 2590),
    ("alto", "Alto rendimiento · 81 a 150 jugadores", 3900, 5100),
]
MESES_ANUAL = 10
DIAS_GRATIS = 60                      # oferta de academias fundadoras
GRACIAS = "https://www.cordatenis.com/?gracias=1"
PRODUCTOS = {"conecta": "CORDA Conecta", "progreso": "CORDA Progreso"}


def plan_de_precios():
    filas = []
    for tid, etiqueta, conecta, progreso in TRAMOS:
        for plan, mensual in (("conecta", conecta), ("progreso", progreso)):
            for periodo, intervalo, monto in (("mensual", "month", mensual), ("anual", "year", mensual * MESES_ANUAL)):
                filas.append({"clave": f"{plan}_{tid}_{periodo}", "plan": plan, "tramo": tid, "etiqueta": etiqueta,
                              "periodo": periodo, "intervalo": intervalo, "monto": monto})
    return filas


def llamar(clave, ruta, datos):
    cuerpo = urllib.parse.urlencode(datos).encode()
    req = urllib.request.Request("https://api.stripe.com/v1/" + ruta, data=cuerpo, method="POST")
    req.add_header("Authorization", "Basic " + base64.b64encode((clave + ":").encode()).decode())
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        detalle = json.load(e).get("error", {}).get("message", "")
        sys.exit(f"Stripe respondió {e.code} en {ruta}: {detalle}")


def main():
    filas = plan_de_precios()
    if "--simulacro" in sys.argv:
        print(f"SIMULACRO: se crearían {len(PRODUCTOS)} productos, {len(filas)} precios y {len(filas)} links de pago.\n")
        for f in filas:
            print(f"  {f['clave']:<32} ${f['monto']:>6,} MXN IVA incluido / {'mes' if f['intervalo']=='month' else 'año'}   ({DIAS_GRATIS} días gratis)")
        return
    clave = getpass.getpass("Pega tu clave secreta de Stripe (no se verá al escribir) y presiona Enter: ").strip()
    if not clave.startswith(("sk_test_", "sk_live_")):
        sys.exit("Esa no parece una clave secreta de Stripe (debe empezar con sk_test_ o sk_live_).")
    modo = "PRUEBA" if clave.startswith("sk_test_") else "REAL"
    if input(f"Vas a crear los planes en modo {modo}. ¿Continuar? (escribe si): ").strip().lower() != "si":
        sys.exit("Cancelado, no se creó nada.")
    productos = {}
    for plan, nombre in PRODUCTOS.items():
        productos[plan] = llamar(clave, "products", {"name": nombre, "metadata[corda]": plan})["id"]
        print("Producto:", nombre)
    enlaces = {}
    for f in filas:
        precio = llamar(clave, "prices", {
            "product": productos[f["plan"]], "currency": "mxn", "unit_amount": f["monto"] * 100,
            "recurring[interval]": f["intervalo"], "tax_behavior": "inclusive",
            "lookup_key": f["clave"], "transfer_lookup_key": "true",
            "nickname": f"{PRODUCTOS[f['plan']]} · {f['etiqueta']} · {f['periodo']}"})["id"]
        link = llamar(clave, "payment_links", {
            "line_items[0][price]": precio, "line_items[0][quantity]": 1,
            "billing_address_collection": "required", "tax_id_collection[enabled]": "true",
            "phone_number_collection[enabled]": "true", "allow_promotion_codes": "true",
            "subscription_data[trial_period_days]": DIAS_GRATIS,
            "custom_fields[0][key]": "academia", "custom_fields[0][type]": "text",
            "custom_fields[0][label][type]": "custom", "custom_fields[0][label][custom]": "Nombre de tu academia",
            "after_completion[type]": "redirect", "after_completion[redirect][url]": GRACIAS,
            "metadata[plan]": f["plan"], "metadata[tramo]": f["tramo"], "metadata[periodo]": f["periodo"],
            "subscription_data[metadata][plan]": f["plan"], "subscription_data[metadata][tramo]": f["tramo"]})["url"]
        enlaces[f["clave"]] = link
        print(f"  {f['clave']:<32} {link}")
    archivo = f"herramientas/enlaces_stripe_{modo.lower()}.json"
    with open(archivo, "w") as a:
        json.dump(enlaces, a, indent=2, ensure_ascii=False)
    print(f"\nListo. Los links quedaron en {archivo}. Avísale a Claude para ponerlos en la página.")


if __name__ == "__main__":
    main()
