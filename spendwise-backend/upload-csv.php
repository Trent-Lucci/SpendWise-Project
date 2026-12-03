<?php
// api/upload_csv.php - JSON Payload CSV Ingestion Engine

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

ini_set('display_errors', 0);
error_reporting(E_ALL);

$host = '127.0.0.1';
$db   = 'spendwise_db';
$user = 'root';
$pass = '';

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "DB Connection Error: " . $e->getMessage()]);
    exit;
}

// Read JSON payload from input stream
$inputJSON = file_get_contents('php://input');
$inputData = json_decode($inputJSON, true);

$rawCsvData = $inputData['csv_data'] ?? '';

if (empty(trim($rawCsvData))) {
    echo json_encode(["status" => "error", "message" => "No CSV data received inside JSON payload."]);
    exit;
}

// Load CSV into stream memory
$tempStream = fopen('php://temp', 'r+');
fwrite($tempStream, $rawCsvData);
rewind($tempStream);

// Load Category Map (FK Lookup)
$categoryMap = [];
try {
    $stmt = $pdo->query("SELECT id, name FROM categories");
    while ($row = $stmt->fetch()) {
        $categoryMap[strtolower(trim($row['name']))] = (int)$row['id'];
    }
} catch (Exception $e) {}

// Auto-Detect Delimiter
$firstLine = strtok($rawCsvData, "\r\n");
$delimiter = ',';
if (substr_count($firstLine, ';') > substr_count($firstLine, ',')) {
    $delimiter = ';';
} elseif (substr_count($firstLine, "\t") > substr_count($firstLine, ',')) {
    $delimiter = "\t";
}

// Parse Headers
$headers = fgetcsv($tempStream, 0, $delimiter);
if (!$headers) {
    fclose($tempStream);
    echo json_encode(["status" => "error", "message" => "CSV header is empty."]);
    exit;
}

$headerMap = [];
foreach ($headers as $index => $header) {
    $cleanHeader = strtolower(trim(preg_replace('/[\xFF\xFE\xEF\xBB\xBF\x22\x27]/', '', $header)));
    $headerMap[$cleanHeader] = $index;
}

$findCol = function(array $patterns) use ($headerMap) {
    foreach ($patterns as $pattern) {
        foreach ($headerMap as $headerName => $index) {
            if (strpos($headerName, $pattern) !== false) {
                return $index;
            }
        }
    }
    return null;
};

// Target Selective Columns Only (Date, Time, Type, Amount, Title, Category)
$dateIdx     = $findCol(['date', 'txn_date', 'transaction_date', 'value_date']);
$timeIdx     = $findCol(['time', 'timestamp', 'txn_time']);
$titleIdx    = $findCol(['name', 'title', 'description', 'payee', 'narration', 'particulars', 'mode']);
$amountIdx   = $findCol(['amount', 'sum', 'val']);
$debitIdx    = $findCol(['debit', 'dr', 'withdrawal', 'expense']);
$creditIdx   = $findCol(['credit', 'cr', 'deposit', 'income']);
$typeIdx     = $findCol(['drcr', 'type', 'txn_type']);
$categoryIdx = $findCol(['category', 'cat']);

function parseUniversalDate($rawDate, $rawTime = '') {
    $rawDate = trim($rawDate);
    if (empty($rawDate)) return date('Y-m-d');

    $cleanDate = str_replace(['.', '/'], '-', $rawDate);
    $parts = explode('-', $cleanDate);
    $formattedDate = date('Y-m-d');

    if (count($parts) === 3) {
        $p1 = intval($parts[0]);
        $p2 = intval($parts[1]);
        $p3 = intval($parts[2]);

        if ($p3 > 1000) {
            $formattedDate = sprintf('%04d-%02d-%02d', $p3, $p2, $p1);
        } elseif ($p1 > 1000) {
            $formattedDate = sprintf('%04d-%02d-%02d', $p1, $p2, $p3);
        }
    } else {
        $ts = strtotime($rawDate);
        if ($ts) $formattedDate = date('Y-m-d', $ts);
    }

    if (!empty($rawTime)) {
        $timeTs = strtotime(trim($rawTime));
        if ($timeTs) {
            return $formattedDate . ' ' . date('H:i:s', $timeTs);
        }
    }

    return $formattedDate;
}

$insertedCount = 0;

// Loop and Ingest
while (($row = fgetcsv($tempStream, 0, $delimiter)) !== false) {
    if (count($row) < 2) continue;

    $title = ($titleIdx !== null && isset($row[$titleIdx]) && trim($row[$titleIdx]) !== '') ? trim($row[$titleIdx]) : 'Bank Transaction';

    $amount = 0.0;
    $type = 'expense';

    if ($debitIdx !== null && $creditIdx !== null) {
        $rawDebit = preg_replace('/[^\d.]/', '', $row[$debitIdx] ?? '');
        $rawCredit = preg_replace('/[^\d.]/', '', $row[$creditIdx] ?? '');

        if (!empty($rawCredit) && floatval($rawCredit) > 0) {
            $amount = floatval($rawCredit);
            $type = 'income';
        } elseif (!empty($rawDebit) && floatval($rawDebit) > 0) {
            $amount = floatval($rawDebit);
            $type = 'expense';
        }
    } else {
        $rawAmount = $row[$amountIdx] ?? '0';
        $isNegative = strpos($rawAmount, '-') !== false || strpos($rawAmount, '(') !== false;
        $amount = floatval(preg_replace('/[^\d.]/', '', $rawAmount));

        if ($isNegative) {
            $type = 'expense';
        } elseif ($typeIdx !== null && isset($row[$typeIdx])) {
            $typeVal = strtolower(trim($row[$typeIdx]));
            $type = in_array($typeVal, ['cr', 'credit', 'income', 'deposit', 'c']) ? 'income' : 'expense';
        }
    }

    if ($amount <= 0) continue;

    $rawDate = ($dateIdx !== null && isset($row[$dateIdx])) ? $row[$dateIdx] : '';
    $rawTime = ($timeIdx !== null && isset($row[$timeIdx])) ? $row[$timeIdx] : '';
    $transactionDate = parseUniversalDate($rawDate, $rawTime);

    $catRaw = strtolower(trim($row[$categoryIdx] ?? ''));
    $categoryId = $categoryMap[$catRaw] ?? null;

    try {
        $stmt = $pdo->prepare("
            INSERT INTO transactions (title, amount, type, category_id, transaction_date)
            VALUES (:title, :amount, :type, :category_id, :transaction_date)
        ");
        $stmt->execute([
            ':title'            => $title,
            ':amount'           => $amount,
            ':type'             => $type,
            ':category_id'      => $categoryId,
            ':transaction_date' => $transactionDate
        ]);
        $insertedCount++;
    } catch (Exception $e) {
        try {
            $stmt = $pdo->prepare("
                INSERT INTO transactions (title, amount, type, transaction_date)
                VALUES (:title, :amount, :type, :transaction_date)
            ");
            $stmt->execute([
                ':title'            => $title,
                ':amount'           => $amount,
                ':type'             => $type,
                ':transaction_date' => $transactionDate
            ]);
            $insertedCount++;
        } catch (Exception $e2) {}
    }
}

fclose($tempStream);

echo json_encode([
    "status" => "success",
    "message" => "CSV parsed successfully",
    "inserted_count" => $insertedCount
]);
exit;
?>