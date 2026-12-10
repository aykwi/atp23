"""Import the marked exam document without third-party dependencies."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
source = root / 'АТП-23.docx'
with ZipFile(source) as archive:
    doc = ET.fromstring(archive.read('word/document.xml'))
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
text = '\n'.join(''.join(t.text or '' for t in p.findall('.//w:t', ns)) for p in doc.findall('.//w:p', ns))
questions = []
for index, block in enumerate(re.split(r'<q>', text)[1:], 1):
    parts = re.split(r'(<\+?a>)', block)
    answers = [{'id': i // 2, 'text': parts[i + 1].strip(), 'correct': parts[i] == '<+a>'} for i in range(1, len(parts), 2)]
    assert len(answers) == 5, f'Question {index}: expected five answers'
    assert sum(a['correct'] for a in answers) == 1, f'Question {index}: expected one correct answer'
    questions.append({'id': index, 'text': parts[0].strip(), 'answers': answers})
assert questions, 'No questions found'
(root / 'questions.json').write_text(json.dumps(questions, ensure_ascii=False, indent=2) + '\n')
print(f'Imported {len(questions)} questions from {source.name}')
