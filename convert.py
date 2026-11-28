"""Convert the project XML to data consumed by the Phaser scene runtime."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import shutil
import xml.etree.ElementTree as ET


def convert(source, dist):
    root = ET.parse(source / 'code.xml').getroot()
    parents = {child: node for node in root.iter() for child in node}
    issues = []
    types = Counter()
    used_media = set()
    reads, writes = set(), set()
    assets = {}
    known = {x.findtext('name') for x in root.findall('./scenes/scene')}
    dist.mkdir(parents=True, exist_ok=True)
    (dist / 'assets').mkdir(exist_ok=True)

    def resolve(node):
        seen = set()
        while node is not None and (path := node.get('reference')):
            if node in seen:
                return None
            seen.add(node)
            for step in path.split('/'):
                if step == '..':
                    node = parents.get(node)
                elif node is not None:
                    match = re.fullmatch(r'([^\[]+)(?:\[(\d+)\])?', step)
                    matches = node.findall(match[1]) if match else []
                    index = int(match[2] or 1) - 1 if match else 0
                    node = matches[index] if index < len(matches) else None
        return node

    def variable(node, context):
        target = resolve(node)
        if target is None or target.tag != 'userVariable' or not target.text:
            issues.append([context, 'Referencia de variable', (node.get('reference') if node is not None else None)])
            return None
        return target.text

    def formula(node):
        kind, value = node.findtext('type'), node.findtext('value', '')
        if kind == 'NUMBER':
            return float(value) if '.' in value else int(value)
        if kind == 'STRING':
            return value
        if kind == 'USER_VARIABLE':
            reads.add(value)
            return ['v', value]
        if kind == 'SENSOR':
            assert value in ('FINGER_X', 'FINGER_Y', 'FINGER_TOUCHED'), value
            return ['s', value]
        assert value in ('EQUAL', 'PLUS', 'MULT', 'GREATER_THAN', 'MINUS', 'LOGICAL_AND',
                         'SMALLER_OR_EQUAL', 'SMALLER_THAN', 'GREATER_OR_EQUAL', 'LOGICAL_OR', 'MIN', 'RAND'), value
        return [value, formula(node.find('leftChild')), formula(node.find('rightChild'))]

    def asset(node, scene, folder, context):
        target = resolve(node)
        if target is not None:
            name = target.get('fileName')
            file = source / scene / folder / str(name)
            if file.is_file():
                used_media.add(str(file.relative_to(source)))
                digest = hashlib.sha256(file.read_bytes()).hexdigest()[:24]
                key = digest + file.suffix.lower()
                if key not in assets:
                    shutil.copyfile(file, dist / 'assets' / key)
                    assets[key] = folder
                return key
        issues.append([context, 'Recurso ausente', node.attrib])
        return None

    def compile_bricks(nodes, scene, context):
        result = []
        for node in nodes:
            kind = node.get('type')
            types[kind] += 1
            if node.findtext('commentedOut') == 'true':
                continue
            args = {f.get('category'): formula(f) for f in node.findall('formulaList/formula')}
            if kind == 'SetVariableBrick':
                name = variable(node.find('userVariable'), context)
                writes.add(name)
                item = ['set', name, args['VARIABLE']]
            elif kind == 'IfThenLogicBeginBrick':
                item = ['if', args['IF_CONDITION'], compile_bricks(node.find('ifBranchBricks'), scene, context)]
            elif kind == 'ForeverBrick':
                item = ['loop', compile_bricks(node.find('loopBricks'), scene, context)]
            elif kind == 'PlaceAtBrick':
                item = ['at', args['X_POSITION'], args['Y_POSITION']]
            elif kind == 'GlideToBrick':
                item = ['glide', args['X_DESTINATION'], args['Y_DESTINATION'], args['DURATION_IN_SECONDS']]
            elif kind == 'ShowTextColorSizeAlignmentBrick':
                item = ['text', variable(node.find('userVariable'), context), args['X_POSITION'], args['Y_POSITION'], args['SIZE'], args['COLOR']]
            elif kind in ('SceneStartBrick', 'SceneTransitionBrick'):
                target = node.findtext('sceneToStart') or node.findtext('sceneForTransition')
                if target not in known:
                    issues.append([context, 'Escena ausente', target])
                item = ['scene', target]
            elif kind == 'PlaySoundBrick':
                item = ['sound', asset(node.find('sound'), scene, 'sounds', context)]
            elif kind == 'BroadcastBrick':
                item = ['send', node.findtext('broadcastMessage')]
            elif kind == 'SetLookByIndexBrick':
                item = ['look', args['LOOK_INDEX']]
            elif kind == 'WaitBrick':
                item = ['wait', args['TIME_TO_WAIT_IN_SECONDS']]
            elif kind in ('ShowBrick', 'HideBrick'):
                item = ['visible', kind == 'ShowBrick']
            elif kind in ('WriteVariableOnDeviceBrick', 'ReadVariableFromDeviceBrick'):
                item = ['save' if kind == 'WriteVariableOnDeviceBrick' else 'load', variable(node.find('userVariable'), context)]
            else:
                raise ValueError(kind)
            result.append(item)
        return result

    scenes = {}
    counts = {}
    for scene in root.findall('./scenes/scene'):
        name = scene.findtext('name')
        actors = scenes[name] = []
        for obj in scene.findall('./objectList/object'):
            title = obj.get('name')
            context = name + ' / ' + title
            looks = [asset(x, name, 'images', context) for x in obj.findall('lookList/look')]
            sounds = [asset(x, name, 'sounds', context) for x in obj.findall('soundList/sound')]
            scripts = []
            for script in obj.findall('scriptList/script'):
                if script.findtext('commentedOut') == 'true':
                    continue
                event = {'StartScript': 'start', 'WhenScript': 'tap', 'BroadcastScript': 'msg'}[script.get('type')]
                scripts.append([event, script.findtext('receivedMessage'), compile_bricks(script.find('brickList'), name, context)])
            actors.append(dict(name=title, looks=looks, sounds=sounds, scripts=scripts))
        counts[name] = [len(actors),len(scene.findall('.//script')),len(scene.findall('.//brick'))]
    globals_ = [variable(x, 'programVariableList') for x in root.findall('programVariableList/userVariable')]
    extras = {}
    for file in source.rglob('*'):
        if file.is_file() and not file.name.startswith('.') and file.parent.name in ('images','sounds') and str(file.relative_to(source)) not in used_media:
            scene = file.parent.parent.name
            extras[str(file.relative_to(source))] = asset(ET.Element('file',fileName=file.name), scene, file.parent.name, 'Inventario')
    audit = dict(scenes=counts, types=dict(types), assets=dict(Counter(assets.values())),
                 variables=len(set(globals_)), extraMedia=extras, issues=issues, readWithoutWrite=sorted(reads - writes),
                 duplicateBrickIds=sum(count - 1 for count in Counter(n.text for n in root.iter('brickId')).values()),
                 omittedScripts=sum(n.findtext('commentedOut') == 'true' for n in root.iter('script')))
    (dist / 'game-data.json').write_text(json.dumps(dict(scenes=scenes, globals=globals_, assets=assets),ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (dist.parent / 'auditoria.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2), encoding='utf-8')
    print(json.dumps(audit,ensure_ascii=False,indent=2)[-9000:])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('dist', type=Path)
    args = parser.parse_args()
    convert(args.source, args.dist)
