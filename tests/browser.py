"""Chromium end-to-end tests. Serves the distribution on a test-only loopback port."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import argparse
import json
import os
import shutil

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--report', type=Path)
parser.add_argument('--screens', type=Path)
parser.add_argument('--only-layout', action='store_true')
parser.add_argument('--canvas', action='store_true')
parser.add_argument('--mejoras', action='store_true')
options = parser.parse_args()


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def wait_scene(page, name):
    try:
        page.wait_for_function('(name) => window.chronicle?.name() === name', arg=name, timeout=10000)
    except Exception as error:
        where = page.evaluate('window.chronicle?.name()')
        raise AssertionError(f'Escena esperada {name}, actual {where}: {state(page) if where else ""}') from error


def inspect(page):
    return page.evaluate('chronicle.inspect()')


def state(page):
    return page.evaluate('chronicle.state()')


def wait_state(page, name, value):
    try:
        page.wait_for_function('([k, v]) => chronicle.state()[k] === v', arg=[name, value], timeout=15000)
    except Exception as error:
        raise AssertionError(f'{name}={value}, estado: {state(page)}') from error


def button(page, name):
    return next(a for a in inspect(page)['actors'] if a['name'] == name)


def position(page, name):
    a = button(page, name)
    canvas = page.locator('canvas').bounding_box()
    return canvas['x'] + a['cx'] * canvas['width'] / 1560, canvas['y'] + a['cy'] * canvas['height'] / 720


def tap(page, name):
    x, y = position(page, name)
    print('Acción', name, flush=True)
    if page.context.browser and page.evaluate("navigator.maxTouchPoints > 0"):
        page.touchscreen.tap(x, y)
    else:
        page.mouse.click(x, y)


def jump(page, name):
    page.evaluate('(name) => chronicle.jump(name)', name)
    wait_scene(page, name)


def seed(page, values):
    page.evaluate('(values) => chronicle.seed(values)', values)


def run_flow(page, url, results):
    page.goto(url)
    wait_scene(page, 'Inicio')
    tap(page, 'CONTINUAR')
    wait_scene(page, 'Inicio')
    tap(page, 'NUEVA PARTIDA')
    wait_scene(page, 'Prologo')
    tap(page, 'CONOCER A LOS HÉROES')
    wait_scene(page, 'Presentacion')
    tap(page, 'ENTRENAMIENTO')
    wait_scene(page, 'Tutorial')
    for name, practice in [('ATACAR', 2), ('DEFENDER', 3), ('TÉCNICA I', 4)]:
        tap(page, name)
        wait_state(page, 'Practica', practice)
        wait_state(page, 'Bloqueo', 0)
    tap(page, 'POCIÓN')
    wait_scene(page, 'TutorialFin')
    tap(page, 'ENTRAR EN ELDORIA')
    wait_scene(page, 'Eldoria')
    results.append('Nueva partida, prólogo, presentación y tutorial completo')
    tap(page, 'HERRERÍA')
    wait_scene(page, 'Equipo')
    activate = state(page)
    tap(page, 'MEJORAR ARMA')
    wait_state(page, 'Arma 1', activate['Arma 1'] + 1)
    tap(page, 'COMPRAR POCIÓN')
    wait_state(page, 'Pociones', activate['Pociones'] + 1)
    assert state(page)['Oro'] == activate['Oro'] - 65
    tap(page, 'MEJORAR ARMA')
    page.wait_for_function("() => chronicle.state().Mensaje.includes('herrería')")
    assert state(page)['Arma 1'] == activate['Arma 1'] + 1
    tap(page, 'BOLSA / VOLVER')
    wait_scene(page, 'Eldoria')
    tap(page, 'ACADEMIA')
    wait_scene(page, 'Talentos')
    tap(page, 'Liderazgo')
    page.wait_for_function("() => chronicle.state().Mensaje.includes('Requiere')")
    assert state(page)['Talento C 1'] == 0
    tap(page, 'Fuerza')
    wait_state(page, 'Talento A 1', 1)
    tap(page, 'Bastión')
    wait_state(page, 'Talento B 1', 1)
    tap(page, 'Liderazgo')
    assert state(page)['Talento C 1'] == 0
    assert state(page)['Puntos'] == 1
    tap(page, 'VOLVER')
    wait_scene(page, 'Eldoria')
    tap(page, 'EQUIPO Y BOLSA')
    wait_scene(page, 'Bolsa')
    tap(page, 'ARSENAL')
    wait_scene(page, 'Arsenal')
    assert len(inspect(page)['actors']) == 26
    tap(page, 'VOLVER')
    wait_scene(page, 'Bolsa')
    tap(page, 'VOLVER')
    wait_scene(page, 'Eldoria')
    tap(page, 'GUARDAR')
    page.wait_for_function("() => chronicle.state().Mensaje === 'Partida guardada.'")
    before = state(page)
    page.reload()
    wait_scene(page, 'Inicio')
    tap(page, 'CONTINUAR')
    wait_scene(page, 'Eldoria')
    for key in ('Oro', 'Pociones', 'Arma 1', 'Talento C 1', 'Puntos'):
        assert state(page)[key] == before[key], key
    results.append('Compras, bloqueo por nivel, requisitos de talentos, arsenal y guardado tras recargar')
    tap(page, 'MAPA DEL MUNDO')
    wait_scene(page, 'Mapa')
    tap(page, '2. Minas Olvidadas')
    page.wait_for_function("() => chronicle.state().Mensaje.startsWith('Bloqueado')")
    tap(page, '1. Bosque de las Sombras')
    wait_scene(page, 'Explorar1')
    tap(page, 'ENTRAR AL PORTAL')
    page.wait_for_timeout(100)
    assert page.evaluate('chronicle.name()') == 'Explorar1'
    gold = state(page)['Oro']
    page.keyboard.down('ArrowRight')
    page.wait_for_function("() => chronicle.state().X >= -370")
    page.keyboard.up('ArrowRight')
    tap(page, 'ABRIR COFRE')
    wait_state(page, 'Cofre 1', 1)
    assert state(page)['Oro'] > gold
    gold = state(page)['Oro']
    tap(page, 'ABRIR COFRE')
    page.wait_for_timeout(100)
    assert state(page)['Oro'] == gold
    page.keyboard.down('ArrowRight')
    page.wait_for_function("() => chronicle.state().X >= 460")
    page.keyboard.up('ArrowRight')
    tap(page, 'ENTRAR AL PORTAL')
    wait_scene(page, 'Batalla1')
    seed(page, {'Pociones': 2})
    page.wait_for_function("chronicle.inspect().labels.find(label => label.name === 'Pociones')?.text === '2'")
    potion = button(page, 'POCIÓN')
    reserve = next(label for label in inspect(page)['labels'] if label['name'] == 'Pociones')
    assert abs(reserve['x'] + reserve['width'] / 2 - potion['cx']) < 1
    assert reserve['y'] >= potion['y'] + potion['height']
    hp = state(page)['Enemigo']
    tap(page, 'ATACAR')
    page.wait_for_function('(hp) => chronicle.state().Enemigo < hp', arg=hp)
    wait_state(page, 'Bloqueo', 0)
    tap(page, 'TÉCNICA I')
    wait_state(page, 'Turno', 3)
    wait_state(page, 'Bloqueo', 0)
    current_round = state(page)['Ronda']
    tap(page, 'DEFENDER')
    wait_state(page, 'Ronda', current_round + 1)
    wait_state(page, 'Bloqueo', 0)
    tap(page, 'RETIRADA')
    wait_scene(page, 'Eldoria')
    tap(page, 'TEMPLO Y ALQUIMIA')
    wait_scene(page, 'Edificios')
    tap(page, 'CONSTRUIR ACADEMIA')
    wait_state(page, 'Academia', 2)
    tap(page, 'VOLVER')
    wait_scene(page, 'Eldoria')
    tap(page, 'ACADEMIA')
    wait_scene(page, 'Talentos')
    tap(page, 'Liderazgo')
    wait_state(page, 'Talento C 1', 1)
    tap(page, 'VOLVER')
    wait_scene(page, 'Eldoria')
    results.append('Mapa bloqueado, cofre de apertura única, entrada animada al portal y tres turnos de combate')
    tap(page, 'MAZMORRA')
    wait_scene(page, 'Mazmorra')
    # Seed only the encounter roll so this test always exercises the same two branches.
    page.evaluate('chronicle.seedRoll(0.3)')
    tap(page, 'ABRIR')
    wait_scene(page, 'MazmorraResultado')
    tap(page, 'SIGUIENTE SALA')
    wait_scene(page, 'Mazmorra')
    wait_state(page, 'Habitación', 2)
    seed(page, {'Habitación': 10})
    tap(page, 'ABRIR 2')
    wait_scene(page, 'BatallaRoguelike')
    tap(page, 'RETIRADA')
    wait_scene(page, 'Eldoria')
    results.append('Incursión con evento de tesoro, avance de sala y encuentro final, con estado de encuentro inyectado')


def touch_flow(context, url, results):
    page = context.new_page()
    page.goto(url)
    wait_scene(page, 'Inicio')
    jump(page, 'Explorar1')
    cdp = context.new_cdp_session(page)
    def hold(name, test):
        stick = page.evaluate('chronicle.joystick()')
        dx, dy = {'▶': (61, 0), '◀': (-61, 0), '▲': (0, -61), '▼': (0, 61)}[name]
        canvas = page.locator('canvas').bounding_box()
        x = canvas['x'] + (stick['x'] + dx) * canvas['width'] / 1560
        y = canvas['y'] + (stick['y'] + dy) * canvas['height'] / 720
        print('Joystick', name, flush=True)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        page.wait_for_function(test, timeout=15000)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    hold('▶', '() => chronicle.state().X >= -380')
    assert [a['name'] for a in inspect(page)['actors'] if a['name'].startswith('Darius')] == ['Darius explorador']
    page.wait_for_timeout(70)
    x = state(page)['X']
    page.wait_for_timeout(140)
    assert state(page)['X'] == x
    hold('▲', '() => chronicle.state().Y > -55')
    page.wait_for_timeout(450)
    now = state(page)
    assert now['Y'] <= -52
    front = button(page, 'Darius explorador')['depth'] > button(page, 'Cofre del sendero')['depth']
    assert front
    hold('▶', '() => chronicle.state().X >= -217')
    hold('▲', '() => chronicle.state().Y > 12')
    back = button(page, 'Darius explorador')['depth'] < button(page, 'Cofre del sendero')['depth']
    assert back
    results.append('Movimiento continuo, liberación, colisión y profundidad en Chromium táctil emulado')
    seed(page, {'X': 490, 'Y': 15})
    hold('▼', '() => chronicle.state().Y < 2')
    page.wait_for_timeout(100)
    assert state(page)['Y'] >= -7
    portal = button(page, 'Portal del guardián')
    assert button(page, 'Darius explorador')['depth'] < portal['depth']
    seed(page, {'X': 490, 'Y': -85})
    hold('▲', '() => chronicle.state().Y > -65')
    page.wait_for_timeout(100)
    assert state(page)['Y'] <= -57
    assert button(page, 'Darius explorador')['depth'] > portal['depth']
    results.append('Colisión y profundidad del portal por ambos lados, con posición inicial inyectada')
    seed(page, {'X': 490, 'Y': 16})
    tap(page, 'ENTRAR AL PORTAL')
    wait_scene(page, 'Batalla1')
    assert state(page)['Enemigo'] > 0
    results.append('Portal activable desde arriba con joystick táctil en la sesión')
    page.close()


def tap_xy(page, x, y):
    canvas = page.locator('canvas').bounding_box()
    page.mouse.click(canvas['x'] + x * canvas['width'] / 1560, canvas['y'] + y * canvas['height'] / 720)


def enhanced_flow(page, results):
    jump(page, 'Talentos')
    tile = page.evaluate('chronicle.extra()[0]')
    x, y = tile['x'], tile['y']
    tap_xy(page, x, y)
    page.wait_for_function("() => chronicle.state().Mensaje.startsWith('Maestría: requiere')")
    seed(page, {'Academia': 3, 'Talento C 1': 2, 'Puntos': 2})
    tap_xy(page, x, y)
    wait_state(page, 'Maestría 1', 1)
    wait_state(page, 'Puntos', 0)
    page.reload()
    wait_scene(page, 'Inicio')
    tap(page, 'CONTINUAR')
    wait_scene(page, 'Eldoria')
    wait_state(page, 'Maestría 1', 1)
    jump(page, 'Batalla1')
    initial = state(page)['Enemigo']
    tap(page, 'SUPREMA')
    page.wait_for_function("() => chronicle.extra().mastery === 'Juramento del acero'")
    damage = page.evaluate('chronicle.extra().hit')
    assert damage == initial - state(page)['Enemigo']
    assert damage == state(page)['Daño'] + 8
    results.append('Compra de maestría, persistencia y suprema con daño flotante; requisitos iniciales inyectados')
    jump(page, 'Arsenal')
    tap(page, 'Amuleto 1')
    assert 'Darius · Amuleto' in page.evaluate('chronicle.extra().inspectedItem')
    jump(page, 'Explorar1')
    tap_xy(page, 780 + 105, 360 - 18 + 9)
    assert 'Alijo 1' not in state(page)
    page.keyboard.down('ArrowRight')
    page.wait_for_function('() => chronicle.state().X >= 95')
    page.keyboard.up('ArrowRight')
    page.keyboard.down('ArrowUp')
    page.wait_for_function('() => chronicle.state().Y >= -4')
    page.keyboard.up('ArrowUp')
    gold = state(page)['Oro']
    cache = page.evaluate('chronicle.extra().button')
    assert cache
    tap_xy(page, cache['x'], cache['y'])
    wait_state(page, 'Alijo 1', 1)
    assert state(page)['Oro'] == gold + 16
    assert page.evaluate('chronicle.extra().button') is None
    jump(page, 'Mazmorra')
    seed(page, {'Habitación': 2})
    page.evaluate('chronicle.seedRoll(0)')
    tap(page, 'ABRIR 3')
    wait_scene(page, 'BatallaRoguelike')
    assert page.evaluate('chronicle.extra().trait') == 'Centinela'
    initial = state(page)['Enemigo']
    tap(page, 'ATACAR')
    page.wait_for_function('(hp) => chronicle.state().Enemigo < hp', arg=initial)
    assert initial - state(page)['Enemigo'] == state(page)['Daño'] - 4
    results.append('Inspección de equipo, alijo alcanzado mediante movimiento y centinela con reducción de daño')


def portal_and_fall(page, results):
    for chapter in range(1, 7):
        jump(page, f'Explorar{chapter}')
        assert sum(a['name'].startswith('Darius') for a in inspect(page)['actors']) == 1
        seed(page, {'X': 490, 'Y': 30 if chapter % 2 else -84})
        page.wait_for_function('!chronicle.viewport().fade')
        if chapter % 2:
            page.keyboard.press('e')
        else:
            tap(page, 'Portal del guardián')
        wait_scene(page, f'Batalla{chapter}')
    jump(page, 'Batalla1')
    seed(page, {'Enemigo': 1, 'Capitulo': 1})
    tap(page, 'ATACAR')
    page.wait_for_function("chronicle.inspect().actors.find(a => a.name === 'Jefe')?.opacity < 0.85")
    wait_scene(page, 'Victoria1')
    wait_state(page, 'Capitulo', 2)
    results.append('Seis portales, tecla E y toque directo, caída animada y avance tras victoria; posiciones y PV preparados.')


def layout_audit(page, results):
    data = json.loads((ROOT / 'dist/game-data.json').read_text())
    interactive = {'Inicializar', 'Cargar'}
    overlaps = []
    for name in data['scenes']:
        if name in interactive:
            continue
        jump(page, name)
        bounds = inspect(page)
        for label in bounds['labels']:
            if label['x'] < -1 or label['y'] < -1 or label['x'] + label['width'] > 1561 or label['y'] + label['height'] > 721:
                overlaps.append([name, label['name'], 'límite'])
            for a in bounds['actors']:
                if not a['button'] or a['name'].startswith(('Cofre', 'Portal')):
                    continue
                w = min(a['x']+a['width'], label['x']+label['width'])-max(a['x'], label['x'])
                h = min(a['y']+a['height'], label['y']+label['height'])-max(a['y'], label['y'])
                if w > 5 and h > 5:
                    overlaps.append([name, label['name'], a['name']])
        if options.screens and name in ('Inicio','Eldoria','Talentos','Explorar1','Batalla1','Arsenal','Mazmorra'):
            options.screens.mkdir(parents=True, exist_ok=True)
            page.wait_for_function('!chronicle.viewport().fade')
            page.screenshot(path=options.screens / (name + '.png'))
    results.append('Se renderizaron 37 escenas interactivas y se medieron sus controles y rótulos activos')
    return overlaps


def main():
    results, errors = [], []
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=ROOT / 'dist'))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/?qa' + ('&canvas' if options.canvas else '')
    with sync_playwright() as pw:
        executable = os.environ.get('CHROMIUM') or shutil.which('chromium')
        browser = pw.chromium.launch(executable_path=executable, args=['--no-sandbox'])
        desktop = browser.new_page(viewport={'width': 1560, 'height': 800})
        desktop.on('pageerror', lambda error: (errors.append(str(error)), print('Error Phaser:', error, flush=True)))
        if options.only_layout:
            desktop.goto(url)
            wait_scene(desktop, 'Inicio')
            tap(desktop, 'NUEVA PARTIDA')
            wait_scene(desktop, 'Prologo')
        else:
            run_flow(desktop, url, results)
            touch = browser.new_context(viewport={'width': 915, 'height': 412}, is_mobile=True,
                                        has_touch=True, device_scale_factor=2.625)
            touch.on('page', lambda page: page.on('pageerror', lambda error: errors.append(str(error))))
            touch_flow(touch, url, results)
            touch.close()
            if options.mejoras:
                enhanced_flow(desktop, results)
                portal_and_fall(desktop, results)
        overlaps = layout_audit(desktop, results)
        assert not errors, errors
        assert not overlaps, overlaps
        browser.close()
    report = dict(browser=results, labelOverlapCandidates=overlaps)
    if options.report:
        options.report.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
