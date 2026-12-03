<?php

declare(strict_types=1);

final class QuestionImportParser
{
    public const MAX_ROWS = 500;

    private const OPTION_LABELS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ', 'ช', 'ซ', 'ฌ', 'ญ'];

    private const TYPE_ALIASES = [
        ''            => 'multiple_choice',
        'เลือกตอบ'    => 'multiple_choice',
        'ปรนัย'       => 'multiple_choice',
        'หลายคำตอบ'   => 'multiple_choice',
        'ถูกผิด'      => 'true_false',
        'ถูก/ผิด'     => 'true_false',
        'ถูก-ผิด'     => 'true_false',
        'ตอบสั้น'     => 'short_answer',
        'เติมคำ'      => 'short_answer',
        'เขียนตอบ'    => 'essay',
        'อัตนัย'      => 'essay',
        'จับคู่'      => 'matching',
        'เรียงลำดับ'  => 'ordering',
    ];

    private const BLOOM_ALIASES = [
        'จำ' => 'REM', 'ความจำ' => 'REM', 'remember' => 'REM', 'rem' => 'REM',
        'เข้าใจ' => 'UND', 'ความเข้าใจ' => 'UND', 'understand' => 'UND', 'und' => 'UND',
        'นำไปใช้' => 'APP', 'การนำไปใช้' => 'APP', 'ประยุกต์ใช้' => 'APP', 'apply' => 'APP', 'app' => 'APP',
        'วิเคราะห์' => 'ANA', 'การวิเคราะห์' => 'ANA', 'analyze' => 'ANA', 'ana' => 'ANA',
        'ประเมินค่า' => 'EVA', 'การประเมินค่า' => 'EVA', 'ประเมิน' => 'EVA', 'evaluate' => 'EVA', 'eva' => 'EVA',
        'สร้างสรรค์' => 'CRE', 'การสร้างสรรค์' => 'CRE', 'create' => 'CRE', 'cre' => 'CRE',
    ];

    private const BLOOM_WORDS = [
        'CRE' => ['วางแผน', 'ออกแบบ', 'เสนอแนวทาง', 'สร้าง'],
        'EVA' => ['เหมาะสมที่สุด', 'ดีที่สุด', 'ตัดสิน', 'ประเมินว่า'],
        'ANA' => ['วิเคราะห์', 'เปรียบเทียบ', 'บ่งชี้', 'สาเหตุ', 'แยกแยะ'],
        'APP' => ['ควรทำ', 'ปฏิบัติ', 'คำนวณ', 'ให้การพยาบาล', 'ทำสิ่งใดก่อน'],
        'UND' => ['อธิบาย', 'เพราะเหตุใด', 'หมายถึง', 'ความแตกต่าง'],
        'REM' => ['ค่าปกติ', 'คืออะไร', 'ข้อใดคือ', 'ชื่อ'],
    ];

    // ---------- อ่านไฟล์ ----------

    /** @return array{rows: array<int, array>, error: ?string} */
    public function parseFile(string $path, string $originalName): array
    {
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        try {
            $raw = match ($ext) {
                'docx'  => $this->parseWordText($this->readDocxLines($path)),
                'xlsx'  => $this->rowsFromTable($this->readXlsxRows($path)),
                'csv'   => $this->rowsFromTable($this->readCsvRows($path)),
                default => null,
            };
        } catch (Throwable $e) {
            return ['rows' => [], 'error' => 'อ่านไฟล์ไม่ได้ กรุณาตรวจว่าไฟล์ไม่เสียและบันทึกเป็น .docx หรือ .xlsx'];
        }
        if ($raw === null) {
            return ['rows' => [], 'error' => 'รองรับเฉพาะไฟล์ .docx .xlsx หรือ .csv'];
        }
        if ($raw === []) {
            return ['rows' => [], 'error' => 'ไม่พบข้อสอบในไฟล์ กรุณาตรวจรูปแบบตามตัวอย่าง'];
        }
        if (count($raw) > self::MAX_ROWS) {
            return ['rows' => [], 'error' => 'นำเข้าได้ครั้งละไม่เกิน ' . self::MAX_ROWS . ' ข้อ'];
        }
        return ['rows' => $raw, 'error' => null];
    }

    private function readDocxLines(string $path): array
    {
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new RuntimeException('bad docx');
        }
        $xml = $zip->getFromName('word/document.xml');
        $zip->close();
        if ($xml === false) {
            throw new RuntimeException('bad docx');
        }
        $doc = new DOMDocument();
        $doc->loadXML($xml, LIBXML_NONET);
        $xp = new DOMXPath($doc);
        $xp->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $lines = [];
        foreach ($xp->query('//w:body//w:p') as $p) {
            $text = '';
            foreach ($xp->query('.//w:t|.//w:tab|.//w:br', $p) as $node) {
                $text .= $node->localName === 't' ? $node->textContent : ' ';
            }
            $lines[] = $text;
        }
        return $lines;
    }

    private function readXlsxRows(string $path): array
    {
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new RuntimeException('bad xlsx');
        }
        $shared = [];
        $ss = $zip->getFromName('xl/sharedStrings.xml');
        if ($ss !== false) {
            $sx = simplexml_load_string($ss, 'SimpleXMLElement', LIBXML_NONET);
            foreach ($sx->si as $si) {
                $text = '';
                if (isset($si->t)) {
                    $text = (string)$si->t;
                }
                foreach ($si->r as $r) {
                    $text .= (string)$r->t;
                }
                $shared[] = $text;
            }
        }
        $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
        $zip->close();
        if ($sheet === false) {
            throw new RuntimeException('bad xlsx');
        }
        $sx = simplexml_load_string($sheet, 'SimpleXMLElement', LIBXML_NONET);
        $rows = [];
        foreach ($sx->sheetData->row as $row) {
            $cells = [];
            foreach ($row->c as $c) {
                $ref = preg_replace('/\d+/', '', (string)$c['r']);
                $idx = $this->columnIndex($ref);
                $type = (string)$c['t'];
                if ($type === 's') {
                    $value = $shared[(int)$c->v] ?? '';
                } elseif ($type === 'inlineStr') {
                    $value = (string)($c->is->t ?? '');
                } else {
                    $value = (string)$c->v;
                }
                $cells[$idx] = $value;
            }
            if ($cells !== []) {
                $max = max(array_keys($cells));
                $line = [];
                for ($i = 0; $i <= $max; $i++) {
                    $line[] = $cells[$i] ?? '';
                }
                $rows[] = $line;
            }
        }
        return $rows;
    }

    private function columnIndex(string $letters): int
    {
        $n = 0;
        foreach (str_split(strtoupper($letters)) as $ch) {
            $n = $n * 26 + (ord($ch) - 64);
        }
        return $n - 1;
    }

    private function readCsvRows(string $path): array
    {
        $rows = [];
        $fh = fopen($path, 'rb');
        if ($fh === false) {
            throw new RuntimeException('bad csv');
        }
        while (($line = fgetcsv($fh, 0, ',', '"', '')) !== false) {
            $rows[] = $line;
        }
        fclose($fh);
        if (isset($rows[0][0])) {
            $rows[0][0] = preg_replace('/^\xEF\xBB\xBF/', '', (string)$rows[0][0]);
        }
        return $rows;
    }

    // ---------- แปลงตารางเป็นข้อ ----------

    private function rowsFromTable(array $table): array
    {
        if ($table === []) {
            return [];
        }
        $head = array_map(fn ($h) => $this->clean((string)$h), array_shift($table));
        $col = static function (array $names) use ($head): ?int {
            foreach ($head as $i => $h) {
                if (in_array($h, $names, true)) {
                    return $i;
                }
            }
            return null;
        };
        $cType  = $col(['ชนิด', 'ประเภท', 'type']);
        $cTopic = $col(['หัวข้อ', 'แนวคิด', 'topic']);
        $cLevel = $col(['ระดับ', 'ระดับ Bloom', 'bloom']);
        $cText  = $col(['โจทย์', 'คำถาม', 'question']);
        $cAns   = $col(['เฉลย', 'คำตอบ', 'answer']);
        $cExp   = $col(['คำอธิบาย', 'คำอธิบายเฉลย', 'explanation']);
        $cScore = $col(['คะแนน', 'คะแนนเต็ม', 'score']);
        $cOpts  = [];
        foreach (self::OPTION_LABELS as $label) {
            $i = $col([$label]);
            if ($i !== null) {
                $cOpts[$label] = $i;
            }
        }
        if ($cText === null) {
            return [];
        }
        $out = [];
        $no = 0;
        foreach ($table as $r) {
            $get = fn (?int $i): string => $i === null ? '' : $this->clean((string)($r[$i] ?? ''));
            $text = $get($cText);
            if ($text === '') {
                continue;
            }
            $options = [];
            foreach ($cOpts as $label => $i) {
                $value = $get($i);
                if ($value !== '') {
                    $options[] = ['label' => $label, 'text' => $value, 'marked' => false];
                }
            }
            $out[] = [
                'no'          => ++$no,
                'type_label'  => $get($cType),
                'topic'       => $get($cTopic),
                'level'       => $get($cLevel),
                'text'        => $text,
                'options'     => $options,
                'answer'      => $get($cAns),
                'explanation' => $get($cExp),
                'score'       => $get($cScore),
            ];
        }
        return $out;
    }

    // ---------- แปลงข้อความ Word เป็นข้อ ----------

    private function parseWordText(array $lines): array
    {
        $out = [];
        $cur = null;
        $flush = static function () use (&$out, &$cur): void {
            if ($cur !== null) {
                $out[] = $cur;
            }
            $cur = null;
        };
        foreach ($lines as $line) {
            $line = $this->clean($line);
            if ($line === '') {
                continue;
            }
            if (preg_match('/^(\d+)\s*[.)]\s*(.+)$/u', $line, $m)) {
                $flush();
                $text = $m[2];
                $tags = [];
                $text = preg_replace_callback('/\[([^\]]+)\]/u', static function ($t) use (&$tags) {
                    $tags[] = trim($t[1]);
                    return '';
                }, $text);
                $cur = [
                    'no' => count($out) + 1, 'type_label' => '', 'topic' => '', 'level' => '',
                    'text' => trim(preg_replace('/\s+/u', ' ', $text)), 'options' => [], 'answer' => '', 'explanation' => '', 'score' => '',
                ];
                foreach ($tags as $tag) {
                    if (preg_match('/^หัวข้อ\s*(.+)$/u', $tag, $t)) {
                        $cur['topic'] = trim($t[1]);
                    } elseif (preg_match('/^ระดับ\s*(.+)$/u', $tag, $t)) {
                        $cur['level'] = trim($t[1]);
                    } elseif (array_key_exists($tag, self::TYPE_ALIASES)) {
                        $cur['type_label'] = $tag;
                    } elseif (preg_match('/^คะแนน\s*(\d+(?:\.\d+)?)$/u', $tag, $t)) {
                        $cur['score'] = $t[1];
                    }
                }
                continue;
            }
            if ($cur === null) {
                continue;
            }
            if (preg_match('/^(\*?)\s*([ก-ฮ])\s*[.)]\s*(.+)$/u', $line, $m)) {
                $cur['options'][] = ['label' => $m[2], 'text' => trim($m[3]), 'marked' => $m[1] === '*'];
            } elseif (preg_match('/^เฉลย\s*[:：]\s*(.*)$/u', $line, $m)) {
                $cur['answer'] = trim($m[1]);
            } elseif (preg_match('/^คำอธิบาย(?:เฉลย)?\s*[:：]\s*(.*)$/u', $line, $m)) {
                $cur['explanation'] = trim($m[1]);
            } elseif (preg_match('/^คะแนน\s*[:：]\s*(\d+(?:\.\d+)?)/u', $line, $m)) {
                $cur['score'] = $m[1];
            } elseif ($cur['options'] === []) {
                $cur['text'] .= "\n" . $line;
            }
        }
        $flush();
        return $out;
    }

    // ---------- ตรวจและแปลงเป็นข้อมูลที่บันทึกได้ ----------

    /**
     * @param array $concepts รายการ [code => ['sub_id'=>?, 'main_id'=>int]] ของรายวิชา
     */
    public function normalize(array $raw, array $concepts): array
    {
        $errors = [];
        $warnings = [];
        $typeLabel = trim((string)($raw['type_label'] ?? ''));
        $options = array_values(array_filter((array)($raw['options'] ?? []), static fn ($o) => trim((string)($o['text'] ?? '')) !== ''));
        $answer = trim((string)($raw['answer'] ?? ''));
        $text = trim((string)($raw['text'] ?? ''));

        $type = self::TYPE_ALIASES[$typeLabel] ?? null;
        if (array_key_exists('type', $raw)) {
            $type = in_array($raw['type'], QuestionModel::ALLOWED_TYPES, true) ? $raw['type'] : 'ordering';
        }
        if ($type === null) {
            $errors[] = 'ไม่รู้จักชนิดข้อสอบ "' . $typeLabel . '"';
            $type = 'multiple_choice';
        }
        if ($typeLabel === '' && !isset($raw['type']) && $options === []) {
            $type = $answer === '' ? 'essay' : 'short_answer';
        }
        $unsupported = $type === 'ordering';
        if ($unsupported) {
            $errors[] = 'ระบบยังไม่รองรับข้อสอบชนิดนี้ (เช่น เรียงลำดับ)';
            $type = 'multiple_choice';
        }
        if ($text === '') {
            $errors[] = 'ไม่มีโจทย์';
        }
        if (mb_strlen($text) > 5000) {
            $errors[] = 'โจทย์ยาวเกิน 5,000 ตัวอักษร';
        }

        $outOptions = [];
        if ($type === 'multiple_choice') {
            if (count($options) < 2) {
                $errors[] = 'ต้องมีตัวเลือกอย่างน้อย 2 ตัวเลือก';
            }
            $answerLabels = $answer === '' ? [] : preg_split('/[\s,،、]+/u', str_replace(['-', '|'], ',', $answer), -1, PREG_SPLIT_NO_EMPTY);
            foreach ($options as $i => $o) {
                $label = (string)($o['label'] ?? (self::OPTION_LABELS[$i] ?? (string)($i + 1)));
                $correct = !empty($o['is_correct']) || !empty($o['marked']) || in_array($label, $answerLabels, true);
                $outOptions[] = ['label' => $label, 'text' => trim((string)$o['text']), 'is_correct' => $correct ? 1 : 0, 'sort_order' => $i + 1];
            }
            if ($outOptions !== [] && !array_filter($outOptions, static fn ($o) => $o['is_correct'] === 1)) {
                $errors[] = 'ยังไม่ได้ระบุคำตอบที่ถูก (ใส่ * หน้าตัวเลือก หรือคอลัมน์เฉลย)';
            }
        } elseif ($type === 'true_false') {
            $truth = null;
            $norm = mb_strtolower($answer);
            if (in_array($norm, ['ถูก', 'จริง', 'true', 't', 'ใช่'], true)) {
                $truth = true;
            } elseif (in_array($norm, ['ผิด', 'เท็จ', 'false', 'f', 'ไม่ใช่'], true)) {
                $truth = false;
            } else {
                foreach ($options as $o) {
                    if (!empty($o['is_correct']) || !empty($o['marked'])) {
                        $truth = trim((string)$o['text']) === 'ถูก';
                    }
                }
            }
            if ($truth === null) {
                $errors[] = 'ข้อถูก/ผิดต้องมีเฉลยว่า ถูก หรือ ผิด';
            }
            $outOptions = [
                ['label' => 'ก', 'text' => 'ถูก', 'is_correct' => $truth === true ? 1 : 0, 'sort_order' => 1],
                ['label' => 'ข', 'text' => 'ผิด', 'is_correct' => $truth === false ? 1 : 0, 'sort_order' => 2],
            ];
        } elseif ($type === 'short_answer') {
            $accepted = $answer !== '' ? preg_split('/\s*\|\s*/u', $answer, -1, PREG_SPLIT_NO_EMPTY) : array_map(static fn ($o) => trim((string)$o['text']), $options);
            if (!$accepted) {
                $errors[] = 'ข้อตอบสั้นต้องมีเฉลยอย่างน้อย 1 แบบ (คั่นหลายแบบด้วย |)';
            }
            foreach (array_values($accepted) as $i => $a) {
                $outOptions[] = ['label' => self::OPTION_LABELS[$i] ?? (string)($i + 1), 'text' => $a, 'is_correct' => 1, 'sort_order' => $i + 1];
            }
        } elseif ($type === 'matching') {
            if (count($options) < 2) {
                $errors[] = 'ข้อจับคู่ต้องมีอย่างน้อย 2 คู่';
            }
            foreach ($options as $i => $o) {
                $t = trim((string)$o['text']);
                if (!preg_match('/^.+=.+$/u', $t)) {
                    $errors[] = 'คู่ที่ ' . ($i + 1) . ' ต้องเขียนเป็น "ซ้าย = ขวา"';
                }
                $outOptions[] = ['label' => self::OPTION_LABELS[$i] ?? (string)($i + 1), 'text' => $t, 'is_correct' => 1, 'sort_order' => $i + 1];
            }
        }

        $score = null;
        if ($type === 'essay') {
            $scoreRaw = trim((string)($raw['score'] ?? ''));
            $score = $scoreRaw === '' ? 1.0 : (is_numeric($scoreRaw) ? (float)$scoreRaw : null);
            if ($score === null || $score <= 0) {
                $errors[] = 'คะแนนเต็มของข้อเขียนตอบต้องเป็นตัวเลขมากกว่า 0';
                $score = 1.0;
            }
        }

        $levelRaw = mb_strtolower(trim((string)($raw['level'] ?? '')));
        $bloom = self::BLOOM_ALIASES[$levelRaw] ?? null;
        $suggested = false;
        if ($levelRaw !== '' && $bloom === null) {
            $warnings[] = 'ไม่รู้จักระดับ "' . $raw['level'] . '" ระบบแนะนำระดับให้แทน';
        }
        if ($bloom === null) {
            $bloom = $this->suggestBloom($text);
            $suggested = true;
        }

        $subId = null;
        $mainId = null;
        $topic = trim((string)($raw['topic'] ?? ''));
        if ($topic !== '') {
            $key = $this->conceptKey($topic);
            if (isset($concepts[$key])) {
                $subId = $concepts[$key]['sub_id'];
                $mainId = $concepts[$key]['main_id'];
            } else {
                $warnings[] = 'ไม่พบหัวข้อ "' . $topic . '" ในรายวิชา บันทึกโดยไม่ผูกแนวคิด';
            }
        }

        return [
            'no'              => (int)($raw['no'] ?? 0),
            'type'            => $unsupported ? 'ordering' : $type,
            'text'            => $text,
            'options'         => $outOptions,
            'explanation'     => trim((string)($raw['explanation'] ?? '')),
            'bloom_levels_code' => $bloom,
            'bloom_suggested' => $suggested,
            'topic'           => $topic,
            'main_concept_id' => $mainId,
            'sub_concept_id'  => $subId,
            'manual_max_score'=> $score,
            'scoring_logic'   => $type === 'essay' ? 'manual' : 'all_or_nothing',
            'errors'          => $errors,
            'warnings'        => $warnings,
        ];
    }

    public function conceptKey(string $code): string
    {
        $k = mb_strtoupper(trim($code));
        return preg_replace('/^MC/u', '', $k) ?? $k;
    }

    private function suggestBloom(string $text): string
    {
        foreach (self::BLOOM_WORDS as $code => $words) {
            foreach ($words as $w) {
                if (mb_strpos($text, $w) !== false) {
                    return $code;
                }
            }
        }
        return 'UND';
    }

    private function clean(string $value): string
    {
        $value = str_replace("\u{00A0}", ' ', $value);
        return trim(preg_replace('/[ \t]+/u', ' ', $value) ?? $value);
    }
}
