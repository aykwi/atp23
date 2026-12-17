"""Import both marked exam pools without third-party dependencies."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}


def read_questions(source, pool, offset=0, part=None):
    with ZipFile(source) as archive:
        doc = ET.fromstring(archive.read('word/document.xml'))
    text = '\n'.join(''.join(t.text or '' for t in p.findall('.//w:t', ns)) for p in doc.findall('.//w:p', ns))
    questions = []
    for index, block in enumerate(re.split(r'<q>', text)[1:], 1):
        parts = re.split(r'(<\+?a>)', block)
        answers = [{'id': i // 2, 'text': parts[i + 1].strip(), 'correct': parts[i] == '<+a>'} for i in range(1, len(parts), 2)]
        prompt = parts[0].strip()
        if part is not None:
            prompt = re.sub(r'^\d+[.)]\s*', '', prompt)
        label = f'{source.name}, вопрос {index}'
        assert prompt, f'{label}: empty question'
        assert 2 <= len(answers) <= 5, f'{label}: expected 2–5 answers'
        assert all(a['text'] for a in answers), f'{label}: empty answer'
        assert sum(a['correct'] for a in answers) == 1, f'{label}: expected one correct answer'
        question = {'id': offset + index, 'text': prompt, 'answers': answers, 'pool': pool}
        if part is not None:
            question.update(sourcePart=part, sourceNumber=index)
        questions.append(question)
    assert questions, f'{source.name}: no questions found'
    print(f'{source.name}: {len(questions)} questions')
    return questions


old = read_questions(root / 'АТП-23.docx', 'fazolaeva')
new = []
for part in range(1, 4):
    new.extend(read_questions(root / f'1-30 сурак {part} болык.docx', 'zhanekeshova', len(old) + len(new), part))
for filename, questions in [('questions.json', old), ('questions-zhanekeshova.json', new)]:
    (root / filename).write_text(json.dumps(questions, ensure_ascii=False, indent=2) + '\n')
print(f'Total: {len(old)} + {len(new)} = {len(old) + len(new)} questions')
